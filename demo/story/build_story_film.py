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
CHROME_FILE = Path(__file__).resolve().parent / "cards.html"

NARRATION = {
    "title": "Kisan Haq. Speak the crop damage. Get the report in time.",
    "problem": "A storm can wipe out a crop in a day. PMFBY gives farmers 72 hours to report it. Forms are mostly in English, and many farmers cannot type.",
    "solution": "Kisan Haq is voice first, in Hindi, Gujarati and English. It asks one question at a time, reads the answers back, and creates nothing until the farmer says yes.",
    "demo": "Here is a live run. Kanubhai, a cotton farmer, uses only his voice, in Gujarati.",
    "underhood": "Gnani Prisma transcribes each answer, and Gnani Timbre speaks each question. Rules decide the next question. Gemini is an optional fallback.",
    "deps": "Dependencies and risks. Gnani speech is paid per use, with a thirty second clip limit. If it is down, the farmer types. Gemini is optional. The app never files or approves a claim.",
    "gtm": "We reach farmers through producer organisations, village service centres and helplines, starting with cotton and rain loss in Gujarat.",
    "close": "Kisan Haq. Speak the damage. Get the report in time.",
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
        spoken = json.loads((MEDIA / "story_spoken.json").read_text())
        unique = list(dict.fromkeys(spoken))
        for i, text in enumerate(unique):
            pcm = await synthesize(http, narr_cfg, text, "gu-IN")
            path = WORK / f"prompt_{i}.wav"
            path.write_bytes(pcm_to_wav(pcm))
            out[f"prompt_{i}"] = path
    return out


CARD_ORDER_BEFORE = ["title", "problem", "solution", "demo"]
CARD_ORDER_AFTER = ["underhood", "deps", "gtm", "close"]
SPEED = 1.2  # the recording section plays this much faster; voices are sped up by the same factor


def render_frames() -> dict:
    from urllib.parse import quote
    pngs = {}
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME)
        page = browser.new_page(viewport={"width": 1920, "height": 1080})
        for kind in CARD_ORDER_BEFORE + CARD_ORDER_AFTER:
            page.goto(f"{CHROME_FILE.as_uri()}?kind={kind}")
            page.wait_for_timeout(200)
            pngs[kind] = WORK / f"{kind}.png"
            page.screenshot(path=str(pngs[kind]))
        for name, (gu, en) in CAPTIONS.items():
            page.goto(f"{CHROME_FILE.as_uri()}?kind=caption&gu={quote(gu)}&en={quote(en)}")
            page.wait_for_timeout(150)
            pngs[f"cap_{name}"] = WORK / f"cap_{name}.png"
            page.screenshot(path=str(pngs[f"cap_{name}"]), omit_background=True)
        browser.close()
    return pngs


def speed_copy(src: Path) -> Path:
    """A copy of an audio clip played at SPEED, with pitch kept (ffmpeg atempo)."""
    out = WORK / f"fast_{src.name}"
    if not out.exists():
        run(["-i", str(src), "-filter:a", f"atempo={SPEED}", "-ar", "48000", str(out)])
    return out


