"""Voice server: a WebSocket endpoint that runs one Pipecat pipeline per browser session.

Run with:  uv run uvicorn server:app --host 127.0.0.1 --port 8000
The Gnani key is read from GNANI_API_KEY, or from ../.env when that is not set.
"""

from __future__ import annotations

import os
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
from fastapi import FastAPI, WebSocket
from loguru import logger

from kisan_voice.gnani import SUPPORTED_LANGUAGES, GnaniConfig
from kisan_voice.pipeline import run_session


def _read_env_file(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.is_file():
        return values
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values


def load_config() -> GnaniConfig | None:
    file_values = _read_env_file(Path(__file__).resolve().parent.parent / ".env")
    api_key = os.environ.get("GNANI_API_KEY") or file_values.get("GNANI_API_KEY", "")
    if not api_key:
        return None
    return GnaniConfig(
        api_key=api_key,
        stt_model=os.environ.get("GNANI_STT_MODEL", "prisma-v3.0"),
        tts_model=os.environ.get("GNANI_TTS_MODEL", "timbre-v3.0"),
        tts_voice=os.environ.get("GNANI_TTS_VOICE", "Shivani"),
    )


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.config = load_config()
    app.state.http = httpx.AsyncClient()
    if app.state.config is None:
        logger.warning("GNANI_API_KEY is not set. Voice sessions will report an error.")
    yield
    await app.state.http.aclose()


app = FastAPI(lifespan=lifespan)


@app.get("/health")
async def health() -> dict[str, object]:
    return {"ok": True, "gnani_key_set": app.state.config is not None}


@app.websocket("/voice")
async def voice(websocket: WebSocket, lang: str = "en-IN") -> None:
    language = lang if lang in SUPPORTED_LANGUAGES else "en-IN"
    await websocket.accept()
    config = app.state.config
    if config is None:
        await websocket.send_json({"type": "error", "message": "GNANI_API_KEY is not set"})
        await websocket.close(code=1011)
        return
    await run_session(websocket, config, language, app.state.http)
