"""Builds the Kisan Haq demo film: timeline from the voiceover lengths, frames from scenes.js,
a ducked pad under the voice, and an H.264/AAC MP4 at 1920x1080, 30 fps.

Usage: python3 demo/film/make_film.py            (build + render + mix + encode)
       python3 demo/film/make_film.py timeline   (only the timeline and audio cues)
Inputs: demo/film/shots/*.png (from demo/capture_shots.py), demo/film/build/narr/*.wav.
Output: demo/film/build/kisan-haq-film.mp4 (build/ is git-ignored).
"""
import json
import subprocess
import sys
from pathlib import Path

FILM = Path(__file__).resolve().parent
BUILD = FILM / "build"
NARR = BUILD / "narr"
FPS = 30
TAIL = 1.0
MIN_SCENE = 3.0

sys.path.insert(0, str(FILM))
from narration import LINES  # noqa: E402

LENGTHS = json.loads((NARR / "lengths.json").read_text())


def spec() -> list[dict]:
    """Scene list. Each scene's length comes from its voiceover, plus a short tail."""
    def scene(kind: str, narr: str, params: dict, caption_at: float = 0.3, **extra) -> dict:
        return {"kind": kind, "narr": narr, "params": params, "caption_at": caption_at, **extra}

    return [
        scene("kinetic", "n01", {"lines": [
            {"text": "72 hours.", "at": 0.2, "accent": ["72"]},
            {"text": "Most reporting forms are in English.", "at": 1.3}]}, caption_at=0.3),
        scene("shot", "n02", {"src": "shots/landing.png", "tag": "Landing",
                              "cams": [{"t": 0, "fx": 0.5, "fy": 0.22, "z": 1.0}, {"t": 99, "fx": 0.5, "fy": 0.5, "z": 1.0}]}),
        scene("pipeline", "n03", {"nodes": [
            {"title": "Farmer speaks", "sub": "Hindi, Gujarati or English"},
            {"title": "Gnani Prisma", "sub": "Speech to text for each answer"},
            {"title": "Rules", "sub": "Decide the next question"},
            {"title": "Gnani Timbre", "sub": "Speaks each question back"},
            {"title": "Report", "sub": "72-hour countdown, checked by the farmer"}],
            "lights": [0.6, 1.5, 2.4, 3.3, 4.2], "foot": "Gemini only helps with answers the rules cannot read.", "footAt": 5.0}),
        scene("shot", "n04", {"src": "shots/voice-hi.png", "tag": "Live voice · Hindi",
                              "cams": [{"t": 0, "fx": 0.5, "fy": 0.5, "z": 1.0}, {"t": 2.2, "fx": 0.36, "fy": 0.6, "z": 1.9},
                                       {"t": 99, "fx": 0.3, "fy": 0.72, "z": 1.9}]}),
        scene("shot", "n10", {"src": "shots/question.png", "tag": "Typing works too",
                              "cams": [{"t": 0, "fx": 0.45, "fy": 0.45, "z": 1.0}]}),
        scene("shot", "n05", {"src": "shots/readback.png", "src2": "shots/readback-corrected.png", "crossAt": 2.4, "crossLen": 0.8,
                              "tag": "Readback", "cams": [{"t": 0, "fx": 0.35, "fy": 0.45, "z": 1.25}]}),
        scene("stamp", "n06", {"text": "Nothing is created until you say yes.", "at": 0.4}),
        scene("shot", "n07", {"src": "shots/report.png", "src2": "shots/window.png", "crossAt": 5.5, "crossLen": 0.8,
                              "tag": "Report", "cams": [{"t": 0, "fx": 0.5, "fy": 0.3, "z": 1.0}, {"t": 99, "fx": 0.5, "fy": 0.6, "z": 1.0}]}),
        scene("kinetic", "n08", {"lines": [
            {"text": "Stays on the farmer's phone.", "at": 0.2, "accent": ["phone."]},
            {"text": "The app never files the claim.", "at": 1.6}]}),
        scene("langs", "n11", {"words": ["हिन्दी", "ગુજરાતી", "English"], "at": 0.8, "sub": "Every screen follows the language you choose.", "subAt": 3.2}),
        scene("logo", "n09", {"sub": "Speak the damage. Get the report.", "outAt": 99}),
    ]


