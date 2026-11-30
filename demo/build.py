"""Assembles the demo film for one language from cards, live recordings and narration.

Usage: python3 build.py en|hi|gu
Inputs (MEDIA): card_{lang}_{slide}.png, {lang}/voice/*.webm, {lang}/typed/*.webm,
narration {prefix}s1_title.wav ... (English has no prefix; hi_ and gu_ otherwise).
Output: MEDIA/kisan-haq-demo-{lang}.mp4 (1280x720, H.264, AAC).
"""
import glob
import subprocess
import sys
from pathlib import Path

MEDIA = Path("/tmp/claude-1000/-home-luv-Projects-kisan-haq/4910f6a2-4f4f-4189-a308-90c77211697e/scratchpad/demo")
WORK_ROOT = MEDIA / "build"
FPS = 25
FADE = 0.4
CARD_PAD = 1.6
MIN_CARD = 4.0
VOICE_LINE_AT = 0.3
TYPED_CORRECTION_AT = 15.0
TYPED_REPORT_AT = 22.8
GAP = 0.4


def run(args: list[str]) -> None:
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *args], check=True)


def duration(path: Path) -> float:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                         capture_output=True, text=True, check=True)
    return float(out.stdout.strip())


def card_segment(lang: str, slide: str, seconds: float, out: Path) -> None:
    fade_out_at = max(0.0, seconds - FADE)
    run(["-loop", "1", "-t", f"{seconds:.3f}", "-i", str(MEDIA / f"card_{lang}_{slide}.png"),
         "-vf", f"fps={FPS},format=yuv420p,fade=t=in:st=0:d={FADE},fade=t=out:st={fade_out_at:.3f}:d={FADE}",
         "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-an", str(out)])


def live_segment(lang: str, name: str, out: Path) -> float:
    source = sorted(glob.glob(str(MEDIA / lang / name / "*.webm")))[-1]
    run(["-i", source, "-vf", f"fps={FPS},format=yuv420p,scale=1280:720", "-c:v", "libx264",
         "-preset", "veryfast", "-crf", "20", "-an", str(out)])
    return duration(Path(source))


def narration_mix(placements: list[tuple[Path, float]], total: float, out: Path) -> None:
    inputs: list[str] = []
    chains: list[str] = []
    labels: list[str] = []
    for i, (wav, start) in enumerate(placements):
        inputs += ["-i", str(wav)]
        ms = int(start * 1000)
        chains.append(f"[{i}:a]aresample=48000,adelay={ms}|{ms}[a{i}]")
        labels.append(f"[a{i}]")
    mix = "".join(labels) + f"amix=inputs={len(labels)}:normalize=0:duration=longest[mixed];[mixed]apad=whole_dur={total:.3f}[out]"
    run([*inputs, "-filter_complex", ";".join(chains) + ";" + mix, "-map", "[out]", "-c:a", "pcm_s16le", str(out)])


def main() -> None:
    lang = sys.argv[1] if len(sys.argv) > 1 else "en"
    prefix = "" if lang == "en" else f"{lang}_"
    work = WORK_ROOT / lang
    work.mkdir(parents=True, exist_ok=True)

    def narr(name: str) -> Path:
        return MEDIA / f"{prefix}{name}.wav"

    segments: list[Path] = []
    placements: list[tuple[Path, float]] = []
    clock = 0.0

    def add_card(index: int, slide: str, narration: str) -> None:
        nonlocal clock
        length = max(MIN_CARD, duration(narr(narration)) + CARD_PAD)
        out = work / f"seg{index:02d}_{slide}.mp4"
        card_segment(lang, slide, length, out)
        segments.append(out)
        placements.append((narr(narration), clock + 0.5))
        clock += length

    def add_live(index: int, name: str, lines: list[tuple[str, float]]) -> float:
        nonlocal clock
        out = work / f"seg{index:02d}_{name}.mp4"
        length = live_segment(lang, name, out)
        segments.append(out)
        for narration, offset in lines:
            placements.append((narr(narration), clock + offset))
        clock += length
        return length

    add_card(0, "title", "s1_title")
    add_card(1, "problem", "s2_problem")
    add_card(2, "solution", "s3_solution")
    add_live(3, "voice", [("s4_voice", VOICE_LINE_AT)])
    typed_length = live_segment(lang, "typed", work / "seg04_typed.mp4")
    segments.append(work / "seg04_typed.mp4")
    correction_len = duration(narr("s5_typed"))
    report_at = max(TYPED_REPORT_AT, TYPED_CORRECTION_AT + correction_len + GAP)
    placements.append((narr("s5_typed"), clock + TYPED_CORRECTION_AT))
    placements.append((narr("s6_report"), clock + report_at))
    clock += typed_length
    add_card(5, "tech", "s7_tech")
    add_card(6, "close", "s8_close")

    listing = work / "concat.txt"
    listing.write_text("".join(f"file '{s}'\n" for s in segments))
    video = work / "video.mp4"
    run(["-f", "concat", "-safe", "0", "-i", str(listing), "-c", "copy", str(video)])
    audio = work / "narration.wav"
    narration_mix(placements, clock, audio)
    final = MEDIA / f"kisan-haq-demo-{lang}.mp4"
    run(["-i", str(video), "-i", str(audio), "-map", "0:v", "-map", "1:a", "-c:v", "copy",
         "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", str(final)])
    print(f"{lang}: total {clock:.1f}s -> {final}")


if __name__ == "__main__":
    main()
