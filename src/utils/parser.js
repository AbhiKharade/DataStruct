export const parseData = (jsonInput) => {
  let textData = jsonInput;
  try {
    const data = JSON.parse(jsonInput);
    if (Array.isArray(data) && data.length > 0) {
      textData = data[0]?.text || JSON.stringify(data[0]);
    } else if (typeof data === 'object' && data !== null) {
      textData = data.text || JSON.stringify(data);
    }
  } catch (e) {
    textData = jsonInput;
  }

  if (!textData) {
    throw new Error("Invalid format: no text provided.");
  }

  try {
    return extractDynamicEntities(textData);
  } catch (e) {
    throw new Error("Failed to parse input: " + e.message);
  }
};

const splitCSV = (str) => {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < str.length; i++) {
    const char = str[i];
    if (char === '"' && str[i + 1] === '"') {
      current += '"';
      i++;
    } else if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
};

const extractDynamicEntities = (text) => {
  const lines = text.split('\n').map(l => l.trim()).filter(l => l);
  let rawSections = {};

  // 0. Auto-detect pure CSV format
  if (lines.length > 1 && lines[0].includes(',')) {
    const headerCols = splitCSV(lines[0]);
    if (headerCols.length > 2) {
      // Check if majority of lines have the same number of columns
      let validRows = 0;
      for (let i = 1; i < Math.min(lines.length, 10); i++) {
        if (splitCSV(lines[i]).length === headerCols.length) validRows++;
      }

      // If it looks like a CSV, parse the whole thing as a single dataset table
      if (validRows > 0 && (validRows / Math.min(lines.length - 1, 9)) >= 0.8) {
        const csvObjects = [];
        for (let i = 1; i < lines.length; i++) {
          const rowCols = splitCSV(lines[i]);
          if (rowCols.length === headerCols.length) {
            const obj = {};
            headerCols.forEach((h, idx) => {
              obj[h || `Column_${idx + 1}`] = rowCols[idx];
            });
            csvObjects.push(obj);
          }
        }
        rawSections["Extracted Dataset"] = csvObjects;
      }
    }
  }

  // If not a CSV, fallback to heuristic block parsing
  if (Object.keys(rawSections).length === 0) {
    let currentSection = "General";
    let currentObject = {};

    const flushObject = () => {
      if (Object.keys(currentObject).length > 0) {
        if (!rawSections[currentSection]) rawSections[currentSection] = [];
        rawSections[currentSection].push(currentObject);
        currentObject = {};
      }
    };

    lines.forEach(line => {
      // 1. Check for Section Headers
      if (line === line.toUpperCase() && !line.includes(':') && !line.includes('|') && line.length > 3 && !line.match(/(.*) enrolled in/i)) {
        flushObject();
        currentSection = line;
        return;
      }

      // 2. Relational data (heuristic for generic relations)
      const relationMatch = line.match(/(.*) (enrolled in|assigned to|works at|reports to) (.*) on (.*)/i);
      if (relationMatch) {
        if (!rawSections[currentSection]) rawSections[currentSection] = [];
        rawSections[currentSection].push({
          "Entity": relationMatch[1].trim(),
          "Action": relationMatch[2].trim(),
          "Target": relationMatch[3].trim(),
          "Date": relationMatch[4].trim()
        });
        return;
      }

      // 3. Tabular Data (Pipe-separated)
      if (line.includes('|')) {
        const parts = line.split('|').map(p => p.trim());
        const tabObj = {};
        parts.forEach((part, i) => {
          tabObj[`Column ${i + 1}`] = part;
        });
        if (!rawSections[currentSection]) rawSections[currentSection] = [];
        rawSections[currentSection].push(tabObj);
        return;
      }

      // 4. Key-Value pairs
      if (line.includes(':')) {
        const parts = line.split(':');
        const key = parts[0].trim();
        const val = parts.slice(1).join(':').trim();

        if (val === '') {
          flushObject();
          currentObject["ID / Label"] = key;
        } else {
          currentObject[key] = val;
        }
      } else {
        // 5. Plain text
        currentObject["Info"] = (currentObject["Info"] ? currentObject["Info"] + " " : "") + line;
      }
    });

    flushObject();
  }

  // Dynamic Semantic Analysis Pass
  const finalSections = {};

  // Generic semantic synonym dictionary for cross-domain matching
  const synonymDict = {
    'phone': 'Contact',
    'mobile': 'Contact',
    'cell': 'Contact',
    'telephone': 'Contact',
    'email': 'Email',
    'e-mail': 'Email',
    'mail': 'Email',
    'zip': 'Postal Code',
    'postal': 'Postal Code',
    'dept': 'Department',
    'department': 'Department',
    'id': 'Identifier',
    'identifier': 'Identifier',
    'no': 'Number',
    'num': 'Number'
  };

  Object.keys(rawSections).forEach(secKey => {
    const objects = rawSections[secKey];

    // Step 1: Collect all raw keys in this section
    const allKeys = new Set();
    objects.forEach(obj => Object.keys(obj).forEach(k => allKeys.add(k)));
    const uniqueKeys = Array.from(allKeys);

    // Step 2: Build a mapping from raw key -> canonical key
    const keyMap = {};
    uniqueKeys.forEach(rawKey => {
      const cleanKey = rawKey.toLowerCase().replace(/[^a-z0-9]/g, '');
      let canonical = rawKey.charAt(0).toUpperCase() + rawKey.slice(1); // Default formatting

      // Check generic dictionary
      for (const [syn, canon] of Object.entries(synonymDict)) {
        if (cleanKey === syn || cleanKey.includes(syn)) {
          canonical = canon;
          break;
        }
      }

      // Dynamic Prefix Clustering (e.g. "dept" and "department")
      // If we didn't find a dictionary match, check if this key is a substring of another key in the same section
      if (canonical === rawKey.charAt(0).toUpperCase() + rawKey.slice(1)) {
        uniqueKeys.forEach(otherKey => {
          if (rawKey !== otherKey) {
            const cleanOther = otherKey.toLowerCase().replace(/[^a-z0-9]/g, '');
            if (cleanKey.length >= 4 && cleanOther.length >= 4) {
              if (cleanOther.startsWith(cleanKey)) {
                // The other key is longer/more descriptive, use it as canonical
                canonical = otherKey.charAt(0).toUpperCase() + otherKey.slice(1);
              }
            }
          }
        });
      }

      keyMap[rawKey] = canonical;
    });

    // Step 3: Rebuild objects with canonical keys and dynamically format values
    const processedObjects = [];
    const seen = new Set();

    objects.forEach(obj => {
      const newObj = {};
      Object.keys(obj).forEach(rawKey => {
        const cKey = keyMap[rawKey];
        let val = obj[rawKey];

        // Dynamic Value Normalization
        if (typeof val === 'string') {
          const normalizedDate = attemptDateNormalization(val);
          if (normalizedDate !== val) {
            val = normalizedDate;
          } else {
            // Semantic value normalizations for dynamically recognized keys
            if (cKey === 'Department') {
              val = normalizeDepartment(val);
            } else if (cKey === 'Year') {
              val = normalizeYear(val);
            }
          }
        }

        newObj[cKey] = val;
      });

      // Deduplicate identical rows
      const str = JSON.stringify(newObj);
      if (!seen.has(str)) {
        seen.add(str);
        processedObjects.push(newObj);
      }
    });

    finalSections[secKey] = processedObjects;
  });

  return finalSections;
};

