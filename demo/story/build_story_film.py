"""Builds the Kanubhai film: two cards, the real recording with Gujarati captions and the farmer's voice,
the app's own Gujarati prompts, then a corrected-report card and a closing card.

Inputs (scratchpad/story): story_rec.webm, story_events.json, farmer_<clip>.wav, farmer_lines.json.
Output: scratchpad/story/kanubhai-film.mp4 (1920x1080, 30 fps, H.264 + AAC).
Run from the voice/ folder (uses the Gnani client for narration and the app's prompts).
"""
import asyncio
import json
import subprocess
import sys
from pathlib import Path

import httpx
from playwright.sync_api import sync_playwright

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "voice"))
from server import _read_env_file  # noqa: E402
from kisan_voice.gnani import GnaniConfig, synthesize, pcm_to_wav  # noqa: E402

MEDIA = Path("/tmp/claude-1000/-home-luv-Projects-kisan-haq/4910f6a2-4f4f-4189-a308-90c77211697e/scratchpad/story")
WORK = MEDIA / "film"
CHROME = "/home/luv/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome"
FPS = 30
CHROME_FILE = Path(__file__).resolve().parent / "frames.html"

NARRATION = {
    "c1": "Monsoon rain flattened two bigha of Kanubhai's cotton. He has seventy two hours to report it.",
    "c2": "He has never used a form app. Today he tries Kisan Haq, in Gujarati, by voice.",
    "c3": "He corrects the area by voice, and the report is ready. Nothing is filed for him. The countdown and the PMFBY helpline are shown.",
    "c4": "Kisan Haq. Speak the damage. Get the report.",
}
CAPTIONS = {
    "crop": ("ગઇકાલે વરસાદથી બે વીઘા કપાસ બગડી ગયો.", "Yesterday, rain spoiled two bigha of cotton."),
    "time": ("સવારે, આઠ વાગ્યે.", "In the morning, around eight."),
    "village": ("મારું ગામ રામપુર છે.", "My village is Rampur."),
    "survey": ("ખસરા નંબર પિસ્તાલીસ બાય બે.", "Khasra number forty-five by two."),
    "insured": ("હા, હા, મારો વીમો છે.", "Yes, yes, I am insured under PMFBY."),
    "correction": ("ના, ત્રણ વીઘા.", "No, three bigha."),
    "confirm": ("હા, હા, બરાબર છે.", "Yes, yes, that is right."),
}


def duration(path: Path) -> float:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                         capture_output=True, text=True, check=True)
    return float(out.stdout.strip())


def run(args: list[str]) -> None:
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *args], check=True)


async def tts_files() -> dict:
    key = _read_env_file(REPO / ".env")["GNANI_API_KEY"]
    narr_cfg = GnaniConfig(api_key=key, tts_model="timbre-v3.0", tts_voice="Shivani")
    out = {}
    WORK.mkdir(parents=True, exist_ok=True)
    async with httpx.AsyncClient() as http:
        for card, text in NARRATION.items():
            pcm = await synthesize(http, narr_cfg, text, "en-IN")
            path = WORK / f"narr_{card}.wav"
            path.write_bytes(pcm_to_wav(pcm))
            out[f"narr_{card}"] = path
        events = json.loads((MEDIA / "story_events.json").read_text())
        questions = []
        for e in events:
            if e.get("event") == "speaking" and e.get("question") and e["question"] not in questions:
                questions.append(e["question"])
        for i, q in enumerate(questions):
            pcm = await synthesize(http, narr_cfg, q, "gu-IN")
            path = WORK / f"prompt_{i}.wav"
            path.write_bytes(pcm_to_wav(pcm))
            out[f"prompt_{i}"] = path
    return out


def render_frames() -> dict:
    pngs = {}
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME)
        page = browser.new_page(viewport={"width": 1920, "height": 1080})
        for kind in ["c1", "c2", "c3", "c4"]:
            page.goto(f"{CHROME_FILE.as_uri()}?kind={kind}")
            page.wait_for_timeout(200)
            pngs[kind] = WORK / f"{kind}.png"
            page.screenshot(path=str(pngs[kind]))
        for name, (gu, en) in CAPTIONS.items():
            from urllib.parse import quote
            page.goto(f"{CHROME_FILE.as_uri()}?kind=caption&gu={quote(gu)}&en={quote(en)}")
            page.wait_for_timeout(150)
            pngs[f"cap_{name}"] = WORK / f"cap_{name}.png"
            page.screenshot(path=str(pngs[f"cap_{name}"]), omit_background=True)
        browser.close()
    return pngs


