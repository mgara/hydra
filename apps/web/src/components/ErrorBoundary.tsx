import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Notice } from './Notice';

/** Keeps navigation usable when a single page crashes. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[UI] Page crashed:', error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Notice onRetry={() => this.setState({ failed: false })}>
        This page couldn’t be displayed. The controller keeps running its schedules.
      </Notice>
    );
  }
}
