"""Generate rich, structured, editable 16:9 PowerPoint decks and web-ready slide specs."""

from pathlib import Path
import subprocess
import sys

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Inches, Pt

from config import MODEL_PPT, MODEL_SCRIPT, call_llm_json


# Palette: modern dark-navy + teal + warm amber
NAVY = RGBColor(15, 23, 42)         # #0F172A
NAVY_SOFT = RGBColor(30, 41, 59)    # #1E293B
SLATE = RGBColor(51, 65, 85)        # #334155
MUTED = RGBColor(100, 116, 139)     # #64748B
BG_LIGHT = RGBColor(248, 250, 252)  # #F8FAFC
WHITE = RGBColor(255, 255, 255)
BORDER = RGBColor(203, 213, 225)    # #CBD5E1
TEAL = RGBColor(14, 165, 233)       # #0EA5E9
TEAL_DARK = RGBColor(3, 105, 161)   # #0369A1
TEAL_BG = RGBColor(224, 242, 254)   # #E0F2FE
AMBER = RGBColor(245, 158, 11)      # #F59E0B
AMBER_BG = RGBColor(254, 243, 199)  # #FEF3C7
ROSE = RGBColor(225, 29, 72)        # #E11D48
ROSE_BG = RGBColor(255, 228, 230)   # #FFE4E6
EMERALD = RGBColor(16, 185, 129)    # #10B981
EMERALD_BG = RGBColor(209, 250, 229)# #D1FAE5


