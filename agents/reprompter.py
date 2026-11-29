"""Refines an existing curriculum plan based on teacher feedback."""

import json
from config import MODEL_REPROMPT, call_llm_json


def refine_topic_data(current_data: dict, feedback: str) -> dict:
    """Update the curriculum plan JSON according to user feedback."""
    prompt = f"""
You are an AI curriculum assistant. Update the curriculum plan below based on the teacher's feedback.

Current Plan:
{json.dumps(current_data, indent=2)}

Teacher Feedback: "{feedback}"

Return ONLY a valid JSON object matching the exact schema:
{{
  "topic": "...",
  "duration": "...",
  "audience_level": "...",
  "teaching_style": "...",
  "slide_count": 9,
  "key_goals": ["...", "...", "...", "..."]
}}

Keep `slide_count` between 7 and 12.
"""
    data = call_llm_json(
        MODEL_REPROMPT,
        [{"role": "user", "content": prompt}],
        temperature=0.25,
        max_tokens=1500,
    )
    slide_count = int(data.get("slide_count", current_data.get("slide_count", 9)) or 9)
    data["slide_count"] = max(7, min(12, slide_count))
    data.setdefault("teaching_style", current_data.get("teaching_style", "Engaging Interactive Mentor"))
    data.setdefault("key_goals", current_data.get("key_goals", []))
    return data
