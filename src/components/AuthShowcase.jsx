import React from 'react';
import {
  FileText,
  FileSpreadsheet,
  FileJson,
  Image as ImageIcon,
  ScanText,
  Sparkles,
  KeyRound,
  Link2,
  ArrowRight,
  Database,
  Layers,
  ShieldCheck
} from 'lucide-react';

export default function AuthShowcase() {
  return (
    <aside className="auth-showcase-panel" aria-label="DataStruct architecture overview">
      <div className="auth-showcase-grid-bg" />
      <div className="auth-showcase-glow" />

      <div className="auth-showcase-content">
        <div className="showcase-eyebrow">
          <Sparkles size={14} />
          <span>Automated Schema Synthesis</span>
        </div>

        <h2 className="showcase-title">
          Unstructured Data <span className="showcase-arrow">→</span> Normalized 3NF Databases
        </h2>
        <p className="showcase-subtitle">
          Transform chaotic documents into verified relational schemas, interactive ER diagrams, and runnable SQL in seconds.
        </p>

        {/* Architecture Flow Diagram */}
        <div className="arch-diagram">
          {/* Stage 1: Unstructured Inputs */}
          <div className="arch-stage">
            <div className="arch-stage-label">1. Unstructured Inputs</div>
            <div className="arch-inputs-grid">
              <div className="arch-input-chip">
                <FileText size={14} className="chip-icon-red" />
                <span>PDF</span>
              </div>
              <div className="arch-input-chip">
                <FileSpreadsheet size={14} className="chip-icon-green" />
                <span>CSV</span>
              </div>
              <div className="arch-input-chip">
                <FileJson size={14} className="chip-icon-amber" />
                <span>JSON</span>
              </div>
              <div className="arch-input-chip">
                <ImageIcon size={14} className="chip-icon-blue" />
                <span>PNG</span>
              </div>
              <div className="arch-input-chip arch-input-chip-wide">
                <ScanText size={14} className="chip-icon-purple" />
                <span>Scanned Docs</span>
              </div>
            </div>
          </div>

          <div className="arch-connector">
            <div className="arch-connector-line" />
            <ArrowRight size={16} className="arch-connector-arrow" />
          </div>

          {/* Stage 2: RapidOCR & Gemini AI Engine Node */}
          <div className="arch-stage arch-engine-node">
            <div className="arch-engine-pulse" />
            <div className="arch-engine-badge">CORE ENGINE</div>
            <div className="arch-engine-title">
              <Sparkles size={18} />
              <span>RapidOCR &amp; Gemini AI</span>
            </div>
            <div className="arch-engine-meta">
              <span>Semantic Extraction</span>
              <span>•</span>
              <span>Auto-Repair Loop</span>
            </div>
          </div>

          <div className="arch-connector">
            <div className="arch-connector-line" />
            <ArrowRight size={16} className="arch-connector-arrow" />
          </div>

          {/* Stage 3: 3NF Normalized Tables */}
          <div className="arch-stage">
            <div className="arch-stage-label">3. 3NF Normalized Tables</div>
            <div className="arch-tables-stack">
              <div className="mini-schema-table">
                <div className="mini-schema-head">
                  <Database size={12} />
                  <span>customers</span>
                </div>
                <div className="mini-schema-row">
                  <span className="key-badge pk"><KeyRound size={10} /> PK</span>
                  <span>customer_id</span>
                  <span className="col-type">INT</span>
                </div>
                <div className="mini-schema-row">
                  <span className="col-dot" />
                  <span>full_name</span>
                  <span className="col-type">VARCHAR</span>
                </div>
              </div>

              <div className="mini-schema-table">
                <div className="mini-schema-head">
                  <Database size={12} />
                  <span>orders</span>
                </div>
                <div className="mini-schema-row">
                  <span className="key-badge pk"><KeyRound size={10} /> PK</span>
                  <span>order_id</span>
                  <span className="col-type">INT</span>
                </div>
                <div className="mini-schema-row">
                  <span className="key-badge fk"><Link2 size={10} /> FK</span>
                  <span>customer_id</span>
                  <span className="col-type">INT</span>
                </div>
              </div>

              <div className="mini-schema-table">
                <div className="mini-schema-head">
                  <Database size={12} />
                  <span>transactions</span>
                </div>
                <div className="mini-schema-row">
                  <span className="key-badge pk"><KeyRound size={10} /> PK</span>
                  <span>txn_id</span>
                  <span className="col-type">INT</span>
                </div>
                <div className="mini-schema-row">
                  <span className="key-badge fk"><Link2 size={10} /> FK</span>
                  <span>order_id</span>
                  <span className="col-type">INT</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Feature Pill Strip */}
        <div className="showcase-pill-strip">
          <span className="showcase-pill">
            <Layers size={13} /> Dynamic Memory (ChromaDB)
          </span>
          <span className="showcase-pill-sep">•</span>
          <span className="showcase-pill">
            <ShieldCheck size={13} /> Human-in-the-Loop
          </span>
          <span className="showcase-pill-sep">•</span>
          <span className="showcase-pill">
            <Database size={13} /> Full 3NF Normalization
          </span>
        </div>
      </div>
    </aside>
  );
}
