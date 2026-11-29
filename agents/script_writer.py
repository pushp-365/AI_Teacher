"""Generates rich, slide-synchronized teaching scripts for both Speaker_Script.txt and the Web Avatar."""

import json
from pathlib import Path
from config import MODEL_SCRIPT, call_llm_json


ALLOWED_CUES = {
    "welcoming",
    "explaining",
    "pointing",
    "excited",
    "thinking",
    "dramatic",
    "celebrating",
}


def _format_slides_for_prompt(slides_content: list[dict]) -> str:
    """Serialize detailed slide contents so the script writer teaches every detail deeply."""
    parts = []
    for idx, slide in enumerate(slides_content):
        compact = {
            "slide_index": idx,
            "layout": slide.get("layout", "concept"),
            "title": slide.get("title", f"Slide {idx + 1}"),
            "subtitle": slide.get("subtitle", ""),
            "bullets": slide.get("bullets", []),
        }
        for extra_key in (
            "key_highlight", "summary", "cards", "steps", "scenario",
            "code_or_example", "walkthrough", "headers", "rows",
            "mistakes", "takeaways", "questions", "callout", "takeaway",
        ):
            if slide.get(extra_key):
                compact[extra_key] = slide[extra_key]
        parts.append(json.dumps(compact, ensure_ascii=False))
    return "\n".join(parts)


def _format_readable_script(topic_data: dict, slide_scripts: list[dict]) -> str:
    """Create a rich, readable Speaker_Script.txt document."""
    lines = [
        f"# Lecture Script: {topic_data.get('topic', 'Lesson')}",
        f"Audience: {topic_data.get('audience_level', 'General')} | Duration: {topic_data.get('duration', '20 minutes')} | Style: {topic_data.get('teaching_style', 'Engaging Interactive Mentor')}",
        "=" * 72,
        "",
    ]
    for s in slide_scripts:
        idx = s["slide_index"] + 1
        lines.append(f"## Slide {idx}: {s['title']}")
        lines.append("")
        for seg in s.get("segments", []):
            cue = seg.get("cue", "explaining").upper()
            caption = seg.get("board_caption", "")
            lines.append(f"[{cue}] {caption}".strip())
            lines.append(seg.get("spoken_text", ""))
            lines.append("")
        lines.append("-" * 72)
        lines.append("")
    return "\n".join(lines).strip() + "\n"