PPT_SPEC_PROMPT = """
You are a master instructional designer and university lecturer.
Design a comprehensive, deeply educational, classroom-ready slide deck for the curriculum below.

Curriculum:
- Topic: {topic}
- Audience: {audience}
- Duration: {duration}
- Teaching Style: {teaching_style}
- Target Slide Count: {slide_count} slides
- Learning Goals: {goals}

Return ONLY a valid JSON object with this structure:
{{
  "deck_title": "Main presentation title",
  "slides": [
    {{
      "layout": "cover",
      "title": "Main Topic Title",
      "subtitle": "Compelling subtitle explaining the practical value",
      "tagline": "Audience level • Duration",
      "key_highlight": "One crisp memorable hook or framing question for the class",
      "speaker_notes": "Brief instructor framing note"
    }},
    {{
      "layout": "objectives",
      "title": "What You Will Master Today",
      "subtitle": "Clear learning roadmap for this session",
      "bullets": [
        "Detailed objective 1 (12-20 words)",
        "Detailed objective 2 (12-20 words)",
        "Detailed objective 3 (12-20 words)",
        "Detailed objective 4 (12-20 words)"
      ],
      "callout": "Why this matters in real-world practice (1-2 sentences)",
      "speaker_notes": "..."
    }},
    {{
      "layout": "concept",
      "title": "Core Foundations & Mental Model",
      "subtitle": "Breaking down the building blocks",
      "summary": "Clear 1-2 sentence conceptual anchor",
      "cards": [
        {{"tag": "PILLAR 1", "heading": "Concept Name", "body": "25-40 word crisp explanation with concrete detail."}},
        {{"tag": "PILLAR 2", "heading": "Concept Name", "body": "25-40 word crisp explanation with concrete detail."}},
        {{"tag": "PILLAR 3", "heading": "Concept Name", "body": "25-40 word crisp explanation with concrete detail."}}
      ],
      "callout": "Memorable analogy or rule of thumb",
      "speaker_notes": "..."
    }},
    {{
      "layout": "flow",
      "title": "How It Works Step-by-Step",
      "subtitle": "End-to-end execution pipeline",
      "steps": [
        {{"title": "1. Step Name", "description": "Core action in 1 sentence", "detail": "Concrete detail or example"}},
        {{"title": "2. Step Name", "description": "Core action in 1 sentence", "detail": "Concrete detail or example"}},
        {{"title": "3. Step Name", "description": "Core action in 1 sentence", "detail": "Concrete detail or example"}},
        {{"title": "4. Step Name", "description": "Core action in 1 sentence", "detail": "Concrete detail or example"}}
      ],
      "callout": "Key transition or bottleneck to watch",
      "speaker_notes": "..."
    }},
    {{
      "layout": "worked_example",
      "title": "Worked Example in Action",
      "subtitle": "Walking through a real scenario line by line",
      "scenario": "Concrete real-world problem statement (1-2 sentences)",
      "code_or_example": "Multi-line realistic example, code snippet, prompt, or worked calculation (5-10 lines)",
      "walkthrough": [
        "Step 1 explanation of why this works",
        "Step 2 explanation of the critical mechanism",
        "Step 3 explanation of the resulting output"
      ],
      "speaker_notes": "..."
    }},
    {{
      "layout": "comparison",
      "title": "Side-by-Side Comparison & Trade-Offs",
      "subtitle": "Choosing the right approach for the job",
      "headers": ["Dimension", "Approach A", "Approach B"],
      "rows": [
        ["Criterion 1", "Detailed behavior A", "Detailed behavior B"],
        ["Criterion 2", "Detailed behavior A", "Detailed behavior B"],
        ["Criterion 3", "Detailed behavior A", "Detailed behavior B"],
        ["Best For", "Use case A", "Use case B"]
      ],
      "takeaway": "Clear decision heuristic in 1 sentence",
      "speaker_notes": "..."
    }},
    {{
      "layout": "pitfalls",
      "title": "Common Pitfalls & How to Fix Them",
      "subtitle": "Avoiding traps beginners and practitioners hit",
      "mistakes": [
        {{"mistake": "Pitfall 1", "why_it_fails": "Why this causes errors", "fix": "Actionable fix"}},
        {{"mistake": "Pitfall 2", "why_it_fails": "Why this causes errors", "fix": "Actionable fix"}},
        {{"mistake": "Pitfall 3", "why_it_fails": "Why this causes errors", "fix": "Actionable fix"}}
      ],
      "speaker_notes": "..."
    }},
    {{
      "layout": "recap",
      "title": "Key Takeaways & Next Steps",
      "subtitle": "Consolidating what we learned",
      "takeaways": [
        "Sharp takeaway 1",
        "Sharp takeaway 2",
        "Sharp takeaway 3",
        "Sharp takeaway 4"
      ],
      "next_steps": "Practical mini-assignment or next topic to explore",
      "speaker_notes": "..."
    }},
    {{
      "layout": "knowledge_check",
      "title": "Quick Classroom Check-In",
      "subtitle": "Test your intuition before the final quiz",
      "questions": [
        {{"question": "Thought-provoking check question 1?", "answer_hint": "Concise answer & reasoning"}},
        {{"question": "Applied scenario question 2?", "answer_hint": "Concise answer & reasoning"}}
      ],
      "speaker_notes": "..."
    }}
  ]
}}

CRITICAL QUALITY RULES:
1. Generate exactly {slide_count} slides. Start with "cover" and "objectives", end with "recap" and "knowledge_check", and use rich varied middle layouts ("concept", "flow", "worked_example", "comparison", "pitfalls", "case_study").
2. Make the content genuinely substantive, technically accurate, and richly detailed—NOT generic one-liners. Every card, table row, step, and worked example must teach real substance tailored to "{topic}" and "{audience}".
3. Include at least one concrete "worked_example" (or two if helpful) with realistic multi-line `code_or_example`.
4. Keep text crisp enough to remain readable on a slide (cards ~25-45 words, bullets ~12-22 words, table cells ~5-14 words).
5. Return ONLY valid JSON.
"""


