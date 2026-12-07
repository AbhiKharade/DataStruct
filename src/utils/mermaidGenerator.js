import { analyzeColumn, sanitizeIdentifier } from './sqlGenerator.js';

export const generateMermaidER = (parsedData) => {
  if (!parsedData || Object.keys(parsedData).length === 0) return '';
  
  let erDiagram = '%%{init: {"er": {"layoutDirection": "LR"}}}%%\nerDiagram\n';

  const tables = Object.keys(parsedData).filter(section => parsedData[section] && parsedData[section].length > 0);
  const safeTables = tables.map(t => sanitizeIdentifier(t));
  const tableCols = {};

  for (let i = 0; i < tables.length; i++) {
    const section = tables[i];
    const safeTableName = safeTables[i];
    const dataArray = parsedData[section];
    
    erDiagram += `    ${safeTableName} {\n`;

    const allKeys = new Set();
    dataArray.forEach(obj => {
      Object.keys(obj).forEach(key => allKeys.add(key));
    });
    
    const columns = Array.from(allKeys).map(key => ({ accessor: key, header: key }));
    const columnDefs = columns.map(c => analyzeColumn(c.accessor || c.header, dataArray));
    
    tableCols[safeTableName] = columnDefs.map(c => c.name);
    
    const hasPrimaryKey = columnDefs.some(col => col.isPrimaryKey);
    if (!hasPrimaryKey) {
      const pkName = columnDefs.some(c => c.name === 'id') ? 'id_pk' : 'id';
      erDiagram += `        INT ${pkName} PK\n`;
    }

    for (const col of columnDefs) {
      // Mermaid type shouldn't contain spaces or brackets easily, so simplify it
      const simpleType = col.type.split('(')[0]; 
      let line = `        ${simpleType} ${col.name}`;
      if (col.isPrimaryKey) {
        line += ' PK';
      }
      erDiagram += `${line}\n`;
    }
    
    erDiagram += `    }\n`;
  }
  
  // Heuristic Relationship Guesser
  let foundAnyRelation = false;
  for (let i = 0; i < safeTables.length; i++) {
    const table2 = safeTables[i];
    for (const col of tableCols[table2]) {
      if (col.endsWith('_id') || col.endsWith('id')) {
        let potentialRef = col.replace(/_?id$/, '');
        if (potentialRef === '') continue; // column was just 'id'
        
        // Find matching table (singular or plural)
        const table1 = safeTables.find(t => t === potentialRef || t === potentialRef + 's' || t + 's' === potentialRef);
        if (table1 && table1 !== table2) {
          erDiagram += `    ${table1} ||--o{ ${table2} : references\n`;
          foundAnyRelation = true;
        }
      }
    }
  }

  // Fallback: Star Schema if no explicit foreign keys (common in document/resume extraction)
  if (!foundAnyRelation && safeTables.length > 1) {
    const rootTable = safeTables[0];
    for (let i = 1; i < safeTables.length; i++) {
      erDiagram += `    ${rootTable} ||--o{ ${safeTables[i]} : has\n`;
    }
  }
  
  return erDiagram;
};
