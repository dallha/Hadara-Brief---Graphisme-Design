import React, { Component, ReactNode } from 'react';
import { withTranslation, WithTranslation } from 'react-i18next';

interface OwnProps {
  children: ReactNode;
  fallbackLabel?: string;
}

type Props = OwnProps & WithTranslation;

interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundaryInner extends Component<Props, State> {
  public state: State = { hasError: false, error: null };

  constructor(props: Props) {
    super(props);
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  render() {
    const { t } = this.props;
    if (this.state.hasError) {
      return (
        <div className="min-h-[60vh] flex items-center justify-center p-8">
          <div className="bg-red-950/50 border border-red-500/40 rounded-3xl p-8 max-w-2xl w-full space-y-4">
            <h2 className="text-xl font-bold text-red-400">
              {t('errorBoundary.title', { label: this.props.fallbackLabel || t('errorBoundary.defaultLabel') })}
            </h2>
            <p className="text-sm text-slate-300 font-mono bg-slate-900/80 p-4 rounded-xl overflow-auto whitespace-pre-wrap">
              {this.state.error?.message}
            </p>
            <p className="text-xs text-slate-500 font-mono overflow-auto whitespace-pre-wrap">
              {this.state.error?.stack?.split('\n').slice(0, 8).join('\n')}
            </p>
            <button
              onClick={() => this.setState({ hasError: false, error: null })}
              className="px-5 py-2.5 rounded-xl bg-red-500/20 text-red-300 hover:bg-red-500/30 font-bold transition-colors"
            >
              {t('errorBoundary.retry')}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const ErrorBoundary = withTranslation('app')(ErrorBoundaryInner);
