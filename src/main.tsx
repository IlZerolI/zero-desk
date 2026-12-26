import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[zero-desk] render error:', error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="crash">
        <h1>ZERO DESK HIT A RENDER ERROR</h1>
        <p>{this.state.error.message || String(this.state.error)}</p>
        <div className="crash-actions">
          <button className="btn btn-primary" onClick={() => window.location.reload()}>
            RELOAD
          </button>
          <button className="btn" onClick={() => this.setState({ error: null })}>
            TRY AGAIN
          </button>
        </div>
      </div>
    );
  }
}

const container = document.getElementById('root');
if (!container) throw new Error('ZERO DESK: #root not found in index.html');
createRoot(container).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
