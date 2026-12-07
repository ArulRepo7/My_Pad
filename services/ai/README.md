# MyPad optional AI service

This optional FastAPI gateway processes only content explicitly submitted by the user. Ordinary notes, tasks, calendar and finance remain offline and independent of it. No documents, receipts, recordings, prompts, model answers, conversation history, or financial records are saved by this service. Multipart uploads may spool temporarily through the framework and are closed after reading. Do not enable HTTP request-body logging. This is a single-user development gateway, not the planned authenticated Spring Boot cloud API.

## Install and run on Windows

From the repository root with Python 3.11 or newer:

```powershell
python -m venv services/ai/.venv
services/ai/.venv/Scripts/python.exe -m pip install -e 'services/ai[test]'
services/ai/.venv/Scripts/python.exe -m uvicorn mypad_ai.main:app --host 127.0.0.1 --port 8001 --no-access-log
```

Open http://127.0.0.1:8001/health for provider availability. Set the app's AI service URL to `http://127.0.0.1:8001`. Environment variables are read by the process; `.env.example` is documentation and is not automatically loaded.

## Local Ollama

Install [Ollama](https://ollama.com/download) yourself. Models are not downloaded automatically. The default `gemma3:4b` supports text and images; its current download is several GB and model/context memory requirements depend on your hardware and quantization. Check the [official Gemma 3 model page](https://ollama.com/library/gemma3) before downloading. The smaller 270m/1b variants do not support receipt images.

For privacy, disable cloud features in the actual Ollama process: set `OLLAMA_NO_CLOUD=1` before starting Ollama, or configure `disable_ollama_cloud` in its server settings, then restart it. See [Ollama's local-only instructions](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features). The gateway rejects non-loopback Ollama URLs and cloud-tagged model names. Do not use aliases that route to a cloud model.

```powershell
$env:OLLAMA_NO_CLOUD = '1'
ollama serve
# In another terminal, explicitly download a model if you choose:
ollama pull gemma3:4b
# Set these in the terminal running the MyPad gateway:
$env:AI_PROVIDER = 'ollama'
$env:OLLAMA_MODEL = 'gemma3:4b'
$env:OLLAMA_VISION_MODEL = 'gemma3:4b'
```

`OLLAMA_BASE_URL` defaults to `http://127.0.0.1:11434`. Ollama must already be running and the selected models must be installed. `/health` checks the installed model list with a two-second timeout; it never downloads models or contacts OpenAI to check a key. An unavailable model or vision capability returns a clear error. Local models can have limited context and extraction accuracy; verify results against originals.

## OpenAI

Set the key only on the server, never in an Expo public environment variable or client bundle:

```powershell
$env:OPENAI_API_KEY = 'your-own-api-key'
$env:AI_PROVIDER = 'openai'
```

`OPENAI_BASE_URL` defaults to `https://api.openai.com/v1`, `OPENAI_MODEL` to `gpt-4.1-mini`, and `OPENAI_AUDIO_MODEL` to `gpt-transcribe`. These are configurable server-side; access depends on the provider account/model. Both providers may be configured simultaneously and selected in the app. OpenAI `available` means a server key is present, not that paid access/quota/model compatibility has been tested. No live provider account or model is bundled with MyPad.

## Android and LAN

A phone's localhost points to the phone. To use this PC's gateway from Android on a trusted development network, set a random `AI_SERVICE_TOKEN`, run uvicorn with `--host 0.0.0.0 --port 8001 --no-access-log`, and enter `http://YOUR-PC-LAN-IP:8001` and the matching token in MyPad. Generate a token with `python -c "import secrets; print(secrets.token_urlsafe(32))"`. If configured, local callers also require the token. Without a token, remote callers are rejected before any content is read. Do not expose this service publicly or port-forward it. Use HTTPS for deployment and Android builds that block cleartext traffic.

Browser origins are an exact allowlist in `AI_ALLOWED_ORIGINS`, defaulting to localhost/127.0.0.1 ports 4173 and 8081. Add your explicit development origin when needed; wildcards are rejected. Native requests usually have no Origin header. HTTPS-hosted pages need an HTTPS gateway to avoid mixed-content blocking.

## API and data handling

Every POST requires `X-MyPad-Consent: true`. Choose `X-MyPad-Provider: openai` or `ollama` (default `AI_PROVIDER=ollama`). Send `X-MyPad-Token` when a server token is configured. Consent, origin, token, 12 MB request size, and a four-concurrent-request limit are checked before parsing bodies. Individual files are limited to 10 MB. No endpoint creates, edits or deletes app records. All generated drafts require user review before saving in the app.

| Endpoint | Input | Result |
| --- | --- | --- |
| `GET /health` | none | Provider/model availability and capabilities |
| `POST /api/ai/documents/analyze` | multipart `file`, `mode=summary` or `question`, `question` | `answer`, verified page/excerpt `sources`, `warnings` |
| `POST /api/ai/receipts/extract` | multipart JPG/PNG `file` | Merchant, date, currency, decimal `amount`, category, line items, warnings |
| `POST /api/ai/finance/analyze` | JSON `{currency,asOfDate,transactions:[{date,title,category,type,amountMinor}]}` | `answer`, optional 30-day `forecast`, `anomalies`, `warnings` |
| `POST /api/ai/voice/transcribe` | multipart audio `file` | Editable `text` transcript |

Documents support text-based PDF, DOCX and UTF-8 TXT. Original files are never modified. Password-protected PDFs are rejected. Scanned-PDF OCR is not implemented; upload a text-based copy. DOCX pagination is not preserved, so source page 1 means extracted text. PDF decoded streams are capped before extraction. PDF input is capped at 150 pages and analysis at 60,000 characters; truncation is disclosed. DOCX XML has an expansion size/ratio cap. Citation quotes are checked against locally extracted pages and unverifiable quotes removed. Citation validation does not prove every AI statement. Embedded instructions are untrusted data; there are no model tools, URL fetching or automatic actions.

Receipt images are verified and capped at 20 megapixels. The total must be a positive finite decimal string with the selected currency precision (INR/USD/EUR: 2, JPY: 0). Unsupported or unreadable amounts fail rather than becoming zero transactions. Verify date, merchant, currency, total and category before saving. Financial calculations use integer minor units and Decimal; AI only explains provided exact metrics. Projections require at least 14 calendar days and five expenses, assume complete supplied history including zero-spend days, and are not a trained predictor or guaranteed outcome. Flagged unusual purchases may be legitimate.

## Optional local transcription

OpenAI transcription uses the configured server key only after explicit selection/consent. Local transcription requires the separate voice extra and an already downloaded compatible CTranslate2 faster-whisper model:

```powershell
services/ai/.venv/Scripts/python.exe -m pip install -e 'services/ai[voice]'
$env:WHISPER_MODEL_PATH = 'C:\path\to\existing\faster-whisper-model'
```

The directory must contain `model.bin`. Follow the model provider's documented download process separately. Restart the gateway after configuration. The gateway uses CPU/int8 with `local_files_only=True` and never downloads models. Without the extra/files, local voice is marked unavailable and returns a setup error. This is file transcription, not live streaming. Supported files include WebM, WAV, MP3, M4A, MP4, OGG and FLAC. Review and edit the transcript/draft in MyPad before creating a note, task or expense.

## Tests and limitations

```powershell
services/ai/.venv/Scripts/python.exe -m pytest services/ai/tests
```

Tests use stub provider adapters or HTTP mocks: no credentials, private uploads, model downloads or paid requests. Model quality and latency need verification with a configured real provider. No model, OpenAI key or local Whisper model is installed automatically. The voice extra has not been installed or model-tested as part of ordinary backend tests.

Primary API references: [OpenAI chat](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create/), [OpenAI transcription](https://developers.openai.com/api/reference/resources/audio/subresources/transcriptions/methods/create/), [Ollama chat](https://docs.ollama.com/api/chat).
