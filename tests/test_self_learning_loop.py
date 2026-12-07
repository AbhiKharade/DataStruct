import os
import json
import pytest
from server.schemas import ExtractionResult, VerificationResult
from server.loop1_verifier import ExtractionValidator

def test_extraction_validator_rejects_invalid_json():
    result = ExtractionValidator.validate("Not JSON")
    assert not result.is_valid
    assert "JSON Decode Error" in result.error_summary

def test_extraction_validator_rejects_bad_schema():
    bad_json = '{"document_id": "123"}' # Missing tables
    result = ExtractionValidator.validate(bad_json)
    assert not result.is_valid
    assert "Pydantic Schema Validation Error" in result.error_summary

def test_extraction_validator_rejects_bad_sql():
    bad_sql_json = '''
    {
        "document_id": "123",
        "tables": [
            {
                "table_name": "users",
                "columns": [{"name": "id", "type": "INT", "nullable": false, "is_primary_key": true}],
                "sql_ddl": "CREATE TABLE users ( id INT NOT NULL PRIMARY KEY syntax error )"
            }
        ]
    }
    '''
    result = ExtractionValidator.validate(bad_sql_json)
    assert not result.is_valid
    assert "SQL Parse Error" in result.error_summary

def test_extraction_validator_accepts_valid():
    good_json = '''
    {
        "document_id": "123",
        "tables": [
            {
                "table_name": "users",
                "columns": [{"name": "id", "type": "INT", "nullable": false, "is_primary_key": true}],
                "sql_ddl": "CREATE TABLE users ( id INT NOT NULL PRIMARY KEY );"
            }
        ]
    }
    '''
    result = ExtractionValidator.validate(good_json)
    assert result.is_valid
