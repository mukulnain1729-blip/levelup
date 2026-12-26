import { Component, type ReactNode } from 'react';

export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed
      ? <div role="alert" className="p-8 text-center text-sm">Something went wrong. Your saved data is not affected. <button className="btn ml-2" onClick={() => location.reload()}>Reload</button></div>
      : this.props.children;
  }
}
