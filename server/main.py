import os
import time
import uuid
import hashlib
import json
from typing import Dict, Any
from fastapi import FastAPI, BackgroundTasks, HTTPException
from pydantic import BaseModel
from google import genai
from schemas import TelemetryEvent, ExtractionResult
from loop1_verifier import SelfCorrectingExtractor
from loop2_memory import DynamicCorrectionMemory
from loop3_dataset_pipeline import TelemetryLogger, FineTuningDatasetCompiler
from dotenv import load_dotenv

load_dotenv()
app = FastAPI()

raw_api_key = os.getenv("GEMINI_API_KEY") or os.getenv("VITE_GEMINI_API_KEY")
api_key = raw_api_key.strip() if raw_api_key else None
if not api_key:
    raise ValueError("GEMINI_API_KEY must be set in environment variables.")

genai_client = genai.Client(api_key=api_key)
memory = DynamicCorrectionMemory(api_key=api_key)
extractor = SelfCorrectingExtractor(client=genai_client, model_name="gemini-3.6-flash", max_retries=3)

class ExtractRequest(BaseModel):
    document_text: str

class CorrectionRequest(BaseModel):
    original_input: str
    bad_output: Dict[str, Any]
    corrected_output: Dict[str, Any]
    failure_reason: str

@app.post("/extract")
async def extract_data(request: ExtractRequest, bg_tasks: BackgroundTasks):
    doc_text = request.document_text
    doc_signature = hashlib.sha256(doc_text.encode("utf-8")).hexdigest()
    
    # 1. Query Dynamic Memory
    memory_prompt = await memory.retrieve_relevant_corrections(doc_text, top_k=2)
    
    initial_prompt = f"""
You are a strict data extraction and schema design engine. Extract the structured JSON from the text.
Rules: Return ONLY valid JSON matching the ExtractionResult schema (document_id, tables[]).
{memory_prompt}

Input Text:
{doc_text}
"""
    # 2. Extract with reflection
    try:
        valid_result, last_failed_raw, last_error = extractor.extract(initial_prompt)
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))
    
    # 3. Log Telemetry & Memory
    event_id = str(uuid.uuid4())
    timestamp = str(time.time())
    
    if valid_result:
        # If we failed initially but succeeded after retries, log it as a correction
        if last_failed_raw:
            telemetry = TelemetryEvent(
                event_id=event_id,
                timestamp=timestamp,
                document_signature=doc_signature,
                original_input=doc_text,
                generated_output=json.loads(last_failed_raw) if last_failed_raw else None,
                error_log=last_error,
                corrected_output=valid_result.model_dump(),
                source="runtime_verifier_failure"
            )
            bg_tasks.add_task(TelemetryLogger.log_event, telemetry)
            bg_tasks.add_task(memory.record_correction, doc_text, last_failed_raw, last_error, valid_result.model_dump_json())
        else:
             telemetry = TelemetryEvent(
                event_id=event_id,
                timestamp=timestamp,
                document_signature=doc_signature,
                original_input=doc_text,
                corrected_output=valid_result.model_dump(),
                source="system_success"
            )
             bg_tasks.add_task(TelemetryLogger.log_event, telemetry)
        
        return valid_result
    else:
        # Exhausted retries
        telemetry = TelemetryEvent(
            event_id=event_id,
            timestamp=timestamp,
            document_signature=doc_signature,
            original_input=doc_text,
            generated_output=json.loads(last_failed_raw) if (last_failed_raw and "{" in last_failed_raw) else None,
            error_log=last_error,
            source="runtime_verifier_failure"
        )
        bg_tasks.add_task(TelemetryLogger.log_event, telemetry)
        raise HTTPException(status_code=500, detail="Failed to extract valid schema after 3 retries.")

@app.post("/feedback/correct")
async def apply_correction(request: CorrectionRequest, bg_tasks: BackgroundTasks):
    doc_signature = hashlib.sha256(request.original_input.encode("utf-8")).hexdigest()
    
    telemetry = TelemetryEvent(
        event_id=str(uuid.uuid4()),
        timestamp=str(time.time()),
        document_signature=doc_signature,
        original_input=request.original_input,
        generated_output=request.bad_output,
        error_log=request.failure_reason,
        corrected_output=request.corrected_output,
        source="user_explicit_correction"
    )
    bg_tasks.add_task(TelemetryLogger.log_event, telemetry)
    bg_tasks.add_task(memory.record_correction, request.original_input, json.dumps(request.bad_output), request.failure_reason, json.dumps(request.corrected_output))
    
    return {"status": "Correction applied to memory and telemetry."}

@app.post("/admin/compile-datasets")
async def compile_datasets():
    FineTuningDatasetCompiler.compile_sft_dataset("./sft_dataset.jsonl")
    FineTuningDatasetCompiler.compile_dpo_dataset("./dpo_dataset.jsonl")
    return {"status": "success", "sft_path": "./sft_dataset.jsonl", "dpo_path": "./dpo_dataset.jsonl"}