def _extract_bullets(slide: dict) -> list[str]:
    """Normalize any slide layout into a concise list of bullet strings for downstream consumers."""
    layout = slide.get("layout", "concept")
    if slide.get("bullets"):
        return [str(b) for b in slide["bullets"]]
    if layout == "cover":
        items = [slide.get("subtitle", ""), slide.get("key_highlight", "")]
        return [i for i in items if i]
    if layout == "concept":
        return [f"{c.get('heading', '')}: {c.get('body', '')}".strip(": ") for c in slide.get("cards", [])]
    if layout == "flow":
        return [f"{s.get('title', '')}: {s.get('description', '')}".strip(": ") for s in slide.get("steps", [])]
    if layout == "comparison":
        return [" | ".join(str(cell) for cell in row) for row in slide.get("rows", [])]
    if layout == "worked_example":
        items = [slide.get("scenario", "")] + list(slide.get("walkthrough", []))
        return [i for i in items if i]
    if layout == "pitfalls":
        return [f"{m.get('mistake', '')} -> Fix: {m.get('fix', '')}" for m in slide.get("mistakes", [])]
    if layout == "case_study":
        return [str(b) for b in slide.get("bullets", [])]
    if layout == "recap":
        return [str(t) for t in slide.get("takeaways", [])]
    if layout == "knowledge_check":
        return [str(q.get("question", "")) for q in slide.get("questions", [])]
    return []


def _set_slide_bg(slide, color: RGBColor) -> None:
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = color


def _add_rect(slide, left, top, width, height, fill_color: RGBColor, border_color: RGBColor | None = None, rounded: bool = True):
    shape_type = MSO_SHAPE.ROUNDED_RECTANGLE if rounded else MSO_SHAPE.RECTANGLE
    shape = slide.shapes.add_shape(shape_type, Inches(left), Inches(top), Inches(width), Inches(height))
    if rounded and len(shape.adjustments) > 0:
        shape.adjustments[0] = 0.06
    shape.fill.solid()
    shape.fill.fore_color.rgb = fill_color
    if border_color:
        shape.line.color.rgb = border_color
        shape.line.width = Pt(1)
    else:
        shape.line.fill.background()
    return shape


def _add_textbox(
    slide,
    left: float,
    top: float,
    width: float,
    height: float,
    text: str,
    *,
    font_size: int = 14,
    bold: bool = False,
    color: RGBColor = NAVY,
    font_name: str = "Calibri",
    align=PP_ALIGN.LEFT,
    valign=MSO_ANCHOR.TOP,
):
    box = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(height))
    tf = box.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = valign
    tf.margin_left = Inches(0.06)
    tf.margin_right = Inches(0.06)
    tf.margin_top = Inches(0.04)
    tf.margin_bottom = Inches(0.04)
    p = tf.paragraphs[0]
    p.alignment = align
    run = p.add_run()
    run.text = str(text or "")
    run.font.name = font_name
    run.font.size = Pt(font_size)
    run.font.bold = bold
    run.font.color.rgb = color
    return box


def _add_header(slide, title: str, subtitle: str, index: int, total: int, topic_name: str) -> None:
    _set_slide_bg(slide, BG_LIGHT)
    # Top accent bar
    _add_rect(slide, 0, 0, 13.333, 0.1, TEAL, rounded=False)
    # Topic pill & slide counter
    _add_textbox(slide, 0.65, 0.24, 9.0, 0.3, topic_name.upper(), font_size=10, bold=True, color=TEAL_DARK)
    _add_textbox(slide, 11.4, 0.24, 1.3, 0.3, f"SLIDE {index + 1} / {total}", font_size=10, bold=True, color=MUTED, align=PP_ALIGN.RIGHT)
    # Title & subtitle
    _add_textbox(slide, 0.65, 0.52, 12.0, 0.52, title, font_size=26, bold=True, color=NAVY)
    if subtitle:
        _add_textbox(slide, 0.65, 1.04, 12.0, 0.36, subtitle, font_size=14, color=MUTED)
    # Subtle divider
    _add_rect(slide, 0.65, 1.44, 12.03, 0.02, BORDER, rounded=False)


def _add_footer(slide, text: str = "AI Teacher Interactive Lesson") -> None:
    _add_textbox(slide, 0.65, 7.1, 12.0, 0.28, text, font_size=9, color=MUTED)


