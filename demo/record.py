"""Records the demo for one language: title cards as PNG, and two live app scenes as WebM.

Usage: python3 record.py en|hi|gu [cards|voice|typed|all]
Run with the web app on :3000 and the voice server on :8000.
The live voice scene plays a recording of the farmer as the microphone input. The app's
microphone code is not changed. Media goes to MEDIA (outside the repo).
"""
import json
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

REPO = Path(__file__).resolve().parent.parent
MEDIA = Path("/tmp/claude-1000/-home-luv-Projects-kisan-haq/4910f6a2-4f4f-4189-a308-90c77211697e/scratchpad/demo")
CHROME = "/home/luv/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome"
APP = "http://localhost:3000/"
VIEW = {"width": 1280, "height": 720}
SLIDES = ["title", "problem", "solution", "tech", "close"]

# UI strings as the app shows them in each language (from lib/i18n).
UI = {
    "en": {"start_voice": "Speak your answers", "start_typing": "Type your answers", "placeholder": "Type your answer",
           "send": "Send", "yes": "Yes", "confirm": "Yes, create report", "listening": "Listening", "you_said": "You said",
           "sentences": ["Kal baarish se do bigha kapas kharab ho gaya.", "subah", "mera gaon Rampur hai", "khasra 45/2"],
           "correction": "Nahi, teen bigha", "farmer": "farmer_en.wav"},
    "hi": {"start_voice": "बोलकर जवाब दें", "start_typing": "लिखकर जवाब दें", "placeholder": "अपना जवाब लिखें",
           "send": "भेजें", "yes": "हाँ", "confirm": "हाँ, रिपोर्ट बनाएं", "listening": "सुन रहा है", "you_said": "आपने कहा",
           "sentences": ["कल बारिश से दो बीघा कपास खराब हो गया।", "सुबह", "मेरा गांव रामपुर है", "खसरा 45/2"],
           "correction": "नहीं, तीन बीघा", "farmer": "farmer_hi.wav"},
    "gu": {"start_voice": "બોલીને જવાબ આપો", "start_typing": "લખીને જવાબ આપો", "placeholder": "તમારો જવાબ લખો",
           "send": "મોકલો", "yes": "હા", "confirm": "હા, રિપોર્ટ બનાવો", "listening": "સાંભળી રહ્યું છે", "you_said": "તમે કહ્યું",
           "sentences": ["ગઇકાલે વરસાદથી બે વીઘા કપાસ બગડી ગયો", "સવારે", "મારું ગામ રામપુર છે", "ખસરા 45/2"],
           "correction": "ના, ત્રણ વીઘા", "farmer": "farmer_gu.wav"},
}
REPORT_HOLD_MS = 18000


def cards(playwright, lang: str) -> None:
    browser = playwright.chromium.launch(executable_path=CHROME)
    page = browser.new_page(viewport=VIEW)
    for slide in SLIDES:
        page.goto(f"file://{REPO}/demo/cards.html?slide={slide}&lang={lang}")
        page.wait_for_timeout(300)
        page.screenshot(path=str(MEDIA / f"card_{lang}_{slide}.png"))
    browser.close()


def mic_shim(farmer_name: str) -> str:
    return """
(() => {
  // Demo only: the app's microphone code is unchanged. Its audio source is a live
  // stream built from the farmer's recording, started when the app listens.
  const ctx = new AudioContext();
  const dest = ctx.createMediaStreamDestination();
  const silent = ctx.createConstantSource();
  silent.offset.value = 0;
  silent.connect(dest);
  silent.start();
  const audio = new Audio("/__demo/%s");
  audio.preload = "auto";
  ctx.createMediaElementSource(audio).connect(dest);
  window.__farmerAudio = audio;
  window.__farmerCtx = ctx;
  navigator.mediaDevices.getUserMedia = async () => dest.stream;
})();
""" % farmer_name


