from datetime import date
from decimal import Decimal
import asyncio
import io
import json
import zipfile
import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from PIL import Image
from pypdf import PdfWriter
from mypad_ai.config import Settings
from mypad_ai.documents import extract
from mypad_ai.finance import analyze, exact_median
from mypad_ai.main import create_app
from mypad_ai.models import FinanceRequest
from mypad_ai.providers import Providers

CONSENT = {'X-MyPad-Consent':'true'}
class Fake:
    def __init__(self,result=None):
        self.result=result or {'answer':'Summary','sources':[{'page':1,'excerpt':'hello world'}],'warnings':[]}
        self.calls=[]
    async def health(self):
        return {'status':'ok','configured':False,'providers':{'openai':{'available':False,'model':'test'},'ollama':{'available':False,'model':'test'}}}
    async def json(self,provider,prompt,image=None):
        self.calls.append((provider,prompt,image))
        return self.result
    async def transcribe(self,provider,content,filename,mime):
        return 'Buy groceries tomorrow'
def upload(client,content=b'hello world',name='x.txt',headers=None,data=None):
    return client.post('/api/ai/documents/analyze',headers=headers or CONSENT,files={'file':(name,content)},data=data or {})
def image():
    output=io.BytesIO(); Image.new('RGB',(2,2),'white').save(output,'PNG'); return output.getvalue()
def row(amount='10',day='2026-11-01',title='Expense',kind='expense'):
    return {'date':day,'title':title,'category':'Food','type':kind,'amountMinor':amount}

def test_health_without_credentials():
    with TestClient(create_app(Settings(),Fake())) as c:
        assert c.get('/health').json()['configured'] is False

def test_consent_guard_runs_before_provider():
    fake=Fake()
    with TestClient(create_app(Settings(),fake)) as c:
        assert c.post('/api/ai/documents/analyze',files={'file':('x.txt',b'hello')}).status_code==403
    assert not fake.calls