def generate_script(
    topic_data: dict,
    slides_content: list[dict],
    output_filepath: str = "Speaker_Script.txt",
) -> dict:
    """Generate a deep, slide-synchronized lecture script and save Speaker_Script.txt."""
    slides_context = _format_slides_for_prompt(slides_content)
    style = topic_data.get("teaching_style", "Engaging Interactive Mentor")
    style_note = (
        "Include light, clever Bollywood metaphors or iconic dialogue nods as fun seasoning while keeping technical rigor sharp."
        if "bollywood" in style.lower()
        else "Use a warm, energetic, crystal-clear mentor tone with vivid real-world analogies, curiosity hooks, and conversational pacing."
    )

    prompt = f"""
You are a world-class, charismatic classroom teacher delivering a live interactive lecture.
Write a DEEP, engaging, slide-by-slide spoken lecture script covering EVERY slide below.

Lesson Metadata:
- Topic: {topic_data.get('topic', 'Lesson')}
- Target Audience: {topic_data.get('audience_level', 'General')}
- Duration: {topic_data.get('duration', '20 minutes')}
- Teaching Style: {style}

Slides (0-indexed):
{slides_context}

Return ONLY a valid JSON object with this exact structure:
{{
  "slides": [
    {{
      "slide_index": 0,
      "title": "Exact slide title",
      "segments": [
        {{
          "cue": "welcoming",
          "highlight_index": 0,
          "board_caption": "Short 5-10 word visual takeaway caption",
          "spoken_text": "Natural spoken paragraph (70-120 words) that genuinely teaches, explains WHY, uses an analogy or concrete example, and transitions smoothly."
        }},
        {{
          "cue": "explaining",
          "highlight_index": 1,
          "board_caption": "...",
          "spoken_text": "..."
        }}
      ]
    }}
  ]
}}

CRITICAL REQUIREMENTS:
1. Produce an entry in `"slides"` for EVERY slide from index 0 to {len(slides_content) - 1}.
2. Each slide MUST have **3 to 4 spoken segments** (except cover slide: 2 rich segments).
3. Do NOT just read the slide bullets verbatim! Explain the intuition, mechanics, real-world why, and worked details clearly so a learner actually masters the topic.
4. Set `highlight_index` (0, 1, 2, ... or null) to indicate which bullet/card/step/row/mistake on that slide you are currently explaining in that segment.
5. Allowed `cue` values: "welcoming", "explaining", "pointing", "excited", "thinking", "dramatic", "celebrating".
6. Write `spoken_text` in clean spoken English without markdown syntax (`**`, `##`, ```) so browser Text-to-Speech reads it naturally.
7. {style_note}
"""
    raw = call_llm_json(
        MODEL_SCRIPT,
        [{"role": "user", "content": prompt}],
        temperature=0.45,
        max_tokens=7500,
    )

    raw_slides = raw.get("slides", []) if isinstance(raw, dict) else []
    by_index = {}
    for entry in raw_slides:
        if isinstance(entry, dict) and "slide_index" in entry:
            try:
                by_index[int(entry["slide_index"])] = entry
            except (TypeError, ValueError):
                continue

    normalized_slides: list[dict] = []
    flat_segments: list[dict] = []
    total_words = 0

    for idx, slide in enumerate(slides_content):
        entry = by_index.get(idx) or (raw_slides[idx] if idx < len(raw_slides) and isinstance(raw_slides[idx], dict) else {})
        raw_segs = entry.get("segments") or []
        segments: list[dict] = []

        if not raw_segs:
            fallback_text = (
                f"Let's look closely at {slide.get('title', f'Slide {idx + 1}')}. "
                + " ".join(slide.get("bullets", [])[:3])
            ).strip()
            raw_segs = [{"cue": "explaining", "highlight_index": 0, "board_caption": slide.get("title", ""), "spoken_text": fallback_text}]

        for seg_idx, seg in enumerate(raw_segs):
            if not isinstance(seg, dict):
                continue
            spoken = str(seg.get("spoken_text", "")).strip()
            if not spoken:
                continue
            cue = str(seg.get("cue", "explaining")).lower()
            if cue not in ALLOWED_CUES:
                cue = "explaining"
            hi = seg.get("highlight_index")
            if hi is not None:
                try:
                    hi = int(hi)
                except (TypeError, ValueError):
                    hi = None
            seg_obj = {
                "id": f"s{idx + 1}_seg{seg_idx + 1}",
                "slide_index": idx,
                "segment_index": seg_idx,
                "cue": cue,
                "highlight_index": hi,
                "board_caption": str(seg.get("board_caption") or slide.get("title", "")).strip(),
                "spoken_text": spoken,
            }
            segments.append(seg_obj)
            flat_segments.append(seg_obj)
            total_words += len(spoken.split())

        normalized_slides.append({
            "slide_index": idx,
            "title": slide.get("title", f"Slide {idx + 1}"),
            "segments": segments,
        })

    script_text = _format_readable_script(topic_data, normalized_slides)
    Path(output_filepath).parent.mkdir(parents=True, exist_ok=True)
    with open(output_filepath, "w", encoding="utf-8") as f:
        f.write(script_text)

    estimated_minutes = max(1, round(total_words / 145))
    print(f"[+] Synchronized Speaker Script generated ({len(flat_segments)} segments, ~{total_words} words): {output_filepath}")

    return {
        "slides": normalized_slides,
        "segments": flat_segments,
        "total_words": total_words,
        "estimated_minutes": estimated_minutes,
        "text": script_text,
    }
