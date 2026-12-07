import os
import json
import threading
from typing import Dict, Any, List
from schemas import TelemetryEvent

class TelemetryLogger:
    _lock = threading.Lock()
    FILE_PATH = "./telemetry_events.jsonl"

    @classmethod
    def log_event(cls, event: TelemetryEvent):
        with cls._lock:
            with open(cls.FILE_PATH, "a", encoding="utf-8") as f:
                f.write(event.model_dump_json() + "\n")

class FineTuningDatasetCompiler:
    FILE_PATH = "./telemetry_events.jsonl"

    @classmethod
    def _read_telemetry(cls) -> List[Dict[str, Any]]:
        if not os.path.exists(cls.FILE_PATH):
            return []
        events = []
        with open(cls.FILE_PATH, "r", encoding="utf-8") as f:
            for line in f:
                if line.strip():
                    events.append(json.loads(line))
        return events

    @classmethod
    def compile_sft_dataset(cls, output_path: str):
        events = cls._read_telemetry()
        # Deduplicate by document_signature, preferring user corrections
        best_events = {}
        for ev in events:
            sig = ev["document_signature"]
            if ev["source"] == "user_explicit_correction" or sig not in best_events:
                best_events[sig] = ev

        with open(output_path, "w", encoding="utf-8") as out:
            for sig, ev in best_events.items():
                if not ev.get("corrected_output"):
                    continue
                sft_record = {
                    "messages": [
                        {"role": "system", "content": "You are a strict data extraction and schema design engine. Return valid JSON only."},
                        {"role": "user", "content": ev["original_input"]},
                        {"role": "assistant", "content": json.dumps(ev["corrected_output"])}
                    ]
                }
                out.write(json.dumps(sft_record) + "\n")

    @classmethod
    def compile_dpo_dataset(cls, output_path: str):
        events = cls._read_telemetry()
        
        with open(output_path, "w", encoding="utf-8") as out:
            for ev in events:
                if ev.get("bad_output") and ev.get("corrected_output"):
                    dpo_record = {
                        "prompt": ev["original_input"],
                        "chosen": json.dumps(ev["corrected_output"]),
                        "rejected": json.dumps(ev["bad_output"])
                    }
                    out.write(json.dumps(dpo_record) + "\n")
