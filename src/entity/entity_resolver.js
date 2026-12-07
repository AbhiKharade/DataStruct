/**
 * Entity Resolver
 * Builds a global entity registry across the entire document to ensure
 * consistency and deduplicate fuzzy entries.
 */

export const resolveEntities = (documentData) => {
  const registry = {
    students: new Map(), // map normalized name -> raw values
    courses: new Map(),
    departments: new Map()
  };

  const normalizeEntity = (str) => {
    return String(str).toLowerCase().trim().replace(/\s+/g, ' ');
  };

  const addEntity = (map, rawVal) => {
    const norm = normalizeEntity(rawVal);
    if (!map.has(norm)) map.set(norm, { canonical: String(rawVal).trim(), occurrences: 1 });
    else map.get(norm).occurrences++;
    return norm;
  };

  for (const [table, rows] of Object.entries(documentData)) {
    if (!Array.isArray(rows)) continue;

    rows.forEach(row => {
      for (const [col, val] of Object.entries(row)) {
        if (!val) continue;
        const lowerCol = col.toLowerCase();
        
        if (lowerCol.includes('student') && !lowerCol.includes('id')) {
          addEntity(registry.students, val);
        } else if (lowerCol.includes('course') || lowerCol.includes('subject')) {
          if (!String(val).match(/^\d+$/)) { // don't add IDs
            addEntity(registry.courses, val);
          }
        } else if (lowerCol.includes('department') || lowerCol === 'dept') {
          addEntity(registry.departments, val);
        }
      }
    });
  }

  return {
    registry: {
      students: Array.from(registry.students.values()).map(v => v.canonical),
      courses: Array.from(registry.courses.values()).map(v => v.canonical),
      departments: Array.from(registry.departments.values()).map(v => v.canonical)
    },
    normalizeEntity
  };
};
