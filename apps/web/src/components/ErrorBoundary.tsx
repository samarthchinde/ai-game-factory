import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertIcon } from './ui/icons.js';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public override state: State = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  public override componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error state is rendered cleanly in UI
  }

  public override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="studio-workspace">
          <div className="empty-state">
            <div className="empty-state-icon">
              <AlertIcon size={24} />
            </div>
            <h1 className="panel-title">Something went wrong</h1>
            <p className="muted small-text">{this.state.message}</p>
            <button
              type="button"
              className="btn"
              onClick={() => window.location.reload()}
            >
              Reload Studio
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
