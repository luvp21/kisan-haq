"""Renders deck.html to kisan-haq-pitch-deck.pdf (1280x720 slides)."""
from pathlib import Path
from playwright.sync_api import sync_playwright
HERE = Path(__file__).resolve().parent
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/home/luv/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome")
    page = b.new_page(viewport={"width": 1280, "height": 720})
    page.goto((HERE / "deck.html").as_uri())
    page.pdf(path=str(HERE / "kisan-haq-pitch-deck.pdf"), width="1280px", height="720px", print_background=True, prefer_css_page_size=True)
    b.close()
print("pdf written")
