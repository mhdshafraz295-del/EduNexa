import React from 'react';

export default class ConnectErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected error while loading EduNexa Connect.',
    };
  }

  componentDidCatch(error) {
    // Keep silent in production; fallback UI handles recovery cleanly
    if (import.meta.env.DEV) {
      console.error('EduNexa Connect boundary caught:', error);
    }
  }

  handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] w-full bg-[#F8FAFC] flex items-center justify-center p-4 text-[#0F172A]">
          <div className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 p-6 text-center space-y-4 shadow-sm">
            <img
              src="/icons/connect-icon-192.png"
              alt="EduNexa Connect"
              className="w-12 h-12 rounded-xl border border-slate-200 mx-auto"
            />
            <div className="space-y-1">
              <h1 className="text-base font-bold text-[#0F172A]">EduNexa Connect</h1>
              <p className="text-xs text-[#64748B] leading-relaxed">
                Something went wrong while loading this screen. Tap below to reload cleanly.
              </p>
            </div>
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              Reload EduNexa Connect
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