def _render_cover(slide, data: dict, topic_data: dict) -> None:
    _set_slide_bg(slide, NAVY)
    _add_rect(slide, 0, 0, 0.22, 7.5, TEAL, rounded=False)
    _add_rect(slide, 0.9, 1.0, 2.8, 0.42, NAVY_SOFT, border_color=TEAL)
    _add_textbox(
        slide, 0.95, 1.03, 2.7, 0.36,
        data.get("tagline") or f"{topic_data.get('audience_level', 'Interactive')} • {topic_data.get('duration', 'Lesson')}",
        font_size=11, bold=True, color=TEAL, valign=MSO_ANCHOR.MIDDLE,
    )
    _add_textbox(slide, 0.9, 1.75, 11.3, 1.5, data.get("title", topic_data.get("topic", "Lesson")), font_size=40, bold=True, color=WHITE)
    _add_textbox(slide, 0.9, 3.35, 11.0, 0.9, data.get("subtitle", ""), font_size=19, color=RGBColor(203, 213, 225))
    highlight = data.get("key_highlight", "")
    if highlight:
        _add_rect(slide, 0.9, 4.75, 11.3, 1.25, NAVY_SOFT, border_color=AMBER)
        _add_textbox(slide, 1.15, 4.88, 10.8, 0.3, "TODAY'S BIG QUESTION", font_size=10, bold=True, color=AMBER)
        _add_textbox(slide, 1.15, 5.2, 10.8, 0.7, highlight, font_size=16, color=WHITE)
    _add_textbox(slide, 0.9, 6.85, 11.3, 0.35, f"Style: {topic_data.get('teaching_style', 'Interactive Mentor')}", font_size=11, color=MUTED)


def _render_objectives(slide, data: dict) -> None:
    bullets = data.get("bullets", [])[:5]
    y = 1.68
    row_h = 0.86 if len(bullets) <= 4 else 0.74
    for idx, bullet in enumerate(bullets):
        _add_rect(slide, 0.65, y, 12.0, row_h - 0.1, WHITE, border_color=BORDER)
        badge = _add_rect(slide, 0.82, y + 0.14, 0.48, 0.48, TEAL_BG, border_color=TEAL)
        badge.text_frame.paragraphs[0].alignment = PP_ALIGN.CENTER
        _add_textbox(slide, 0.82, y + 0.14, 0.48, 0.48, str(idx + 1), font_size=14, bold=True, color=TEAL_DARK, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)
        _add_textbox(slide, 1.45, y + 0.08, 11.0, row_h - 0.22, bullet, font_size=15, color=NAVY, valign=MSO_ANCHOR.MIDDLE)
        y += row_h
    callout = data.get("callout", "")
    if callout:
        _add_rect(slide, 0.65, 5.95, 12.0, 0.95, AMBER_BG, border_color=AMBER)
        _add_textbox(slide, 0.85, 6.03, 11.6, 0.25, "WHY THIS MATTERS", font_size=10, bold=True, color=RGBColor(180, 83, 9))
        _add_textbox(slide, 0.85, 6.28, 11.6, 0.55, callout, font_size=14, color=NAVY)


