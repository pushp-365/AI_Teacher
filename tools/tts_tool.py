"""Neural Text-to-Speech generator with word-level timestamps, IPv4 optimization, and caching."""

import asyncio
import base64
from collections import OrderedDict
import hashlib
import json
from pathlib import Path
import socket

import aiohttp
import edge_tts

# Force IPv4 in aiohttp to avoid Windows IPv6 resolution stalls on edge-tts WebSockets
_orig_tcp_init = aiohttp.TCPConnector.__init__


def _ipv4_tcp_init(self, *args, **kwargs):
    kwargs.setdefault("family", socket.AF_INET)
    return _orig_tcp_init(self, *args, **kwargs)


aiohttp.TCPConnector.__init__ = _ipv4_tcp_init

CACHE_DIR = Path(__file__).resolve().parents[1] / ".tts_cache"
DEFAULT_VOICE = "en-US-AndrewMultilingualNeural"
_MEM_CACHE: OrderedDict[str, dict] = OrderedDict()
_MEM_CACHE_MAX = 160
_INFLIGHT: dict[str, asyncio.Future] = {}

VOICE_PRESETS = {
    "andrew": "en-US-AndrewMultilingualNeural",
    "emma": "en-US-EmmaMultilingualNeural",
    "brian": "en-US-BrianNeural",
    "prabhat": "en-IN-PrabhatNeural",
    "neerja": "en-IN-NeerjaExpressiveNeural",
    "sonia": "en-GB-SoniaNeural",
}


def resolve_voice(voice_key: str | None) -> str:
    if not voice_key:
        return DEFAULT_VOICE
    if voice_key in VOICE_PRESETS:
        return VOICE_PRESETS[voice_key]
    if "-" in voice_key and "Neural" in voice_key:
        return voice_key
    return DEFAULT_VOICE


def _put_mem_cache(key: str, value: dict) -> None:
    _MEM_CACHE[key] = value
    _MEM_CACHE.move_to_end(key)
    while len(_MEM_CACHE) > _MEM_CACHE_MAX:
        _MEM_CACHE.popitem(last=False)


async def synthesize_with_timings(text: str, voice_key: str | None = None) -> dict:
    """Synthesize natural neural speech (MP3 base64) + exact word boundary timestamps."""
    clean = " ".join((text or "").split()).strip()
    voice = resolve_voice(voice_key)
    if not clean:
        return {"audio_base64": "", "mime_type": "audio/mpeg", "words": [], "voice": voice}

    digest = hashlib.sha256(f"{voice}::{clean}".encode("utf-8")).hexdigest()[:24]
    if digest in _MEM_CACHE:
        _MEM_CACHE.move_to_end(digest)
        return _MEM_CACHE[digest]

    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    mp3_path = CACHE_DIR / f"{digest}.mp3"
    meta_path = CACHE_DIR / f"{digest}.json"

    if mp3_path.is_file() and meta_path.is_file():
        payload = {
            "audio_base64": base64.b64encode(mp3_path.read_bytes()).decode("ascii"),
            "mime_type": "audio/mpeg",
            "words": json.loads(meta_path.read_text(encoding="utf-8")),
            "voice": voice,
        }
        _put_mem_cache(digest, payload)
        return payload

    if digest in _INFLIGHT:
        return await _INFLIGHT[digest]

    loop = asyncio.get_running_loop()
    fut: asyncio.Future = loop.create_future()
    _INFLIGHT[digest] = fut

    try:
        async def _stream_audio():
            comm = edge_tts.Communicate(clean, voice, boundary="WordBoundary")
            audio_bytes = bytearray()
            words: list[dict] = []
            async for chunk in comm.stream():
                ctype = chunk.get("type")
                if ctype == "audio":
                    audio_bytes.extend(chunk["data"])
                elif ctype == "WordBoundary":
                    words.append({
                        "text": chunk.get("text", ""),
                        "start": round(chunk["offset"] / 10_000_000, 3),
                        "end": round((chunk["offset"] + chunk["duration"]) / 10_000_000, 3),
                    })
            return audio_bytes, words

        audio_bytes, words = await asyncio.wait_for(_stream_audio(), timeout=15.0)

        if not audio_bytes:
            raise RuntimeError("TTS returned empty audio stream.")

        mp3_path.write_bytes(bytes(audio_bytes))
        meta_path.write_text(json.dumps(words, ensure_ascii=False), encoding="utf-8")

        payload = {
            "audio_base64": base64.b64encode(bytes(audio_bytes)).decode("ascii"),
            "mime_type": "audio/mpeg",
            "words": words,
            "voice": voice,
        }
        _put_mem_cache(digest, payload)
        if not fut.done():
            fut.set_result(payload)
        return payload
    except Exception as exc:
        if not fut.done():
            fut.set_exception(exc)
        raise
    finally:
        _INFLIGHT.pop(digest, None)


async def warm_texts(texts: list[str], voice_key: str | None = None, concurrency: int = 2) -> None:
    """Pre-synthesize and cache a batch of texts concurrently in the background."""
    sem = asyncio.Semaphore(max(1, concurrency))

    async def _one(t: str) -> None:
        async with sem:
            try:
                await synthesize_with_timings(t, voice_key)
            except Exception:
                pass

    unique = list(dict.fromkeys(" ".join((t or "").split()).strip() for t in texts if (t or "").strip()))
    await asyncio.gather(*(_one(t) for t in unique[:12]))
