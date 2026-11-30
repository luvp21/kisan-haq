"""The farmer's lines (an older Gujarati farmer, Gnani Timbre v3.0 voice Harshad, speed 0.9).
Each line is a separate clip, played into the app's microphone when the app listens.
Usage: uv run python demo/story/farmer.py   (from the voice/ folder, so the Gnani client is importable)
Writes MEDIA/story/farmer_<id>.wav at 48 kHz and checks each line with Gnani STT."""
import asyncio
import json
import subprocess
import sys
from pathlib import Path

import httpx

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "voice"))
from server import _read_env_file  # noqa: E402
from kisan_voice.gnani import GnaniConfig, synthesize, transcribe, pcm_to_wav  # noqa: E402

MEDIA = Path("/tmp/claude-1000/-home-luv-Projects-kisan-haq/4910f6a2-4f4f-4189-a308-90c77211697e/scratchpad/story")
LINES = [
    ("crop", "ગઇકાલે વરસાદથી બે વીઘા કપાસ બગડી ગયો."),
    ("time", "સવારે, આઠ વાગ્યે."),
    ("village", "મારું ગામ રામપુર છે."),
    ("survey", "ખસરા નંબર પિસ્તાલીસ બાય બે."),
    ("insured", "હા, હા, મારો વીમો છે."),
    ("correction", "ના, ત્રણ વીઘા."),
    ("confirm", "હા, હા, બરાબર છે."),
]


async def main() -> None:
    MEDIA.mkdir(parents=True, exist_ok=True)
    key = _read_env_file(REPO / ".env")["GNANI_API_KEY"]
    cfg = GnaniConfig(api_key=key, tts_model="timbre-v3.0", tts_voice="Harshad")
    report = {}
    async with httpx.AsyncClient() as http:
        for name, text in LINES:
            pcm = await synthesize(http, cfg, text, "gu-IN")
            raw = MEDIA / f"farmer_{name}_16k.wav"
            raw.write_bytes(pcm_to_wav(b"\x00\x00" * 12800 + pcm + b"\x00\x00" * 16000))
            out = MEDIA / f"farmer_{name}.wav"
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(raw), "-ar", "48000", "-ac", "1",
                            "-sample_fmt", "s16", str(out)], check=True)
            heard = await transcribe(http, GnaniConfig(api_key=key), pcm_to_wav(pcm), "gu-IN")
            report[name] = {"said": text, "heard": heard, "seconds": round(len(pcm) / 32000, 2)}
            print(name, report[name], flush=True)
    (MEDIA / "farmer_lines.json").write_text(json.dumps(report, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    asyncio.run(main())
