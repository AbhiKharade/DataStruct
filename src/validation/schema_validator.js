/**
 * Schema Validator
 * Compares an LLM explicit proposed schema against Data Profiler evidence.
 */

export const validateSchema = (arg1, arg2) => {
  const errors = [];
  const warnings = [];

  let llmSchema = null;
  let profilerResults = null;

  if (arg2 && arg2.profiles) {
    llmSchema = arg1;
    profilerResults = arg2;
  } else if (arg1 && arg1.profiles) {
    profilerResults = arg1;
  } else {
    profilerResults = { profiles: {} };
  }

  const profiles = profilerResults.profiles || {};

  for (const [table, columns] of Object.entries(profiles)) {
    for (const [colName, profile] of Object.entries(columns)) {
      // Check Meaningless Column Names
      if (/^column(_|\s)?\d+$/i.test(colName)) {
        errors.push({
          severity: "ERROR",
          table: table,
          column: colName,
          issue: "Meaningless column name",
          reason: `Column name is generic. Sample values: ${profile.sample_values ? profile.sample_values.join(', ') : ''}`,
          suggested_correction: "Rename to match semantic meaning of values"
        });
      }
    }
  }

  // Validate LLM Schema against evidence if llmSchema provided
  if (llmSchema && Array.isArray(llmSchema.tables)) {
    for (const llmTable of llmSchema.tables) {
      const evidenceTable = profiles[llmTable.name];
      if (!evidenceTable) continue;

      for (const llmCol of (llmTable.columns || [])) {
        const evidenceCol = evidenceTable[llmCol.name];
        if (!evidenceCol) {
          warnings.push({
            severity: "WARNING",
            table: llmTable.name,
            column: llmCol.name,
            issue: "Extra column in LLM schema",
            reason: `Column '${llmCol.name}' not found in actual data.`
          });
        } else if (llmCol.type === 'BOOLEAN' && ['INT', 'FLOAT'].includes(evidenceCol.candidate_type)) {
          errors.push({
            severity: "ERROR",
            table: llmTable.name,
            column: llmCol.name,
            issue: "Invalid datatype",
            reason: `Proposed BOOLEAN conflicts with evidence ${evidenceCol.candidate_type}.`
          });
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings
  };
};

