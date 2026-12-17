import React from 'react';
import { terminateComputeWorker } from '@/workers/worker-client';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

/**
 * Isolated Tool Error Boundary (Blueprint Point 96).
 * Prevents a malformed file from crashing the workspace and provides 1-click Reset Worker recovery.
 */
export class ToolErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Tool execution error.' };
  }

  handleReset = () => {
    terminateComputeWorker();
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          style={{
            padding: 18,
            borderRadius: 14,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--danger)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ fontWeight: 600, color: 'var(--danger)' }}>
            This file tool ran into an issue
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            {this.state.message}
          </div>
          <div>
            <button type="button" className="pill-btn-primary" onClick={this.handleReset}>
              Reset Worker &amp; Try Again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