def main() -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    tts = asyncio.run(tts_files())
    pngs = render_frames()
    events = json.loads((MEDIA / "story_events.json").read_text())
    spoken = json.loads((MEDIA / "story_spoken.json").read_text())
    rec = MEDIA / "story_rec.webm"
    rec_mp4 = WORK / "rec.mp4"
    run(["-i", str(rec), "-vf", f"setpts=PTS/{SPEED},fps={FPS},scale=1520:855,pad=1920:1080:200:20:color=0xF7F8FA,format=yuv420p", "-c:v", "libx264",
         "-preset", "veryfast", "-crf", "18", "-an", str(rec_mp4)])
    rec_len = duration(rec_mp4)

    def card(kind: str) -> tuple[Path, float]:
        length = duration(tts[f"narr_{kind}"]) + 1.2
        seg = WORK / f"seg_{kind}.mp4"
        run(["-loop", "1", "-t", f"{length:.2f}", "-i", str(pngs[kind]),
             "-vf", f"fps={FPS},format=yuv420p,fade=t=in:st=0:d=0.4,fade=t=out:st={length - 0.4:.2f}:d=0.4",
             "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-an", str(seg)])
        return seg, length

    segments, starts, clock = [], {}, 0.0
    for kind in CARD_ORDER_BEFORE:
        seg, length = card(kind)
        segments.append((seg, length))
        starts[kind] = clock
        clock += length
    rec_start = clock
    segments.append((rec_mp4, rec_len))
    clock += rec_len
    for kind in CARD_ORDER_AFTER:
        seg, length = card(kind)
        segments.append((seg, length))
        starts[kind] = clock
        clock += length
    total = clock

    audio, captions = [], []
    for kind in CARD_ORDER_BEFORE + CARD_ORDER_AFTER:
        audio.append((tts[f"narr_{kind}"], starts[kind] + 0.4))
    # The app's own prompts: one per speaking event, in the order the app spoke them.
    speak_events = [e for e in events if e.get("event") == "speaking"]
    prompt_files = {}
    for i, text in enumerate(spoken[: len(speak_events)]):
        if text not in prompt_files:
            prompt_files[text] = tts[f"prompt_{len(prompt_files)}"]
        audio.append((speed_copy(prompt_files[text]), rec_start + speak_events[i]["t"] / SPEED + 0.1))
    for e in [e for e in events if e.get("event") == "farmer"]:
        clip = e["clip"]
        path = speed_copy(MEDIA / f"farmer_{clip}.wav")
        start = rec_start + e["t"] / SPEED
        audio.append((path, start))
        captions.append((f"cap_{clip}", start - 0.2, start + duration(path) + 0.5))

    # Audio audit: every voice clip with its start and end on the film clock. Any overlap is reported.
    intervals = []
    for path, at in audio:
        intervals.append((at, at + duration(path), path.name))
    intervals.sort()
    overlaps = []
    for (s1, e1, n1), (s2, e2, n2) in zip(intervals, intervals[1:]):
        if s2 < e1 - 0.05:
            overlaps.append((n1, round(s1, 2), round(e1, 2), n2, round(s2, 2), round(e2, 2)))
    print("voice clips:", len(intervals), "| overlaps:", len(overlaps))
    for o in overlaps:
        print("  OVERLAP", o)
    (MEDIA / "audio_audit.json").write_text(json.dumps(intervals, indent=1))

    # Voice scheduler: a farmer line never starts while the app's voice is still speaking. Clips are
    # sorted by start time; a farmer line that would overlap waits until the clip before it has ended.
    ordered = sorted(audio, key=lambda item: item[1])
    fixed, prev_end = [], 0.0
    for path, at in ordered:
        if path.name.startswith("fast_farmer") and at < prev_end + 0.2:
            shift = prev_end + 0.2 - at
            at = prev_end + 0.2
            captions = [(n, a + shift, b_ + shift) if n == f"cap_{path.stem.replace('fast_farmer_', '')}" else (n, a, b_) for n, a, b_ in captions]
        fixed.append((path, at))
        prev_end = max(prev_end, at + duration(path))
    audio = fixed
    intervals = sorted((at, at + duration(p), p.name) for p, at in audio)
    residual = [(x, y) for x, y in zip(intervals, intervals[1:]) if y[0] < x[1] - 0.05]
    print("scheduler: residual overlaps", len(residual))

    listing = WORK / "concat.txt"
    listing.write_text("".join(f"file '{s}'\n" for s, _ in segments))
    body = WORK / "body.mp4"
    run(["-f", "concat", "-safe", "0", "-i", str(listing), "-c", "copy", str(body)])
    inputs, chain, last = [], [], "0:v"
    for i, (name, a, b_) in enumerate(captions):
        inputs += ["-loop", "1", "-i", str(pngs[name])]
        out = f"v{i}"
        chain.append(f"[{last}][{i + 1}:v]overlay=0:0:enable='between(t,{a:.2f},{b_:.2f})'[{out}]")
        last = out
    video = WORK / "video_captions.mp4"
    run(["-i", str(body), *inputs, "-filter_complex", ";".join(chain), "-map", f"[{last}]",
         "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-t", f"{total:.2f}", str(video)])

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
    run(["-i", str(video), "-i", str(mix), "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
         "-t", f"{total:.2f}", "-movflags", "+faststart", str(final)])
    print("film", final, round(total, 1), "s")


if __name__ == "__main__":
    main()
