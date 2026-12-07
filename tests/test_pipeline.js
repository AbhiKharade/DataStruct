import assert from 'assert';
import { profileData } from '../src/profiling/data_profiler.js';
import { validateSchema } from '../src/validation/schema_validator.js';
import { resolveEntities } from '../src/entity/entity_resolver.js';
import { validateRelationships } from '../src/validation/relationship_validator.js';
import { generateValidatedSQL } from '../src/sql/sql_generator.js';
import { determineValidationStatus } from '../src/validation/status_manager.js';

const runTests = () => {
  console.log("Running 10 D2DB Test Scenarios...\n");

  // Mock Document Data containing all issues
  const rawData = {
    students: [
      { identifier: "Student 101", year: "Year 3", phone: "9876543210", is_active: "Yes", column_1: "Rahul Sharma", course: "Machine Learning " },
      { identifier: "Student 102", year: "Year 2", phone: "9876543211", is_active: "No", column_1: "Priya Patil", course: "machine learning" },
      { identifier: "Student 103", year: "1", phone: "+1-800-555-0199", is_active: "pass", column_1: "Amit", course: "Deep Learning" }
    ],
    large_data: [
       { big_id: "9999999999999999" } // 16 digits (fails 15 digit phone max)
    ],
    no_id_table: [
       { some_data: "hello" }
    ]
  };

  // 1 & 2. Data Profiling & Normalization
  const { profiles, normalizedData } = profileData(rawData);
  const studentProfiles = profiles.students;
  
  // Scenario 1: Textual Identifier
  assert.strictEqual(studentProfiles.identifier.candidate_type, 'VARCHAR(50)');
  assert.strictEqual(studentProfiles.identifier.detected_pattern, 'textual_identifier');
  console.log("✅ Scenario 1 Passed: Textual identifier mapped to VARCHAR(50).");

  // Scenario 2: Academic Year Normalization
  assert.strictEqual(studentProfiles.year.candidate_type, 'INT');
  assert.strictEqual(normalizedData.students[0].year, 3); // "Year 3" -> 3
  console.log("✅ Scenario 2 Passed: Academic year normalized to INT.");

  // Scenario 3: Metrics as INT/FLOAT, not BOOLEAN
  const co2Data = {
     ev_cars: [{ name: "Tesla Model 3", co2_emissions_g_km: "0" }, { name: "Prius", co2_emissions_g_km: "1" }]
  };
  const { profiles: evProfiles } = profileData(co2Data);
  assert.ok(['INT', 'FLOAT'].includes(evProfiles.ev_cars.co2_emissions_g_km.candidate_type));
  console.log("✅ Scenario 3 Passed: 0/1 values for metrics parsed as INT/FLOAT, not BOOLEAN.");

  // Scenario 4: Booleans
  assert.strictEqual(studentProfiles.is_active.candidate_type, 'BOOLEAN');
  assert.strictEqual(normalizedData.students[0].is_active, 1); // "Yes" -> 1
  console.log("✅ Scenario 4 Passed: Semantic booleans normalized successfully.");

  // Scenario 5: Large Integers
  assert.strictEqual(profiles.large_data.big_id.candidate_type, 'BIGINT');
  console.log("✅ Scenario 5 Passed: Large integers mapped to BIGINT.");

  // Scenario 6: Meaningless Columns & Schema Validation
  const llmSchema = { tables: [{ name: 'students', columns: [{name: 'identifier', type:'VARCHAR'}, {name:'ghost_col', type:'VARCHAR'}] }] };
  const schemaValidation = validateSchema(llmSchema, { profiles });
  
  const meaninglessError = schemaValidation.errors.find(e => e.issue === "Meaningless column name");
  assert.ok(meaninglessError);
  console.log("✅ Scenario 6 Passed: Meaningless columns (column_1) blocked.");

  // Scenario 7: Schema vs Evidence strict clash (BOOLEAN vs INT)
  const llmClashSchema = { tables: [{ name: 'ev_cars', columns: [{name: 'co2_emissions_g_km', type:'BOOLEAN'}] }] };
  const clashValidation = validateSchema(llmClashSchema, { profiles: evProfiles });
  const typeClashError = clashValidation.errors.find(e => e.column === 'co2_emissions_g_km' && e.issue === 'Invalid datatype');
  assert.ok(typeClashError);
  console.log("✅ Scenario 7 Passed: Strict mismatch (LLM proposed BOOLEAN, actual INT) causes ERROR.");

  // Scenario 8: Ghost Column Warning
  const ghostWarning = schemaValidation.warnings.find(e => e.issue === 'Extra column in LLM schema');
  assert.ok(ghostWarning);
  console.log("✅ Scenario 8 Passed: LLM Ghost column warned.");

  // Scenario 9: Duplicate Entities & Fuzzy Matching
  const { registry, normalizeEntity } = resolveEntities(normalizedData);
  assert.strictEqual(registry.courses.length, 2); // "Machine Learning " and "machine learning" should merge
  console.log("✅ Scenario 9 Passed: Fuzzy entity resolution merges duplicates.");

  // Scenario 10: Missing References & Explicit Relationships
  const relValidation = validateRelationships(normalizedData, registry, normalizeEntity);
  const orphanError = relValidation.errors.find(e => e.issue === 'Missing referenced entity');
  assert.ok(orphanError);
  console.log("✅ Scenario 10 Passed: Missing referenced entity (Course missing from actual tables) caught.");

  // Validation Status Function
  assert.strictEqual(determineValidationStatus([{issue: 'error'}], []), 'FAILED');
  assert.strictEqual(determineValidationStatus([], [{issue: 'warn'}]), 'WARNING');
  assert.strictEqual(determineValidationStatus([], []), 'PASSED');
  console.log("✅ Validation Status logic passed.");

  console.log("\nAll pipeline validation scenarios successfully ran!");
};

runTests();