def _render_concept(slide, data: dict) -> None:
    summary = data.get("summary", "")
    top_y = 1.62
    if summary:
        _add_textbox(slide, 0.65, 1.56, 12.0, 0.5, summary, font_size=15, bold=True, color=SLATE)
        top_y = 2.15
    cards = data.get("cards", [])[:3]
    n = max(1, len(cards))
    gap = 0.3
    card_w = (12.03 - gap * (n - 1)) / n
    card_h = 3.6 if data.get("callout") else 4.6
    for idx, card in enumerate(cards):
        x = 0.65 + idx * (card_w + gap)
        _add_rect(slide, x, top_y, card_w, card_h, WHITE, border_color=BORDER)
        _add_rect(slide, x, top_y, card_w, 0.09, TEAL if idx % 2 == 0 else AMBER, rounded=False)
        tag = card.get("tag") or f"KEY IDEA {idx + 1}"
        _add_textbox(slide, x + 0.2, top_y + 0.2, card_w - 0.4, 0.28, tag.upper(), font_size=10, bold=True, color=TEAL_DARK)
        _add_textbox(slide, x + 0.2, top_y + 0.5, card_w - 0.4, 0.55, card.get("heading", ""), font_size=17, bold=True, color=NAVY)
        _add_textbox(slide, x + 0.2, top_y + 1.12, card_w - 0.4, card_h - 1.25, card.get("body", ""), font_size=14, color=SLATE)
    if data.get("callout"):
        _add_rect(slide, 0.65, 5.95, 12.03, 0.95, TEAL_BG, border_color=TEAL)
        _add_textbox(slide, 0.85, 6.04, 11.6, 0.25, "MENTAL MODEL", font_size=10, bold=True, color=TEAL_DARK)
        _add_textbox(slide, 0.85, 6.3, 11.6, 0.52, data["callout"], font_size=14, color=NAVY)


def _render_flow(slide, data: dict) -> None:
    steps = data.get("steps", [])[:5]
    n = max(1, len(steps))
    gap = 0.24
    box_w = (12.03 - gap * (n - 1)) / n
    box_h = 3.95
    top_y = 1.78
    for idx, step in enumerate(steps):
        x = 0.65 + idx * (box_w + gap)
        _add_rect(slide, x, top_y, box_w, box_h, WHITE, border_color=TEAL if idx == 0 else BORDER)
        _add_rect(slide, x + 0.18, top_y + 0.2, 0.46, 0.46, TEAL)
        _add_textbox(slide, x + 0.18, top_y + 0.2, 0.46, 0.46, str(idx + 1), font_size=14, bold=True, color=WHITE, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)
        _add_textbox(slide, x + 0.18, top_y + 0.78, box_w - 0.36, 0.65, step.get("title", f"Step {idx + 1}"), font_size=15, bold=True, color=NAVY)
        _add_textbox(slide, x + 0.18, top_y + 1.48, box_w - 0.36, 1.15, step.get("description", ""), font_size=13, color=SLATE)
        if step.get("detail"):
            _add_rect(slide, x + 0.15, top_y + 2.7, box_w - 0.3, 1.05, BG_LIGHT, border_color=BORDER)
            _add_textbox(slide, x + 0.24, top_y + 2.78, box_w - 0.48, 0.9, step["detail"], font_size=12, color=TEAL_DARK)
    if data.get("callout"):
        _add_rect(slide, 0.65, 5.95, 12.03, 0.95, AMBER_BG, border_color=AMBER)
        _add_textbox(slide, 0.85, 6.05, 11.6, 0.75, f"Key Checkpoint: {data['callout']}", font_size=14, bold=True, color=NAVY, valign=MSO_ANCHOR.MIDDLE)


def _render_worked_example(slide, data: dict) -> None:
    if data.get("scenario"):
        _add_rect(slide, 0.65, 1.6, 12.03, 0.72, TEAL_BG, border_color=TEAL)
        _add_textbox(slide, 0.82, 1.66, 11.7, 0.6, f"Scenario: {data['scenario']}", font_size=14, bold=True, color=NAVY, valign=MSO_ANCHOR.MIDDLE)
    # Left dark code/example panel
    _add_rect(slide, 0.65, 2.5, 6.6, 4.35, NAVY, border_color=NAVY_SOFT)
    _add_textbox(slide, 0.85, 2.62, 6.2, 0.28, "EXAMPLE / ARTIFACT", font_size=10, bold=True, color=TEAL)
    _add_textbox(slide, 0.85, 2.95, 6.2, 3.75, data.get("code_or_example", ""), font_size=13, color=WHITE, font_name="Consolas")
    # Right walkthrough steps
    _add_rect(slide, 7.45, 2.5, 5.23, 4.35, WHITE, border_color=BORDER)
    _add_textbox(slide, 7.65, 2.62, 4.8, 0.32, "STEP-BY-STEP WALKTHROUGH", font_size=11, bold=True, color=TEAL_DARK)
    steps = data.get("walkthrough", [])[:4]
    y = 3.05
    step_h = 0.92
    for idx, step_text in enumerate(steps):
        _add_rect(slide, 7.65, y, 0.36, 0.36, AMBER)
        _add_textbox(slide, 7.65, y, 0.36, 0.36, str(idx + 1), font_size=12, bold=True, color=WHITE, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)
        _add_textbox(slide, 8.12, y - 0.04, 4.4, step_h - 0.06, step_text, font_size=13, color=NAVY)
        y += step_h


