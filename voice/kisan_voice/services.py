"""Pipecat services backed by Gnani: speech-to-text and text-to-speech."""

from __future__ import annotations

from collections.abc import AsyncGenerator

import httpx
from loguru import logger
from pipecat.frames.frames import ErrorFrame, Frame, TranscriptionFrame, TTSAudioRawFrame
from pipecat.services.stt_service import SegmentedSTTService
from pipecat.services.tts_service import TTSService

from .gnani import SAMPLE_RATE, GnaniConfig, GnaniError, synthesize, transcribe

# 100 ms of 16 kHz mono 16-bit PCM per output frame, so playback starts quickly.
TTS_CHUNK_BYTES = SAMPLE_RATE // 10 * 2


class GnaniSTTService(SegmentedSTTService):
    """Transcribes each speech segment found by the VAD, using Gnani REST STT.

    The base class hands run_stt a WAV segment (wants_wav_segments is True by default).
    """

    def __init__(self, *, client: httpx.AsyncClient, config: GnaniConfig, language: str, **kwargs):
        super().__init__(sample_rate=SAMPLE_RATE, **kwargs)
        self._client = client
        self._config = config
        self._language = language

    async def run_stt(self, audio: bytes) -> AsyncGenerator[Frame | None, None]:
        try:
            text = await transcribe(self._client, self._config, audio, self._language)
        except GnaniError as error:
            logger.warning("Gnani STT failed: {}", error)
            yield ErrorFrame(error=str(error))
            return
        yield TranscriptionFrame(text=text, user_id="", timestamp=_now_iso(), language=self._language)


class GnaniTTSService(TTSService):
    """Speaks text with Gnani TTS. Audio is 16 kHz mono PCM, split into 100 ms frames."""

    def __init__(self, *, client: httpx.AsyncClient, config: GnaniConfig, language: str, **kwargs):
        super().__init__(
            sample_rate=SAMPLE_RATE,
            push_start_frame=True,
            push_stop_frames=True,
            **kwargs,
        )
        self._client = client
        self._config = config
        self._language = language

    async def run_tts(self, text: str, context_id: str) -> AsyncGenerator[Frame | None, None]:
        try:
            pcm = await synthesize(self._client, self._config, text, self._language)
        except GnaniError as error:
            logger.warning("Gnani TTS failed: {}", error)
            yield ErrorFrame(error=str(error))
            return
        for start in range(0, len(pcm), TTS_CHUNK_BYTES):
            chunk = pcm[start : start + TTS_CHUNK_BYTES]
            yield TTSAudioRawFrame(
                audio=chunk,
                sample_rate=SAMPLE_RATE,
                num_channels=1,
                context_id=context_id,
            )


def _now_iso() -> str:
    from datetime import datetime, timezone

    return datetime.now(timezone.utc).isoformat()
