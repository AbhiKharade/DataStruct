/**
 * Relationship Validator
 * Detects relationships and checks for missing referenced entities/orphans.
 */

export const validateRelationships = (documentData, registry, normalizeEntity) => {
  const errors = [];
  const relationships = [];

  for (const [table, rows] of Object.entries(documentData)) {
    if (!Array.isArray(rows)) continue;

    const cols = rows.length > 0 ? Object.keys(rows[0]).map(c => c.toLowerCase()) : [];
    
    // Detect Enrollment-like join tables
    if (cols.some(c => c.includes('student')) && cols.some(c => c.includes('course'))) {
       relationships.push({
         from_table: table,
         from_column: cols.find(c => c.includes('student')),
         to_table: 'student', // Guessed parent table name
         to_column: 'id',
         cardinality: 'many-to-one'
       });
       relationships.push({
         from_table: table,
         from_column: cols.find(c => c.includes('course')),
         to_table: 'course', // Guessed parent table name
         to_column: 'id',
         cardinality: 'many-to-one'
       });
    }

    rows.forEach((row, idx) => {
      for (const [col, val] of Object.entries(row)) {
        if (!val) continue;
        const lowerCol = col.toLowerCase();

        // Check course references (single foreign key entities)
        if ((lowerCol === 'course' || lowerCol === 'subject' || lowerCol === 'course_name' || lowerCol === 'course_id') && !String(val).match(/^\d+$/)) {
           // Skip if the value is a list of multiple courses (comma-separated), long descriptive text, or coursework
           if (String(val).includes(',') || String(val).length > 40 || lowerCol.includes('coursework')) {
               continue;
           }

           const hasCourseTable = Object.keys(documentData).some(t => t.toLowerCase().includes('course') || t.toLowerCase().includes('subject'));
           
           if (!hasCourseTable && !table.toLowerCase().includes('course') && !table.toLowerCase().includes('subject')) {
               errors.push({
                   severity: "ERROR",
                   table: table,
                   column: col,
                   issue: "Missing referenced entity",
                   reason: `Course '${val}' is referenced but is missing from any course_information table.`
               });
           }
        }
      }
    });
  }

  // Deduplicate errors
  const uniqueErrors = [];
  const seen = new Set();
  for (const e of errors) {
      const str = `${e.table}-${e.column}-${e.reason}`;
      if (!seen.has(str)) {
          seen.add(str);
          uniqueErrors.push(e);
      }
  }

  return { errors: uniqueErrors, relationships };
};