def _render_comparison(slide, data: dict) -> None:
    headers = data.get("headers", ["Dimension", "Option A", "Option B"])
    rows = data.get("rows", [])[:5]
    n_rows = 1 + len(rows)
    n_cols = max(2, len(headers))
    table_shape = slide.shapes.add_table(n_rows, n_cols, Inches(0.65), Inches(1.68), Inches(12.03), Inches(4.1))
    table = table_shape.table
    for c_idx, h in enumerate(headers[:n_cols]):
        cell = table.cell(0, c_idx)
        cell.fill.solid()
        cell.fill.fore_color.rgb = NAVY
        cell.vertical_anchor = MSO_ANCHOR.MIDDLE
        p = cell.text_frame.paragraphs[0]
        r = p.add_run()
        r.text = str(h)
        r.font.bold = True
        r.font.size = Pt(14)
        r.font.color.rgb = WHITE
    for r_idx, row in enumerate(rows, start=1):
        bg = WHITE if r_idx % 2 == 1 else RGBColor(241, 245, 249)
        for c_idx in range(n_cols):
            val = row[c_idx] if c_idx < len(row) else ""
            cell = table.cell(r_idx, c_idx)
            cell.fill.solid()
            cell.fill.fore_color.rgb = bg
            cell.vertical_anchor = MSO_ANCHOR.MIDDLE
            p = cell.text_frame.paragraphs[0]
            r = p.add_run()
            r.text = str(val)
            r.font.bold = (c_idx == 0)
            r.font.size = Pt(13)
            r.font.color.rgb = NAVY if c_idx == 0 else SLATE
    if data.get("takeaway"):
        _add_rect(slide, 0.65, 5.98, 12.03, 0.9, EMERALD_BG, border_color=EMERALD)
        _add_textbox(slide, 0.85, 6.08, 11.6, 0.7, f"Rule of Thumb: {data['takeaway']}", font_size=14, bold=True, color=NAVY, valign=MSO_ANCHOR.MIDDLE)


def _render_pitfalls(slide, data: dict) -> None:
    mistakes = data.get("mistakes", [])[:3]
    y = 1.68
    row_h = 1.65
    for idx, item in enumerate(mistakes):
        _add_rect(slide, 0.65, y, 12.03, row_h - 0.14, WHITE, border_color=BORDER)
        _add_rect(slide, 0.65, y, 0.14, row_h - 0.14, ROSE, rounded=False)
        _add_textbox(slide, 0.95, y + 0.1, 3.4, row_h - 0.34, f"Pitfall {idx + 1}: {item.get('mistake', '')}", font_size=14, bold=True, color=ROSE)
        _add_textbox(slide, 4.5, y + 0.1, 3.8, row_h - 0.34, f"Why it fails: {item.get('why_it_fails', '')}", font_size=13, color=SLATE)
        _add_rect(slide, 8.45, y + 0.14, 4.05, row_h - 0.42, EMERALD_BG, border_color=EMERALD)
        _add_textbox(slide, 8.6, y + 0.2, 3.75, row_h - 0.54, f"Fix: {item.get('fix', '')}", font_size=13, bold=True, color=NAVY)
        y += row_h


