/**
 * Utilities for exporting tabular data into a relational SQL database format
 */

export const sanitizeIdentifier = (name) => {
  return name.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
};

const escapeString = (val) => {
  if (val === null || val === undefined) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
};

// Infers the SQL data type and constraints for a specific column
export const analyzeColumn = (columnName, data) => {
  let isInt = true;
  let isFloat = true;
  let isDate = true;
  let isNotNull = true;
  let hasEmptyStrings = false;
  
  const values = [];

  // Force VARCHAR for certain common string fields that look like numbers
  const lowerName = columnName.toLowerCase();
  let forceVarchar = false;
  if (lowerName.includes('phone') || lowerName.includes('zip') || lowerName.includes('postal') || lowerName.includes('mobile')) {
    forceVarchar = true;
  }

  for (const row of data) {
    const val = row[columnName];
    if (val === null || val === undefined || val === '') {
      isNotNull = false;
      if (val === '') hasEmptyStrings = true;
      continue;
    }
    
    values.push(val);

    const strVal = String(val).trim();
    
    // Number checks
    if (isNaN(Number(strVal)) || strVal === '') {
      isInt = false;
      isFloat = false;
    } else {
      if (!Number.isInteger(Number(strVal))) {
        isInt = false;
      }
      // Check for leading zero, which implies it's a string identifier/phone rather than math number
      if (strVal.length > 1 && strVal.startsWith('0') && !strVal.startsWith('0.')) {
        isInt = false;
        isFloat = false;
      }
      // Check for large integers that exceed 32-bit INT max, or are exactly 10+ digits (likely phone numbers/IDs)
      if (isInt && (Number(strVal) > 2147483647 || strVal.length >= 10)) {
        isInt = false;
        isFloat = false;
      }
    }

    // Date check (very basic ISO or common date formats)
    if (isNaN(Date.parse(strVal)) || strVal.length < 5 || !isNaN(Number(strVal))) {
      isDate = false;
    }
  }

  // Determine Type
  let dataType = 'VARCHAR(255)';
  if (values.length > 0 && !forceVarchar) {
    if (isInt) dataType = 'INT';
    else if (isFloat) dataType = 'FLOAT';
    else if (isDate) dataType = 'DATE';
    else {
      // Find max length for VARCHAR
      const maxLen = Math.max(...values.map(v => String(v).length));
      if (maxLen > 255) {
        dataType = 'TEXT';
      }
    }
  } else if (values.length > 0 && forceVarchar) {
     const maxLen = Math.max(...values.map(v => String(v).length));
     if (maxLen > 255) {
       dataType = 'TEXT';
     }
  }

  // Infer Primary Key
  // Rule: Name implies ID, and all values are unique and not null
  let isPrimaryKey = false;
  if (isNotNull && values.length > 0 && values.length === data.length) {
    if (lowerName === 'id' || lowerName.endsWith('_id') || lowerName.endsWith('no')) {
      const uniqueValues = new Set(values);
      if (uniqueValues.size === values.length) {
        isPrimaryKey = true;
      }
    }
  }

  return {
    name: sanitizeIdentifier(columnName),
    originalName: columnName,
    type: dataType,
    isNotNull: isNotNull && !hasEmptyStrings,
    isPrimaryKey
  };
};

export const generateTableSQL = (tableName, data, columns, options = {}) => {
  if (!data || data.length === 0 || !columns || columns.length === 0) return '';
  
  const { mode = 'create', createIfNotExists = true } = options;
  const safeTableName = sanitizeIdentifier(tableName);
  const columnDefs = columns.map(c => analyzeColumn(c.accessor || c.header, data));
  
  let sql = `-- Table: ${safeTableName}\n`;
  
  // Create Table Statement (unless in append mode)
  if (mode !== 'append') {
    const createKeyword = createIfNotExists ? 'CREATE TABLE IF NOT EXISTS' : 'CREATE TABLE';
    sql += `${createKeyword} ${safeTableName} (\n`;
    
    const colStrings = columnDefs.map(col => {
      let def = `  ${col.name} ${col.type}`;
      if (col.isPrimaryKey) def += ' PRIMARY KEY';
      else if (col.isNotNull) def += ' NOT NULL';
      return def;
    });

    const hasPrimaryKey = columnDefs.some(col => col.isPrimaryKey);
    if (!hasPrimaryKey) {
      const pkName = columnDefs.some(c => c.name === 'id') ? 'id_pk' : 'id';
      colStrings.unshift(`  ${pkName} INT PRIMARY KEY AUTO_INCREMENT`);
    }
    
    sql += colStrings.join(',\n');
    sql += `\n);\n\n`;
  }

  // Insert Statements
  sql += `-- Data for ${safeTableName}\n`;
  for (const row of data) {
    const cols = [];
    const vals = [];
    
    for (const col of columnDefs) {
      const val = row[col.originalName];
      cols.push(col.name);
      
      if (val === null || val === undefined || val === '') {
        vals.push('NULL');
      } else if (col.type === 'INT' || col.type === 'FLOAT') {
        vals.push(Number(val));
      } else {
        vals.push(escapeString(val));
      }
    }
    
    sql += `INSERT INTO ${safeTableName} (${cols.join(', ')}) VALUES (${vals.join(', ')});\n`;
  }
  
  return sql + '\n';
};

export const generateFullDatabaseSQL = (parsedData, tableMapping = {}, options = {}) => {
  if (!parsedData) return '';
  
  let fullSql = `-- Database Export\n`;
  fullSql += `-- Generated at ${new Date().toISOString()}\n\n`;
  
  for (const section in parsedData) {
    const rawSection = parsedData[section];
    const dataArray = Array.isArray(rawSection)
      ? rawSection
      : (rawSection && typeof rawSection === 'object' ? [rawSection] : []);
    if (dataArray.length > 0) {
      // Find all unique keys across all objects
      const allKeys = new Set();
      dataArray.forEach(obj => {
        Object.keys(obj).forEach(key => allKeys.add(key));
      });
      
      const columns = Array.from(allKeys).map(key => ({ accessor: key, header: key }));
      const targetTableName = tableMapping[section] || section;
      fullSql += generateTableSQL(targetTableName, dataArray, columns, options);
    }
  }
  
  return fullSql;
};
