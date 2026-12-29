import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ClipboardCheck, RefreshCw } from 'lucide-react'
import { workflowsApi } from '../../api/aurora'
import { useAuth } from '../../auth/AuthContext'
import { ApprovalDecisionCard } from '../../components/ApprovalDecision'
import {
  Button,
  Card,
  CheckboxField,
  EmptyState,
  ErrorBanner,
  Notice,
  PageHeader,
  Spinner,
} from '../../components/ui'

export function ApprovalsPage() {
  const auth = useAuth()
  const [onlyMine, setOnlyMine] = useState(false)
  const query = useQuery({
    queryKey: ['approvals', onlyMine],
    queryFn: () => workflowsApi.approvals(onlyMine),
    retry: false,
  })
  const approvals = query.data ?? []

  return (
    <div className="page-stack">
      <PageHeader
        title="Approvals"
        subtitle="Pending approval steps routed by role. Admin and Owner can decide any step."
        actions={
          <Button variant="outline" icon={<RefreshCw size={15} />} onClick={() => query.refetch()}>
            Refresh
          </Button>
        }
      />

      {!auth.can('workflows.approve') ? (
        <Notice tone="warning" title="Read-only approval view">
          Your role does not include <code className="inline-code">workflows.approve</code>, so you can inspect the inbox
          but cannot decide approval steps.
        </Notice>
      ) : null}

      <Card>
        <div className="approvals-filter">
          <CheckboxField
            label="Only show steps for my roles"
            hint="Filters by your organisation roles via the onlyMine query parameter."
            checked={onlyMine}
            onChange={setOnlyMine}
          />
          {query.data ? (
            <span className="muted small">
              {approvals.length} approval{approvals.length === 1 ? '' : 's'}
            </span>
          ) : null}
        </div>
      </Card>

      {query.isLoading ? <Spinner label="Loading approval inbox…" /> : null}
      {query.isError ? <ErrorBanner error={query.error} onRetry={() => query.refetch()} /> : null}

      {query.isSuccess && approvals.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck size={24} />}
          title="No approvals waiting"
          description={
            onlyMine
              ? 'Nothing is pending for your roles right now. Try turning off the “only mine” filter.'
              : 'When a workflow step requires approval, it will appear here.'
          }
        />
      ) : null}

      {approvals.length > 0 ? (
        <div className="stack">
          {approvals.map((approval) => (
            <ApprovalDecisionCard
              key={approval.id}
              approval={approval}
              linkToRun={(runId) => (
                <Link to={`/workflows/runs/${runId}`} className="inline-link">
                  View run
                </Link>
              )}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}
