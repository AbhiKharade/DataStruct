import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import DataInput from './components/DataInput';
import DataTable from './components/DataTable';
import SQLViewer from './components/SQLViewer';
import ERDiagramViewer from './components/ERDiagramViewer';
import { generateMermaidER } from './utils/mermaidGenerator';
import { 
  LayoutList, Database, ArrowLeft, Network, 
  Home, History, User, Settings, LogOut, FileText 
} from 'lucide-react';
import './index.css';

function Dashboard() {
  const navigate = useNavigate();
  const [activeModule, setActiveModule] = useState('extraction'); // 'extraction', 'history', 'profile', 'settings'
  
  // Extraction State
  const [currentView, setCurrentView] = useState('input');
  const [resultsMode, setResultsMode] = useState('tables');
  const [parsedData, setParsedData] = useState(null);
  const [pipelineLog, setPipelineLog] = useState(null);
  const [finalSQLString, setFinalSQLString] = useState('');
  const [activeTab, setActiveTab] = useState('');
  const [parseError, setParseError] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  
  // Correction State
  const [originalInput, setOriginalInput] = useState('');
  const [isEditingData, setIsEditingData] = useState(false);
  const [editingJsonStr, setEditingJsonStr] = useState('');
  const [feedbackReason, setFeedbackReason] = useState('');
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);
  const [feedbackSuccess, setFeedbackSuccess] = useState(false);

  // Profile State
  const [profileData, setProfileData] = useState({
    name: 'Admin User',
    email: 'admin@datastruct.com',
    avatar: null
  });
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editProfileData, setEditProfileData] = useState({ name: 'Admin User', email: 'admin@datastruct.com', avatar: null });

  // Settings State
  const [settings, setSettings] = useState({ emailNotifications: true, darkMode: true });
  const [apiKey, setApiKey] = useState('');

  // History State
  const [extractionHistory, setExtractionHistory] = useState([]);

  useEffect(() => {
    let currentEmail = 'admin@datastruct.com';
    
    // Load profile from local storage on mount
    const savedProfile = localStorage.getItem('datastruct_profile');
    if (savedProfile) {
      try {
        const parsed = JSON.parse(savedProfile);
        if (parsed.email) currentEmail = parsed.email;
        setProfileData(parsed);
        setEditProfileData(parsed);
      } catch (e) {
        console.error("Failed to parse profile", e);
      }
    }

    // Load history from Postgres API
    fetch(`http://localhost:8000/history/user/${currentEmail}`)
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) setExtractionHistory(data);
        else setExtractionHistory([]);
      })
      .catch(err => {
        console.error("Failed to fetch history from DB", err);
        setExtractionHistory([]);
      });

    // Load settings from local storage
    const savedSettings = localStorage.getItem('datastruct_settings');
    if (savedSettings) {
      try { setSettings(JSON.parse(savedSettings)); } catch(e) {}
    }
    
    // Load custom API key
    const savedKey = localStorage.getItem('datastruct_api_key');
    if (savedKey) setApiKey(savedKey);
  }, []);

  useEffect(() => {
    if (settings.darkMode) {
      document.body.classList.remove('light-theme');
    } else {
      document.body.classList.add('light-theme');
    }
  }, [settings.darkMode]);

  const toggleSetting = (key) => {
    const newSettings = { ...settings, [key]: !settings[key] };
    setSettings(newSettings);
    localStorage.setItem('datastruct_settings', JSON.stringify(newSettings));
  };

  const fullMermaidString = parsedData ? generateMermaidER(parsedData) : '';

  const saveToHistory = async (data) => {
    // Optimistic UI update
    const newEntry = {
      id: Date.now(),
      date: new Date().toLocaleString(),
      tables: Object.keys(data).length,
      data: data
    };
    const updatedHistory = [newEntry, ...extractionHistory].slice(0, 50);
    setExtractionHistory(updatedHistory);
    
    // Save to Database
    try {
      await fetch('http://localhost:8000/history/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: profileData.email, data: data })
      });
    } catch (err) {
      console.error("Failed to save history to DB", err);
    }
  };

  const handleAvatarUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setEditProfileData({ ...editProfileData, avatar: reader.result });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSaveProfile = () => {
    setProfileData(editProfileData);
    localStorage.setItem('datastruct_profile', JSON.stringify(editProfileData));
    setIsEditingProfile(false);
  };

  const handleProcessFiles = async (files, predefinedSchema = null) => {
    try {
      setParseError('');
      setIsProcessing(true);
      
      const formData = new FormData();
      if (files && files.length) {
        Array.from(files).forEach(file => {
          formData.append('files', file);
        });
      }
      
      if (predefinedSchema) {
        formData.append('predefinedSchema', predefinedSchema);
      }
      if (apiKey) {
        formData.append('customApiKey', apiKey);
      }

      const response = await fetch('http://localhost:8000/process-document', {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();

      if (data.status === 'success') {
        setParsedData(data.document_data);
        setOriginalInput(data.original_input || '');
        setPipelineLog(data.log);
        setFinalSQLString(data.finalSQL);
        
        saveToHistory(data.document_data);

        const sections = Object.keys(data.document_data || {});
        if (sections.length > 0) setActiveTab(sections[0]);
        setCurrentView('results');
        setShowErrors(false);
      } else {
        throw new Error(data.error || data.message || "Unknown error processing document.");
      }
      
    } catch (e) {
      console.error(e);
      setParseError(e.message);
    } finally {
      setIsProcessing(false);
    }
  };

  const submitCorrection = async () => {
    try {
      setParseError('');
      const correctedData = JSON.parse(editingJsonStr);
      setIsSubmittingFeedback(true);
      
      const payload = {
        original_input: originalInput || "Missing original input",
        bad_output: parsedData,
        corrected_output: correctedData,
        failure_reason: feedbackReason
      };

      const res = await fetch('http://localhost:8000/feedback/correct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) throw new Error("Failed to submit feedback");

      setParsedData(correctedData);
      setFeedbackSuccess(true);
      setTimeout(() => {
        setIsEditingData(false);
        setFeedbackSuccess(false);
      }, 1500);

    } catch (e) {
      setParseError("Invalid JSON or API error: " + e.message);
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  const handleProcessText = (text, predefinedSchema = null) => {
    const blob = new Blob([text], { type: 'text/plain' });
    const file = new File([blob], 'manual_input.txt');
    handleProcessFiles([file], predefinedSchema);
  };

  const generateColumns = (dataArray) => {
    if (!dataArray || dataArray.length === 0) return [];
    
    const allKeys = new Set();
    dataArray.forEach(obj => {
      Object.keys(obj).forEach(key => allKeys.add(key));
    });

    return Array.from(allKeys).map(key => ({
      header: key,
      accessor: key,
      render: (val) => {
        if (typeof val === 'string' && val.toLowerCase() === 'pass') {
          return <span className="status-badge pass">{val}</span>;
        }
        if (typeof val === 'string' && val.toLowerCase() === 'fail') {
          return <span className="status-badge fail">{val}</span>;
        }
        if (typeof val === 'object' && val !== null) {
          return JSON.stringify(val);
        }
        return val;
      }
    }));
  };

  const renderSidebar = () => (
    <div className="sidebar">
      <div className="sidebar-header">
        <Database className="brand-icon" size={24} color="var(--accent-color)" />
        <h2>DataStruct</h2>
      </div>
      
      <div className="sidebar-nav">
        <button className={`sidebar-item ${activeModule === 'extraction' ? 'active' : ''}`} onClick={() => setActiveModule('extraction')}>
          <Home size={18} /> Extraction
        </button>
        <button className={`sidebar-item ${activeModule === 'history' ? 'active' : ''}`} onClick={() => setActiveModule('history')}>
          <History size={18} /> History
        </button>
        <button className={`sidebar-item ${activeModule === 'profile' ? 'active' : ''}`} onClick={() => setActiveModule('profile')}>
          <User size={18} /> Profile
        </button>
        <button className={`sidebar-item ${activeModule === 'settings' ? 'active' : ''}`} onClick={() => setActiveModule('settings')}>
          <Settings size={18} /> Settings
        </button>
      </div>

      <div style={{ marginTop: 'auto' }}>
        <button className="sidebar-item" onClick={() => navigate('/')} style={{ color: '#e74c3c' }}>
          <LogOut size={18} /> Logout
        </button>
      </div>
    </div>
  );

  const renderExtraction = () => (
    <div className="app-container" style={{ margin: 0, padding: 0 }}>
      <header className="header" style={{ position: 'relative', textAlign: 'left', marginBottom: '2rem' }}>
        <h1 style={{ fontSize: '2rem' }}>Dynamic Data Extraction</h1>
        <p>Intelligently parse ANY unstructured text into structured tables</p>
      </header>

      {currentView === 'input' ? (
        <>
          <DataInput onProcessFiles={handleProcessFiles} onProcessText={handleProcessText} isProcessing={isProcessing} />
          {parseError && <div className="error-msg">{parseError}</div>}
        </>
      ) : (
        <div className="results-view">
          <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
            <button 
              className="btn-secondary" 
              onClick={() => {
                setCurrentView('input');
                setResultsMode('tables');
                setParsedData(null);
              }}
              style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
            >
              <ArrowLeft size={16} />
              Back to Data Input
            </button>
            <button
              className="btn-primary"
              onClick={() => {
                setEditingJsonStr(JSON.stringify(parsedData, null, 2));
                setFeedbackReason('');
                setFeedbackSuccess(false);
                setIsEditingData(true);
              }}
              style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
            >
              Edit & Submit Correction
            </button>
          </div>

          {parsedData && Object.keys(parsedData).length > 0 ? (
            <div>
              {/* Validation Summary Bar */}
              {pipelineLog && (
                 <div style={{ background: 'rgba(0,0,0,0.2)', padding: '1rem', borderRadius: '8px', marginBottom: '1rem', display: 'flex', gap: '2rem', flexWrap: 'wrap' }}>
                   <div>
                     <strong>Validation Status:</strong> 
                     <span className={pipelineLog.validation_status === 'FAILED' ? 'fail' : pipelineLog.validation_status === 'WARNING' ? 'warning' : 'pass'} style={{ marginLeft: '0.5rem', fontWeight: 'bold' }}>
                       {pipelineLog.validation_status || 'UNKNOWN'}
                     </span>
                   </div>
                   <div><strong>Repair Attempts:</strong> {pipelineLog.repair_attempts}</div>
                   <div 
                     style={{ cursor: pipelineLog.errors?.length > 0 ? 'pointer' : 'default' }}
                     onClick={() => { if(pipelineLog.errors?.length > 0) setShowErrors(!showErrors); }}
                   >
                     <strong>Errors:</strong> <span className={pipelineLog.errors?.length > 0 ? 'fail' : 'pass'} style={{ textDecoration: pipelineLog.errors?.length > 0 ? 'underline' : 'none' }}>{pipelineLog.errors?.length || 0}</span>
                   </div>
                   <div><strong>Warnings:</strong> <span className={pipelineLog.warnings?.length > 0 ? 'warning' : 'pass'}>{pipelineLog.warnings?.length || 0}</span></div>
                   <div>
                     <strong>DB Insertion:</strong> 
                     <span className={pipelineLog.database_insertion_status === 'Success' ? 'pass' : 'fail'} style={{ marginLeft: '0.5rem' }}>
                       {pipelineLog.database_insertion_status || 'Pending'}
                     </span>
                   </div>
                 </div>
              )}

              {showErrors && pipelineLog.errors?.length > 0 && (
                <div style={{ background: 'rgba(255,0,0,0.1)', border: '1px solid #ff4d4f', padding: '1rem', borderRadius: '8px', marginBottom: '1rem' }}>
                  <h3 style={{ color: '#ff4d4f', marginTop: 0, marginBottom: '0.5rem' }}>Error Details</h3>
                  <ul style={{ margin: 0, paddingLeft: '1.5rem', color: '#ffccc7' }}>
                    {pipelineLog.errors.map((err, i) => (
                      <li key={i} style={{ marginBottom: '0.5rem' }}>
                        <strong>{err.issue}:</strong> {err.reason}
                        {err.suggested_correction ? ` (Fix: ${err.suggested_correction})` : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div style={{ display: 'flex', gap: '1rem', marginBottom: '2rem', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '1rem' }}>
                <button
                  className={`tab-btn ${resultsMode === 'tables' ? 'active' : ''}`}
                  onClick={() => setResultsMode('tables')}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.1rem', padding: '0.75rem 1.5rem' }}
                >
                  <LayoutList size={20} />
                  View Tables
                </button>
                <button
                  className={`tab-btn ${resultsMode === 'database' ? 'active' : ''}`}
                  onClick={() => setResultsMode('database')}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.1rem', padding: '0.75rem 1.5rem' }}
                >
                  <Database size={20} />
                  View SQL Database
                </button>
                <button
                  className={`tab-btn ${resultsMode === 'diagram' ? 'active' : ''}`}
                  onClick={() => setResultsMode('diagram')}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.1rem', padding: '0.75rem 1.5rem' }}
                >
                  <Network size={20} />
                  View ER Diagram
                </button>
              </div>

              {resultsMode === 'tables' && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <div className="tabs-container" style={{ margin: 0, overflowX: 'auto' }}>
                      {Object.keys(parsedData).map(section => (
                        <button
                          key={section}
                          className={`tab-btn ${activeTab === section ? 'active' : ''}`}
                          onClick={() => setActiveTab(section)}
                          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', whiteSpace: 'nowrap' }}
                        >
                          <LayoutList size={16} />
                          {section}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    {activeTab && parsedData[activeTab] && (
                      <DataTable 
                        columns={generateColumns(parsedData[activeTab])} 
                        data={parsedData[activeTab]} 
                        tableName={activeTab} 
                      />
                    )}
                  </div>
                </div>
              )}

              {resultsMode === 'database' && (
                <div>
                  <SQLViewer sqlString={finalSQLString} />
                </div>
              )}

              {resultsMode === 'diagram' && (
                <ERDiagramViewer chart={fullMermaidString} />
              )}
            </div>
          ) : (
            <div className="empty-state glass-panel" style={{ marginTop: '2rem' }}>
              <p>No recognizable data found.</p>
            </div>
          )}
        </div>
      )}

      {isEditingData && (
        <div className="modal-overlay" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.7)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="glass-panel" style={{ width: '80%', maxWidth: '800px', maxHeight: '90vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <h2 style={{ margin: 0 }}>Edit Data & Submit Correction</h2>
            <p style={{ margin: 0, color: 'var(--text-secondary)' }}>If the AI made a mistake, fix the JSON data below and explain what was wrong. The system will learn from this and apply it to future extractions.</p>
            
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Why was the original output wrong?</label>
              <input 
                type="text" 
                className="auth-input" 
                placeholder="e.g. It missed the phone number column or grouped items incorrectly"
                value={feedbackReason}
                onChange={(e) => setFeedbackReason(e.target.value)}
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Corrected JSON Data</label>
              <textarea 
                className="auth-input" 
                style={{ height: '300px', fontFamily: 'monospace', resize: 'vertical' }}
                value={editingJsonStr}
                onChange={(e) => setEditingJsonStr(e.target.value)}
              />
            </div>

            {parseError && <div className="error-msg">{parseError}</div>}
            {feedbackSuccess && <div style={{ color: '#2ecc71', fontWeight: 'bold' }}>Correction submitted successfully! System learning applied.</div>}

            <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
              <button className="btn-secondary" style={{ flex: 1 }} onClick={() => setIsEditingData(false)} disabled={isSubmittingFeedback}>Cancel</button>
              <button className="btn-primary" style={{ flex: 1, justifyContent: 'center' }} onClick={submitCorrection} disabled={isSubmittingFeedback || !feedbackReason.trim()}>
                {isSubmittingFeedback ? 'Submitting...' : 'Save & Train'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const renderHistory = () => (
    <div className="app-container" style={{ margin: 0, padding: 0 }}>
      <header className="header" style={{ position: 'relative', textAlign: 'left', marginBottom: '2rem' }}>
        <h1 style={{ fontSize: '2rem' }}>Extraction History</h1>
        <p>Review your past data extractions.</p>
      </header>

      <div className="glass-panel" style={{ padding: 0, overflow: 'hidden' }}>
        {extractionHistory.length === 0 ? (
          <div className="empty-state">
            <History size={48} />
            <p>You haven't extracted any data yet.</p>
          </div>
        ) : (
          <div>
            {extractionHistory.map(item => (
              <div key={item.id} className="history-item">
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <div style={{ background: 'rgba(138, 43, 226, 0.2)', padding: '1rem', borderRadius: '8px' }}>
                    <FileText size={24} color="var(--accent-color)" />
                  </div>
                  <div>
                    <div className="history-title">Extraction Job #{item.id.toString().slice(-4)}</div>
                    <div className="history-meta">{item.date} • {item.tables} Tables Parsed</div>
                  </div>
                </div>
                <button 
                  className="btn-secondary" 
                  onClick={() => {
                    setParsedData(item.data);
                    setPipelineLog(null); // No log for history mock yet
                    setFinalSQLString(''); // Mock
                    const sections = Object.keys(item.data || {});
                    if (sections.length > 0) setActiveTab(sections[0]);
                    setCurrentView('results');
                    setActiveModule('extraction');
                  }}
                >
                  View Details
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  const renderProfile = () => (
    <div className="app-container" style={{ margin: 0, padding: 0 }}>
      <header className="header" style={{ position: 'relative', textAlign: 'left', marginBottom: '2rem' }}>
        <h1 style={{ fontSize: '2rem' }}>My Profile</h1>
      </header>
      <div className="glass-panel profile-card">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '2rem', position: 'relative' }}>
          {isEditingProfile ? (
            <div style={{ position: 'relative', cursor: 'pointer' }}>
              <input type="file" accept="image/*" onChange={handleAvatarUpload} style={{ position: 'absolute', width: '100px', height: '100px', opacity: 0, cursor: 'pointer', zIndex: 10 }} />
              <div style={{ width: '100px', height: '100px', borderRadius: '50%', background: editProfileData.avatar ? `url(${editProfileData.avatar}) center/cover` : 'linear-gradient(135deg, var(--accent-color), #4169e1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2.5rem', fontWeight: 'bold', marginBottom: '1rem', border: '2px dashed var(--text-primary)' }}>
                {!editProfileData.avatar && editProfileData.name ? editProfileData.name.charAt(0).toUpperCase() : ''}
              </div>
              <div style={{ position: 'absolute', bottom: '20px', right: '-10px', background: 'var(--accent-color)', borderRadius: '50%', padding: '0.25rem', pointerEvents: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                 <User size={16} />
              </div>
            </div>
          ) : (
            <div style={{ width: '100px', height: '100px', borderRadius: '50%', background: profileData.avatar ? `url(${profileData.avatar}) center/cover` : 'linear-gradient(135deg, var(--accent-color), #4169e1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '2.5rem', fontWeight: 'bold', marginBottom: '1rem' }}>
              {!profileData.avatar && profileData.name ? profileData.name.charAt(0).toUpperCase() : ''}
            </div>
          )}
          <h2 style={{ marginBottom: '0.25rem' }}>{profileData.name}</h2>
          <p style={{ color: 'var(--text-secondary)' }}>{profileData.email}</p>
        </div>

        <div className="form-group" style={{ marginBottom: '1rem' }}>
          <label>Full Name</label>
          <input type="text" className="auth-input" value={isEditingProfile ? editProfileData.name : profileData.name} onChange={(e) => setEditProfileData({...editProfileData, name: e.target.value})} disabled={!isEditingProfile} />
        </div>
        
        {isEditingProfile ? (
          <div style={{ display: 'flex', gap: '1rem', marginTop: '1.5rem' }}>
             <button className="btn-secondary" style={{ flex: 1 }} onClick={() => { setIsEditingProfile(false); setEditProfileData(profileData); }}>Cancel</button>
             <button className="btn-primary" style={{ flex: 1, justifyContent: 'center' }} onClick={handleSaveProfile}>Save Changes</button>
          </div>
        ) : (
          <button className="btn-primary" style={{ width: '100%', marginTop: '1.5rem', justifyContent: 'center' }} onClick={() => setIsEditingProfile(true)}>Edit Profile</button>
        )}
      </div>
    </div>
  );

  const renderSettings = () => (
    <div className="app-container" style={{ margin: 0, padding: 0 }}>
      <header className="header" style={{ position: 'relative', textAlign: 'left', marginBottom: '2rem' }}>
        <h1 style={{ fontSize: '2rem' }}>Settings</h1>
      </header>
      <div className="glass-panel settings-card">
        <div className="setting-row">
          <div>
            <h4 style={{ marginBottom: '0.25rem' }}>Email Notifications</h4>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Receive alerts when extractions complete</p>
          </div>
          <div onClick={() => toggleSetting('emailNotifications')} style={{ width: '40px', height: '24px', background: settings.emailNotifications ? 'var(--accent-color)' : '#888', borderRadius: '12px', position: 'relative', cursor: 'pointer', transition: 'background 0.3s' }}>
            <div style={{ width: '20px', height: '20px', background: 'white', borderRadius: '50%', position: 'absolute', top: '2px', left: settings.emailNotifications ? '18px' : '2px', transition: 'left 0.3s', boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }}></div>
          </div>
        </div>
        <div className="setting-row" style={{ borderBottom: 'none' }}>
          <div>
            <h4 style={{ marginBottom: '0.25rem' }}>Dark Mode</h4>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Toggle theme appearance</p>
          </div>
          <div onClick={() => toggleSetting('darkMode')} style={{ width: '40px', height: '24px', background: settings.darkMode ? 'var(--accent-color)' : '#888', borderRadius: '12px', position: 'relative', cursor: 'pointer', transition: 'background 0.3s' }}>
            <div style={{ width: '20px', height: '20px', background: 'white', borderRadius: '50%', position: 'absolute', top: '2px', left: settings.darkMode ? '18px' : '2px', transition: 'left 0.3s', boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }}></div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="dashboard-layout">
      {renderSidebar()}
      <div className="main-content">
        {activeModule === 'extraction' && renderExtraction()}
        {activeModule === 'history' && renderHistory()}
        {activeModule === 'profile' && renderProfile()}
        {activeModule === 'settings' && renderSettings()}
      </div>
    </div>
  );
}

export default Dashboard;
