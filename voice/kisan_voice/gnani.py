"""Gnani (Vachana) REST clients for speech-to-text and text-to-speech.

Docs: https://docs.gnani.ai/api/STT/speech-to-text and
https://docs.gnani.ai/api/TTS/tts-inference. Auth is the X-API-Key-ID header.
The key is read from the environment and is never logged or returned to a browser.
"""

from __future__ import annotations

import io
import wave
from dataclasses import dataclass

import httpx

STT_URL = "https://api.vachana.ai/stt/v3"
TTS_URL = "https://api.vachana.ai/api/v1/tts/inference"
SUPPORTED_LANGUAGES = ("en-IN", "hi-IN", "gu-IN")
SAMPLE_RATE = 16000
REQUEST_TIMEOUT = httpx.Timeout(20.0)


class GnaniError(Exception):
    """Gnani could not transcribe or synthesise. The message never contains the key."""


@dataclass(frozen=True)
class GnaniConfig:
    api_key: str
    stt_model: str = "prisma-v3.0"
    tts_model: str = "timbre-v3.0"
    tts_voice: str = "Shivani"


async def transcribe(client: httpx.AsyncClient, config: GnaniConfig, wav: bytes, language: str) -> str:
    """Sends one utterance (WAV, up to 30 s) and returns the transcript text."""
    try:
        response = await client.post(
            STT_URL,
            headers={"X-API-Key-ID": config.api_key},
            files={"audio_file": ("utterance.wav", wav, "audio/wav")},
            data={"language_code": language, "model": config.stt_model},
            timeout=REQUEST_TIMEOUT,
        )
    except httpx.HTTPError as error:
        raise GnaniError(f"stt network error: {type(error).__name__}") from error
    if response.status_code != 200:
        raise GnaniError(f"stt http {response.status_code}")
    body = response.json()
    if body.get("success") is not True:
        raise GnaniError("stt returned success=false")
    return str(body.get("transcript", "")).strip()


async def synthesize(client: httpx.AsyncClient, config: GnaniConfig, text: str, language: str) -> bytes:
    """Returns mono 16-bit PCM at SAMPLE_RATE for the given text."""
    payload = {
        "text": text,
        "model": config.tts_model,
        "voice": config.tts_voice,
        "language": language,
        "speed": 1.0,
        "audio_config": {
            "sample_rate": SAMPLE_RATE,
            "num_channels": 1,
            "sample_width": 2,
            "encoding": "linear_pcm",
            "container": "wav",
        },
    }
    try:
        response = await client.post(
            TTS_URL,
            headers={"X-API-Key-ID": config.api_key},
            json=payload,
            timeout=REQUEST_TIMEOUT,
        )
    except httpx.HTTPError as error:
        raise GnaniError(f"tts network error: {type(error).__name__}") from error
    if response.status_code != 200:
        raise GnaniError(f"tts http {response.status_code}")
    return _wav_to_pcm(response.content)


def _wav_to_pcm(wav: bytes) -> bytes:
    """Checks the WAV format and returns its PCM payload."""
    try:
        with wave.open(io.BytesIO(wav), "rb") as reader:
            if reader.getnchannels() != 1 or reader.getsampwidth() != 2:
                raise GnaniError("tts returned an unexpected WAV format")
            if reader.getframerate() != SAMPLE_RATE:
                raise GnaniError("tts returned an unexpected sample rate")
            return reader.readframes(reader.getnframes())
    except wave.Error as error:
        raise GnaniError("tts returned invalid audio") from error


def pcm_to_wav(pcm: bytes, sample_rate: int = SAMPLE_RATE) -> bytes:
    """Wraps mono 16-bit PCM in a WAV container, for the STT upload."""
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as writer:
        writer.setnchannels(1)
        writer.setsampwidth(2)
        writer.setframerate(sample_rate)
        writer.writeframes(pcm)
    return buffer.getvalue()
