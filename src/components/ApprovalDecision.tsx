import { useState, type ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, X } from 'lucide-react'
import { workflowsApi } from '../api/aurora'
import { errorMessage } from '../api/client'
import type { ApprovalResponse } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { useToast } from '../context/ToastContext'
import { formatDateTime } from '../lib/format'
import { Badge, Button, StatusBadge, TextInput } from './ui'

export function ApprovalDecisionCard({
  approval,
  showRunLink = true,
  linkToRun,
}: {
  approval: ApprovalResponse
  showRunLink?: boolean
  linkToRun?: (runId: string) => ReactNode
}) {
  const auth = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [comment, setComment] = useState('')
  const [error, setError] = useState<string | null>(null)
  const canApprove = auth.can('workflows.approve')

  const mutation = useMutation({
    mutationFn: (decision: 'approve' | 'reject') =>
      workflowsApi.decide(approval.id, { decision, comment: comment.trim() || null }),
    onSuccess: (updated) => {
      toast.success(
        updated.status === 'approved' ? 'Approval approved' : 'Approval rejected',
        `${approval.stepName} for ${approval.approverRole}.`,
      )
      setError(null)
      setComment('')
      queryClient.invalidateQueries({ queryKey: ['approvals'] })
      queryClient.invalidateQueries({ queryKey: ['workflow-run', approval.runId] })
    },
    onError: (err) => {
      setError(errorMessage(err))
      toast.error('Decision failed', errorMessage(err))
    },
  })

  return (
    <article className={`approval-card ${approval.status === 'pending' ? 'approval-pending' : ''}`}>
      <div className="approval-head">
        <div>
          <h3 className="approval-title">{approval.stepName}</h3>
          <p className="muted small">
            Approver role: <strong>{approval.approverRole}</strong> · Run:{' '}
            {showRunLink && linkToRun ? linkToRun(approval.runId) : approval.runId}
          </p>
        </div>
        <StatusBadge status={approval.status} />
      </div>
      {approval.comment ? (
        <p className="approval-comment">
          <strong>Comment:</strong> {approval.comment}
        </p>
      ) : null}
      {approval.decidedAt ? (
        <p className="muted small">Decided {formatDateTime(approval.decidedAt)}</p>
      ) : null}
      {approval.status === 'pending' ? (
        <div className="approval-actions">
          {canApprove ? (
            <>
              <TextInput
                aria-label={`Comment for ${approval.stepName}`}
                placeholder="Optional comment…"
                value={comment}
                onChange={(event) => setComment(event.target.value)}
              />
              <Button
                size="sm"
                loading={mutation.isPending && mutation.variables === 'approve'}
                onClick={() => mutation.mutate('approve')}
                icon={<Check size={14} />}
              >
                Approve
              </Button>
              <Button
                variant="danger"
                size="sm"
                loading={mutation.isPending && mutation.variables === 'reject'}
                onClick={() => mutation.mutate('reject')}
                icon={<X size={14} />}
              >
                Reject
              </Button>
            </>
          ) : (
            <Badge tone="warning">You need workflows.approve to decide this step</Badge>
          )}
        </div>
      ) : null}
      {error ? <p className="field-error pad-top-xs">{error}</p> : null}
    </article>
  )
}
