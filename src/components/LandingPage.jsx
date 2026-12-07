import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Database, FileText, Network, Zap, CloudUpload, Cpu, CircleCheck, Building2, Stethoscope, ShoppingCart } from 'lucide-react';

export default function LandingPage() {
  const navigate = useNavigate();

  return (
    <div className="landing-container">
      <nav className="landing-nav glass-panel">
        <div className="logo-group">
          <Database className="brand-icon" size={28} />
          <span className="brand-text">DataStruct</span>
        </div>
        <div className="nav-actions">
          <button className="btn-ghost" onClick={() => navigate('/login')}>Log In</button>
          <button className="btn-primary" onClick={() => navigate('/signup')}>Sign Up</button>
        </div>
      </nav>

      <main className="landing-main">
        <section className="hero-section">
          <h1 className="hero-title">
            Intelligently parse <span className="text-gradient">ANY</span> unstructured text into structured tables.
          </h1>
          <p className="hero-subtitle">
            Harness the power of LLMs to automatically convert chaotic text, PDFs, and spreadsheets into clean, queryable SQL databases and Entity-Relationship diagrams instantly.
          </p>
          <div className="hero-cta">
            <button className="btn-primary btn-large" onClick={() => navigate('/signup')}>Get Started for Free</button>
            <button className="btn-secondary btn-large" onClick={() => navigate('/dashboard')}>Try Demo</button>
          </div>
        </section>

        <section className="features-section">
          <div className="feature-card glass-panel">
            <div className="feature-icon-wrapper"><FileText size={24} /></div>
            <h3>Universal Ingestion</h3>
            <p>Upload Images, PDFs, Word documents, Excel sheets, CSVs, or just paste raw text.</p>
          </div>
          <div className="feature-card glass-panel">
            <div className="feature-icon-wrapper"><Zap size={24} /></div>
            <h3>AI-Powered Parsing</h3>
            <p>Our advanced LLM pipeline intelligently identifies tables, entities, and relationships.</p>
          </div>
          <div className="feature-card glass-panel">
            <div className="feature-icon-wrapper"><Network size={24} /></div>
            <h3>Visual ER Diagrams</h3>
            <p>Instantly visualize complex data relationships with auto-generated Mermaid ER charts.</p>
          </div>
          <div className="feature-card glass-panel">
            <div className="feature-icon-wrapper"><Database size={24} /></div>
            <h3>Export to SQL</h3>
            <p>Validate, repair, and export your structured data directly into a SQLite database.</p>
          </div>
        </section>

        <section className="how-it-works-section">
          <h2 className="section-title">How DataStruct Works</h2>
          <div className="steps-container">
            <div className="step-item">
              <div className="step-number">1</div>
              <div className="step-icon glass-panel"><CloudUpload size={32} /></div>
              <h4>Upload</h4>
              <p>Drag and drop your unstructured files or paste raw text directly into the dashboard.</p>
            </div>
            <div className="step-connector"></div>
            <div className="step-item">
              <div className="step-number">2</div>
              <div className="step-icon glass-panel"><Cpu size={32} /></div>
              <h4>Analyze</h4>
              <p>Our LLM pipeline automatically detects entities, attributes, and relationships without manual mapping.</p>
            </div>
            <div className="step-connector"></div>
            <div className="step-item">
              <div className="step-number">3</div>
              <div className="step-icon glass-panel"><CircleCheck size={32} /></div>
              <h4>Export</h4>
              <p>Review the generated ER diagram, validate the tables, and export directly to a SQLite database.</p>
            </div>
          </div>
        </section>

        <section className="use-cases-section glass-panel">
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
              <a href="#">Features</a>
              <a href="#">Pricing</a>
              <a href="#">API</a>
            </div>
            <div className="link-column">
              <h5>Company</h5>
              <a href="#">About Us</a>
              <a href="#">Careers</a>
              <a href="#">Contact</a>
            </div>
            <div className="link-column">
              <h5>Legal</h5>
              <a href="#">Privacy Policy</a>
              <a href="#">Terms of Service</a>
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
