import React, { useEffect, useRef, useState } from 'react';
import mermaid from 'mermaid';
import { ZoomIn, ZoomOut, Maximize } from 'lucide-react';
import { TransformWrapper, TransformComponent } from 'react-zoom-pan-pinch';

const ERDiagramViewer = ({ chart }) => {
  const containerRef = useRef(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (chart && containerRef.current) {
      const isLightMode = document.body.classList.contains('light-theme');
      mermaid.initialize({
        startOnLoad: false,
        theme: isLightMode ? 'default' : 'dark',
        themeCSS: '.er.relationshipLine { stroke: #ff9800 !important; stroke-width: 2px !important; } .er.relationshipLabelBox { fill: ' + (isLightMode ? '#ffffff' : '#1a1b26') + ' !important; stroke: #ff9800 !important; } .er.relationshipLabel { fill: #ff9800 !important; }',
        themeVariables: {
          lineColor: '#ff9800',
        },
        fontFamily: 'Inter, sans-serif',
        er: {
          layoutDirection: 'LR',
          minEntityWidth: 100,
          minEntityHeight: 75,
          entityPadding: 15,
          stroke: isLightMode ? '#333333' : 'gray',
          fill: '#1a1b26',
          fontSize: 12,
          useMaxWidth: true,
        }
      });
      
      const renderChart = async () => {
        try {
          setErrorMsg('');
          // Clear previous render to prevent duplicate IDs issue
          if (containerRef.current) containerRef.current.innerHTML = '';
          const id = `mermaid-svg-${Math.round(Math.random() * 1000000)}`;
          const { svg } = await mermaid.render(id, chart);
          if (containerRef.current) {
            containerRef.current.innerHTML = svg;
          }
        } catch (e) {
          console.error("Mermaid parsing error:", e);
          setErrorMsg(String(e.message || e));
        }
      };
      
      renderChart();
    }
  }, [chart]);

  return (
    <div className="table-wrapper glass-panel er-viewer-panel" style={{ 
      display: 'flex', 
      flexDirection: 'column', 
      height: '100%', 
      minHeight: '400px', 
      alignItems: 'center', 
      justifyContent: 'center', 
      padding: '2rem',
      overflow: 'hidden',
      position: 'relative'
    }}>
      {errorMsg ? (
        <div style={{ color: '#ff6b6b', textAlign: 'center', maxWidth: '600px' }}>
          <h3>Failed to render diagram</h3>
          <p>{errorMsg}</p>
          <pre style={{ textAlign: 'left', background: 'rgba(0,0,0,0.5)', padding: '1rem', overflow: 'auto' }}>
            {chart}
          </pre>
        </div>
      ) : (
        <div style={{ width: '100%', height: '100%', position: 'relative' }}>
          {(!chart || chart.trim() === '') ? (
            <div style={{ color: 'gray', display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
              Generating ER Diagram...
            </div>
          ) : (
            <TransformWrapper 
              initialScale={1} 
              minScale={0.1} 
              maxScale={5} 
              centerOnInit={true}
              wheel={{ disabled: true }}
              pinch={{ disabled: true }}
              doubleClick={{ disabled: true }}
            >
              {({ zoomIn, zoomOut, resetTransform }) => (
                <React.Fragment>
                  <div className="er-zoom-controls" style={{ 
                    position: 'absolute', 
                    bottom: '20px', 
                    right: '20px', 
                    display: 'flex', 
                    gap: '0.5rem', 
                    background: 'var(--bg-secondary)', 
                    padding: '0.5rem', 
                    borderRadius: '8px',
                    zIndex: 10,
                    boxShadow: '0 4px 6px rgba(0,0,0,0.3)',
                    border: '1px solid rgba(255,255,255,0.1)'
                  }}>
                    <button className="btn-secondary" onClick={() => zoomOut()} style={{ padding: '0.5rem' }} title="Zoom Out">
                      <ZoomOut size={20} />
                    </button>
                    <button className="btn-secondary" onClick={() => resetTransform()} style={{ padding: '0.5rem' }} title="Reset Zoom">
                      <Maximize size={20} />
                    </button>
                    <button className="btn-secondary" onClick={() => zoomIn()} style={{ padding: '0.5rem' }} title="Zoom In">
                      <ZoomIn size={20} />
                    </button>
                  </div>
                  
                  <TransformComponent wrapperStyle={{ width: '100%', height: '100%', cursor: 'grab' }} contentStyle={{ width: '100%', height: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                    <div ref={containerRef} style={{ width: '100%', height: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center' }}></div>
                  </TransformComponent>
                </React.Fragment>
              )}
            </TransformWrapper>
          )}
        </div>
      )}
    </div>
  );
};

export default ERDiagramViewer;
