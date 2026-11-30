"""Wire format between the browser and the voice pipeline.

Browser -> server
  binary  mono 16-bit little-endian PCM at 16 kHz (microphone audio)
  text    {"type": "speak", "text": "..."}  asks the pipeline to speak the text

Server -> browser
  text    {"type": "speech_start"} / {"type": "speech_end"}   (VAD)
  text    {"type": "transcript", "text": "..."}                (one per utterance)
  text    {"type": "tts_start", "sample_rate": 16000}
  binary  mono 16-bit PCM for the spoken text
  text    {"type": "tts_stop"}
  text    {"type": "error", "message": "..."}
"""

from __future__ import annotations

import json

from pipecat.frames.frames import (
    Frame,
    InputAudioRawFrame,
    OutputAudioRawFrame,
    OutputTransportMessageFrame,
    TTSSpeakFrame,
)
from pipecat.serializers.base_serializer import FrameSerializer

from .gnani import SAMPLE_RATE

MAX_SPEAK_CHARS = 1000


def _json(message: dict) -> str:
    return json.dumps(message, ensure_ascii=False)


class KisanSerializer(FrameSerializer):
    """Converts between the browser wire format and Pipecat frames."""

    async def serialize(self, frame: Frame) -> str | bytes | None:
        if isinstance(frame, OutputAudioRawFrame):
            return bytes(frame.audio)
        if isinstance(frame, OutputTransportMessageFrame):
            return _json(frame.message)
        return None

    async def deserialize(self, data: str | bytes) -> Frame | None:
        if isinstance(data, bytes):
            if len(data) == 0:
                return None
            return InputAudioRawFrame(audio=data, sample_rate=SAMPLE_RATE, num_channels=1)
        return _speak_frame(data)


def _speak_frame(raw: str) -> TTSSpeakFrame | None:
    try:
        message = json.loads(raw)
    except json.JSONDecodeError:
        return None
    if not isinstance(message, dict) or message.get("type") != "speak":
        return None
    text = message.get("text")
    if not isinstance(text, str) or not text.strip():
        return None
    return TTSSpeakFrame(text=text.strip()[:MAX_SPEAK_CHARS])
