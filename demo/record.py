"""Records the demo: title cards as PNG, and two live app scenes as WebM.

Run with the web app on :3000 and the voice server on :8000.
Media goes to MEDIA_DIR (outside the repo). Timestamps go to timing.json.
"""
import json
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

REPO = Path(__file__).resolve().parent.parent
MEDIA = Path("/tmp/claude-1000/-home-luv-Projects-kisan-haq/4910f6a2-4f4f-4189-a308-90c77211697e/scratchpad/demo")
APP = "http://localhost:3000/"
VIEW = {"width": 1280, "height": 720}
CHROME = "/home/luv/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome"
SLIDES = ["title", "problem", "solution", "tech", "close"]


def cards(playwright) -> None:
    browser = playwright.chromium.launch(executable_path=CHROME)
    page = browser.new_page(viewport=VIEW)
    for slide in SLIDES:
        page.goto(f"file://{REPO}/demo/cards.html?slide={slide}")
        page.wait_for_timeout(300)
        page.screenshot(path=str(MEDIA / f"card_{slide}.png"))
    browser.close()


MIC_SHIM = """
(() => {
  // Demo only: the app's microphone code is unchanged. Its audio source is a live
  // stream built from the farmer's recording. The recording is started when the app listens.
  const ctx = new AudioContext();
  const dest = ctx.createMediaStreamDestination();
  const silent = ctx.createConstantSource();
  silent.offset.value = 0;
  silent.connect(dest);
  silent.start();
  const audio = new Audio("/__demo/farmer_utterance.wav");
  audio.preload = "auto";
  ctx.createMediaElementSource(audio).connect(dest);
  window.__farmerAudio = audio;
  window.__farmerCtx = ctx;
  navigator.mediaDevices.getUserMedia = async () => dest.stream;
})();
"""


def voice_scene(playwright, timing: dict) -> None:
    browser = playwright.chromium.launch(executable_path=CHROME, args=["--autoplay-policy=no-user-gesture-required"])
    context = browser.new_context(viewport=VIEW, record_video_dir=str(MEDIA / "voice"), record_video_size=VIEW)
    context.add_init_script(MIC_SHIM)
    context.route("**/__demo/farmer_utterance.wav", lambda route: route.fulfill(
        path=str(MEDIA / "farmer_utterance.wav"), content_type="audio/wav"))
    context.grant_permissions(["microphone"], origin=APP.rstrip("/"))
    page = context.new_page()
    start = time.time()
    page.goto(APP)
    page.wait_for_timeout(1500)
    page.locator("select").select_option("hi")
    page.get_by_role("button", name="बोलकर जवाब दें").scroll_into_view_if_needed()
    page.wait_for_timeout(1200)
    timing["voice_click"] = time.time() - start
    page.get_by_role("button", name="बोलकर जवाब दें").click()
    page.locator(".voice-status", has_text="सुन रहा है").wait_for(timeout=60000)
    timing["voice_listening"] = time.time() - start
    page.wait_for_timeout(400)
    page.evaluate("window.__farmerCtx.resume().then(() => window.__farmerAudio.play())")
    page.get_by_text("आपने कहा").wait_for(timeout=60000)
    timing["voice_transcript"] = time.time() - start
    page.wait_for_timeout(3500)
    timing["voice_end"] = time.time() - start
    context.close()
    browser.close()


def typed_scene(playwright, timing: dict) -> None:
    browser = playwright.chromium.launch(executable_path=CHROME)
    context = browser.new_context(viewport=VIEW, record_video_dir=str(MEDIA / "typed"), record_video_size=VIEW)
    page = context.new_page()
    start = time.time()
    page.goto(APP + "#report")
    page.wait_for_timeout(1500)
    page.get_by_role("button", name="Type your answers").click()
    box = page.get_by_role("textbox", name="Type your answer")
    send = page.get_by_role("button", name="Send")
    for text in ["Kal baarish se do bigha kapas kharab ho gaya.", "subah", "mera gaon Rampur hai", "khasra 45/2"]:
        box.fill(text)
        page.wait_for_timeout(900)
        send.click()
        page.wait_for_timeout(2200)
    timing["typed_insured"] = time.time() - start
    page.get_by_role("button", name="Yes", exact=True).click()
    page.wait_for_timeout(2600)
    timing["typed_readback"] = time.time() - start
    box.fill("Nahi, teen bigha")
    page.wait_for_timeout(900)
    send.click()
    page.wait_for_timeout(2800)
    timing["typed_correction"] = time.time() - start
    page.get_by_role("button", name="Yes, create report").click()
    page.wait_for_timeout(1200)
    timing["typed_report"] = time.time() - start
    page.wait_for_timeout(14000)
    timing["typed_end"] = time.time() - start
    context.close()
    browser.close()


def main() -> None:
    import sys
    MEDIA.mkdir(parents=True, exist_ok=True)
    timing: dict = {}
    only = sys.argv[1] if len(sys.argv) > 1 else "all"
    with sync_playwright() as p:
        if only in ("all", "cards"):
            cards(p)
        if only in ("all", "voice"):
            voice_scene(p, timing)
        if only in ("all", "typed"):
            typed_scene(p, timing)
    (MEDIA / "timing.json").write_text(json.dumps(timing, indent=2))
    print(json.dumps(timing, indent=2))


if __name__ == "__main__":
    main()
