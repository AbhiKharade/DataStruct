import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Database,
  FileText,
  Network,
  Zap,
  CloudUpload,
  Cpu,
  CircleCheck,
  Building2,
  Stethoscope,
  ShoppingCart,
  Sparkles,
  ArrowRight,
  FileSpreadsheet,
  FileJson,
  Code2,
  Upload,
  Menu,
  X
} from 'lucide-react';
import { API_BASE_URL } from '../config';

export default function LandingPage() {
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    // Wake up both the backend (Render) and PostgreSQL (Neon) while visitor views the landing page
    fetch(`${API_BASE_URL}/auth/warmup`).catch(() => {});
    const onScroll = () => setScrolled(window.scrollY > 18);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className="landing-shell">
      <div className={`landing-nav-wrap${scrolled ? ' scrolled' : ''}`}>
        <nav className="landing-nav">
          <div className="logo-group" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
            <Database className="brand-icon" size={26} />
            <span className="brand-text">DataStruct</span>
          </div>

          <div className="nav-links">
            <a href="#features" className="nav-anchor">Features</a>
            <a href="#how-it-works" className="nav-anchor">How It Works</a>
            <a href="#industries" className="nav-anchor">Industries</a>
          </div>

          <div className="nav-actions">
            <button className="btn-ghost" onClick={() => navigate('/login')}>Log In</button>
            <button className="btn-primary" onClick={() => navigate('/signup')}>Sign Up</button>
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileMenuOpen(prev => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </nav>

        {mobileMenuOpen && (
          <div className="landing-mobile-menu">
            <a href="#features" onClick={() => setMobileMenuOpen(false)}>Features</a>
            <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)}>How It Works</a>
            <a href="#industries" onClick={() => setMobileMenuOpen(false)}>Industries</a>
          </div>
        )}
      </div>

      <div className="landing-container">
        <main className="landing-main">
          {/* Hero Section */}
          <section className="hero-section">
            <div className="hero-pill-badge">
              <span>✨ Powered by RapidOCR &amp; Gemini AI</span>
            </div>

            <h1 className="hero-title">
              Intelligently parse <span className="text-gradient">ANY</span> unstructured text into structured tables.
            </h1>

            <p className="hero-subtitle">
              Harness the power of LLMs to automatically convert chaotic text, PDFs, scanned images, and spreadsheets into clean, queryable 3NF SQL databases and Entity-Relationship diagrams instantly.
            </p>

            <div className="hero-cta">
              <button className="btn-primary btn-large" onClick={() => navigate('/signup')}>
                Get Started for Free <ArrowRight size={18} />
              </button>
              <button className="btn-secondary btn-large" onClick={() => navigate('/dashboard?demo=1')}>
                Try Demo
              </button>
            </div>

            {/* Pure HTML/CSS Interactive Pipeline Preview */}
            <div className="hero-preview-shell" aria-label="Live DataStruct transformation preview">
              <div className="hero-preview-topbar">
                <div className="window-dots">
                  <span />
                  <span />
                  <span />
                </div>
                <div className="preview-status-pill">
                  <span className="status-dot" />
                  <span>SQLite Sandbox Verified • 3NF Ready</span>
                </div>
              </div>

              <div className="hero-pipeline-grid">
                {/* Input Card */}
                <div className="pipeline-box">
                  <div className="pipeline-box-head">
                    <span>Raw Input</span>
                    <FileJson size={14} />
                  </div>
                  <div className="raw-snippet">
                    {`invoice_scan_04.pdf\n"Customer: Maya Rao (#C-104)\nOrder #ORD-892 • $249.00\nPaid via UPI • 2026-10-14"`}
                  </div>
                  <div className="raw-file-badges">
                    <span className="mini-pill">PDF</span>
                    <span className="mini-pill">JSON</span>
                    <span className="mini-pill">JFIF / PNG</span>
                  </div>
                </div>

                <div className="pipeline-arrow">
                  <ArrowRight size={20} />
                </div>

                {/* AI Engine Node */}
                <div className="pipeline-ai-node">
                  <div className="ai-node-icon">
                    <Sparkles size={20} />
                  </div>
                  <div className="ai-node-title">DataStruct AI</div>
                  <div className="ai-node-sub">OCR + Schema Repair + SQLGlot</div>
                </div>

                <div className="pipeline-arrow">
                  <ArrowRight size={20} />
                </div>

                {/* 3NF Relational Output */}
                <div className="pipeline-box">
                  <div className="pipeline-box-head">
                    <span>3NF Relational Tables</span>
                    <Database size={14} />
                  </div>
                  <div className="preview-tables-row">
                    <div className="preview-mini-table">
                      <div className="preview-mini-table-title">customers</div>
                      <div className="preview-mini-col">
                        <span>id</span>
                        <span className="key-tag pk">PK</span>
                      </div>
                      <div className="preview-mini-col">
                        <span>name</span>
                        <span>TEXT</span>
                      </div>
                    </div>

                    <div className="preview-mini-table">
                      <div className="preview-mini-table-title">orders</div>
                      <div className="preview-mini-col">
                        <span>order_id</span>
                        <span className="key-tag pk">PK</span>
                      </div>
                      <div className="preview-mini-col">
                        <span>cust_id</span>
                        <span className="key-tag fk">FK</span>
                      </div>
                    </div>

                    <div className="preview-mini-table">
                      <div className="preview-mini-table-title">transactions</div>
                      <div className="preview-mini-col">
                        <span>txn_id</span>
                        <span className="key-tag pk">PK</span>
                      </div>
                      <div className="preview-mini-col">
                        <span>order_id</span>
                        <span className="key-tag fk">FK</span>
                      </div>
                    </div>
                  </div>
                  <div className="mini-sql-bar">
                    CREATE TABLE orders (order_id INT PRIMARY KEY, cust_id INT REFERENCES customers(id));
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Features Section */}
          <section id="features" className="features-section">
            <div className="section-header-block">
              <span className="section-eyebrow">Platform Capabilities</span>
              <h2 className="section-title">Everything needed to structure messy data</h2>
              <p className="section-subtitle">
                From multi-modal OCR ingestion to sandbox-verified SQL synthesis in one unified pipeline.
              </p>
            </div>

            <div className="features-grid">
              <div className="feature-card">
                <div className="feature-icon-wrapper"><FileText size={22} /></div>
                <h3>Universal Ingestion</h3>
                <p>Upload scanned images, PDFs, Word documents, Excel sheets, CSVs, JSON, or paste raw text.</p>
                <div className="feature-badges">
                  <span className="mini-pill purple"><FileText size={11} /> PDF</span>
                  <span className="mini-pill emerald"><FileSpreadsheet size={11} /> CSV / XLSX</span>
                  <span className="mini-pill blue"><FileJson size={11} /> JSON</span>
                </div>
              </div>

              <div className="feature-card">
                <div className="feature-icon-wrapper"><Zap size={22} /></div>
                <h3>AI-Powered Parsing</h3>
                <p>Our LLM pipeline and deterministic profiler detect entities, types, and repair broken schemas automatically.</p>
                <div className="feature-badges">
                  <span className="mini-pill purple"><Sparkles size={11} /> RapidOCR</span>
                  <span className="mini-pill blue">Auto-Repair (3x)</span>
                </div>
              </div>

              <div className="feature-card">
                <div className="feature-icon-wrapper"><Network size={22} /></div>
                <h3>Visual ER Diagrams</h3>
                <p>Instantly visualize complex primary and foreign-key relationships with interactive Mermaid ER charts.</p>
                <div className="feature-badges">
                  <span className="mini-pill purple"><Network size={11} /> Mermaid.js</span>
                  <span className="mini-pill emerald">3NF Relations</span>
                </div>
              </div>

              <div className="feature-card">
                <div className="feature-icon-wrapper"><Database size={22} /></div>
                <h3>Export to SQL</h3>
                <p>Dry-run every DDL and DML statement in an isolated sandbox and export clean, ready-to-run SQL.</p>
                <div className="feature-badges">
                  <span className="mini-pill blue"><Database size={11} /> PostgreSQL</span>
                  <span className="mini-pill emerald"><Code2 size={11} /> SQLite Sandbox</span>
                </div>
              </div>
            </div>
          </section>

          {/* How It Works */}
          <section id="how-it-works" className="how-it-works-section">
            <div className="section-header-block">
              <span className="section-eyebrow">Workflow</span>
              <h2 className="section-title">How DataStruct Works</h2>
              <p className="section-subtitle">
                Three automated stages from raw documents to normalized database scripts.
              </p>
            </div>

            <div className="steps-container">
              <div className="step-item">
                <div className="step-header-row">
                  <div className="step-number">1</div>
                  <div className="step-icon"><CloudUpload size={26} /></div>
                </div>
                <h4>Upload</h4>
                <p>Drag and drop unstructured files or paste raw text directly into the dashboard.</p>
                <div className="step-mini-preview">
                  <div className="step-dropzone-preview">
                    <Upload size={14} />
                    <span>Drop PDF, JFIF, CSV, DOCX</span>
                  </div>
                </div>
              </div>

              <div className="step-connector" />

              <div className="step-item">
                <div className="step-header-row">
                  <div className="step-number">2</div>
                  <div className="step-icon"><Cpu size={26} /></div>
                </div>
                <h4>Analyze</h4>
                <p>AI extraction, data profiling, and ChromaDB memory resolve entities and relationships.</p>
                <div className="step-mini-preview step-analyze-preview">
                  <div className="analyze-line">
                    <span>Schema Validation</span>
                    <span className="analyze-ok">PASSED</span>
                  </div>
                  <div className="analyze-line">
                    <span>SQLite Dry-Run</span>
                    <span className="analyze-ok">0 ERRORS</span>
                  </div>
                </div>
              </div>

              <div className="step-connector" />

              <div className="step-item">
                <div className="step-header-row">
                  <div className="step-number">3</div>
                  <div className="step-icon"><CircleCheck size={26} /></div>
                </div>
                <h4>Export</h4>
                <p>Review tables and ER diagrams, apply edits if needed, and export verified SQL.</p>
                <div className="step-mini-preview step-export-preview">
                  <span>schema_export.sql</span>
                  <span className="mini-pill purple">DDL + DML</span>
                </div>
              </div>
            </div>
          </section>

          {/* Industries */}
          <section id="industries" className="use-cases-section">
            <span className="section-eyebrow">Industries</span>
            <h2 className="section-title">Built for Complex Industries</h2>
            <div className="use-cases-grid">
              <div className="use-case-card">
                <Stethoscope size={28} className="use-case-icon" />
                <h4>Healthcare</h4>
                <p>Extract patient records, lab results, and clinical notes from messy PDFs into standardized SQL schemas.</p>
              </div>
              <div className="use-case-card">
                <Building2 size={28} className="use-case-icon" />
                <h4>Finance</h4>
                <p>Parse disparate financial statements, invoices, and receipts into unified transaction tables for analysis.</p>
              </div>
              <div className="use-case-card">
                <ShoppingCart size={28} className="use-case-icon" />
                <h4>E-Commerce</h4>
                <p>Ingest supplier catalogs, unstructured product descriptions, and reviews into structured product databases.</p>
              </div>
            </div>
          </section>
        </main>
      </div>

      <footer className="landing-footer">
        <div className="footer-content">
          <div className="footer-brand">
            <Database size={24} className="brand-icon" />
            <span className="brand-text">DataStruct</span>
            <p>Making unstructured data querying a reality.</p>
          </div>
          <div className="footer-links">
            <div className="link-column">
              <h5>Product</h5>
              <a href="#features">Features</a>
              <a href="#how-it-works">How It Works</a>
              <a href="#industries">Industries</a>
            </div>
            <div className="link-column">
              <h5>Company</h5>
              <a href="#features">About Us</a>
              <a href="#how-it-works">Architecture</a>
              <a href="#industries">Contact</a>
            </div>
            <div className="link-column">
              <h5>Legal</h5>
              <a href="#features">Privacy Policy</a>
              <a href="#features">Terms of Service</a>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <p>&copy; 2026 DataStruct. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
