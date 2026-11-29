"""CLI and programmatic orchestrator for building complete AI Teacher lecture packages."""

import json
import os
import re
from datetime import datetime, timezone
from agents.parser import parse_teacher_input
from agents.reprompter import refine_topic_data
from agents.script_writer import generate_script
from tools.ppt_tool import generate_ppt
from tools.quiz_tool import generate_quiz


class Orchestrator:
    def sanitize_folder_name(self, name: str) -> str:
        """Remove special characters to create a valid folder name."""
        cleaned = re.sub(r'[\\/:*?"<>|]', "", name).strip().replace(" ", "_")
        return cleaned or "Lecture_Output"

    def build_lecture_package(
        self,
        topic_data: dict,
        project_dir: str,
        *,
        create_legacy_ppt: bool = False,
    ) -> dict:
        """Generate PPTX, synchronized script, interactive quiz, and lecture.json."""
        os.makedirs(project_dir, exist_ok=True)

        ppt_path = os.path.join(project_dir, "Lecture_Package.pptx")
        quiz_path = os.path.join(project_dir, "Quiz.txt")
        script_path = os.path.join(project_dir, "Speaker_Script.txt")
        lecture_json_path = os.path.join(project_dir, "lecture.json")

        slides_content = generate_ppt(
            topic_data,
            output_filepath=ppt_path,
            create_legacy_ppt=create_legacy_ppt,
        )
        script_data = generate_script(
            topic_data,
            slides_content,
            output_filepath=script_path,
        )
        quiz_data = generate_quiz(
            topic_data,
            output_filepath=quiz_path,
            slides_content=slides_content,
        )

        package = {
            "project_id": os.path.basename(project_dir),
            "created_at": datetime.now(timezone.utc).isoformat(),
            "topic_data": topic_data,
            "slides": slides_content,
            "script": {
                "slides": script_data["slides"],
                "segments": script_data["segments"],
                "total_words": script_data["total_words"],
                "estimated_minutes": script_data["estimated_minutes"],
            },
            "quiz": quiz_data["questions"],
            "files": {
                "pptx": "Lecture_Package.pptx",
                "script": "Speaker_Script.txt",
                "quiz": "Quiz.txt",
            },
        }
        with open(lecture_json_path, "w", encoding="utf-8") as f:
            json.dump(package, f, ensure_ascii=False, indent=2)

        return package

    def run(self):
        print("========================================")
        print("     AI LECTURE WORKFLOW BACKEND        ")
        print("========================================\n")

        raw_prompt = input("Enter Teacher Prompt: ")
        print("\n[Step 1] Parsing Prompt...")
        topic_data = parse_teacher_input(raw_prompt)

        while True:
            print("\n[Step 2] Proposed Curriculum Plan:")
            print(f" - Topic: {topic_data.get('topic')}")
            print(f" - Duration: {topic_data.get('duration')}")
            print(f" - Audience: {topic_data.get('audience_level')}")
            print(f" - Style: {topic_data.get('teaching_style')}")
            print(f" - Slides: {topic_data.get('slide_count')}")
            print(f" - Goals: {', '.join(topic_data.get('key_goals', []))}")

            confirm = input("\nApprove plan? (y/n) or type changes: ").strip()
            if confirm.lower() in ["y", "yes"]:
                break
            if confirm.lower() in ["n", "no"]:
                print("Execution cancelled.")
                return
            print("\n[Refining Plan] Updating parameters via Re-Prompter...")
            topic_data = refine_topic_data(topic_data, confirm)

        custom_folder = input("\nEnter Project Folder Name (press Enter to auto-generate from topic): ").strip()
        if not custom_folder:
            custom_folder = self.sanitize_folder_name(topic_data.get("topic", "Project_Output"))

        project_dir = os.path.join(os.getcwd(), custom_folder)
        print(f"\nSaving all generated assets in: {project_dir}\n")
        self.build_lecture_package(topic_data, project_dir, create_legacy_ppt=False)
        print(f"\nProcess Complete! All educational artifacts saved inside '{custom_folder}' folder.")
