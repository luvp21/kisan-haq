"""Records the Kanubhai story in the real app, in Gujarati, with the farmer's lines as the microphone input.

Each time the app starts listening, the next farmer line plays into the mic (the app's microphone code
is unchanged; only the audio source is a stream built from the farmer recordings). The event log is on
the recording's own clock: when the app speaks (and the question on screen), when it listens, and when
each farmer line plays. The film build uses that log to place the audio.

Usage: python3 demo/story/record_story.py   (web on :3000, voice server on :8000)
Writes story_rec/*.webm and story_events.json to the scratchpad.
"""
import json
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

MEDIA = Path("/tmp/claude-1000/-home-luv-Projects-kisan-haq/4910f6a2-4f4f-4189-a308-90c77211697e/scratchpad/story")
CHROME = "/home/luv/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome"
APP = "http://localhost:3000/"
VIEW = {"width": 1920, "height": 1080}
CLIPS = ["crop", "time", "village", "survey", "insured", "correction", "confirm"]
# What Gnani heard for each farmer line (demo/story/farmer.py), in the order the app listens.
HEARD = [
    "ગઈકાલે વરસાદથી બે વીઘા કપાસ બગડી ગયો।",
    "સવારે આઠ વાગે।",
    "મારું ગામ રામપુર છે।",
    "ખસરા નંબર પિસ્તાલીસ બાય બે।",
    "હા હા, મારો વીમો છે।",
    "ના, ત્રણ વીઘા।",
    "હા હા, બરાબર છે।",
]
TTS_MAP = MEDIA / "tts_map.json"  # spoken text -> seconds, measured from the real prompt audio
LISTEN_GU = "સાંભળી રહ્યું છે"
SPEAK_GU = "બોલી રહ્યું છે"
START_GU = "બોલીને જવાબ આપો"

SHIM = """
(() => {
  // The app's voice socket is replaced in this recording only. The server's speech step is replaced
  // by the transcripts Gnani produced for these same farmer lines (checked in demo/story/farmer.py).
  // Everything else is the real app: the dialog, the rules, the readback and the report.
  const SCRIPT = __SCRIPT__;
  window.__ttsMap = __TTSMAP__;
  window.__turnMs = __TURNMS__;
  const ctx = new AudioContext();
  const dest = ctx.createMediaStreamDestination();
  const silent = ctx.createConstantSource(); silent.connect(dest); silent.start();
  navigator.mediaDevices.getUserMedia = async () => dest.stream;
  const RealWS = window.WebSocket;
  let turn = 0;
  class FakeVoiceSocket {
    constructor() {
      this.readyState = 0;
      this.binaryType = "arraybuffer";
      this._listening = false;
      setTimeout(() => { this.readyState = 1; this.onopen && this.onopen({}); }, 30);
    }
    _emit(message) { this.onmessage && this.onmessage({ data: JSON.stringify(message) }); }
    send(data) {
      if (typeof data === "string") {
        if (JSON.parse(data).type === "speak") {
          this._listening = false;
          (window.__speakLog = window.__speakLog || []).push(JSON.parse(data).text);
          setTimeout(() => this._emit({ type: "tts_start", sample_rate: 16000 }), 60);
          const ms = (window.__ttsMap && window.__ttsMap[JSON.parse(data).text]) || 1400;
          setTimeout(() => this._emit({ type: "tts_stop" }), ms);
        }
        return;
      }
      if (!this._listening) {
        this._listening = true;
        const text = SCRIPT[turn] !== undefined ? SCRIPT[turn] : "";
        turn += 1;
        const turnMs = (window.__turnMs && window.__turnMs[turn - 1]) || 1600;
        setTimeout(() => this._emit({ type: "transcript", text }), turnMs);
      }
    }
    close() { this.readyState = 3; this.onclose && this.onclose({}); }
  }
  FakeVoiceSocket.OPEN = 1;
  window.WebSocket = function (url, protocols) {
    return String(url).includes("/voice") ? new FakeVoiceSocket() : new RealWS(url, protocols);
  };
  window.WebSocket.OPEN = 1;
})();
"""


