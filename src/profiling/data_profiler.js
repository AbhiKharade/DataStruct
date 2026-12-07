/**
 * Data Profiler & Normalizer
 * Analyzes actual data, returns structured evidence, and applies safe normalizations.
 */

export const profileData = (documentData) => {
  const profiles = {};
  const normalizedData = JSON.parse(JSON.stringify(documentData)); // Deep copy

  for (const [tableName, rows] of Object.entries(normalizedData)) {
    profiles[tableName] = {};
    if (!Array.isArray(rows) || rows.length === 0) continue;

    // Get all unique columns
    const columns = new Set();
    rows.forEach(row => Object.keys(row).forEach(k => columns.add(k)));

    columns.forEach(colName => {
      const { profile, updatedRows } = profileColumnAndNormalize(colName, rows);
      profiles[tableName][colName] = profile;
      
      // Apply normalizations back to the table
      updatedRows.forEach((row, idx) => {
        normalizedData[tableName][idx][colName] = row[colName];
      });
    });
  }

  return { profiles, normalizedData };
};

const profileColumnAndNormalize = (colName, rows) => {
  let nullCount = 0;
  const values = [];

  for (const row of rows) {
    const val = row[colName];
    if (val === null || val === undefined || String(val).trim() === '') {
      nullCount++;
    } else {
      values.push(val);
    }
  }

  const uniqueValues = new Set(values);
  const sampleValues = Array.from(uniqueValues).slice(0, 5);
  
  // Deterministic value-based type detection
  const detection = detectType(colName, values);
  
  // Apply normalization if applicable
  const updatedRows = rows.map(row => {
    const newRow = { ...row };
    const val = newRow[colName];
    if (val !== null && val !== undefined && String(val).trim() !== '') {
       if (detection.detected_pattern === 'academic_year') {
           // Extract the number
           const match = String(val).match(/\d+/);
           if (match) newRow[colName] = parseInt(match[0], 10);
       } else if (detection.detected_pattern === 'boolean') {
           const lVal = String(val).toLowerCase();
           newRow[colName] = ['true', 'yes', '1', 'pass'].includes(lVal) ? 1 : 0;
       } else if (detection.candidate_type === 'VARCHAR') {
           // Trim whitespace
           newRow[colName] = String(val).trim();
       }
    }
    return newRow;
  });

  return {
    profile: {
      column: colName,
      sample_values: sampleValues,
      total_count: rows.length,
      null_count: nullCount,
      unique_count: uniqueValues.size,
      unique_percentage: values.length > 0 ? (uniqueValues.size / values.length) * 100 : 0,
      detected_pattern: detection.detected_pattern,
      candidate_type: detection.candidate_type,
      confidence: detection.confidence,
      reason: detection.reason
    },
    updatedRows
  };
};

const detectType = (colName, values) => {
  if (values.length === 0) {
    return { candidate_type: 'VARCHAR(255)', detected_pattern: 'empty', confidence: 1.0, reason: 'Empty column' };
  }

  let isInt = true;
  let isFloat = true;
  let isDate = true;
  let isBoolean = true;
  let hasStrongBooleanTerm = false;
  let looksLikePhone = true;
  let looksLikeYear = true;
  let looksLikeIdentifierText = true;
  let isUrl = true;
  
  for (const val of values) {
    const strVal = String(val).trim();
    const lowerVal = strVal.toLowerCase();
    const numVal = Number(strVal);

    if (!/^[A-Za-z]+\s*\d+$/.test(strVal)) looksLikeIdentifierText = false;
    if (!['true', 'false', 'yes', 'no', '1', '0', 'pass', 'fail'].includes(lowerVal)) isBoolean = false;
    if (['true', 'false', 'yes', 'no', 'pass', 'fail'].includes(lowerVal)) hasStrongBooleanTerm = true;
    if (!/^https?:\/\//.test(strVal)) isUrl = false;

    if (isNaN(numVal) || strVal === '') {
      isInt = false;
      isFloat = false;
    } else {
      if (!Number.isInteger(numVal)) isInt = false;
      if (strVal.length > 1 && strVal.startsWith('0') && !strVal.startsWith('0.')) {
        isInt = false;
        isFloat = false;
      }
    }

    if (!/^\+?\d{9,15}$/.test(strVal.replace(/[\s-()]/g, ''))) looksLikePhone = false;
    if (!/^(19|20)\d{2}$/.test(strVal) && !['1', '2', '3', '4'].includes(strVal) && !/year \d/i.test(strVal)) looksLikeYear = false;
    if (isNaN(Date.parse(strVal)) || strVal.length < 5 || !isNaN(Number(strVal))) isDate = false;
  }

  if (looksLikeIdentifierText || colName.toLowerCase() === 'identifier') {
     return { candidate_type: 'VARCHAR(50)', detected_pattern: 'textual_identifier', confidence: 0.95, reason: 'Values contain textual prefix and numeric suffix' };
  }

  if (looksLikePhone || colName.toLowerCase().includes('phone') || colName.toLowerCase().includes('contact') || colName.toLowerCase().includes('mobile')) {
    return { candidate_type: 'VARCHAR(50)', detected_pattern: 'phone_number', confidence: 0.99, reason: 'Phone number pattern detected (leading zeros/lengths preserved)' };
  }

  if (looksLikeYear || colName.toLowerCase().includes('year')) {
    return { candidate_type: 'INT', detected_pattern: 'academic_year', confidence: 0.95, reason: 'Academic year detected (normalizing to INT)' };
  }

  const isSemanticBoolean = colName.toLowerCase().startsWith('is_') || colName.toLowerCase().startsWith('has_');
  if (isBoolean && (hasStrongBooleanTerm || isSemanticBoolean)) {
      return { candidate_type: 'BOOLEAN', detected_pattern: 'boolean', confidence: 0.99, reason: 'Boolean/Binary terms or semantic name detected' };
  }

  if (isUrl) return { candidate_type: 'VARCHAR(500)', detected_pattern: 'url', confidence: 0.99, reason: 'HTTP URLs detected' };
  if (isDate) return { candidate_type: 'DATE', detected_pattern: 'date', confidence: 0.90, reason: 'Date pattern detected' };
  
  if (isInt) {
     const maxVal = Math.max(...values.map(v => Number(v)));
     if (maxVal > 2147483647) return { candidate_type: 'BIGINT', detected_pattern: 'large_integer', confidence: 0.99, reason: 'Large integer limits exceeded' };
     return { candidate_type: 'INT', detected_pattern: 'integer', confidence: 0.95, reason: 'Standard integer values detected' };
  }
  
  if (isFloat) return { candidate_type: 'FLOAT', detected_pattern: 'decimal', confidence: 0.95, reason: 'Decimal values detected' };

  const maxLen = Math.max(...values.map(v => String(v).length));
  if (maxLen > 255) return { candidate_type: 'TEXT', detected_pattern: 'long_text', confidence: 0.99, reason: 'Values exceed 255 characters' };
  return { candidate_type: `VARCHAR(${Math.max(50, Math.ceil(maxLen / 10) * 10)})`, detected_pattern: 'text', confidence: 0.90, reason: 'Standard textual values detected' };
};
