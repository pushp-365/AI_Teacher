"""Generates interactive 5-question multiple-choice assessments + Quiz.txt."""

from pathlib import Path
from config import MODEL_QUIZ, MODEL_SCRIPT, call_llm_json


def _format_quiz_text(topic_data: dict, questions: list[dict]) -> str:
    labels = ["A", "B", "C", "D"]
    lines = [
        f"Quiz: {topic_data.get('topic', 'Lesson')} ({topic_data.get('audience_level', 'General')})",
        "=" * 64,
        "",
    ]
    for idx, q in enumerate(questions, start=1):
        lines.append(f"{idx}. {q['question']}")
        for opt_idx, opt in enumerate(q["options"][:4]):
            lines.append(f"   {labels[opt_idx]}) {opt}")
        correct_idx = q.get("correct_index", 0)
        correct_label = labels[correct_idx] if 0 <= correct_idx < len(labels) else "A"
        correct_text = q["options"][correct_idx] if 0 <= correct_idx < len(q["options"]) else ""
        lines.append(f"   Correct Answer: {correct_label}) {correct_text}")
        lines.append(f"   Explanation: {q.get('explanation', '')}")
        lines.append("")
    return "\n".join(lines).strip() + "\n"


def generate_quiz(
    topic_data: dict,
    output_filepath: str = "Quiz.txt",
    slides_content: list[dict] | None = None,
) -> dict:
    """Generate a 5-question interactive quiz and save Quiz.txt."""
    slides_hint = "\n".join(
        f"- Slide {i + 1}: {s.get('title', '')}"
        for i, s in enumerate(slides_content or [])
    )
    prompt = f"""
Create a thoughtful 5-question multiple-choice quiz testing real understanding (not trivial recall) for:
Topic: {topic_data.get('topic', 'Lesson')}
Audience: {topic_data.get('audience_level', 'General')}
Goals: {', '.join(topic_data.get('key_goals', []))}

Slides Covered:
{slides_hint or 'General topic coverage'}

Return ONLY a valid JSON object:
{{
  "questions": [
    {{
      "id": 1,
      "question": "Clear scenario or conceptual question?",
      "options": ["Option A text", "Option B text", "Option C text", "Option D text"],
      "correct_index": 0,
      "explanation": "Clear 1-2 sentence explanation of why this answer is right and others are wrong."
    }}
  ]
}}

Rules:
- Generate exactly 5 questions.
- Each question must have exactly 4 plausible options (do NOT prefix options with "A) " inside the string).
- `correct_index` must be an integer 0, 1, 2, or 3.
"""
    raw = call_llm_json(
        MODEL_QUIZ,
        [{"role": "user", "content": prompt}],
        temperature=0.3,
        max_tokens=2500,
        fallback_model=MODEL_SCRIPT,
    )

    questions = []
    for idx, q in enumerate(raw.get("questions", [])[:5]):
        opts = [str(o).strip() for o in q.get("options", [])[:4]]
        if len(opts) < 2:
            continue
        while len(opts) < 4:
            opts.append("None of the above")
        c_idx = int(q.get("correct_index", 0) or 0)
        if not 0 <= c_idx < 4:
            c_idx = 0
        questions.append({
            "id": idx + 1,
            "question": str(q.get("question", "")).strip(),
            "options": opts,
            "correct_index": c_idx,
            "explanation": str(q.get("explanation", "")).strip(),
        })

    quiz_text = _format_quiz_text(topic_data, questions)
    Path(output_filepath).parent.mkdir(parents=True, exist_ok=True)
    with open(output_filepath, "w", encoding="utf-8") as f:
        f.write(quiz_text)

    print(f"[+] Interactive Quiz generated ({len(questions)} questions): {output_filepath}")
    return {"questions": questions, "text": quiz_text}
