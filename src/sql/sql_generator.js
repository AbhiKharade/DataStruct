import { sanitizeIdentifier as fallbackSanitize } from '../utils/sqlGenerator.js';

/**
 * SQL Generator
 * Uses validated schema, profiling hints, and explicit relationships to generate safe SQLite syntax.
 */

// Strict identifier sanitization
const strictSanitizeIdentifier = (ident) => {
  if (!ident || typeof ident !== 'string') return 'unknown_identifier';
  const sanitized = ident.replace(/[^a-zA-Z0-9_]/g, '_');
  return sanitized.match(/^[a-zA-Z_]/) ? sanitized : `_${sanitized}`;
};

export const generateValidatedSQL = (finalSchema, profilerResults, relationships = [], options = {}) => {
  const { createIfNotExists = true } = options;
  const statements = [];
  
  const documentData = finalSchema.document_data;
  const proposedSchema = finalSchema.proposed_schema;
  const profiles = profilerResults.profiles;

  const primaryKeys = {};
  const llmTables = {};
  if (proposedSchema && proposedSchema.tables) {
    for (const t of proposedSchema.tables) {
      llmTables[strictSanitizeIdentifier(t.name)] = t;
    }
  }

  // 1. Generate CREATE TABLE statements
  for (const [rawTableName, rows] of Object.entries(documentData)) {
    if (!Array.isArray(rows) || rows.length === 0) continue;

    const tableName = strictSanitizeIdentifier(rawTableName);
    const createPrefix = createIfNotExists ? 'CREATE TABLE IF NOT EXISTS' : 'CREATE TABLE';
    const columns = [];
    let hasPrimaryKey = false;

    const tableSchema = llmTables[tableName] || { columns: [] };
    const cols = Object.keys(rows[0]);

    for (const rawCol of cols) {
      const col = strictSanitizeIdentifier(rawCol);
      const profile = profiles[rawTableName]?.[rawCol];
      const llmCol = tableSchema.columns?.find(c => strictSanitizeIdentifier(c.name) === col);

      const dataType = profile?.candidate_type || 'VARCHAR(255)';
      let colDef = `"${col}" ${dataType}`;

      const singularTableName = tableName.toLowerCase().endsWith('s') 
        ? tableName.toLowerCase().slice(0, -1) 
        : tableName.toLowerCase();

      if (!hasPrimaryKey && (
          col.toLowerCase() === 'id' || 
          col.toLowerCase() === `${tableName.toLowerCase()}_id` || 
          col.toLowerCase() === `${singularTableName}_id` ||
          col.toLowerCase() === 'identifier'
      )) {
        if (dataType.includes('INT')) {
          colDef = `"${col}" INTEGER PRIMARY KEY`;
        } else {
          colDef += ' PRIMARY KEY';
        }
        hasPrimaryKey = true;
        primaryKeys[tableName] = col;
      }

      columns.push(colDef);
    }

    if (!hasPrimaryKey) {
      columns.unshift(`"id" INTEGER PRIMARY KEY AUTOINCREMENT`);
      primaryKeys[tableName] = 'id';
    }

    const tableRels = relationships.filter(r => strictSanitizeIdentifier(r.from_table) === tableName);
    for (const rel of tableRels) {
       const toTable = strictSanitizeIdentifier(rel.to_table);
       const fromCol = strictSanitizeIdentifier(rel.from_column);
       const toPK = primaryKeys[toTable] || 'id'; 
       columns.push(`FOREIGN KEY("${fromCol}") REFERENCES "${toTable}"("${toPK}")`);
    }

    statements.push(`${createPrefix} "${tableName}" (\n  ${columns.join(',\n  ')}\n);`);
  }

  // 2. Generate INSERT statements
  for (const [rawTableName, rows] of Object.entries(documentData)) {
    if (!Array.isArray(rows) || rows.length === 0) continue;
    const tableName = strictSanitizeIdentifier(rawTableName);

    for (const row of rows) {
      const keys = Object.keys(row).map(strictSanitizeIdentifier);
      const values = Object.values(row).map(val => {
        if (val === null || val === undefined || String(val).trim() === '') return 'NULL';
        if (typeof val === 'number') return val;
        if (typeof val === 'boolean') return val ? 1 : 0;
        
        let strVal = val;
        if (typeof val === 'object') {
          strVal = JSON.stringify(val);
        } else {
          strVal = String(val);
        }
        
        return `'${strVal.replace(/'/g, "''")}'`;
      });

      statements.push(`INSERT INTO "${tableName}" ("${keys.join('", "')}") VALUES (${values.join(', ')});`);
    }
  }

  return statements.join('\n\n');
};
