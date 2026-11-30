"""One voice session = one Pipecat pipeline over one browser WebSocket.

    transport.input()  ->  VADProcessor  ->  GnaniSTTService  ->  GnaniTTSService  ->  ClientEventBridge  ->  transport.output()
"""

from __future__ import annotations

import httpx
from fastapi import WebSocket
from pipecat.audio.vad.silero import SileroVADAnalyzer
from pipecat.pipeline.pipeline import Pipeline
from pipecat.pipeline.worker import PipelineParams, PipelineWorker
from pipecat.processors.audio.vad_processor import VADProcessor
from pipecat.transports.websocket.fastapi import FastAPIWebsocketParams, FastAPIWebsocketTransport
from pipecat.workers.runner import WorkerRunner

from .bridge import ClientEventBridge
from .gnani import SAMPLE_RATE, GnaniConfig
from .protocol import KisanSerializer
from .services import GnaniSTTService, GnaniTTSService


async def run_session(websocket: WebSocket, config: GnaniConfig, language: str, client: httpx.AsyncClient) -> None:
    """Runs the pipeline until the browser disconnects."""
    transport = FastAPIWebsocketTransport(
        websocket,
        FastAPIWebsocketParams(
            audio_in_enabled=True,
            audio_out_enabled=True,
            audio_in_sample_rate=SAMPLE_RATE,
            audio_out_sample_rate=SAMPLE_RATE,
            serializer=KisanSerializer(),
        ),
    )
    pipeline = Pipeline(
        [
            transport.input(),
            VADProcessor(vad_analyzer=SileroVADAnalyzer(sample_rate=SAMPLE_RATE)),
            GnaniSTTService(client=client, config=config, language=language),
            GnaniTTSService(client=client, config=config, language=language),
            ClientEventBridge(),
            transport.output(),
        ]
    )
    worker = PipelineWorker(
        pipeline,
        name="kisan-voice",
        params=PipelineParams(audio_in_sample_rate=SAMPLE_RATE, audio_out_sample_rate=SAMPLE_RATE),
    )

    @transport.event_handler("on_client_disconnected")
    async def _on_disconnect(_transport, _client):
        await worker.cancel()

    runner = WorkerRunner(handle_sigint=False)
    await runner.add_workers(worker)
    await runner.run()
