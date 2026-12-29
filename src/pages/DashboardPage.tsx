import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  Building2,
  CreditCard,
  Database,
  FileText,
  Receipt,
  RefreshCw,
  Repeat,
  Sparkles,
  UserRound,
  Workflow,
} from 'lucide-react'
import { analyticsApi } from '../api/aurora'
import { useAuth } from '../auth/AuthContext'
import { AskPanel } from '../components/AskPanel'
import { Button, Card, ErrorBanner, PageHeader, Spinner, TabBar } from '../components/ui'
import { formatDateTime, formatMetricValue, titleCase } from '../lib/format'
import { toAppRoute } from '../lib/links'

type DashboardKind = 'management' | 'finance' | 'sales'

function metricAccent(name: string): string {
  if (name.toLowerCase().includes('receivable') || name.toLowerCase().includes('revenue')) return 'accent-indigo'
  if (name.toLowerCase().includes('payable') || name.toLowerCase().includes('expense')) return 'accent-amber'
  if (name.toLowerCase().includes('overdue') || name.toLowerCase().includes('reject')) return 'accent-red'
  if (name.toLowerCase().includes('project') || name.toLowerCase().includes('pipeline')) return 'accent-cyan'
  return 'accent-slate'
}

export function DashboardPage() {
  const auth = useAuth()
  const navigate = useNavigate()
  const [kind, setKind] = useState<DashboardKind>('management')

  const query = useQuery({
    queryKey: ['dashboard', kind],
    queryFn: () => analyticsApi.dashboard(kind),
    retry: false,
  })

  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const firstName = auth.user?.firstName ?? 'there'

  const quickLinks = [
    { to: '/records', label: 'Records', icon: Database, permission: 'records.read' },
    { to: '/finance/invoices', label: 'Invoices', icon: Receipt, permission: 'invoices.read' },
    { to: '/billing', label: 'Billing runs', icon: Repeat, permission: 'manage_billing' },
    { to: '/approvals', label: 'Approvals', icon: Workflow, permission: undefined },
    { to: '/content', label: 'Documents', icon: FileText, permission: undefined },
    { to: '/portal', label: 'Portal invites', icon: UserRound, permission: 'portal.invite' },
    { to: '/connect/connections', label: 'Integrations', icon: CreditCard, permission: 'connect.integrations.manage' },
    { to: '/team', label: 'Team', icon: Building2, permission: undefined },
  ].filter((item) => !item.permission || auth.can(item.permission))

  return (
    <div className="page-stack">
      <PageHeader
        title={`${greeting}, ${firstName}`}
        subtitle={
          <>
            Here is the current picture for <strong>{auth.user?.organisationName ?? auth.me?.slug ?? 'your organisation'}</strong>.
          </>
        }
        actions={
          <>
            <Button variant="outline" icon={<Sparkles size={15} />} onClick={() => navigate('/assistant')}>
              Ask Aurora
            </Button>
            <Button icon={<RefreshCw size={15} />} onClick={() => query.refetch()} disabled={query.isFetching}>
              Refresh
            </Button>
          </>
        }
      />

      <Card>
        <div className="dashboard-tabs-row">
          <div>
            <h2 className="card-title">Operational dashboard</h2>
            <p className="card-subtitle">Every metric is explainable and links back to its source records.</p>
          </div>
          <TabBar
            tabs={[
              { id: 'management', label: 'Management' },
              { id: 'finance', label: 'Finance' },
              { id: 'sales', label: 'Sales' },
            ]}
            value={kind}
            onChange={setKind}
          />
        </div>
        {query.isLoading ? <Spinner label="Loading metrics…" /> : null}
        {query.isError ? <ErrorBanner error={query.error} onRetry={() => query.refetch()} /> : null}
        {query.data ? (
          <>
            <div className="metric-grid">
              {query.data.metrics.map((metric) => {
                const route = toAppRoute(metric.link)
                const accent = metricAccent(metric.name)
                return (
                  <article key={metric.name} className={`metric-card ${accent}`}>
                    <div className="metric-card-top">
                      <span className="metric-label">{metric.label}</span>
                      <span className="metric-unit">{metric.unit}</span>
                    </div>
                    <p className="metric-value">{formatMetricValue(metric.value, metric.unit)}</p>
                    <p className="metric-rule">{metric.calculationRule}</p>
                    {route ? (
                      <Link to={route} className="metric-link">
                        View source <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    ) : null}
                  </article>
                )
              })}
              {query.data.metrics.length === 0 ? (
                <p className="muted">No metrics are available for this dashboard yet.</p>
              ) : null}
            </div>
            <p className="muted small dashboard-generated">
              {titleCase(kind)} metrics generated {formatDateTime(query.data.generatedAt)}
            </p>
          </>
        ) : null}
      </Card>

      <div className="dashboard-columns">
        <Card title="Ask a business question" subtitle="Deterministic answers with links to the underlying records.">
          <AskPanel compact />
          <div className="dashboard-ask-suggestions">
            {['Which invoices are overdue?', 'Who are my top customers?', 'What is my sales pipeline?'].map((question) => (
              <button key={question} type="button" className="chip" onClick={() => navigate(`/assistant?q=${encodeURIComponent(question)}`)}>
                {question}
              </button>
            ))}
          </div>
        </Card>

        <Card title="Shortcuts" subtitle="Jump into the workflows your role uses most.">
          <div className="shortcut-grid">
            {quickLinks.map((item) => {
              const Icon = item.icon
              return (
                <Link key={item.to} to={item.to} className="shortcut-card">
                  <span className="shortcut-icon">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <span>{item.label}</span>
                  <ArrowRight size={14} aria-hidden="true" className="shortcut-arrow" />
                </Link>
              )
            })}
          </div>
          {!auth.can('finance.dashboard') ? (
            <p className="muted small pad-top">
              Finance dashboards require the <code className="inline-code">finance.dashboard</code> permission.
            </p>
          ) : null}
        </Card>
      </div>
    </div>
  )
}
