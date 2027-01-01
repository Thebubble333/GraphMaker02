import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children?: ReactNode;
  resetKey?: string | number;
  toolName?: string;
  onResetToolData?: () => void;
  onBackToHome?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidUpdate(prevProps: Props) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null });
    }
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  private handleResetToolData = () => {
    this.props.onResetToolData?.();
    this.setState({ hasError: false, error: null });
  };

  private handleBackHome = () => {
    this.setState({ hasError: false, error: null });
    this.props.onBackToHome?.();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="p-8 text-center bg-gray-50 h-full flex flex-col items-center justify-center">
          <div className="max-w-md w-full bg-white border border-red-200 rounded-xl shadow-sm p-6">
            <h2 className="text-lg font-bold text-red-700 mb-2">
              {this.props.toolName ? `${this.props.toolName} encountered an error` : 'Something went wrong'}
            </h2>
            <p className="text-sm text-gray-600 mb-5 break-words">
              {this.state.error?.message || 'An unexpected rendering error occurred.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                className="px-3.5 py-1.5 text-sm font-medium bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
                onClick={() => this.setState({ hasError: false, error: null })}
              >
                Try again
              </button>
              {this.props.onResetToolData && (
                <button
                  type="button"
                  className="px-3.5 py-1.5 text-sm font-medium bg-red-50 text-red-700 border border-red-200 rounded-md hover:bg-red-100 transition-colors"
                  onClick={this.handleResetToolData}
                >
                  Reset tool data
                </button>
              )}
              {this.props.onBackToHome && (
                <button
                  type="button"
                  className="px-3.5 py-1.5 text-sm font-medium bg-white text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50 transition-colors"
                  onClick={this.handleBackHome}
                >
                  Back to Home
                </button>
              )}
            </div>
            {this.props.onResetToolData && (
              <p className="text-[11px] text-gray-400 mt-4">
                Resetting clears saved local data for this tool only. Other tools remain untouched.
              </p>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
