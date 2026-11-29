"""Parses a raw teacher prompt into a structured curriculum plan."""

from config import MODEL_PARSER, MODEL_SCRIPT, call_llm_json


def parse_teacher_input(raw_prompt: str) -> dict:
    """Parse raw teacher input into a normalized curriculum plan JSON."""
    prompt = f"""
You are an expert curriculum architect for an interactive AI classroom.
Parse the teacher's request below into a rich, structured curriculum plan.

Return ONLY a valid JSON object matching this exact schema:
{{
  "topic": "Clear, compelling lesson title",
  "duration": "Estimated lesson duration (e.g., 20 minutes)",
  "audience_level": "Target audience level (e.g., Beginner, Intermediate, University, High School)",
  "teaching_style": "Engaging classroom mentor style (e.g., Practical & Conversational, Bollywood Cinematic Analogy, Academic Deep-Dive)",
  "slide_count": 9,
  "key_goals": [
    "Actionable learning goal 1",
    "Actionable learning goal 2",
    "Actionable learning goal 3",
    "Actionable learning goal 4",
    "Actionable learning goal 5"
  ]
}}

Rules:
- Infer reasonable defaults if duration, audience, or style are omitted.
- Set `slide_count` between 8 and 11 depending on topic depth (default 9).
- Include 4 to 5 concrete, measurable `key_goals`.
- If the prompt asks for Bollywood flair or cinematic style, set `teaching_style` accordingly; otherwise use "Engaging Interactive Mentor".

Teacher Prompt: "{raw_prompt}"
"""
    data = call_llm_json(
        MODEL_PARSER,
        [{"role": "user", "content": prompt}],
        temperature=0.25,
        max_tokens=1500,
        fallback_model=MODEL_SCRIPT,
    )
    slide_count = int(data.get("slide_count", 9) or 9)
    data["slide_count"] = max(7, min(12, slide_count))
    data.setdefault("teaching_style", "Engaging Interactive Mentor")
    data.setdefault("key_goals", [])
    return data
