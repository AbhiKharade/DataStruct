import React, { useState, useRef, useEffect } from 'react';
import { Sparkles, FileText, Loader2, UploadCloud, Edit3 } from 'lucide-react';

const DataInput = ({ onProcessFiles, onProcessText, isProcessing }) => {
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [showManualInput, setShowManualInput] = useState(false);
  const [usePredefinedSchema, setUsePredefinedSchema] = useState(false);
  const [predefinedSchema, setPredefinedSchema] = useState('');
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [progress, setProgress] = useState(0);
  const [timeElapsed, setTimeElapsed] = useState(0);
  
  useEffect(() => {
    let interval;
    if (isProcessing) {
      setProgress(0);
      setTimeElapsed(0);
      
      interval = setInterval(() => {
        setTimeElapsed(prev => prev + 1);
        setProgress(prev => {
          const remaining = 99 - prev;
          const step = remaining * 0.05; 
          const next = prev + step;
          return next >= 99 ? 99 : next;
        });
      }, 1000);
    } else {
      setProgress(0);
      setTimeElapsed(0);
    }
    return () => clearInterval(interval);
  }, [isProcessing]);

  const renderProgressIndicator = () => {
    if (!isProcessing) return null;
    const radius = 24;
    const circumference = 2 * Math.PI * radius;
    const strokeDashoffset = circumference - (progress / 100) * circumference;
    
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', background: 'rgba(99, 102, 241, 0.1)', border: '1px solid rgba(99, 102, 241, 0.3)', padding: '1.5rem', borderRadius: '12px', marginTop: '1rem' }}>
        <div style={{ position: 'relative', width: '60px', height: '60px', flexShrink: 0 }}>
          <svg width="60" height="60" viewBox="0 0 60 60">
            <circle cx="30" cy="30" r={radius} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="6" />
            <circle 
              cx="30" cy="30" r={radius} 
              fill="none" 
              stroke="var(--accent-color)" 
              strokeWidth="6" 
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              style={{ transition: 'stroke-dashoffset 1s linear', transform: 'rotate(-90deg)', transformOrigin: '50% 50%' }}
            />
          </svg>
          <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.9rem', fontWeight: 'bold' }}>
            {Math.round(progress)}%
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <h4 style={{ margin: 0, color: 'var(--accent-color)', fontSize: '1.1rem' }}>Extracting & Validating Data...</h4>
          <span style={{ fontSize: '0.95rem', color: 'var(--text-secondary)', marginTop: '0.4rem' }}>
            Time elapsed: {Math.floor(timeElapsed / 60)}:{(timeElapsed % 60).toString().padStart(2, '0')}
            <br/>
            {progress > 85 ? "Finalizing relationships..." : progress > 50 ? "Processing with AI Model..." : "Reading and extracting text..."}
          </span>
        </div>
      </div>
    );
  };
  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);

  const handleProcessTextClick = () => {
    setError('');
    if (!input.trim()) {
      setError('Please enter some text or JSON data.');
      return;
    }
    onProcessText(input, usePredefinedSchema ? predefinedSchema : null);
  };

  const handleFileUpload = (event) => {
    let files = Array.from(event.target.files);
    if (!files.length) return;

    processFiles(files);

    if (fileInputRef.current) fileInputRef.current.value = '';
    if (folderInputRef.current) folderInputRef.current.value = '';
  };

  const processFiles = (filesArray) => {
    // Filter out common system files that might be in folders
    let filteredFiles = filesArray.filter(file => {
      if (file.name === '.DS_Store' || file.name.startsWith('._')) return false;
      if (!file.type && file.size === 0) return false; // likely a directory slipping through
      return true;
    });

    if (!filteredFiles.length) {
      setError('No valid files found in the selection.');
      return;
    }

    setError('');
    
    // Prevent duplicate files from being added
    setSelectedFiles(prev => {
      const existingNames = new Set(prev.map(f => f.webkitRelativePath || f.name));
      const newFiles = filteredFiles.filter(f => !existingNames.has(f.webkitRelativePath || f.name));
      return [...prev, ...newFiles];
    });
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (!isProcessing) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    setIsDragging(false);
    
    if (isProcessing) return;

    const items = Array.from(e.dataTransfer.items);
    let files = [];

    const processEntry = async (entry) => {
      if (entry.isFile) {
        const file = await new Promise(resolve => entry.file(resolve));
        files.push(file);
      } else if (entry.isDirectory) {
        const dirReader = entry.createReader();
        let allEntries = [];
        
        const readAllEntries = async () => {
          const entries = await new Promise(resolve => dirReader.readEntries(resolve));
          if (entries.length > 0) {
            allEntries.push(...entries);
            await readAllEntries();
          }
        };
        
        await readAllEntries();
        for (let i = 0; i < allEntries.length; i++) {
          await processEntry(allEntries[i]);
        }
      }
    };

    for (let item of items) {
      if (item.kind === 'file') {
        const entry = item.webkitGetAsEntry();
        if (entry) {
          await processEntry(entry);
        } else {
          files.push(item.getAsFile());
        }
      }
    }

    processFiles(files);
  };

  const handleProcessSelectedFile = () => {
    if (!selectedFiles.length) return;
    onProcessFiles(selectedFiles, usePredefinedSchema ? predefinedSchema : null);
  };

  return (
    <div className="glass-panel input-group" style={{ display: 'flex', flexDirection: 'column', gap: '1rem', alignItems: 'center', padding: '3rem 2rem' }}>
      
      {/* Main UI or Selected File View */}
      {selectedFiles.length === 0 ? (
        <>
          {/* Upload Zone */}
          <div 
            style={{ 
              border: `2px dashed ${isDragging ? 'var(--primary-color)' : 'var(--accent-color)'}`, 
              borderRadius: '12px', 
              padding: '3rem 2rem', 
              width: '100%', 
              textAlign: 'center',
              cursor: isProcessing ? 'not-allowed' : 'default',
              background: isDragging ? 'rgba(99, 102, 241, 0.15)' : 'rgba(99, 102, 241, 0.05)',
              transition: 'all 0.3s ease',
              opacity: isProcessing ? 0.7 : 1
            }}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            <input 
              type="file" 
              multiple
              accept="image/png, image/jpeg, image/jpg, image/bmp, .jfif, application/pdf, application/msword, application/vnd.openxmlformats-officedocument.wordprocessingml.document, application/vnd.ms-excel, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, text/csv, text/plain, application/json"
              onChange={handleFileUpload}
              style={{ display: 'none' }}
              ref={fileInputRef}
              disabled={isProcessing}
            />
            <input 
              type="file" 
              multiple
              webkitdirectory="true"
              directory="true"
              onChange={handleFileUpload}
              style={{ display: 'none' }}
              ref={folderInputRef}
              disabled={isProcessing}
            />
            
            {isProcessing ? (
              renderProgressIndicator()
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem' }}>
                <UploadCloud size={48} color="var(--accent-color)" style={{ transform: isDragging ? 'scale(1.1)' : 'scale(1)', transition: 'transform 0.2s ease' }} />
                <h3>Drag & Drop Documents or Folders</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
                  Drop your files here directly, or{' '}
                  <span 
                    style={{ color: 'var(--primary-color)', cursor: 'pointer', textDecoration: 'underline' }}
                    onClick={() => !isProcessing && fileInputRef.current?.click()}
                  >
                    browse files
                  </span>
                  {' '}or{' '}
                  <span 
                    style={{ color: 'var(--primary-color)', cursor: 'pointer', textDecoration: 'underline' }}
                    onClick={() => !isProcessing && folderInputRef.current?.click()}
                  >
                    browse folder
                  </span>
                  .
                </p>
              </div>
            )}
          </div>

          {error && <div className="error-msg" style={{ width: '100%' }}>{error}</div>}
        </>
      ) : (
        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1.5rem', background: 'rgba(255,255,255,0.02)', padding: '2rem', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.1)' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem', flexDirection: 'column' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
              <FileText size={32} color="var(--accent-color)" />
              <h3 style={{ margin: 0 }}>Selected Document{selectedFiles.length > 1 ? 's' : ''}</h3>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', maxHeight: '250px', overflowY: 'auto', paddingRight: '0.5rem' }}>
              {selectedFiles.map((file, idx) => (
                <div key={idx} style={{ background: 'rgba(255,255,255,0.1)', padding: '0.25rem 0.75rem', borderRadius: '16px', fontSize: '0.9rem', wordBreak: 'break-all' }}>
                  {file.webkitRelativePath || file.name}
                </div>
              ))}
            </div>
          </div>

          {/* Predefined Schema Section */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', background: 'rgba(0,0,0,0.2)', padding: '1.5rem', borderRadius: '8px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer', fontWeight: 'bold', fontSize: '1.1rem' }}>
              <input 
                type="checkbox" 
                checked={usePredefinedSchema} 
                onChange={(e) => setUsePredefinedSchema(e.target.checked)} 
                disabled={isProcessing}
                style={{ width: '20px', height: '20px' }}
              />
              Do you have a predefined schema? (Optional)
            </label>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.9rem', paddingLeft: '2rem' }}>
              If you already have a database schema, provide it below. We will strictly map the document data into your schema.
            </p>
            
            {usePredefinedSchema && (
              <textarea
                className="textarea-input"
                placeholder="Paste your schema here (e.g., SQL CREATE TABLE statements or JSON)..."
                value={predefinedSchema}
                onChange={(e) => setPredefinedSchema(e.target.value)}
                disabled={isProcessing}
                style={{ minHeight: '120px', fontSize: '0.9rem', marginTop: '1rem' }}
              />
            )}
          </div>

          {isProcessing && renderProgressIndicator()}

          <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
            <button 
              className="btn-primary" 
              onClick={handleProcessSelectedFile}
              disabled={isProcessing}
              style={{ flex: 1, justifyContent: 'center' }}
            >
              {isProcessing ? <Loader2 size={18} className="spin" /> : <Sparkles size={18} />}
              {isProcessing ? 'Processing...' : 'Proceed with Extraction'}
            </button>
            
            <button 
              className="btn-secondary" 
              onClick={() => {
                setSelectedFiles([]);
                setUsePredefinedSchema(false);
                setPredefinedSchema('');
              }}
              disabled={isProcessing}
            >
              Cancel
            </button>
          </div>
          {error && <div className="error-msg">{error}</div>}
        </div>
      )}

      {/* Manual Input Section */}
      {selectedFiles.length === 0 && (
        <button 
          className="btn-secondary"
          style={{ marginTop: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
          onClick={() => setShowManualInput(!showManualInput)}
        >
          <Edit3 size={16} />
          {showManualInput ? "Hide Manual Input" : "Or paste raw text manually"}
        </button>
      )}

      {selectedFiles.length === 0 && showManualInput && (
        <div style={{ width: '100%', marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="input-header" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <FileText size={20} color="var(--accent-color)" />
            <label className="input-label">Raw Text / CSV / JSON</label>
          </div>
          
          <textarea
            className="textarea-input"
            placeholder="Paste your unstructured text, CSV, or JSON here..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={isProcessing}
            style={{ minHeight: '150px' }}
          />
          
          {isProcessing && renderProgressIndicator()}

          <button 
            className="btn-primary" 
            onClick={handleProcessTextClick}
            disabled={isProcessing}
            style={{ width: '100%', justifyContent: 'center', marginTop: isProcessing ? '0.5rem' : '0' }}
          >
            {isProcessing ? <Loader2 size={18} className="spin" /> : <Sparkles size={18} />}
            Extract Data from Text
          </button>
        </div>
      )}
    </div>
  );
};

export default DataInput;
