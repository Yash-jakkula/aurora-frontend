import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ExternalLink, RefreshCw } from 'lucide-react'
import { workflowsApi } from '../../api/aurora'
import { ApprovalDecisionCard } from '../../components/ApprovalDecision'
import {
  Button,
  Card,
  ErrorBanner,
  InlineCode,
  KeyValue,
  PageHeader,
  Spinner,
  StatusBadge,
} from '../../components/ui'
import { formatDateTime } from '../../lib/format'

export function WorkflowRunPage() {
  const { runId = '' } = useParams<{ runId: string }>()
  const query = useQuery({
    queryKey: ['workflow-run', runId],
    queryFn: () => workflowsApi.run(runId),
    enabled: Boolean(runId),
    retry: false,
  })
  const run = query.data

  if (query.isLoading) return <Spinner label="Loading workflow run…" />

  if (query.isError || !run) {
    return (
      <div className="page-stack">
        <Link to="/workflows" className="back-link">
          <ArrowLeft size={15} /> Back to workflows
        </Link>
        <ErrorBanner error={query.error ?? new Error('Workflow run not found.')} onRetry={() => query.refetch()} />
      </div>
    )
  }

  return (
    <div className="page-stack">
      <Link to="/workflows" className="back-link">
        <ArrowLeft size={15} /> Back to workflows
      </Link>
      <PageHeader
        title={`Workflow run`}
        subtitle={
          <>
            <InlineCode>{run.definitionName}</InlineCode> · <InlineCode>{run.id}</InlineCode>
          </>
        }
        actions={
          <>
            <Button variant="outline" icon={<RefreshCw size={15} />} onClick={() => query.refetch()}>
              Refresh
            </Button>
            <Link to="/approvals" className="btn btn-primary btn-md">
              Approvals inbox
            </Link>
          </>
        }
      />

      <div className="two-col">
        <Card title="Run details">
          <dl className="detail-list">
            <KeyValue label="Status">
              <StatusBadge status={run.status} />
            </KeyValue>
            <KeyValue label="Definition">
              <InlineCode>{run.definitionName}</InlineCode>
            </KeyValue>
            <KeyValue label="Object">
              <InlineCode>{run.objectName}</InlineCode>
            </KeyValue>
            <KeyValue label="Record">
              <Link to={`/records/${encodeURIComponent(run.objectName)}/${run.recordId}`} className="inline-link">
                Open record <ExternalLink size={13} aria-hidden="true" />
              </Link>
            </KeyValue>
            <KeyValue label="Record id">
              <InlineCode>{run.recordId}</InlineCode>
            </KeyValue>
            <KeyValue label="Started">{formatDateTime(run.createdAt)}</KeyValue>
          </dl>
        </Card>
        <Card title="Approval summary" subtitle={`${run.approvals.length} approval step(s)`}>
          {run.approvals.length === 0 ? (
            <p className="muted">This run has no approval steps. All action steps executed immediately.</p>
          ) : (
            <ul className="plain-list">
              {run.approvals.map((approval) => (
                <li key={approval.id} className="recent-row">
                  <div>
                    <strong>{approval.stepName}</strong>
                    <div className="muted small">Approver role: {approval.approverRole}</div>
                  </div>
                  <StatusBadge status={approval.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {run.approvals.length > 0 ? (
        <Card title="Approvals">
          <div className="stack">
            {run.approvals.map((approval) => (
              <ApprovalDecisionCard key={approval.id} approval={approval} showRunLink={false} />
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  )
}
