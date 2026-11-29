'use client';

import React, { Component, ErrorInfo, ReactNode } from 'react';
import { Gavel, RefreshCw, AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
  roomCode?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  showDetails: boolean;
}

export class ArenaErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
    showDetails: false,
  };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[Arena Error Boundary Caught Error]:', error);
    console.error('[Arena Error Stack Trace]:', errorInfo.componentStack);
    this.setState({ errorInfo });
  }

  private handleReconnect = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  private toggleDetails = () => {
    this.setState((prev) => ({ showDetails: !prev.showDetails }));
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full bg-[#050817] flex items-center justify-center p-4 sm:p-6 select-none font-sans">
          <div className="w-full max-w-xl bg-gradient-to-b from-[#16225A] via-[#090E29] to-[#050817] border border-amber-500/40 rounded-3xl p-6 sm:p-8 shadow-2xl flex flex-col items-center text-center relative overflow-hidden backdrop-blur-xl">
            {/* Ambient Floodlight Beam */}
            <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-96 h-48 rounded-full bg-amber-400/15 blur-3xl pointer-events-none" />

            {/* Stadium Gavel Crest */}
            <div className="w-16 h-16 rounded-2xl bg-[#091136] border-2 border-amber-400 flex items-center justify-center text-amber-400 shadow-xl mb-4 relative z-10">
              <Gavel className="w-8 h-8 animate-pulse text-amber-400" />
            </div>

            <span className="text-[10px] font-display font-black uppercase tracking-widest text-amber-400 mb-1 relative z-10">
              TATA IPL LIVE ARENA • RECOVERY SHIELD
            </span>

            <h1 className="text-2xl sm:text-3xl font-display font-black text-white tracking-tight uppercase relative z-10">
              Stage Desync Intercepted
            </h1>

            <p className="text-xs sm:text-sm text-slate-300 mt-2 max-w-md leading-relaxed relative z-10">
              The live auction stage encountered a temporary client-side sync glitch. The broadcast stream was safeguarded to prevent a white-screen crash.
            </p>

            {/* Reconnect Action Bar */}
            <div className="mt-6 flex flex-col sm:flex-row items-center gap-3 w-full justify-center relative z-10">
              <button
                type="button"
                onClick={this.handleReconnect}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 hover:from-amber-300 hover:to-amber-500 text-slate-950 font-display font-black text-sm tracking-wider uppercase flex items-center justify-center gap-2 shadow-lg shadow-amber-500/25 transition cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Reconnect Stage</span>
              </button>

              <button
                type="button"
                onClick={this.toggleDetails}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-slate-300 border border-slate-700 text-xs font-display font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                <span>{this.state.showDetails ? 'Hide Diagnostics' : 'Inspect Stack'}</span>
                {this.state.showDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>

            {/* Diagnostic Details Accordion */}
            {this.state.showDetails && (
              <div className="w-full mt-5 text-left bg-slate-950/90 border border-slate-800 rounded-xl p-3 max-h-48 overflow-y-auto font-mono text-[11px] text-rose-300 relative z-10">
                <div className="font-bold text-rose-400 mb-1">
                  {this.state.error?.name}: {this.state.error?.message}
                </div>
                <pre className="text-[10px] text-slate-400 whitespace-pre-wrap break-all leading-tight">
                  {this.state.error?.stack || this.state.errorInfo?.componentStack || 'No stack trace available'}
                </pre>
              </div>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
