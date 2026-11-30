"""Assembles the demo film from the cards, the live recordings and the narration.

Inputs: MEDIA/card_*.png, MEDIA/voice/*.webm, MEDIA/typed/*.webm, MEDIA/s*_*.wav
Output: MEDIA/kisan-haq-demo.mp4 (1280x720, H.264, AAC)
"""
import glob
import subprocess
from pathlib import Path

MEDIA = Path("/tmp/claude-1000/-home-luv-Projects-kisan-haq/4910f6a2-4f4f-4189-a308-90c77211697e/scratchpad/demo")
WORK = MEDIA / "build"
FPS = 25
FADE = 0.4

# (kind, name, duration_or_None, narration [(wav_name, offset_seconds)])
SCENES = [
    ("card", "title", 5.5, [("s1_title", 0.5)]),
    ("card", "problem", 15.7, [("s2_problem", 0.5)]),
    ("card", "solution", 13.3, [("s3_solution", 0.5)]),
    ("live", "voice", None, [("s4_voice", 0.3)]),
    ("live", "typed", None, [("s5_typed", 15.0), ("s6_report", 22.8)]),
    ("card", "tech", 14.0, [("s7_tech", 0.5)]),
    ("card", "close", 5.0, [("s8_close", 0.5)]),
]


def run(args: list[str]) -> None:
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *args], check=True)


def duration(path: Path) -> float:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                         capture_output=True, text=True, check=True)
    return float(out.stdout.strip())


def card_segment(name: str, seconds: float, index: int) -> Path:
    out = WORK / f"seg{index:02d}_{name}.mp4"
    fade_out_at = max(0.0, seconds - FADE)
    run(["-loop", "1", "-t", str(seconds), "-i", str(MEDIA / f"card_{name}.png"),
         "-vf", f"fps={FPS},format=yuv420p,fade=t=in:st=0:d={FADE},fade=t=out:st={fade_out_at}:d={FADE}",
         "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-an", str(out)])
    return out


def live_segment(name: str, index: int) -> tuple[Path, float]:
    source = sorted(glob.glob(str(MEDIA / name / "*.webm")))[-1]
    seconds = duration(Path(source))
    out = WORK / f"seg{index:02d}_{name}.mp4"
    run(["-i", source, "-vf", f"fps={FPS},format=yuv420p,scale=1280:720", "-c:v", "libx264",
         "-preset", "veryfast", "-crf", "20", "-an", str(out)])
    return out, seconds


def narration_mix(placements: list[tuple[Path, float]], total: float, out: Path) -> None:
    inputs: list[str] = []
    chains: list[str] = []
    labels: list[str] = []
    for i, (wav, start) in enumerate(placements):
        inputs += ["-i", str(wav)]
        ms = int(start * 1000)
        chains.append(f"[{i}:a]aresample=48000,adelay={ms}|{ms},volume=1.0[a{i}]")
        labels.append(f"[a{i}]")
    mix = "".join(labels) + f"amix=inputs={len(labels)}:normalize=0:duration=longest[mixed];[mixed]apad=whole_dur={total:.3f}[out]"
    run([*inputs, "-filter_complex", ";".join(chains) + ";" + mix, "-map", "[out]", "-c:a", "pcm_s16le", str(out)])


def main() -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    segments: list[Path] = []
    placements: list[tuple[Path, float]] = []
    clock = 0.0
    for index, (kind, name, seconds, narration) in enumerate(SCENES):
        if kind == "card":
            segment = card_segment(name, seconds, index)
            length = seconds
        else:
            segment, length = live_segment(name, index)
        segments.append(segment)
        for wav_name, offset in narration:
            placements.append((MEDIA / f"{wav_name}.wav", clock + offset))
        clock += length
    listing = WORK / "concat.txt"
    listing.write_text("".join(f"file '{s}'\n" for s in segments))
    video = WORK / "video.mp4"
    run(["-f", "concat", "-safe", "0", "-i", str(listing), "-c", "copy", str(video)])
    audio = WORK / "narration.wav"
    narration_mix(placements, clock, audio)
    final = MEDIA / "kisan-haq-demo.mp4"
    run(["-i", str(video), "-i", str(audio), "-map", "0:v", "-map", "1:a", "-c:v", "copy",
         "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", str(final)])
    print(f"total {clock:.1f}s -> {final}")


if __name__ == "__main__":
    main()
