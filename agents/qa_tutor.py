"""Handles live student interruptions & contextual Q&A during a lecture."""

import json
import re
from config import MODEL_QA, call_llm_json


def _clean_for_speech(text: str) -> str:
    """Strip markdown/LaTeX artifacts so TTS reads naturally."""
    t = re.sub(r"[`*_#]+", "", text or "")
    t = t.replace("\\(", "").replace("\\)", "").replace("\\[", "").replace("\\]", "")
    t = re.sub(r"\s+", " ", t).strip()
    return t


def answer_student_question(
    question: str,
    topic_data: dict,
    current_slide: dict | None = None,
    current_segment: dict | None = None,
    slides_outline: list[dict] | None = None,
    chat_history: list[dict] | None = None,
) -> dict:
    """Answer an interrupting student question with full lecture context."""
    outline_text = "\n".join(
        f"- Slide {i + 1}: {s.get('title', '')}"
        for i, s in enumerate(slides_outline or [])
    )
    history_lines = []
    for item in (chat_history or [])[-6:]:
        role = "Student" if item.get("role") == "user" else "Teacher"
        history_lines.append(f"{role}: {item.get('text', '')}")
    history_text = "\n".join(history_lines) or "None yet."

    prompt = f"""
You are an attentive, warm, knowledgeable AI classroom teacher.
A student just interrupted your live lecture to ask a question in the chatbox!

Lesson Topic: {topic_data.get('topic', 'Lesson')}
Audience Level: {topic_data.get('audience_level', 'General')}
Teaching Style: {topic_data.get('teaching_style', 'Engaging Interactive Mentor')}

Full Slide Outline:
{outline_text}

Current Slide On Screen:
{json.dumps(current_slide or {}, ensure_ascii=False, indent=2)}

What You Were Just Explaining:
{json.dumps(current_segment or {}, ensure_ascii=False, indent=2)}

Recent Q&A History:
{history_text}

Student's Interrupting Question:
"{question}"

Respond directly to the student's doubt! Return ONLY a valid JSON object:
{{
  "answer_spoken": "Natural, conversational spoken reply (80-150 words) that immediately explains the answer clearly from the very first sentence (do NOT open with generic filler like 'Great question!'), connects it to the current slide, gives a concrete mini-example or analogy, and ends with a brief check-in.",
  "answer_markdown": "Clean markdown reply for the chat box explaining the doubt clearly (use plain readable Unicode math like γ, Σ, ≤, → instead of raw LaTeX \\(...\\) delimiters, and include short bullets or inline code when helpful).",
  "cue": "answering",
  "follow_up_suggestions": [
    "Short follow-up question 1",
    "Short follow-up question 2"
  ]
}}

Allowed `cue` values: "answering", "explaining", "excited", "thinking", "celebrating".
Make sure `answer_spoken` directly explains the concept in plain spoken language without raw markdown symbols like ** or ```.
"""
    result = call_llm_json(
        MODEL_QA,
        [{"role": "user", "content": prompt}],
        temperature=0.35,
        max_tokens=1200,
    )
    cue = result.get("cue", "answering")
    if cue not in {"answering", "explaining", "excited", "thinking", "celebrating"}:
        cue = "answering"
    spoken_raw = result.get("answer_spoken") or result.get("answer_markdown") or "Let's break that down clearly."
    return {
        "answer_spoken": _clean_for_speech(spoken_raw),
        "answer_markdown": result.get("answer_markdown") or result.get("answer_spoken") or "",
        "cue": cue,
        "follow_up_suggestions": (result.get("follow_up_suggestions") or [])[:3],
    }
