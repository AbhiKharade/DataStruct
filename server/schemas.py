import re
from typing import List, Optional, Dict, Any, Literal
from pydantic import BaseModel, field_validator, Field

class SQLColumnDefinition(BaseModel):
    name: str = Field(..., description="Column name")
    type: str = Field(..., description="SQL Data Type")
    nullable: bool = True
    is_primary_key: bool = False

    @field_validator('name')
    @classmethod
    def validate_name(cls, v: str) -> str:
        if not re.match(r'^[a-zA-Z_][a-zA-Z0-9_]*$', v):
            raise ValueError(f"Invalid column name: {v}")
        return v

class ExtractedTableSchema(BaseModel):
    table_name: str
    description: Optional[str] = None
    columns: List[SQLColumnDefinition]
    sql_ddl: str = Field(..., description="The raw DDL CREATE TABLE statement")

    @field_validator('table_name')
    @classmethod
    def validate_table_name(cls, v: str) -> str:
        if not re.match(r'^[a-zA-Z_][a-zA-Z0-9_]*$', v):
            raise ValueError(f"Invalid table name: {v}")
        return v

class ExtractionResult(BaseModel):
    document_id: str
    tables: List[ExtractedTableSchema]

class VerificationResult(BaseModel):
    is_valid: bool
    error_summary: Optional[str] = None
    detailed_traceback: Optional[str] = None

class TelemetryEvent(BaseModel):
    event_id: str
    timestamp: str
    document_signature: str
    original_input: str
    generated_output: Optional[Dict[str, Any]] = None
    error_log: Optional[str] = None
    corrected_output: Optional[Dict[str, Any]] = None
    source: Literal["runtime_verifier_failure", "user_explicit_correction", "system_success"]
