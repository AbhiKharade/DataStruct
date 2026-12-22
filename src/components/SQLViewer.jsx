import React, { useState } from 'react';
import { Copy, Check, Download, Database } from 'lucide-react';

const SQLViewer = ({ sqlString }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(sqlString);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy', err);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([sqlString], { type: 'application/sql;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `full_database_dump.sql`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="table-wrapper glass-panel" style={{ display: 'flex', flexDirection: 'column', height: '100%', maxHeight: '600px' }}>
      <div className="viewer-header-bar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--accent-color)' }}>
          <Database size={20} />
          Relational Database Schema
        </h3>
        <div className="viewer-header-actions" style={{ display: 'flex', gap: '0.5rem' }}>
          <button 
            onClick={handleCopy} 
            style={{ background: 'rgba(255,255,255,0.1)', border: 'none', padding: '0.5rem 1rem', borderRadius: '4px', color: 'var(--text-primary)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
          >
            {copied ? <Check size={16} color="#2ecc71" /> : <Copy size={16} />}
            {copied ? 'Copied' : 'Copy SQL'}
          </button>
          <button 
            onClick={handleDownload}
            style={{ background: 'var(--accent-color)', border: 'none', padding: '0.5rem 1rem', borderRadius: '4px', color: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
          >
            <Download size={16} />
            Download .sql
          </button>
        </div>
      </div>
      
      <div style={{ 
        flex: 1, 
        minHeight: '160px',
        overflow: 'auto', 
        background: '#1e1e1e', 
        borderRadius: '8px', 
        padding: '1rem',
        border: '1px solid rgba(255,255,255,0.05)'
      }}>
        <pre style={{ margin: 0, fontFamily: 'monospace', fontSize: '0.88rem', color: '#e2e8f0', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
          <code>{sqlString && sqlString.trim() ? sqlString : '-- No SQL statements available for this extraction.'}</code>
        </pre>
      </div>
    </div>
  );
};

export default SQLViewer;
