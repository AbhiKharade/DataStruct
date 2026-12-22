import React, { useState } from 'react';
import { Copy, Check, Download, Database } from 'lucide-react';
import { generateTableSQL } from '../utils/sqlGenerator';

const DataTable = ({ columns, data, tableName = 'data' }) => {
  const [copied, setCopied] = useState(false);

  if (!data || data.length === 0) {
    return (
      <div className="empty-state">
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10"></circle>
          <line x1="12" y1="8" x2="12" y2="12"></line>
          <line x1="12" y1="16" x2="12.01" y2="16"></line>
        </svg>
        <p>No data available for this section.</p>
      </div>
    );
  }

  // Generate CSV content
  const generateCSV = () => {
    const header = columns.map(col => `"${col.header}"`).join(',');
    const rows = data.map(row => 
      columns.map(col => {
        const val = row[col.accessor] || '';
        // Escape quotes
        return `"${String(val).replace(/"/g, '""')}"`;
      }).join(',')
    );
    return [header, ...rows].join('\n');
  };

  const handleCopy = async () => {
    const csv = generateCSV();
    try {
      await navigator.clipboard.writeText(csv);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy', err);
    }
  };

  const downloadFile = (content, filename, type) => {
    const blob = new Blob([content], { type });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadCSV = () => {
    const csv = generateCSV();
    downloadFile(csv, `${tableName}_export.csv`, 'text/csv;charset=utf-8;');
  };

  const handleDownloadSQL = () => {
    const sql = generateTableSQL(tableName, data, columns);
    downloadFile(sql, `${tableName}_schema.sql`, 'application/sql;charset=utf-8;');
  };

  return (
    <div className="table-wrapper glass-panel">
      <div className="table-actions-bar" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginBottom: '1rem' }}>
        <button 
          onClick={handleCopy} 
          style={{ background: 'rgba(255,255,255,0.1)', border: 'none', padding: '0.5rem 1rem', borderRadius: '4px', color: 'var(--text-primary)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          {copied ? <Check size={16} color="#2ecc71" /> : <Copy size={16} />}
          {copied ? 'Copied CSV' : 'Copy CSV'}
        </button>
        <button 
          onClick={handleDownloadCSV}
          style={{ background: 'rgba(255,255,255,0.1)', border: 'none', padding: '0.5rem 1rem', borderRadius: '4px', color: 'var(--text-primary)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          <Download size={16} />
          CSV
        </button>
        <button 
          onClick={handleDownloadSQL}
          style={{ background: 'var(--accent-color)', border: 'none', padding: '0.5rem 1rem', borderRadius: '4px', color: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          <Database size={16} />
          Export SQL
        </button>
      </div>
      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              {columns.map((col, idx) => (
                <th key={idx}>{col.header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {columns.map((col, colIndex) => {
                  const val = row[col.accessor];
                  return (
                    <td key={colIndex}>
                      {col.render ? col.render(val, row) : val}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default DataTable;
