import json
from pydantic import ValidationError
import sqlglot
from sqlglot.errors import ParseError
from google import genai
from google.genai import types
from schemas import ExtractionResult, VerificationResult

class ExtractionValidator:
    @staticmethod
    def validate(raw_json_str: str) -> VerificationResult:
        try:
            parsed_json = json.loads(raw_json_str)
        except json.JSONDecodeError as e:
            return VerificationResult(
                is_valid=False,
                error_summary="JSON Decode Error",
                detailed_traceback=str(e)
            )

        try:
            extraction = ExtractionResult.model_validate(parsed_json)
        except ValidationError as e:
            return VerificationResult(
                is_valid=False,
                error_summary="Pydantic Schema Validation Error",
                detailed_traceback=str(e)
            )

        # Lint the SQL DDL
        for table in extraction.tables:
            try:
                # Attempt to parse the DDL using sqlglot
                sqlglot.parse(table.sql_ddl, read="postgres")
            except ParseError as e:
                return VerificationResult(
                    is_valid=False,
                    error_summary=f"SQL Parse Error in table {table.table_name}",
                    detailed_traceback=str(e)
                )

        return VerificationResult(is_valid=True)

class SelfCorrectingExtractor:
    def __init__(self, client: genai.Client, model_name: str = "gemini-3.6-flash", max_retries: int = 3):
        self.client = client
        self.model_name = model_name
        self.max_retries = max_retries
        
        # Define provider sequence (same length as max_retries ideally)
        self.providers = [
            {"type": "gemini", "model": "gemini-3.5-flash-lite"},
            {"type": "gemini", "model": "gemini-3.1-flash-lite"},
            {"type": "gemini", "model": "gemini-3.6-flash"},
            {"type": "gemini", "model": "gemini-3.5-flash"}
        ]
        
        import os
        raw_or = os.environ.get("OPENROUTER_API_KEY_1") or os.environ.get("OPENROUTER_API_KEY_2")
        self.or_key = raw_or.strip() if raw_or else None

    def extract(self, initial_prompt: str):
        """
        Runs the extraction and self-correction loop.
        Returns: (ExtractionResult | None, last_failed_raw, last_error_message)
        """
        import requests
        
        current_prompt = initial_prompt
        last_failed_raw = None
        last_error_message = None

        max_iters = len(self.providers)
        for attempt in range(max_iters):
            provider = self.providers[attempt]
            
            if provider["type"] == "openrouter" and not self.or_key:
                continue

            try:
                if provider["type"] == "gemini":
                    chat = self.client.chats.create(
                        model=provider["model"],
                        config=types.GenerateContentConfig(
                            temperature=0.1,
                            response_mime_type="application/json"
                        )
                    )
                    response = chat.send_message(current_prompt)
                    raw_text = response.text.strip()
                else:
                    headers = {
                        "Authorization": f"Bearer {self.or_key}", 
                        "Content-Type": "application/json"
                    }
                    payload = {
                        "model": provider["model"],
                        "messages": [{"role": "user", "content": current_prompt}],
                        "temperature": 0.1
                    }
                    res = requests.post("https://openrouter.ai/api/v1/chat/completions", json=payload, headers=headers, timeout=60)
                    res.raise_for_status()
                    data = res.json()
                    raw_text = data['choices'][0]['message']['content'].strip()
                    
            except Exception as e:
                error_msg = str(e).lower()
                is_high_demand = "high demand" in error_msg or "quota" in error_msg or "503" in error_msg or "429" in error_msg
                
                if attempt < max_iters - 1:
                    import time
                    print(f"Provider {provider['model']} failed. Retrying in {attempt * 2} seconds...")
                    time.sleep(attempt * 2)
                    continue
                
                if is_high_demand:
                    raise RuntimeError("Model in high demand, wait some time.")
                raise e
            
            # Clean up potential markdown formatting
            if raw_text.startswith("```json"):
                raw_text = raw_text[7:]
            if raw_text.endswith("```"):
                raw_text = raw_text[:-3]
            raw_text = raw_text.strip()

            validation = ExtractionValidator.validate(raw_text)

            if validation.is_valid:
                return ExtractionResult.model_validate_json(raw_text), last_failed_raw, last_error_message
            else:
                last_failed_raw = raw_text
                last_error_message = f"{validation.error_summary}\n{validation.detailed_traceback}"
                
                current_prompt = f"""
YOUR PREVIOUS RESPONSE FAILED VALIDATION.
Error Summary: {validation.error_summary}
Detailed Traceback:
{validation.detailed_traceback}

Fix your mistakes and return ONLY the valid JSON correcting these issues. DO NOT repeat the error.
"""

        return None, last_failed_raw, last_error_message