def voice_scene(playwright, lang: str, timing: dict) -> None:
    ui = UI[lang]
    browser = playwright.chromium.launch(executable_path=CHROME, args=["--autoplay-policy=no-user-gesture-required"])
    out = MEDIA / lang / "voice"
    context = browser.new_context(viewport=VIEW, record_video_dir=str(out), record_video_size=VIEW)
    context.add_init_script(mic_shim(ui["farmer"]))
    context.route(f"**/__demo/{ui['farmer']}", lambda route: route.fulfill(
        path=str(MEDIA / ui["farmer"]), content_type="audio/wav"))
    context.grant_permissions(["microphone"], origin=APP.rstrip("/"))
    page = context.new_page()
    start = time.time()
    page.goto(APP)
    page.wait_for_timeout(1500)
    page.locator(".lang-select").select_option(lang)
    page.get_by_role("button", name=ui["start_voice"]).scroll_into_view_if_needed()
    page.wait_for_timeout(1200)
    timing[f"{lang}_voice_click"] = time.time() - start
    page.get_by_role("button", name=ui["start_voice"]).click()
    page.locator(".voice-status", has_text=ui["listening"]).wait_for(timeout=60000)
    timing[f"{lang}_voice_listening"] = time.time() - start
    page.wait_for_timeout(400)
    page.evaluate("window.__farmerCtx.resume().then(() => window.__farmerAudio.play())")
    page.get_by_text(ui["you_said"]).wait_for(timeout=60000)
    timing[f"{lang}_voice_transcript"] = time.time() - start
    page.wait_for_timeout(3500)
    timing[f"{lang}_voice_end"] = time.time() - start
    context.close()
    browser.close()


def typed_scene(playwright, lang: str, timing: dict) -> None:
    ui = UI[lang]
    browser = playwright.chromium.launch(executable_path=CHROME)
    out = MEDIA / lang / "typed"
    context = browser.new_context(viewport=VIEW, record_video_dir=str(out), record_video_size=VIEW)
    page = context.new_page()
    start = time.time()
    page.goto(APP)
    page.wait_for_timeout(1000)
    page.locator(".lang-select").select_option(lang)
    page.get_by_role("button", name=ui["start_typing"]).click()
    page.wait_for_timeout(600)
    page.get_by_role("button", name=ui["start_typing"]).count()
    page.locator("#report").scroll_into_view_if_needed()
    box = page.get_by_role("textbox", name=ui["placeholder"])
    send = page.get_by_role("button", name=ui["send"], exact=True)
    for text in ui["sentences"]:
        box.fill(text)
        page.wait_for_timeout(900)
        send.click()
        page.wait_for_timeout(2200)
    timing[f"{lang}_typed_insured"] = time.time() - start
    page.get_by_role("button", name=ui["yes"], exact=True).click()
    page.wait_for_timeout(2600)
    timing[f"{lang}_typed_readback"] = time.time() - start
    box.fill(ui["correction"])
    page.wait_for_timeout(900)
    send.click()
    page.wait_for_timeout(2800)
    timing[f"{lang}_typed_correction"] = time.time() - start
    page.get_by_role("button", name=ui["confirm"]).click()
    page.wait_for_timeout(1200)
    timing[f"{lang}_typed_report"] = time.time() - start
    page.wait_for_timeout(REPORT_HOLD_MS)
    timing[f"{lang}_typed_end"] = time.time() - start
    context.close()
    browser.close()


def main() -> None:
    lang = sys.argv[1] if len(sys.argv) > 1 else "en"
    part = sys.argv[2] if len(sys.argv) > 2 else "all"
    if lang not in UI:
        raise SystemExit(f"unknown language {lang}")
    (MEDIA / lang).mkdir(parents=True, exist_ok=True)
    timing_path = MEDIA / f"timing_{lang}.json"
    timing = json.loads(timing_path.read_text()) if timing_path.exists() else {}
    with sync_playwright() as p:
        if part in ("all", "cards"):
            cards(p, lang)
        if part in ("all", "voice"):
            voice_scene(p, lang, timing)
        if part in ("all", "typed"):
            typed_scene(p, lang, timing)
    timing_path.write_text(json.dumps(timing, indent=2))
    print(json.dumps(timing, indent=2))


if __name__ == "__main__":
    main()
