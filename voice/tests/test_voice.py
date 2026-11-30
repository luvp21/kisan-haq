import json

import pytest
from pipecat.frames.frames import (
    ErrorFrame,
    InputAudioRawFrame,
    OutputAudioRawFrame,
    OutputTransportMessageFrame,
    TranscriptionFrame,
    TTSAudioRawFrame,
    TTSSpeakFrame,
    TTSStartedFrame,
    TTSStoppedFrame,
    VADUserStartedSpeakingFrame,
    VADUserStoppedSpeakingFrame,
)

from kisan_voice import gnani, services
from kisan_voice.gnani import GnaniConfig, GnaniError, pcm_to_wav
from kisan_voice.bridge import message_for
from kisan_voice.protocol import KisanSerializer

CONFIG = GnaniConfig(api_key="test-key")


# ---- protocol ---------------------------------------------------------------

@pytest.mark.asyncio
async def test_browser_audio_becomes_16k_mono_input_frame():
    frame = await KisanSerializer().deserialize(b"\x01\x00" * 160)
    assert isinstance(frame, InputAudioRawFrame)
    assert frame.sample_rate == 16000 and frame.num_channels == 1


@pytest.mark.asyncio
async def test_speak_message_becomes_speak_frame_and_is_trimmed():
    frame = await KisanSerializer().deserialize(json.dumps({"type": "speak", "text": "  नमस्ते  "}))
    assert isinstance(frame, TTSSpeakFrame)
    assert frame.text == "नमस्ते"


@pytest.mark.asyncio
@pytest.mark.parametrize("raw", ["not json", json.dumps({"type": "other"}), json.dumps({"type": "speak", "text": "  "}), json.dumps({"type": "speak"})])
async def test_bad_text_messages_are_ignored(raw):
    assert await KisanSerializer().deserialize(raw) is None


@pytest.mark.asyncio
async def test_empty_audio_frame_is_ignored():
    assert await KisanSerializer().deserialize(b"") is None


@pytest.mark.asyncio
async def test_outbound_messages_use_the_documented_shapes():
    s = KisanSerializer()
    assert json.loads(await s.serialize(OutputTransportMessageFrame(message={"type": "speech_start"}))) == {"type": "speech_start"}
    assert json.loads(await s.serialize(OutputTransportMessageFrame(message={"type": "tts_start", "sample_rate": 16000}))) == {"type": "tts_start", "sample_rate": 16000}


@pytest.mark.asyncio
async def test_output_audio_is_sent_as_raw_bytes_even_after_transport_rewraps_it():
    # The transport rebuilds outgoing audio as a plain OutputAudioRawFrame, so the type check must be on the base class.
    rewrapped = OutputAudioRawFrame(audio=b"\x00\x01", sample_rate=16000, num_channels=1)
    assert await KisanSerializer().serialize(rewrapped) == b"\x00\x01"


@pytest.mark.asyncio
async def test_bridge_maps_pipeline_events_to_browser_messages():
    assert message_for(TranscriptionFrame(text="कपास", user_id="", timestamp="t", language="hi-IN")) == {"type": "transcript", "text": "कपास"}
    assert message_for(VADUserStartedSpeakingFrame()) == {"type": "speech_start"}
    assert message_for(VADUserStoppedSpeakingFrame()) == {"type": "speech_end"}
    assert message_for(TTSStartedFrame()) == {"type": "tts_start", "sample_rate": 16000}
    assert message_for(TTSStoppedFrame()) == {"type": "tts_stop"}
    assert message_for(ErrorFrame(error="boom")) == {"type": "error", "message": "boom"}
    assert message_for(TTSAudioRawFrame(audio=b"", sample_rate=16000, num_channels=1)) is None


# ---- WAV helpers ------------------------------------------------------------

def test_pcm_wav_round_trip():
    pcm = bytes(range(64))
    assert gnani._wav_to_pcm(pcm_to_wav(pcm)) == pcm


def test_wrong_sample_rate_is_rejected():
    with pytest.raises(GnaniError):
        gnani._wav_to_pcm(pcm_to_wav(b"\x00\x00" * 10, sample_rate=8000))


def test_invalid_audio_is_rejected():
    with pytest.raises(GnaniError):
        gnani._wav_to_pcm(b"not a wav file")


# ---- Pipecat services with Gnani stubbed -------------------------------------

@pytest.mark.asyncio
async def test_stt_turns_a_segment_into_a_transcription(monkeypatch):
    seen = {}

    async def fake_transcribe(client, config, wav, language):
        seen.update(wav=wav, language=language)
        return "दो बीघा कपास"

    monkeypatch.setattr(services, "transcribe", fake_transcribe)
    stt = services.GnaniSTTService(client=None, config=CONFIG, language="hi-IN")
    frames = [f async for f in stt.run_stt(b"RIFFfake")]
    assert seen == {"wav": b"RIFFfake", "language": "hi-IN"}
    assert [type(f) for f in frames] == [TranscriptionFrame]
    assert frames[0].text == "दो बीघा कपास"


@pytest.mark.asyncio
async def test_stt_failure_becomes_an_error_frame(monkeypatch):
    async def fake_transcribe(*_args):
        raise GnaniError("stt http 401")

    monkeypatch.setattr(services, "transcribe", fake_transcribe)
    stt = services.GnaniSTTService(client=None, config=CONFIG, language="en-IN")
    frames = [f async for f in stt.run_stt(b"x")]
    assert len(frames) == 1 and isinstance(frames[0], ErrorFrame)
    assert "401" in frames[0].error


@pytest.mark.asyncio
async def test_tts_splits_audio_into_100ms_frames(monkeypatch):
    pcm = b"\x01\x00" * 16000  # one second

    async def fake_synthesize(client, config, text, language):
        assert text == "नमस्ते" and language == "hi-IN"
        return pcm

    monkeypatch.setattr(services, "synthesize", fake_synthesize)
    tts = services.GnaniTTSService(client=None, config=CONFIG, language="hi-IN")
    frames = [f async for f in tts.run_tts("नमस्ते", "ctx-1")]
    assert all(isinstance(f, TTSAudioRawFrame) and f.sample_rate == 16000 for f in frames)
    assert len(frames) == 10
    assert b"".join(f.audio for f in frames) == pcm
    assert all(len(f.audio) <= services.TTS_CHUNK_BYTES for f in frames)
