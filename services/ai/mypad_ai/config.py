from dataclasses import dataclass, field
import os
from urllib.parse import urlparse
import ipaddress

@dataclass(frozen=True)
class Settings:
    provider: str = 'ollama'
    openai_api_key: str = field(default='', repr=False)
    openai_base_url: str = 'https://api.openai.com/v1'
    openai_model: str = 'gpt-4.1-mini'
    openai_audio_model: str = 'gpt-transcribe'
    ollama_base_url: str = 'http://127.0.0.1:11434'
    ollama_model: str = 'gemma3:4b'
    ollama_vision_model: str = 'gemma3:4b'
    service_token: str = field(default='', repr=False)
    whisper_model_path: str = ''
    allowed_origins: tuple[str, ...] = ('http://localhost:4173','http://127.0.0.1:4173','http://localhost:8081','http://127.0.0.1:8081')
    max_upload_bytes: int = 10 * 1024 * 1024
    max_body_bytes: int = 12 * 1024 * 1024
    max_text_chars: int = 60000
    request_timeout: float = 120.0

    def __post_init__(self):
        if self.provider not in {'openai', 'ollama'}:
            raise ValueError('AI_PROVIDER must be openai or ollama')
        for address in (self.openai_base_url, self.ollama_base_url):
            parsed = urlparse(address)
            if parsed.scheme not in {'http','https'} or not parsed.hostname or parsed.username or parsed.password:
                raise ValueError('Provider URLs must be HTTP(S) without embedded credentials')
        host = urlparse(self.ollama_base_url).hostname
        try:
            local = host == 'localhost' or ipaddress.ip_address(host).is_loopback
        except ValueError:
            local = False
        if not local:
            raise ValueError('OLLAMA_BASE_URL must point to the local loopback interface')
        if any('cloud' in model.lower() for model in (self.ollama_model,self.ollama_vision_model)):
            raise ValueError('Cloud model tags are not allowed for the local Ollama provider')
        if '*' in self.allowed_origins:
            raise ValueError('AI_ALLOWED_ORIGINS must contain exact origins')

    @classmethod
    def from_env(cls):
        default = cls()
        return cls(provider=os.getenv('AI_PROVIDER',default.provider).lower(), openai_api_key=os.getenv('OPENAI_API_KEY',''), openai_base_url=os.getenv('OPENAI_BASE_URL',default.openai_base_url).rstrip('/'), openai_model=os.getenv('OPENAI_MODEL',default.openai_model), openai_audio_model=os.getenv('OPENAI_AUDIO_MODEL',default.openai_audio_model), ollama_base_url=os.getenv('OLLAMA_BASE_URL',default.ollama_base_url).rstrip('/'), ollama_model=os.getenv('OLLAMA_MODEL',default.ollama_model), ollama_vision_model=os.getenv('OLLAMA_VISION_MODEL',default.ollama_vision_model), service_token=os.getenv('AI_SERVICE_TOKEN',''), whisper_model_path=os.getenv('WHISPER_MODEL_PATH',''), allowed_origins=tuple(x.strip() for x in os.getenv('AI_ALLOWED_ORIGINS',','.join(default.allowed_origins)).split(',') if x.strip()))