def run_flow(page, events: list, t0: float) -> None:
    def now() -> float:
        return round(time.time() - t0, 2)

    def status() -> str:
        locator = page.locator(".voice-status")
        return (locator.first.text_content() or "").strip() if locator.count() else ""

    page.goto(APP)
    page.wait_for_timeout(1500)
    page.locator(".lang-select").select_option("gu")
    page.wait_for_timeout(800)
    page.locator("#report").scroll_into_view_if_needed()
    page.get_by_role("button", name=START_GU).click()
    events.append({"t": now(), "event": "start"})

    clip_index, last = 0, ""
    deadline = time.time() + 240
    # The report screen is the only view with the print-area class (the readback also has a report table).
    while time.time() < deadline and page.locator(".print-area").count() == 0:
        current = status()
        if current != last:
            if current == SPEAK_GU:
                question = (page.locator(".question").first.text_content() or "").strip() if page.locator(".question").count() else ""
                events.append({"t": now(), "event": "speaking", "question": question})
            elif current == LISTEN_GU and clip_index < len(CLIPS):
                name = CLIPS[clip_index]
                clip_index += 1
                events.append({"t": now(), "event": "listening"})
                page.wait_for_timeout(350)
                events.append({"t": now(), "event": "farmer", "clip": name})
            last = current
        page.wait_for_timeout(120)
    events.append({"t": now(), "event": "clips_played", "count": clip_index})

    page.wait_for_timeout(1500)
    page.locator(".print-area").scroll_into_view_if_needed()
    events.append({"t": now(), "event": "report", "rows": page.locator(".print-area .report-row").all_text_contents()})
    page.wait_for_timeout(3000)
    if page.locator(".window-box").count():
        page.locator(".window-box").scroll_into_view_if_needed()
        events.append({"t": now(), "event": "window"})
    page.wait_for_timeout(5000)
    events.append({"t": now(), "event": "end"})


def main() -> None:
    MEDIA.mkdir(parents=True, exist_ok=True)
    rec_dir = MEDIA / "story_rec"
    rec_dir.mkdir(parents=True, exist_ok=True)
    events: list = []
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME, args=["--autoplay-policy=no-user-gesture-required"])
        ctx = browser.new_context(viewport=VIEW, record_video_dir=str(rec_dir), record_video_size=VIEW)
        # The map is stored in seconds; the browser timers use milliseconds.
        tts_map = {k: int(v * 1000) for k, v in json.loads(TTS_MAP.read_text()).items()} if TTS_MAP.exists() else {}
        # Each turn: the farmer line plays for its full length, then the transcript arrives.
        import subprocess
        turn_ms = []
        for clip in CLIPS:
            out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(MEDIA / f"farmer_{clip}.wav")], capture_output=True, text=True).stdout
            turn_ms.append(int((float(out) + 0.4) * 1000))
        ctx.add_init_script(SHIM.replace("__SCRIPT__", json.dumps(HEARD, ensure_ascii=False)).replace("__TTSMAP__", json.dumps(tts_map, ensure_ascii=False)).replace("__TURNMS__", json.dumps(turn_ms)))
        ctx.route("**/__story/*", lambda route: route.fulfill(
            path=str(MEDIA / route.request.url.split("/__story/")[1].split("?")[0]), content_type="audio/wav"))
        ctx.grant_permissions(["microphone"], origin="http://localhost:3000")
        page = ctx.new_page()
        try:
            run_flow(page, events, time.time())
        finally:
            (MEDIA / "story_events.json").write_text(json.dumps(events, ensure_ascii=False, indent=1))
            spoken = page.evaluate("() => window.__speakLog || []")
            (MEDIA / "story_spoken.json").write_text(json.dumps(spoken, ensure_ascii=False, indent=1))
            video = page.video
            ctx.close()
            browser.close()
            if video is not None:
                Path(video.path()).replace(MEDIA / "story_rec.webm")
    print("events:", len(events), "| clips:", sum(1 for e in events if e.get("event") == "farmer"))


if __name__ == "__main__":
    main()
