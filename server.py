"""FastAPI web server for the interactive AI Teacher Web Classroom."""

import asyncio
import json
from pathlib import Path
import re
from typing import Any

from fastapi import BackgroundTasks, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from agents.orchestrator import Orchestrator
from agents.parser import parse_teacher_input
from agents.qa_tutor import answer_student_question
from agents.reprompter import refine_topic_data
from tools.tts_tool import VOICE_PRESETS, synthesize_with_timings, warm_texts


BASE_DIR = Path(__file__).resolve().parent
WEB_DIR = BASE_DIR / "web"
ALLOWED_DOWNLOADS = {"Lecture_Package.pptx", "Speaker_Script.txt", "Quiz.txt"}

app = FastAPI(title="AI Teacher Studio", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

orchestrator = Orchestrator()


class PlanRequest(BaseModel):
    prompt: str = Field(..., min_length=2)


class RefinePlanRequest(BaseModel):
    topic_data: dict[str, Any]
    feedback: str = Field(..., min_length=1)


class GenerateRequest(BaseModel):
    topic_data: dict[str, Any] | None = None
    prompt: str | None = None
    project_name: str | None = None


class AskRequest(BaseModel):
    question: str = Field(..., min_length=1)
    topic_data: dict[str, Any] = Field(default_factory=dict)
    current_slide: dict[str, Any] | None = None
    current_segment: dict[str, Any] | None = None
    slides_outline: list[dict[str, Any]] = Field(default_factory=list)
    chat_history: list[dict[str, str]] = Field(default_factory=list)
    voice: str | None = None


class TtsRequest(BaseModel):
    text: str = Field(..., min_length=1)
    voice: str | None = "andrew"


class TtsWarmRequest(BaseModel):
    texts: list[str] = Field(default_factory=list)
    voice: str | None = "andrew"


def _safe_project_dir(project_id: str) -> Path:
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", project_id).strip("._")
    if not cleaned:
        raise HTTPException(status_code=400, detail="Invalid project ID.")
    candidate = (BASE_DIR / cleaned).resolve()
    if candidate.parent != BASE_DIR.resolve():
        raise HTTPException(status_code=400, detail="Invalid project path.")
    return candidate


def _unique_project_dir(base_name: str) -> Path:
    slug = orchestrator.sanitize_folder_name(base_name)
    candidate = BASE_DIR / slug
    if not candidate.exists():
        return candidate
    suffix = 2
    while (BASE_DIR / f"{slug}_{suffix}").exists():
        suffix += 1
    return BASE_DIR / f"{slug}_{suffix}"


def _load_legacy_project(folder: Path) -> dict | None:
    """Best-effort adapter so older generated folders without lecture.json can still be viewed."""
    pptx_file = folder / "Lecture_Package.pptx"
    script_file = folder / "Speaker_Script.txt"
    if not (pptx_file.is_file() and script_file.is_file()):
        return None
    try:
        from pptx import Presentation

        prs = Presentation(str(pptx_file))
        slides = []
        for idx, slide in enumerate(prs.slides):
            texts = [sh.text.strip() for sh in slide.shapes if sh.has_text_frame and sh.text.strip()]
            title = texts[0].splitlines()[0] if texts else f"Slide {idx + 1}"
            bullets = []
            for t in texts[1:]:
                bullets.extend([line.strip("•- \t") for line in t.splitlines() if line.strip()])
            slides.append({
                "slide_index": idx,
                "layout": "cover" if idx == 0 else "objectives",
                "title": title,
                "subtitle": bullets[0] if idx == 0 and bullets else "",
                "bullets": bullets if idx > 0 else bullets[1:],
            })

        script_raw = script_file.read_text(encoding="utf-8", errors="ignore")
        chunks = re.split(r"(?=^#{1,2}\s*Slide\s*\d+|^\*\*Slide\s*\d+)", script_raw, flags=re.MULTILINE)
        chunks = [c.strip() for c in chunks if c.strip()]
        script_slides = []
        flat_segments = []
        for idx, slide in enumerate(slides):
            text_chunk = chunks[idx] if idx < len(chunks) else f"Let's review {slide['title']}."
            clean_spoken = re.sub(r"[*#`>|]", " ", text_chunk)
            clean_spoken = re.sub(r"\s+", " ", clean_spoken).strip()
            seg = {
                "id": f"legacy_s{idx + 1}",
                "slide_index": idx,
                "segment_index": 0,
                "cue": "explaining",
                "highlight_index": 0,
                "board_caption": slide["title"],
                "spoken_text": clean_spoken[:900],
            }
            script_slides.append({"slide_index": idx, "title": slide["title"], "segments": [seg]})
            flat_segments.append(seg)

        return {
            "project_id": folder.name,
            "is_legacy": True,
            "topic_data": {
                "topic": folder.name.replace("_", " "),
                "duration": "Short preview",
                "audience_level": "General",
                "teaching_style": "Legacy Deck",
                "key_goals": [],
            },
            "slides": slides,
            "script": {
                "slides": script_slides,
                "segments": flat_segments,
                "total_words": sum(len(s["spoken_text"].split()) for s in flat_segments),
                "estimated_minutes": 2,
            },
            "quiz": [],
            "files": {
                "pptx": "Lecture_Package.pptx",
                "script": "Speaker_Script.txt",
                "quiz": "Quiz.txt" if (folder / "Quiz.txt").is_file() else None,
            },
        }
    except Exception:
        return None


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/projects")
def list_projects():
    projects = []
    for entry in sorted(BASE_DIR.iterdir(), key=lambda p: p.stat().st_mtime, reverse=True):
        if not entry.is_dir() or entry.name.startswith(".") or entry.name in {"agents", "tools", "web", "__pycache__", "PPT_Quality_Demo"}:
            continue
        lecture_file = entry / "lecture.json"
        if lecture_file.is_file():
            try:
                data = json.loads(lecture_file.read_text(encoding="utf-8"))
                td = data.get("topic_data", {})
                projects.append({
                    "project_id": entry.name,
                    "topic": td.get("topic", entry.name),
                    "audience_level": td.get("audience_level", ""),
                    "duration": td.get("duration", ""),
                    "slide_count": len(data.get("slides", [])),
                    "total_words": data.get("script", {}).get("total_words", 0),
                    "created_at": data.get("created_at", ""),
                    "is_legacy": False,
                })
            except Exception:
                continue
        elif (entry / "Lecture_Package.pptx").is_file():
            projects.append({
                "project_id": entry.name,
                "topic": entry.name.replace("_", " "),
                "audience_level": "Legacy",
                "duration": "Short",
                "slide_count": 7,
                "total_words": 0,
                "created_at": "",
                "is_legacy": True,
            })
    return {"projects": projects}


@app.get("/api/projects/{project_id}")
def get_project(project_id: str):
    project_dir = _safe_project_dir(project_id)
    if not project_dir.is_dir():
        raise HTTPException(status_code=404, detail="Lecture project not found.")
    lecture_file = project_dir / "lecture.json"
    if lecture_file.is_file():
        return json.loads(lecture_file.read_text(encoding="utf-8"))
    legacy = _load_legacy_project(project_dir)
    if legacy:
        return legacy
    raise HTTPException(status_code=404, detail="Lecture package data not found.")


@app.get("/api/projects/{project_id}/download/{filename}")
def download_project_file(project_id: str, filename: str):
    if filename not in ALLOWED_DOWNLOADS:
        raise HTTPException(status_code=400, detail="Unsupported file download.")
    project_dir = _safe_project_dir(project_id)
    target = project_dir / filename
    if not target.is_file():
        raise HTTPException(status_code=404, detail="File not found.")
    return FileResponse(path=str(target), filename=f"{project_dir.name}_{filename}")


@app.post("/api/plan")
def create_plan(req: PlanRequest):
    try:
        topic_data = parse_teacher_input(req.prompt)
        return {"topic_data": topic_data}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/plan/refine")
def refine_plan(req: RefinePlanRequest):
    try:
        updated = refine_topic_data(req.topic_data, req.feedback)
        return {"topic_data": updated}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/generate")
def generate_lecture(req: GenerateRequest):
    try:
        topic_data = req.topic_data
        if not topic_data:
            if not req.prompt:
                raise HTTPException(status_code=400, detail="Provide either prompt or topic_data.")
            topic_data = parse_teacher_input(req.prompt)

        folder_label = req.project_name or topic_data.get("topic", "AI_Lecture")
        project_dir = _unique_project_dir(folder_label)
        package = orchestrator.build_lecture_package(
            topic_data,
            str(project_dir),
            create_legacy_ppt=False,
        )
        return package
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/ask")
async def ask_teacher(req: AskRequest):
    try:
        reply = await asyncio.to_thread(
            answer_student_question,
            question=req.question,
            topic_data=req.topic_data,
            current_slide=req.current_slide,
            current_segment=req.current_segment,
            slides_outline=req.slides_outline,
            chat_history=req.chat_history,
        )
        if req.voice and req.voice != "browser" and reply.get("answer_spoken"):
            try:
                reply["tts"] = await asyncio.wait_for(
                    synthesize_with_timings(reply["answer_spoken"], req.voice),
                    timeout=10.0,
                )
            except Exception:
                reply["tts"] = None
        return reply
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/tts")
async def generate_tts(req: TtsRequest):
    try:
        return await synthesize_with_timings(req.text, req.voice)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/tts/warm")
async def warm_tts_cache(req: TtsWarmRequest, background_tasks: BackgroundTasks):
    background_tasks.add_task(warm_texts, req.texts, req.voice)
    return {"queued": min(len(req.texts), 12)}


@app.get("/api/tts/voices")
def list_tts_voices():
    return {"voices": VOICE_PRESETS}


if WEB_DIR.is_dir():
    app.mount("/static", StaticFiles(directory=str(WEB_DIR)), name="static")


@app.get("/")
def serve_index():
    index_path = WEB_DIR / "index.html"
    if not index_path.is_file():
        raise HTTPException(status_code=404, detail="Web UI not found.")
    return FileResponse(str(index_path))


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("server:app", host="127.0.0.1", port=8000, reload=False)
