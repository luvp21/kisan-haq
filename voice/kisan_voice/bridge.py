"""Turns pipeline events into browser messages.

Transport output only sends audio and OutputTransportMessageFrame payloads, so
transcripts, speech events, and TTS start and stop are converted here, just
before the output transport. The original frames still pass through.
"""

from __future__ import annotations

from pipecat.frames.frames import (
    ErrorFrame,
    Frame,
    OutputTransportMessageFrame,
    TranscriptionFrame,
    TTSStartedFrame,
    TTSStoppedFrame,
    VADUserStartedSpeakingFrame,
    VADUserStoppedSpeakingFrame,
)
from pipecat.processors.frame_processor import FrameDirection, FrameProcessor

from .gnani import SAMPLE_RATE


def message_for(frame: Frame) -> dict | None:
    """Returns the browser message for a pipeline event, or None if it has none."""
    if isinstance(frame, TranscriptionFrame):
        return {"type": "transcript", "text": frame.text}
    if isinstance(frame, VADUserStartedSpeakingFrame):
        return {"type": "speech_start"}
    if isinstance(frame, VADUserStoppedSpeakingFrame):
        return {"type": "speech_end"}
    if isinstance(frame, TTSStartedFrame):
        return {"type": "tts_start", "sample_rate": SAMPLE_RATE}
    if isinstance(frame, TTSStoppedFrame):
        return {"type": "tts_stop"}
    if isinstance(frame, ErrorFrame):
        return {"type": "error", "message": str(frame.error)}
    return None


class ClientEventBridge(FrameProcessor):
    """Pushes a browser message for each event, then passes the event on unchanged."""

    async def process_frame(self, frame: Frame, direction: FrameDirection):
        await super().process_frame(frame, direction)
        message = message_for(frame)
        if message is not None:
            await self.push_frame(OutputTransportMessageFrame(message=message), FrameDirection.DOWNSTREAM)
        await self.push_frame(frame, direction)
