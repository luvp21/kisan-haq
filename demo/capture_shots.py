"""Captures real app screens for the film at 2x, in the website's light theme.

Usage: python3 demo/capture_shots.py   (web on :3000 and voice server on :8000 must be running)
Each voice shot gets its own browser context, so its farmer recording is the only audio source.
Output: demo/film/shots/*.png (not committed).
"""
from pathlib import Path
from playwright.sync_api import sync_playwright

REPO = Path(__file__).resolve().parent.parent
OUT = REPO / "demo" / "film" / "shots"
MEDIA = Path("/tmp/claude-1000/-home-luv-Projects-kisan-haq/4910f6a2-4f4f-4189-a308-90c77211697e/scratchpad/demo")
CHROME = "/home/luv/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome"
APP = "http://localhost:3000/"
VIEW = {"width": 1440, "height": 900}


def farmer_shim(file_name: str) -> str:
    return """
(() => {
  const ctx = new AudioContext();
  const dest = ctx.createMediaStreamDestination();
  const silent = ctx.createConstantSource(); silent.connect(dest); silent.start();
  const audio = new Audio("/__demo/%s"); audio.preload = "auto";
  ctx.createMediaElementSource(audio).connect(dest);
  window.__farmerAudio = audio; window.__farmerCtx = ctx;
  navigator.mediaDevices.getUserMedia = async () => dest.stream;
})();
""" % file_name


def voice_context(browser, file_name: str):
    ctx = browser.new_context(viewport=VIEW, device_scale_factor=2)
    ctx.add_init_script(farmer_shim(file_name))
    ctx.route(f"**/__demo/{file_name}", lambda r: r.fulfill(path=str(MEDIA / file_name), content_type="audio/wav"))
    ctx.grant_permissions(["microphone"], origin="http://localhost:3000")
    return ctx


def start_voice(page, listen_label: str) -> None:
    page.locator("#report").scroll_into_view_if_needed()
    page.wait_for_timeout(400)
    page.get_by_role("button", name=listen_label).click()


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME, args=["--autoplay-policy=no-user-gesture-required"])

        # English: landing, voice answer, typed flow with correction and report.
        ctx = voice_context(browser, "farmer_en.wav")
        page = ctx.new_page()
        page.goto(APP)
        page.wait_for_timeout(1500)
        page.screenshot(path=str(OUT / "landing.png"))
        start_voice(page, "Speak your answers")
        page.locator(".voice-status", has_text="Listening").wait_for(timeout=60000)
        page.wait_for_timeout(300)
        page.evaluate("window.__farmerCtx.resume().then(() => window.__farmerAudio.play())")
        page.get_by_text("About what time").wait_for(timeout=90000)
        page.wait_for_timeout(600)
        page.locator("#report").scroll_into_view_if_needed()
        page.screenshot(path=str(OUT / "voice.png"))
        ctx.close()

        # Hindi: the same voice flow in Hindi, with the Hindi farmer recording.
        ctx = voice_context(browser, "farmer_hi.wav")
        page = ctx.new_page()
        page.goto(APP)
        page.wait_for_timeout(1200)
        page.locator(".lang-select").select_option("hi")
        start_voice(page, "बोलकर जवाब दें")
        page.locator(".voice-status", has_text="सुन रहा है").wait_for(timeout=60000)
        page.wait_for_timeout(300)
        page.evaluate("window.__farmerCtx.resume().then(() => window.__farmerAudio.play())")
        # Any question after the crop means the answer was taken. Gnani sometimes drops "कल".
        page.locator(".question").filter(has_not_text="किस फसल").first.wait_for(timeout=90000)
        page.wait_for_timeout(600)
        page.locator("#report").scroll_into_view_if_needed()
        page.screenshot(path=str(OUT / "voice-hi.png"))
        ctx.close()

        ctx = browser.new_context(viewport=VIEW, device_scale_factor=2)
        page = ctx.new_page()
        page.goto(APP)
        page.get_by_role("button", name="Type your answers").click()
        page.locator("#report").scroll_into_view_if_needed()
        box = page.get_by_role("textbox", name="Type your answer")
        send = page.get_by_role("button", name="Send", exact=True)
        for text in ["Kal baarish se do bigha kapas kharab ho gaya.", "subah", "mera gaon Rampur hai"]:
            box.fill(text)
            send.click()
            page.wait_for_timeout(700)
        page.screenshot(path=str(OUT / "question.png"))
        box.fill("khasra 45/2")
        send.click()
        page.wait_for_timeout(700)
        page.get_by_role("button", name="Yes", exact=True).click()
        page.wait_for_timeout(800)
        page.screenshot(path=str(OUT / "readback.png"))
        box.fill("Nahi, teen bigha")
        send.click()
        page.wait_for_timeout(900)
        page.screenshot(path=str(OUT / "readback-corrected.png"))
        page.get_by_role("button", name="Yes, create report").click()
        page.wait_for_timeout(900)
        page.locator(".report-table").scroll_into_view_if_needed()
        page.screenshot(path=str(OUT / "report.png"))
        page.locator(".window-box").scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        page.screenshot(path=str(OUT / "window.png"))
        ctx.close()
        browser.close()
    print(sorted(f.name for f in OUT.glob("*.png")))


if __name__ == "__main__":
    main()
