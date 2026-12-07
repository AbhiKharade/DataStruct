import { extractWithAI } from '../llm/ai_extractor.js';
import { profileData } from '../profiling/data_profiler.js';
import { validateSchema } from '../validation/schema_validator.js';
import { validateRelationships } from '../validation/relationship_validator.js';
import { resolveEntities } from '../entity/entity_resolver.js';
import { repairSchemaWithAI } from '../llm/schema_repair.js';
import { generateValidatedSQL } from '../sql/sql_generator.js';
import { validateSQL } from '../sql/sql_validator.js';
import { executeSQLTransaction } from '../database/database_manager.js';
import { determineValidationStatus } from '../validation/status_manager.js';

/**
 * Main Orchestrator Pipeline
 */

export const runD2DBPipeline = async (inputData, apiKey, orKey) => {
  const log = {
    document_id: Date.now().toString(),
    extraction_status: 'Pending',
    repair_attempts: 0,
    errors: [],
    warnings: [],
    final_schema: null,
    validation_status: 'Pending',
    can_generate_sql: false,
    can_insert_database: false,
    sql_generation_status: 'Pending',
    database_insertion_status: 'Pending'
  };

  // 1. LLM Extraction
  console.log("Starting AI Extraction...");
  let currentDataObj;
  try {
    const pages = inputData.pages || inputData;
    const predefinedSchema = inputData.predefined_schema || null;
    const dynamicMemory = inputData.dynamic_memory || null;
    currentDataObj = await extractWithAI(pages, apiKey, predefinedSchema, orKey, dynamicMemory);
    log.extraction_status = 'Success';
  } catch (err) {
    log.extraction_status = 'Failed';
    throw new Error(`LLM Extraction failed: ${err.message}`);
  }

  const MAX_REPAIR_ATTEMPTS = 3;
  let attempt = 0;
  let finalSQL = '';
  let dbResult = null;
  let profilerResults = null;

  while (attempt <= MAX_REPAIR_ATTEMPTS) {
    // 2. Data Profiling & Normalization
    const { profiles, normalizedData } = profileData(currentDataObj.document_data);
    profilerResults = { profiles };
    currentDataObj.document_data = normalizedData;

    // Auto-generate proposed_schema from profilerResults
    currentDataObj.proposed_schema = { tables: [] };
    for (const [table, columns] of Object.entries(profilerResults.profiles)) {
      const cols = [];
      for (const [colName, profile] of Object.entries(columns)) {
         cols.push({ name: colName, type: profile.candidate_type });
      }
      currentDataObj.proposed_schema.tables.push({ name: table, columns: cols });
    }

    // 3. Schema Validation
    const schemaValidation = validateSchema(profilerResults);
    
    // 4. Entity & Relationship Validation
    const { registry, normalizeEntity } = resolveEntities(currentDataObj.document_data);
    const relValidation = validateRelationships(currentDataObj.document_data, registry, normalizeEntity);

    const allErrors = [...schemaValidation.errors, ...relValidation.errors];
    const allWarnings = [...schemaValidation.warnings];

    log.errors = allErrors;
    log.warnings = allWarnings;
    log.relationships = relValidation.relationships;

    // 5. Check if valid (or max attempts reached)
    if (allErrors.length === 0 || attempt === MAX_REPAIR_ATTEMPTS) {
       log.final_schema = currentDataObj;
       log.profiler_results = profilerResults;
       break;
    }

    console.log(`\nValidation Errors found:`, JSON.stringify(allErrors, null, 2));

    // 6. Repair Loop
    attempt++;
    log.repair_attempts = attempt;
    
    console.log(`Validation failed. Triggering LLM Repair Attempt ${attempt}...`);
    const repairResult = await repairSchemaWithAI(currentDataObj, profilerResults, allErrors, apiKey, orKey);
    
    if (repairResult && repairResult.corrected_data) {
       currentDataObj = repairResult.corrected_data;
    } else {
       throw new Error("LLM failed to return a corrected schema format.");
    }
  }

  // 7. Determine Final Validation Status
  log.validation_status = determineValidationStatus(log.errors, log.warnings);
  
  if (log.validation_status === 'FAILED') {
      log.can_generate_sql = false;
      log.can_insert_database = false;
      log.sql_generation_status = 'Blocked';
      log.database_insertion_status = 'Blocked';
      console.log("Validation FAILED. Halting pipeline before SQL generation.");
  } else {
      log.can_generate_sql = true;
      log.can_insert_database = true;
      
      // 8. SQL Generation
      console.log("Validation passed/warning! Generating SQL...");
      finalSQL = generateValidatedSQL(log.final_schema, log.profiler_results, log.relationships, { createIfNotExists: true });
      
      // 9. SQL Validation
      const sqlCheck = validateSQL(finalSQL);
      if (!sqlCheck.valid) {
         log.sql_generation_status = 'Failed';
         log.validation_status = 'FAILED'; // SQL check failed = overall failed
         log.can_insert_database = false;
         log.database_insertion_status = 'Blocked';
         log.errors.push({ severity: "ERROR", issue: "Invalid SQL generated", reason: sqlCheck.errors.join(', ') });
      } else {
         log.sql_generation_status = 'Success';
         
         // 10. Database Execution
         console.log("Executing SQL in database transaction...");
         try {
            const dbRes = await executeSQLTransaction(finalSQL);
            dbResult = dbRes;
            log.database_insertion_status = 'Success';
         } catch (err) {
            log.database_insertion_status = 'Failed';
            log.validation_status = 'FAILED'; // SQL exec failed = overall failed
            log.errors.push({ severity: "ERROR", issue: "Database execution failed", reason: err.message });
         }
      }
  }

  return {
    status: "success",
    log,
    document_data: log.final_schema.document_data,
    proposed_schema: log.final_schema.proposed_schema,
    finalSQL,
    dbResult
  };
};