// Generic date auto-detector
const attemptDateNormalization = (str) => {
  if (!str || str.length < 5 || str.length > 25) return str;
  const cleanStr = str.trim().replace(/\s+/g, ' ');

  // Already ISO format
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleanStr)) return cleanStr;

  // Match DD/MM/YYYY, DD/MM/YY, or DD-MM-YYYY
  const dmMatch = cleanStr.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (dmMatch) {
    let [_, d, m, y] = dmMatch;
    if (y.length === 2) y = '20' + y; // Force 4-digit year
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // Match text dates like "14 August 2026" or "16-Aug-2026"
  if (/[a-zA-Z]/.test(cleanStr) && /\d/.test(cleanStr)) {
    const dParse = new Date(cleanStr.replace(/-/g, ' '));
    if (!isNaN(dParse.getTime()) && dParse.getFullYear() > 1900 && dParse.getFullYear() < 2100) {
      const y = dParse.getFullYear();
      const m = String(dParse.getMonth() + 1).padStart(2, '0');
      const d = String(dParse.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }
  return str;
};

const normalizeDepartment = (dept) => {
  const d = dept.toLowerCase().trim();
  if (d.includes('ai') || d.includes('artificial intelligence') || d.includes('ds') || d.includes('data science')) {
    return 'AI & DS';
  }
  if (d.includes('computer') || d.includes('comp')) {
    return 'Computer Engineering';
  }
  return dept;
};

const normalizeYear = (year) => {
  const y = String(year).toLowerCase().trim();
  if (y === 'first' || y.includes('1st') || y === '1') return 1;
  if (y === 'second' || y.includes('2nd') || y === '2') return 2;
  if (y === 'third' || y.includes('3rd') || y === '3') return 3;
  if (y === 'fourth' || y.includes('4th') || y === '4') return 4;

  if (y.includes('first') || y.includes('1')) return 1;
  if (y.includes('second') || y.includes('2')) return 2;
  if (y.includes('third') || y.includes('3')) return 3;
  if (y.includes('fourth') || y.includes('4')) return 4;

  const parsed = parseInt(y.replace(/[^0-9]/g, ''), 10);
  return isNaN(parsed) ? year : parsed;
};