def _render_recap(slide, data: dict) -> None:
    takeaways = data.get("takeaways", [])[:5]
    y = 1.68
    row_h = 0.82
    for idx, item in enumerate(takeaways):
        _add_rect(slide, 0.65, y, 12.03, row_h - 0.1, WHITE, border_color=BORDER)
        _add_rect(slide, 0.85, y + 0.16, 0.4, 0.4, EMERALD)
        _add_textbox(slide, 0.85, y + 0.16, 0.4, 0.4, "✓", font_size=13, bold=True, color=WHITE, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)
        _add_textbox(slide, 1.4, y + 0.08, 11.1, row_h - 0.24, item, font_size=15, color=NAVY, valign=MSO_ANCHOR.MIDDLE)
        y += row_h
    if data.get("next_steps"):
        _add_rect(slide, 0.65, 5.95, 12.03, 0.95, TEAL_BG, border_color=TEAL)
        _add_textbox(slide, 0.85, 6.05, 11.6, 0.75, f"Next Challenge: {data['next_steps']}", font_size=14, bold=True, color=TEAL_DARK, valign=MSO_ANCHOR.MIDDLE)


def _render_knowledge_check(slide, data: dict) -> None:
    questions = data.get("questions", [])[:3]
    y = 1.72
    row_h = 1.6
    for idx, q in enumerate(questions):
        _add_rect(slide, 0.65, y, 12.03, row_h - 0.15, WHITE, border_color=TEAL)
        _add_textbox(slide, 0.88, y + 0.12, 11.5, 0.58, f"Q{idx + 1}. {q.get('question', '')}", font_size=15, bold=True, color=NAVY)
        _add_rect(slide, 0.88, y + 0.74, 11.5, 0.56, BG_LIGHT, border_color=BORDER)
        _add_textbox(slide, 1.04, y + 0.78, 11.2, 0.48, f"Key Insight: {q.get('answer_hint', '')}", font_size=13, color=TEAL_DARK, valign=MSO_ANCHOR.MIDDLE)
        y += row_h


def _render_case_study(slide, data: dict) -> None:
    if data.get("context"):
        _add_rect(slide, 0.65, 1.65, 12.03, 0.9, TEAL_BG, border_color=TEAL)
        _add_textbox(slide, 0.85, 1.72, 11.6, 0.76, f"Case Context: {data['context']}", font_size=14, bold=True, color=NAVY, valign=MSO_ANCHOR.MIDDLE)
    bullets = data.get("bullets", [])[:4]
    y = 2.75
    for idx, b in enumerate(bullets):
        _add_rect(slide, 0.65, y, 12.03, 0.76, WHITE, border_color=BORDER)
        _add_textbox(slide, 0.85, y + 0.08, 11.6, 0.6, f"{idx + 1}. {b}", font_size=14, color=SLATE, valign=MSO_ANCHOR.MIDDLE)
        y += 0.84
    if data.get("impact"):
        _add_rect(slide, 0.65, 6.12, 12.03, 0.78, EMERALD_BG, border_color=EMERALD)
        _add_textbox(slide, 0.85, 6.18, 11.6, 0.66, f"Measured Impact: {data['impact']}", font_size=14, bold=True, color=NAVY, valign=MSO_ANCHOR.MIDDLE)


def render_pptx_from_spec(slides: list[dict], topic_data: dict, output_path: str) -> str:
    """Deterministically render structured slide dicts into a polished 16:9 PPTX."""
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank_layout = prs.slide_layouts[6]
    total = len(slides)
    topic_name = topic_data.get("topic", "Lesson")

    for idx, slide_data in enumerate(slides):
        slide = prs.slides.add_slide(blank_layout)
        layout = slide_data.get("layout", "concept")

        if layout == "cover" or idx == 0:
            _render_cover(slide, slide_data, topic_data)
        else:
            _add_header(slide, slide_data.get("title", f"Slide {idx + 1}"), slide_data.get("subtitle", ""), idx, total, topic_name)
            if layout == "objectives":
                _render_objectives(slide, slide_data)
            elif layout == "flow":
                _render_flow(slide, slide_data)
            elif layout == "worked_example":
                _render_worked_example(slide, slide_data)
            elif layout == "comparison":
                _render_comparison(slide, slide_data)
            elif layout == "pitfalls":
                _render_pitfalls(slide, slide_data)
            elif layout == "case_study":
                _render_case_study(slide, slide_data)
            elif layout == "recap":
                _render_recap(slide, slide_data)
            elif layout == "knowledge_check":
                _render_knowledge_check(slide, slide_data)
            else:
                _render_concept(slide, slide_data)
            _add_footer(slide, f"{topic_name}  •  AI Teacher Interactive Classroom")

        notes_text = slide_data.get("speaker_notes", "")
        if notes_text:
            slide.notes_slide.notes_text_frame.text = notes_text

    prs.save(output_path)
    return output_path


