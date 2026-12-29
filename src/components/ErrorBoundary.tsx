import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Aurora UI runtime error', error, info)
  }

  render() {
    if (this.state.error) {
      return (
        <div className="fatal-screen">
          <div className="fatal-card">
            <AlertTriangle size={32} color="#dc2626" aria-hidden="true" />
            <h1>Something went wrong</h1>
            <p>The screen hit an unexpected error. Your data is safe; reload to recover.</p>
            <pre className="fatal-detail">{this.state.error.message}</pre>
            <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
              <RefreshCw size={15} /> Reload application
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