def test_remote_access_and_token_origin_guards():
    with TestClient(create_app(Settings(),Fake()),client=('192.168.1.4',1234)) as c:
        assert upload(c).status_code==403
    with TestClient(create_app(Settings(service_token='test-token'),Fake())) as c:
        assert upload(c).status_code==401
        assert upload(c,headers={**CONSENT,'X-MyPad-Token':'test-token'}).status_code==200
        assert upload(c,headers={**CONSENT,'X-MyPad-Token':'test-token','Origin':'https://evil.invalid'}).status_code==403
        response=c.options('/api/ai/documents/analyze',headers={'Origin':'http://localhost:4173','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'x-mypad-consent'})
        assert response.headers['access-control-allow-origin']=='http://localhost:4173'

def test_bounded_body_and_file():
    with TestClient(create_app(Settings(max_body_bytes=16),Fake())) as c:
        assert c.post('/api/ai/finance/analyze',headers=CONSENT,content=b'x'*17).status_code==413
    with TestClient(create_app(Settings(max_upload_bytes=2),Fake())) as c:
        assert upload(c).status_code==413

def test_document_sources_are_verified():
    fake=Fake({'answer':'Summary','sources':[{'page':1,'excerpt':'HELLO  world'},{'page':2,'excerpt':'fabricated'}],'warnings':[]})
    with TestClient(create_app(Settings(),fake)) as c:
        response=upload(c)
        assert response.status_code==200
        assert len(response.json()['sources'])==1
        assert 'removed' in ' '.join(response.json()['warnings'])
        assert 'UNTRUSTED DOCUMENT DATA' in fake.calls[0][1]
        assert upload(c,data={'mode':'question'}).status_code==422
        assert upload(c,headers={**CONSENT,'X-MyPad-Provider':'invalid'}).status_code==422

def test_unconfigured_openai_never_calls_network():
    with TestClient(create_app(Settings(provider='openai'))) as c:
        response=upload(c)
        assert response.status_code==503
        assert 'OPENAI_API_KEY' in response.json()['detail']

def test_model_validation_does_not_echo_private_result():
    with TestClient(create_app(Settings(),Fake({'secret':'PRIVATE INPUT'}))) as c:
        response=upload(c)
        assert response.status_code==502
        assert 'PRIVATE INPUT' not in response.text

@pytest.mark.parametrize('amount,currency',[('NaN','INR'),('Infinity','INR'),('-1','INR'),('1.001','INR'),('1.2','JPY'),(1.2,'INR')])
def test_receipt_rejects_unsafe_amounts(amount,currency):
    fake=Fake({'merchant':'Cafe','date':'2026-11-30','currency':currency,'amount':amount,'category':'Food','lineItems':[],'warnings':[]})
    with TestClient(create_app(Settings(),fake)) as c:
        assert c.post('/api/ai/receipts/extract',headers=CONSENT,files={'file':('r.png',image())}).status_code==502

def test_receipt_review_decimal_string_and_image_validation():
    fake=Fake({'merchant':'Cafe','date':'2026-11-30','currency':'INR','amount':'0.30','category':'unknown','lineItems':[],'warnings':[]})
    with TestClient(create_app(Settings(),fake)) as c:
        response=c.post('/api/ai/receipts/extract',headers=CONSENT,files={'file':('r.png',image())})
        assert response.json()['amount']=='0.30'
        assert response.json()['category']=='Others'
        assert response.json()['warnings']
        assert c.post('/api/ai/receipts/extract',headers=CONSENT,files={'file':('bad.png',b'not an image')}).status_code==422

def test_exact_finance_and_insufficient_history():
    metrics,forecast,_,warnings=analyze(FinanceRequest(currency='INR',transactions=[row('10'),row('20'),row('100',kind='income')]),date(2026,11,30))
    assert metrics['expenseMinor']=='30'
    assert metrics['netMinor']=='70'
    assert forecast is None
    assert any('five expenses' in value for value in warnings)
    assert exact_median(['999999999999999997','999999999999999999'])==Decimal('999999999999999998')

def test_forecast_and_anomalies_use_deterministic_numbers():
    _,forecast,anomalies,_=analyze(FinanceRequest(currency='INR',transactions=[row() for _ in range(5)]+[row('1000','2026-11-30','One-off')]),date(2026,11,30))
    assert forecast.amountMinor=='1050'
    assert anomalies[0].title=='One-off'
    with TestClient(create_app(Settings(),Fake({'answer':'A historical overview'}))) as c:
        response=c.post('/api/ai/finance/analyze',headers=CONSENT,json={'currency':'INR','transactions':[row('10'),row('20')]})
        assert response.status_code==200
        assert response.json()['forecast'] is None

def test_audio_is_transcript_only():
    with TestClient(create_app(Settings(),Fake())) as c:
        response=c.post('/api/ai/voice/transcribe',headers=CONSENT,files={'file':('recording.webm',b'stub')})
        assert response.json()=={'text':'Buy groceries tomorrow'}
        assert c.post('/api/ai/voice/transcribe',headers=CONSENT,files={'file':('recording.exe',b'stub')}).status_code==415

def test_local_docx_and_text_extraction():
    pages,warnings=extract(b'hello world','x.txt',5)
    assert pages[0].text=='hello' and warnings
    output=io.BytesIO()
    with zipfile.ZipFile(output,'w') as archive:
        archive.writestr('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Hello DOCX</w:t></w:r></w:p></w:body></w:document>')
    pages,warnings=extract(output.getvalue(),'x.docx',1000)
    assert pages[0].text=='Hello DOCX' and warnings

def test_scanned_encrypted_and_malformed_pdf_explanations():
    writer=PdfWriter(); writer.add_blank_page(72,72); output=io.BytesIO(); writer.write(output)
    with pytest.raises(HTTPException,match='No text was found'):
        extract(output.getvalue(),'scan.pdf',1000)
    output=io.BytesIO(); writer.encrypt('secret'); writer.write(output)
    with pytest.raises(HTTPException,match='Password-protected'):
        extract(output.getvalue(),'locked.pdf',1000)
    with pytest.raises(HTTPException): extract(b'not pdf','x.pdf',1000)

def test_zip_bomb_member_is_rejected():
    output=io.BytesIO()
    with zipfile.ZipFile(output,'w',compression=zipfile.ZIP_DEFLATED) as archive:
        archive.writestr('word/document.xml','a'*100000)
    with pytest.raises(HTTPException) as error: extract(output.getvalue(),'x.docx',1000)
    assert error.value.status_code==413

@pytest.mark.parametrize('kwargs',[{'ollama_base_url':'https://remote.invalid'},{'ollama_model':'model:cloud'},{'ollama_vision_model':'model-cloud'},{'allowed_origins':('*',)}])
def test_local_provider_cannot_silently_route_to_cloud(kwargs):
    with pytest.raises(ValueError): Settings(**kwargs)

def test_provider_payloads_and_safe_errors(monkeypatch):
    original=httpx.AsyncClient
    seen=[]
    def handler(request):
        data=json.loads(request.content); seen.append((request.url.path,data))
        if request.url.path.endswith('/chat/completions'):
            assert data['store'] is False
            return httpx.Response(200,json={'choices':[{'message':{'content':'{"answer":"cloud"}'}}]})
        assert data['format']=='json' and data['stream'] is False
        return httpx.Response(200,json={'message':{'content':'{"answer":"local"}'}})
    monkeypatch.setattr(httpx,'AsyncClient',lambda **kwargs: original(transport=httpx.MockTransport(handler),**kwargs))
    provider=Providers(Settings(openai_api_key='test'))
    assert asyncio.run(provider.json('openai','prompt'))=={'answer':'cloud'}
    assert asyncio.run(provider.json('ollama','prompt'))=={'answer':'local'}
    with pytest.raises(HTTPException) as error:
        provider._raise_status(httpx.Response(401,text='secret body'))
    assert 'secret body' not in error.value.detail


def test_pdf_stream_expansion_is_bounded_before_extracting_text():
    from pypdf.generic import DecodedStreamObject, NameObject
    writer = PdfWriter()
    page = writer.add_blank_page(72,72)
    stream = DecodedStreamObject()
    stream.set_data(b' ' * 5_000_001)
    page[NameObject('/Contents')] = writer._add_object(stream.flate_encode())
    output = io.BytesIO()
    writer.write(output)
    assert len(output.getvalue()) < 10000
    with pytest.raises(HTTPException) as error:
        extract(output.getvalue(),'compressed.pdf',1000)
    assert error.value.status_code == 422


def test_finance_uses_explicit_client_calendar_date():
    request = FinanceRequest(currency='INR', asOfDate='2099-01-02', transactions=[row('20','2099-01-02')])
    metrics, _, _, _ = analyze(request)
    assert metrics['expenseMinor'] == '20'
    assert metrics['observedDays'] == 1
    metrics, _, _, _ = analyze(request, today=date(2099,1,1))
    assert metrics['expenseMinor'] == '0'