def build_timeline() -> dict:
    scenes, audio, t = [], [], 0.0
    for s in spec():
        dur = max(MIN_SCENE, LENGTHS[s["narr"]] + TAIL)
        if s["kind"] == "logo":
            s["params"]["outAt"] = dur - 0.8
        if s["kind"] == "stamp":
            s["params"]["at"] = s["params"].get("at", 0.4)
        text = LINES[s["narr"]]
        at = t + s["caption_at"]
        audio.append({"file": str(NARR / f"{s['narr']}.wav"), "at": at})
        scenes.append({"kind": s["kind"], "start": t, "dur": dur, "params": s["params"],
                       "caption": {"text": text, "at": s["caption_at"], "end": s["caption_at"] + LENGTHS[s["narr"]]}
                       if s["kind"] != "stamp" else None})
        t += dur
    return {"scenes": scenes, "total": t, "audio": audio}


def write_timeline(tl: dict) -> None:
    (BUILD).mkdir(parents=True, exist_ok=True)
    (BUILD / "timeline.js").write_text("window.TIMELINE = " + json.dumps({"scenes": tl["scenes"], "total": tl["total"]}) + ";")
    (BUILD / "audio.json").write_text(json.dumps({"total": tl["total"], "audio": tl["audio"]}, indent=1))
    print(f"timeline: {len(tl['scenes'])} scenes, {tl['total']:.1f} s")


def render_frames(total: float) -> None:
    from playwright.sync_api import sync_playwright
    frames = BUILD / "frames"
    frames.mkdir(parents=True, exist_ok=True)
    for old in frames.glob("*.jpg"):
        old.unlink()
    count = int(round(total * FPS))
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/home/luv/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome")
        page = b.new_page(viewport={"width": 1920, "height": 1080})
        page.goto((FILM / "index.html").as_uri())
        page.evaluate("async () => { await document.fonts.ready; await Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }))); }")
        for n in range(count):
            page.evaluate("(t) => window.render(t)", n / FPS)
            page.screenshot(path=str(frames / f"{n:05d}.jpg"), type="jpeg", quality=92)
            if n % 300 == 0:
                print("frame", n, "/", count, flush=True)
        b.close()
    print("frames", count)


def mix(audio: dict, total: float) -> Path:
    out = BUILD / "mix.wav"
    args = ["ffmpeg", "-loglevel", "error", "-y"]
    filters, labels = [], []
    for i, a in enumerate(audio["audio"]):
        args += ["-i", a["file"]]
        ms = int(a["at"] * 1000)
        filters.append(f"[{i}]aresample=48000,aformat=channel_layouts=stereo,adelay={ms}|{ms}[v{i}]")
        labels.append(f"[v{i}]")
    n = len(labels)
    filters.append(f"{''.join(labels)}amix=inputs={n}:normalize=0,apad=whole_dur={total:.2f}[voice]")
    pad = (f"sine=f=220:d={total:.2f},volume=0.06[p1];sine=f=277.18:d={total:.2f},volume=0.05[p2];"
           f"sine=f=329.63:d={total:.2f},volume=0.04[p3];"
           f"[p1][p2][p3]amix=inputs=3:normalize=0,tremolo=f=0.12:d=0.3,lowpass=f=1200,"
           f"aformat=channel_layouts=stereo,afade=t=in:d=2:curve=log,afade=t=out:st={total-2.5:.2f}:d=2.5[pad]")
    filters.append(pad)
    filters.append("[voice]asplit[vmain][vkey]")
    filters.append("[pad][vkey]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=400[duck]")
    filters.append(f"[vmain][duck]amix=inputs=2:normalize=0,atrim=0:{total:.2f},loudnorm=I=-16:TP=-1.5:LRA=11[mix]")
    args += ["-filter_complex", ";".join(filters), "-map", "[mix]", "-ar", "48000", str(out)]
    subprocess.run(args, check=True)
    return out


def encode(total: float, wav: Path) -> Path:
    out = BUILD / "kisan-haq-film.mp4"
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-framerate", str(FPS), "-i", str(BUILD / "frames" / "%05d.jpg"),
                    "-i", str(wav), "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-profile:v", "high",
                    "-pix_fmt", "yuv420p", "-r", str(FPS), "-g", "60", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
                    "-t", f"{total:.2f}", "-movflags", "+faststart", str(out)], check=True)
    return out


if __name__ == "__main__":
    tl = build_timeline()
    write_timeline(tl)
    if len(sys.argv) > 1 and sys.argv[1] == "timeline":
        sys.exit(0)
    render_frames(tl["total"])
    wav = mix(json.loads((BUILD / "audio.json").read_text()), tl["total"])
    final = encode(tl["total"], wav)
    print("film:", final, round(tl["total"], 1), "s")
