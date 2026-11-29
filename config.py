"""Configuration, Groq client initialization, and resilient LLM call helpers."""

import json
import os
import re
from typing import Any
from dotenv import load_dotenv
from groq import Groq

load_dotenv()

api_key = os.getenv("GROQ_API_KEY")
if not api_key:
    raise ValueError("GROQ_API_KEY not found in .env file.")

client = Groq(api_key=api_key)

DEFAULT_MODEL = "openai/gpt-oss-20b"

MODEL_PARSER = os.getenv("MODEL_PARSER", "qwen/qwen3.8-27b")
MODEL_ORCHESTRATOR = os.getenv("MODEL_ORCHESTRATOR", DEFAULT_MODEL)
MODEL_PPT = os.getenv("MODEL_PPT", "qwen/qwen3.8-27b")
MODEL_QUIZ = os.getenv("MODEL_QUIZ", DEFAULT_MODEL)
MODEL_SCRIPT = os.getenv("MODEL_SCRIPT", "openai/gpt-oss-120b")
MODEL_REPROMPT = os.getenv("MODEL_REPROMPT", "openai/gpt-oss-120b")
MODEL_QA = os.getenv("MODEL_QA", MODEL_SCRIPT)


def strip_thinking(text: str) -> str:
    """Remove any <think>...</think> reasoning blocks emitted by reasoning models."""
    if not text:
        return ""
    cleaned = re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL | re.IGNORECASE)
    return cleaned.strip()


def extract_json_payload(raw_text: str) -> Any:
    """Extract and parse a JSON object or array from model output."""
    text = strip_thinking(raw_text)
    fenced = re.search(r"```(?:json)?\s*(.*?)```", text, flags=re.DOTALL | re.IGNORECASE)
    if fenced:
        text = fenced.group(1).strip()

    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass

    obj_start = text.find("{")
    obj_end = text.rfind("}")
    arr_start = text.find("[")
    arr_end = text.rfind("]")

    candidates = []
    if obj_start != -1 and obj_end > obj_start:
        candidates.append((obj_start, text[obj_start : obj_end + 1]))
    if arr_start != -1 and arr_end > arr_start:
        candidates.append((arr_start, text[arr_start : arr_end + 1]))

    candidates.sort(key=lambda item: item[0])
    for _, candidate in candidates:
        try:
            return json.loads(candidate)
        except json.JSONDecodeError:
            continue

    raise ValueError(f"Model did not return valid JSON. Snippet: {text[:300]}")


def call_llm_text(
    model: str,
    messages: list[dict[str, str]],
    *,
    temperature: float = 0.4,
    max_tokens: int = 4096,
) -> str:
    """Call Groq chat completions and return cleaned text output."""
    response = client.chat.completions.create(
        model=model,
        messages=messages,
        temperature=temperature,
        max_tokens=max_tokens,
    )
    return strip_thinking(response.choices[0].message.content or "")


def call_llm_json(
    model: str,
    messages: list[dict[str, str]],
    *,
    temperature: float = 0.3,
    max_tokens: int = 6000,
    fallback_model: str | None = None,
) -> Any:
    """Call Groq requesting structured JSON, with automatic fallback if needed."""
    models_to_try = [model]
    if fallback_model and fallback_model != model:
        models_to_try.append(fallback_model)
    if MODEL_SCRIPT not in models_to_try:
        models_to_try.append(MODEL_SCRIPT)

    last_error: Exception | None = None
    for candidate_model in models_to_try:
        for use_json_mode in (True, False):
            try:
                kwargs: dict[str, Any] = {
                    "model": candidate_model,
                    "messages": messages,
                    "temperature": temperature,
                    "max_tokens": max_tokens,
                }
                if use_json_mode:
                    kwargs["response_format"] = {"type": "json_object"}
                response = client.chat.completions.create(**kwargs)
                content = response.choices[0].message.content or ""
                return extract_json_payload(content)
            except Exception as exc:
                last_error = exc
                continue

    raise RuntimeError(f"Failed to obtain valid JSON from Groq: {last_error}")
