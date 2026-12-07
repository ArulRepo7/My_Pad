from dataclasses import dataclass
import io
import re
import zipfile
from defusedxml import ElementTree
from fastapi import HTTPException
from PIL import Image, UnidentifiedImageError
from pypdf import PdfReader
from pypdf import apply_configuration

@dataclass(frozen=True)
class Page:
    number: int
    text: str

def image_bytes(content: bytes) -> tuple[bytes,str]:
    try:
        with Image.open(io.BytesIO(content)) as image:
            if image.format not in {'PNG','JPEG'}:
                raise HTTPException(415,'Upload a JPG or PNG image.')
            if image.width * image.height > 20_000_000:
                raise HTTPException(413,'Use an image below 20 megapixels.')
            mime = 'image/png' if image.format == 'PNG' else 'image/jpeg'
            image.verify()
    except (UnidentifiedImageError,OSError,ValueError,Image.DecompressionBombError):
        raise HTTPException(422,'The image could not be read. Choose a valid JPG or PNG file.') from None
    return content,mime

def _extract(content: bytes, filename: str, max_chars: int) -> tuple[list[Page],list[str]]:
    suffix = filename.lower().rsplit('.',1)[-1]
    warnings = []
    pages = []
    try:
        if suffix == 'txt':
            try:
                pages = [Page(1,content.decode('utf-8-sig',errors='strict'))]
            except UnicodeDecodeError:
                raise HTTPException(422,'Save the text file as UTF-8 before importing it.') from None
        elif suffix == 'pdf':
            reader = PdfReader(io.BytesIO(content),strict=False)
            if reader.is_encrypted:
                raise HTTPException(422,'Password-protected PDFs are not supported. Export an unlocked copy first.')
            if len(reader.pages) > 150:
                raise HTTPException(413,'Use a PDF with 150 pages or fewer.')
            total = 0
            for index,page in enumerate(reader.pages):
                text = page.extract_text() or ''
                total += len(text)
                pages.append(Page(index+1,text))
                if total > max_chars * 2:
                    break
            if any(not page.text.strip() for page in pages):
                warnings.append('Some PDF pages have no extractable text. Scanned pages may be missing from this answer.')
        elif suffix == 'docx':
            with zipfile.ZipFile(io.BytesIO(content)) as archive:
                info = archive.getinfo('word/document.xml')
                if info.file_size > 5_000_000 or info.file_size / max(info.compress_size,1) > 200:
                    raise HTTPException(413,'The DOCX expands beyond the supported size. Export a smaller TXT or PDF copy.')
                xml = ElementTree.fromstring(archive.read(info))
            ns = {'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
            pages = [Page(1,'\n'.join(''.join(p.itertext()) for p in xml.findall('.//w:p',ns)))]
            warnings.append('DOCX text is extracted without layout. Source page 1 refers to extracted text, not original pagination.')
        else:
            raise HTTPException(415,'Use PDF, DOCX, or UTF-8 TXT for document questions. Receipt scanning accepts JPG and PNG.')
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(422,'This document could not be read. Export a valid PDF, DOCX, or UTF-8 TXT copy.') from None
    result = []
    remaining = max_chars
    truncated = False
    for page in pages:
        text = page.text.replace('\x00','').strip()
        if not text:
            continue
        if len(text) > remaining:
            text = text[:remaining]
            truncated = True
        if text:
            result.append(Page(page.number,text))
            remaining -= len(text)
        if remaining == 0:
            truncated = True
            break
    if not result:
        raise HTTPException(422,'No text was found. Scanned PDFs are not yet searchable; upload a text-based PDF or TXT copy.')
    if truncated:
        warnings.append(f'Only the first {max_chars:,} extracted characters were analyzed. Later content may be omitted.')
    return result,warnings

def normalize(text: str) -> str:
    return re.sub(r'\s+',' ',text).strip().casefold()


def extract(content: bytes, filename: str, max_chars: int):
    # Context-local budgets cap decoded streams before text is materialized.
    with apply_configuration(maximum_declared_stream_length=5_000_000, array_based_stream_maximum_output_length=5_000_000, zlib_maximum_output_length=5_000_000, lzw_maximum_output_length=5_000_000, run_length_maximum_output_length=5_000_000, stream_decoding_work_maximum_length=20_000_000):
        return _extract(content, filename, max_chars)