def main() -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    tts = asyncio.run(tts_files())
    pngs = render_frames()
    events = json.loads((MEDIA / "story_events.json").read_text())
    rec = MEDIA / "story_rec.webm"
    rec_mp4 = WORK / "rec.mp4"
    run(["-i", str(rec), "-vf", f"fps={FPS},scale=1520:855,pad=1920:1080:200:20:color=0xF7F8FA,format=yuv420p", "-c:v", "libx264", "-preset", "veryfast",
         "-crf", "18", "-an", str(rec_mp4)])
    rec_len = duration(rec_mp4)

    # Card durations follow their narration.
    card_len = {k: duration(tts[f"narr_{k}"]) + 1.2 for k in ["c1", "c2", "c3", "c4"]}
    segments = []
    for k in ["c1", "c2"]:
        seg = WORK / f"seg_{k}.mp4"
        run(["-loop", "1", "-t", f"{card_len[k]:.2f}", "-i", str(pngs[k]), "-vf", f"fps={FPS},format=yuv420p,fade=t=in:st=0:d=0.4,fade=t=out:st={card_len[k]-0.4:.2f}:d=0.4",
             "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-an", str(seg)])
        segments.append((seg, card_len[k]))
    segments.append((rec_mp4, rec_len))
    for k in ["c3", "c4"]:
        seg = WORK / f"seg_{k}.mp4"
        run(["-loop", "1", "-t", f"{card_len[k]:.2f}", "-i", str(pngs[k]), "-vf", f"fps={FPS},format=yuv420p,fade=t=in:st=0:d=0.4,fade=t=out:st={card_len[k]-0.4:.2f}:d=0.4",
             "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-an", str(seg)])
        segments.append((seg, card_len[k]))

    # Timeline positions. The recording starts after the two opening cards.
    rec_start = card_len["c1"] + card_len["c2"]
    total = sum(length for _, length in segments)

    # Captions and placements on the film clock.
    audio = []
    captions = []
    farmer_lines = json.loads((MEDIA / "farmer_lines.json").read_text())
    clip_events = [e for e in events if e.get("event") == "farmer"]
    prompt_index = 0
    prompt_texts = []
    for e in events:
        if e.get("event") == "speaking" and e.get("question") and e["question"] not in prompt_texts:
            prompt_texts.append(e["question"])
    for e in events:
        if e.get("event") == "speaking" and e.get("question"):
            idx = prompt_texts.index(e["question"])
            audio.append((tts[f"prompt_{idx}"], rec_start + e["t"] + 0.2))
    for e in clip_events:
        clip = e["clip"]
        path = MEDIA / f"farmer_{clip}.wav"
        length = duration(path)
        start = rec_start + e["t"]
        audio.append((path, start))
        gu, en = CAPTIONS[clip]
        captions.append((f"cap_{clip}", start - 0.2, start + length + 0.5))
    for card, offset in [("c1", 0.4), ("c2", 0.4), ("c3", 0.4), ("c4", 0.4)]:
        start = {"c1": 0.0, "c2": card_len["c1"], "c3": rec_start + rec_len, "c4": rec_start + rec_len + card_len["c3"]}[card]
        audio.append((tts[f"narr_{card}"], start + offset))

    # Video: concat the segments, then burn the captions in with overlays.
    listing = WORK / "concat.txt"
    listing.write_text("".join(f"file '{s}'\n" for s, _ in segments))
    body = WORK / "body.mp4"
    run(["-f", "concat", "-safe", "0", "-i", str(listing), "-c", "copy", str(body)])
    inputs, chain, last = [], [], "0:v"
    for i, (name, a, b) in enumerate(captions):
        inputs += ["-loop", "1", "-i", str(pngs[name])]
        out = f"v{i}"
        chain.append(f"[{last}][{i + 1}:v]overlay=0:0:enable='between(t,{a + rec_start * 0:.2f},{b:.2f})'[{out}]")
        last = out
    final_v = WORK / "video_captions.mp4"
    if captions:
        run([ "-i", str(body), *inputs, "-filter_complex", ";".join(chain), "-map", f"[{last}]",
              "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-t", f"{total:.2f}", str(final_v)])
    else:
        final_v = body

    # Audio: place every clip at its film time, then mix to one track.
    args = ["ffmpeg", "-loglevel", "error", "-y"]
    filters, labels = [], []
    for i, (path, at) in enumerate(audio):
        args += ["-i", str(path)]
        ms = int(at * 1000)
        filters.append(f"[{i}]aresample=48000,aformat=channel_layouts=stereo,adelay={ms}|{ms}[a{i}]")
        labels.append(f"[a{i}]")
    filters.append(f"{''.join(labels)}amix=inputs={len(labels)}:normalize=0:duration=longest,apad=whole_dur={total:.2f},atrim=0:{total:.2f},loudnorm=I=-16:TP=-1.5:LRA=11[mix]")
    mix = WORK / "mix.wav"
    args += ["-filter_complex", ";".join(filters), "-map", "[mix]", "-ar", "48000", str(mix)]
    subprocess.run(args, check=True)
    final = MEDIA / "kanubhai-film.mp4"
    run(["-i", str(final_v), "-i", str(mix), "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
         "-t", f"{total:.2f}", "-movflags", "+faststart", str(final)])
    print("film", final, round(total, 1), "s")


if __name__ == "__main__":
    main()
