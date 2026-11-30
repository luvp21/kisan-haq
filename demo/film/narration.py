"""English voiceover for the film, from Gnani Timbre (en-IN, voice Shivani). Writes build/narr/<id>.wav."""
import asyncio
import json
import sys
from pathlib import Path

import httpx

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "voice"))
from server import _read_env_file  # noqa: E402
from kisan_voice.gnani import GnaniConfig, synthesize, pcm_to_wav  # noqa: E402

OUT = Path(__file__).resolve().parent / "build" / "narr"
LINES = {
    "n01": "Crop loss is a seventy two hour race. And most reporting forms are in English.",
    "n02": "Meet Kisan Haq. Farmers speak in Hindi, Gujarati or English, and the app does the paperwork.",
    "n03": "Gnani speech models hear the farmer. Rules decide what to ask next, so no model can change the flow.",
    "n04": "Here a farmer answers in Hindi. The app heard the crop and the area, and asks only for the missing date.",
    "n05": "A mistake is fixed by voice. Say no, three bigha, and only the area changes.",
    "n06": "Nothing is created until the farmer says yes.",
    "n07": "The report keeps the countdown. If the farmer is insured under PMFBY, it says where to report: the Crop Insurance app, or helpline fourteen forty seven.",
    "n08": "Reports stay on the farmer's phone. The app never files the claim.",
    "n09": "Kisan Haq. Speak the damage. Get the report.",
    "n10": "You can type too. Answers already given are never asked again.",
    "n11": "Hindi, Gujarati and English. Every screen follows the language you choose.",
}


async def main() -> None:
    key = _read_env_file(REPO / ".env")["GNANI_API_KEY"]
    cfg = GnaniConfig(api_key=key, tts_model="timbre-v3.0", tts_voice="Shivani")
    OUT.mkdir(parents=True, exist_ok=True)
    only = set(sys.argv[1:])
    lengths = {}
    async with httpx.AsyncClient() as http:
        for name, text in LINES.items():
            if only and name not in only:
                continue
            pcm = await synthesize(http, cfg, text, "en-IN")
            (OUT / f"{name}.wav").write_bytes(pcm_to_wav(pcm))
            lengths[name] = round(len(pcm) / 32000, 2)
            print(name, lengths[name], "s")
    existing = json.loads((OUT / "lengths.json").read_text()) if (OUT / "lengths.json").exists() else {}
    existing.update(lengths)
    (OUT / "lengths.json").write_text(json.dumps(existing, indent=1))


if __name__ == "__main__":
    asyncio.run(main())
