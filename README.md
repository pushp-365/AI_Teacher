# AI Teacher Studio

An interactive AI classroom application that turns a single topic prompt into a complete, multi-slide educational lecture — featuring a **web-based classroom UI**, an **animated bottom-right AI teacher character (`Prof. Nova`)** with spoken narration, a **bottom interrupt chatbox for live contextual Q&A**, an **interactive 5-question quiz**, and downloadable **PowerPoint (`.pptx`)**, **speaker script**, and **quiz** artifacts.

---

## Features

- **Interactive Web Classroom (`web/`)**
  - **16:9 Slide Stage:** Renders rich structured layouts (`cover`, `objectives`, `concept`, `flow`, `worked_example`, `comparison`, `pitfalls`, `case_study`, `recap`, `knowledge_check`) with live highlighting synchronized to what the teacher is currently explaining.
  - **Animated Bottom-Right Teacher (`Prof. Nova`):** Articulated SVG character with idle breathing/blinking, pointer/hand gestures, lip-sync mouth movement, emotion cues (`welcoming`, `explaining`, `pointing`, `thinking`, `answering`, `celebrating`), **natural neural TTS voices** via `edge-tts` (with selectable voices + browser fallback and adjustable speed `0.9x`–`1.3x`), and **word-synced rolling chunked subtitles**.
  - **Interrupt & Ask Chatbox:** Type (or use browser voice input if supported) in the bottom chatbar at any time to **immediately pause the ongoing lecture**, ask a question anchored to the current slide and spoken segment, hear and read the teacher's contextual response, explore follow-up suggestions, and click **Resume** to pick up right where you left off.
  - **Interactive Quiz Mode:** In-browser 5-question multiple-choice quiz with instant answer feedback, explanations, score tracking, and teacher reactions.
  - **In-Browser Lecture Creator:** Enter a lesson prompt, review and refine the AI-generated curriculum plan, and generate a full lecture package without leaving the web UI.

- **Upgraded Content Pipeline (`agents/` & `tools/`)**
  - **Structured Curriculum Parsing & Refinement:** Parses raw prompts into topic, audience level, duration, teaching style, slide count (`7–12`), and learning goals, with iterative AI refinement.
  - **Deterministic 16:9 PPTX Renderer (`tools/ppt_tool.py`):** Generates structured slide JSON via Groq and renders a clean, editable `Lecture_Package.pptx` with cards, process flows, code/example panels, comparison tables, callout boxes, and embedded speaker notes.
  - **Slide-Synchronized Teaching Scripts (`agents/script_writer.py`):** Generates multi-segment spoken explanations per slide (with gesture cues, board captions, and active element highlight indices) saved to `Speaker_Script.txt` and `lecture.json`.
  - **Assessment Generator (`tools/quiz_tool.py`):** Produces 5 conceptual/scenario MCQs with explanations saved to `Quiz.txt` and `lecture.json`.

---

## Project Structure

```text
AI_Teacher/
├── main.py                  # CLI entry point (Orchestrator)
├── server.py                # FastAPI backend serving API routes & Web UI
├── config.py                # Groq client setup, model routing & JSON helpers
├── requirements.txt         # Python dependencies
├── agents/
│   ├── orchestrator.py      # Coordinates PPTX, script, quiz, and lecture.json builds
│   ├── parser.py            # Parses raw teacher prompt into curriculum JSON
│   ├── reprompter.py        # Refines curriculum plan from user feedback
│   ├── script_writer.py     # Generates slide-synchronized narration & Speaker_Script.txt
│   └── qa_tutor.py          # Context-aware Q&A agent for live lecture interruptions
├── tools/
│   ├── ppt_tool.py          # Structured slide spec generator & python-pptx renderer
│   └── quiz_tool.py         # 5-question MCQ generator & Quiz.txt formatter
└── web/
    ├── index.html           # Classroom UI layout & creator modal
    ├── styles.css           # Responsive classroom styling & SVG avatar animations
    └── app.js               # Slide renderer, playback loop, TTS & interrupt Q&A client
```

---

## Setup

### 1. Prerequisites
- Python 3.12+ (or Python 3.10+)
- A [Groq API key](https://console.groq.com/)

### 2. Install Dependencies
Using `uv` (recommended) or `pip`:

```powershell
uv venv .venv --python 3.12
uv pip install --python .venv\Scripts\python.exe -r requirements.txt
```

Or with standard `venv` and `pip`:

```powershell
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

### 3. Configure Environment Variables
Create a `.env` file in the project root:

```env
GROQ_API_KEY=your_groq_api_key_here

# Optional per-agent Groq model overrides
MODEL_PARSER=qwen/qwen3.8-27b
MODEL_ORCHESTRATOR=openai/gpt-oss-20b
MODEL_PPT=qwen/qwen3.8-27b
MODEL_QUIZ=openai/gpt-oss-20b
MODEL_SCRIPT=openai/gpt-oss-120b
MODEL_REPROMPT=openai/gpt-oss-120b
MODEL_QA=openai/gpt-oss-120b
```

---

## Usage

### Web Classroom Mode (Recommended)
Start the FastAPI server:

```powershell
.venv\Scripts\python.exe server.py
```

Open **`http://127.0.0.1:8000/`** in your browser:
1. Pick an existing lecture from the top dropdown or click **`+ New Lecture`** to generate one from a prompt.
2. Click **`▶ Start Lecture`** (or press `Space`) to begin the narrated, slide-by-slide lesson.
3. Use the bottom chatbox (`Ask a question to interrupt the lecture...`) at any moment to pause the teacher, ask a doubt, and resume seamlessly afterward.
4. Click **`📝 Quiz`** to test your understanding, or download **`PPTX`**, **`Script`**, and **`Quiz`** directly from the top-right toolbar.

### CLI Mode
You can also generate lecture packages directly from the terminal:

```powershell
.venv\Scripts\python.exe main.py
```

Follow the prompts to enter your topic, review/refine the curriculum plan, and export `Lecture_Package.pptx`, `Speaker_Script.txt`, `Quiz.txt`, and `lecture.json` into a project folder.

---

## API Endpoints (`server.py`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/` | Serves the Web Classroom UI (`web/index.html`) |
| `GET` | `/api/health` | Health check |
| `GET` | `/api/projects` | Lists saved lecture packages (including legacy folders) |
| `GET` | `/api/projects/{project_id}` | Loads a full lecture package (`lecture.json`) |
| `GET` | `/api/projects/{project_id}/download/{filename}` | Downloads `Lecture_Package.pptx`, `Speaker_Script.txt`, or `Quiz.txt` |
| `POST` | `/api/plan` | Parses a raw prompt into a structured curriculum plan |
| `POST` | `/api/plan/refine` | Updates a curriculum plan using user feedback |
| `POST` | `/api/generate` | Builds and saves a complete lecture package |
| `POST` | `/api/ask` | Answers an interrupting student question with slide/segment context |
| `POST` | `/api/tts` | Synthesizes natural neural speech (MP3) + word-level timestamps |
| `GET` | `/api/tts/voices` | Lists available neural voice presets |
# AI_Teacher
