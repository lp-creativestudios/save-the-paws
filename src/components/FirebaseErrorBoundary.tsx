import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class FirebaseErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let friendly = 'Something went wrong while syncing storefront data.';
    if (error?.message) {
      if (/quota exceeded|resource-exhausted/i.test(error.message)) {
        friendly =
          'Daily free database quota has been reached. Quota resets automatically tomorrow.';
      } else if (/permission|insufficient/i.test(error.message)) {
        friendly = 'You do not have permission for that database action.';
      }
    }
    return { hasError: true, message: friendly };
  }

  override componentDidCatch(error: Error): void {
    console.error('Application ErrorBoundary caught:', error);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#09090B] text-[#FAF5E8] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl border border-[#D4AF37]/40 bg-[#121217] p-8 text-center shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-300">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h1 className="mt-4 font-serif-display text-xl font-semibold uppercase tracking-wider">
              Connection Interrupted
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#CFC9BD]">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-6 py-2.5 text-xs font-semibold text-[#09090B] cursor-pointer hover:brightness-110"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Reload Page</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