def _convert_to_legacy_ppt(pptx_path: str) -> str | None:
    """Use installed PowerPoint COM to optionally export PowerPoint 97-2003 .ppt copy."""
    ppt_path = str(Path(pptx_path).with_suffix(".ppt"))
    source = pptx_path.replace("'", "''")
    target = ppt_path.replace("'", "''")
    command = (
        "$ErrorActionPreference = 'Stop'; "
        "$powerpoint = New-Object -ComObject PowerPoint.Application; "
        "$powerpoint.Visible = -1; "
        f"$presentation = $powerpoint.Presentations.Open('{source}', $false, $false, $false); "
        f"$presentation.SaveAs('{target}', 1); "
        "$presentation.Close(); $powerpoint.Quit()"
    )
    try:
        subprocess.run(
            ["powershell", "-NoProfile", "-Command", command],
            check=True, capture_output=True, text=True, timeout=90,
        )
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired) as error:
        details = getattr(error, "stderr", "") or str(error)
        print(f"[!] Could not convert the PPTX to legacy .ppt: {details}")
        return None
    return ppt_path if Path(ppt_path).is_file() else None


def generate_ppt(
    topic_data: dict,
    output_filepath: str = "Lecture_Package.pptx",
    *,
    create_legacy_ppt: bool = False,
) -> list[dict]:
    """Generate a rich structured slide specification via Groq and render it to PPTX."""
    output_path = str(Path(output_filepath).resolve())
    Path(output_path).parent.mkdir(parents=True, exist_ok=True)

    slide_count = int(topic_data.get("slide_count", 9) or 9)
    prompt = PPT_SPEC_PROMPT.format(
        topic=topic_data.get("topic", "Untitled Lesson"),
        audience=topic_data.get("audience_level", "General learners"),
        duration=topic_data.get("duration", "20 minutes"),
        teaching_style=topic_data.get("teaching_style", "Engaging Interactive Mentor"),
        slide_count=slide_count,
        goals="; ".join(topic_data.get("key_goals", [])),
    )

    spec = call_llm_json(
        MODEL_PPT,
        [{"role": "user", "content": prompt}],
        temperature=0.3,
        max_tokens=6000,
        fallback_model=MODEL_SCRIPT,
    )

    raw_slides = spec.get("slides") if isinstance(spec, dict) else spec
    if not isinstance(raw_slides, list) or len(raw_slides) == 0:
        raise RuntimeError("Slide generator returned an empty slide list.")

    slides_data: list[dict] = []
    for idx, slide in enumerate(raw_slides):
        if not isinstance(slide, dict):
            continue
        item = dict(slide)
        item["slide_index"] = idx
        item.setdefault("layout", "cover" if idx == 0 else "concept")
        item.setdefault("title", f"Slide {idx + 1}")
        item["bullets"] = _extract_bullets(item)
        slides_data.append(item)

    render_pptx_from_spec(slides_data, topic_data, output_path)
    print(f"[+] Rich editable presentation saved ({len(slides_data)} slides): {output_path}")

    if create_legacy_ppt:
        legacy_path = _convert_to_legacy_ppt(output_path)
        if legacy_path:
            print(f"[+] Legacy PowerPoint copy saved: {legacy_path}")

    return slides_data
