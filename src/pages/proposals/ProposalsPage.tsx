import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Check,
  Download,
  Eye,
  FileClock,
  GitPullRequest,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react'
import { proposalsApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import type { MetadataPatch, ProposalResponse, ReviewRequest, SnapshotResponse } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { useToast } from '../../context/ToastContext'
import { ConfirmDialog, Modal } from '../../components/Modal'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  InlineCode,
  JsonBlock,
  PageHeader,
  SelectInput,
  Spinner,
  StatusBadge,
  TableWrap,
  TextInput,
  TextareaInput,
} from '../../components/ui'
import { downloadText, formatDateTime, parseJson, safeJson } from '../../lib/format'

interface ChangeDraft {
  key: number
  kind: 'object' | 'workflow'
  operation: 'upsert' | 'delete'
  developerName: string
  documentJson: string
  documentError?: string
}

let changeKey = 1

const OBJECT_EXAMPLE = safeJson({
  developerName: 'project',
  label: 'Project',
  description: 'A customer project',
  fields: [
    { name: 'name', type: 'text', required: true, readOnly: false, defaultValue: null, options: null },
    { name: 'status', type: 'status', required: false, readOnly: false, defaultValue: 'active', options: ['active', 'on_hold', 'completed'] },
  ],
  actions: ['submit'],
  views: [{ name: 'default', type: 'list', fields: ['name', 'status'] }],
  relationships: [],
  sharingDefault: 'private',
})

const WORKFLOW_EXAMPLE = safeJson({
  developerName: 'expense_approval__c',
  label: 'Expense approval',
  objectName: 'expense__c',
  triggerAction: 'submit',
  conditionJson: '{}',
  steps: [
    {
      name: 'Finance approval',
      actions: [],
      approverRole: 'Finance',
      conditionJson: null,
      amountThreshold: 100000,
    },
  ],
})

function blankChange(): ChangeDraft {
  return { key: changeKey++, kind: 'object', operation: 'upsert', developerName: '', documentJson: '' }
}

function documentFor(change: ChangeDraft): { ok: true; value: Record<string, unknown> | null } | { ok: false; error: string } {
  if (change.operation === 'delete') return { ok: true, value: null }
  const parsed = parseJson<unknown>(change.documentJson)
  if (!parsed.ok) return { ok: false, error: parsed.error }
  if (!parsed.value || typeof parsed.value !== 'object' || Array.isArray(parsed.value)) {
    return { ok: false, error: 'Document must be a JSON object.' }
  }
  return { ok: true, value: parsed.value as Record<string, unknown> }
}

export function ProposalsPage() {
  const auth = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [createOpen, setCreateOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [changes, setChanges] = useState<ChangeDraft[]>([blankChange()])
  const [formError, setFormError] = useState<string | null>(null)
  const [reviewing, setReviewing] = useState<ProposalResponse | null>(null)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewError, setReviewError] = useState<string | null>(null)
  const [publishing, setPublishing] = useState<ProposalResponse | null>(null)
  const [viewingSnapshot, setViewingSnapshot] = useState<string | null>(null)
  const [rollingBack, setRollingBack] = useState<SnapshotResponse | null>(null)

  const proposalsQuery = useQuery({
    queryKey: ['proposals'],
    queryFn: () => proposalsApi.list(),
    retry: false,
  })
  const snapshotsQuery = useQuery({
    queryKey: ['proposal-snapshots'],
    queryFn: () => proposalsApi.snapshots(),
    retry: false,
  })
  const snapshotQuery = useQuery({
    queryKey: ['proposal-snapshot', viewingSnapshot],
    queryFn: () => proposalsApi.snapshot(viewingSnapshot ?? ''),
    enabled: Boolean(viewingSnapshot),
  })

  const createMutation = useMutation({
    mutationFn: (body: { title: string; description: string; changes: MetadataPatch[] }) => proposalsApi.create(body),
    onSuccess: (proposal) => {
      toast.success('Proposal created', `${proposal.title} is pending review.`)
      queryClient.invalidateQueries({ queryKey: ['proposals'] })
      setCreateOpen(false)
    },
  })

  const reviewMutation = useMutation({
    mutationFn: ({ proposal, body }: { proposal: ProposalResponse; body: ReviewRequest }) =>
      proposalsApi.review(proposal.id, body),
    onSuccess: (updated) => {
      toast.success(
        updated.status === 'approved' ? 'Proposal approved' : 'Proposal rejected',
        updated.title,
      )
      queryClient.invalidateQueries({ queryKey: ['proposals'] })
      setReviewing(null)
      setReviewComment('')
    },
  })

  const publishMutation = useMutation({
    mutationFn: (proposal: ProposalResponse) => proposalsApi.publish(proposal.id),
    onSuccess: (updated) => {
      toast.success('Proposal published', `${updated.title} was applied and a configuration snapshot was created.`)
      queryClient.invalidateQueries({ queryKey: ['proposals'] })
      queryClient.invalidateQueries({ queryKey: ['proposal-snapshots'] })
      queryClient.invalidateQueries({ queryKey: ['engine', 'objects'] })
      setPublishing(null)
    },
    onError: (error) => {
      toast.error('Publish failed', errorMessage(error))
      setPublishing(null)
    },
  })

  const rollbackMutation = useMutation({
    mutationFn: (snapshot: SnapshotResponse) => proposalsApi.rollback(snapshot.id),
    onSuccess: (snapshot) => {
      toast.success('Configuration rolled back', `Created snapshot version ${snapshot.version}: ${snapshot.label}`)
      queryClient.invalidateQueries({ queryKey: ['proposals'] })
      queryClient.invalidateQueries({ queryKey: ['proposal-snapshots'] })
      queryClient.invalidateQueries({ queryKey: ['engine', 'objects'] })
      setRollingBack(null)
    },
    onError: (error) => {
      toast.error('Rollback failed', errorMessage(error))
      setRollingBack(null)
    },
  })

  const proposals = proposalsQuery.data ?? []
  const snapshots = snapshotsQuery.data ?? []
  const canReview = auth.can('proposals.review')
  const canPublish = auth.can('proposals.publish')
  const canCreate = auth.can('proposals.create')

  const resetForm = () => {
    setTitle('')
    setDescription('')
    setChanges([blankChange()])
    setFormError(null)
  }

  const updateChange = (key: number, patch: Partial<ChangeDraft>) => {
    setChanges((current) => current.map((change) => (change.key === key ? { ...change, ...patch } : change)))
  }

  const submitProposal = async (event: FormEvent) => {
    event.preventDefault()
    if (!title.trim()) {
      setFormError('Title is required.')
      return
    }
    if (!description.trim()) {
      setFormError('Description is required.')
      return
    }
    if (changes.length === 0) {
      setFormError('Add at least one metadata change.')
      return
    }
    const patches: MetadataPatch[] = []
    for (let i = 0; i < changes.length; i++) {
      const change = changes[i]
      if (!change.developerName.trim()) {
        setFormError(`Change ${i + 1}: developer name is required.`)
        return
      }
      const documentResult = documentFor(change)
      if (!documentResult.ok) {
        setFormError(`Change ${i + 1}: ${documentResult.error}`)
        return
      }
      patches.push({
        kind: change.kind,
        operation: change.operation,
        developerName: change.developerName.trim(),
        document: documentResult.value,
      })
    }
    setFormError(null)
    try {
      await createMutation.mutateAsync({
        title: title.trim(),
        description: description.trim(),
        changes: patches,
      })
      resetForm()
    } catch (error) {
      setFormError(errorMessage(error))
    }
  }

  const openReview = (proposal: ProposalResponse) => {
    setReviewing(proposal)
    setReviewComment('')
    setReviewError(null)
  }

  const submitReview = async (approve: boolean) => {
    if (!reviewing) return
    setReviewError(null)
    try {
      await reviewMutation.mutateAsync({
        proposal: reviewing,
        body: { approve, comment: reviewComment.trim() || null },
      })
    } catch (error) {
      setReviewError(errorMessage(error))
    }
  }

  const counted = {
    pending: proposals.filter((p) => p.status === 'pending').length,
    approved: proposals.filter((p) => p.status === 'approved').length,
    published: proposals.filter((p) => p.status === 'published').length,
  }

  return (
    <div className="page-stack">
      <PageHeader
        title="Proposals"
        subtitle="Governed configuration changes for objects and workflows — reviewed, published atomically, and rollback-ready."
        actions={
          <>
            <Button
              variant="outline"
              icon={<RefreshCw size={15} />}
              onClick={() => {
                proposalsQuery.refetch()
                snapshotsQuery.refetch()
              }}
            >
              Refresh
            </Button>
            {canCreate ? (
              <Button
                icon={<Plus size={15} />}
                onClick={() => {
                  resetForm()
                  setCreateOpen(true)
                }}
              >
                New proposal
              </Button>
            ) : null}
          </>
        }
      />

      <div className="stat-strip">
        <div className="stat-pill">
          <span className="muted small">Pending review</span>
          <strong>{counted.pending}</strong>
        </div>
        <div className="stat-pill">
          <span className="muted small">Approved, awaiting publish</span>
          <strong>{counted.approved}</strong>
        </div>
        <div className="stat-pill">
          <span className="muted small">Published</span>
          <strong>{counted.published}</strong>
        </div>
        <div className="stat-pill">
          <span className="muted small">Snapshots</span>
          <strong>{snapshots.length}</strong>
        </div>
      </div>

      {proposalsQuery.isLoading ? <Spinner label="Loading proposals…" /> : null}
      {proposalsQuery.isError ? (
        <ErrorBanner error={proposalsQuery.error} onRetry={() => proposalsQuery.refetch()} />
      ) : null}

      <Card title="Configuration proposals" subtitle="Nothing changes in production until a proposal is approved and published." padded={false}>
        {proposalsQuery.isSuccess && proposals.length === 0 ? (
          <EmptyState
            icon={<GitPullRequest size={22} />}
            title="No proposals yet"
            description={
              canCreate
                ? 'Create a proposal to add or modify an object definition or workflow.'
                : 'Configuration changes will appear here for review.'
            }
            action={
              canCreate ? (
                <Button
                  icon={<Plus size={15} />}
                  onClick={() => {
                    resetForm()
                    setCreateOpen(true)
                  }}
                >
                  New proposal
                </Button>
              ) : undefined
            }
          />
        ) : null}
        {proposals.length > 0 ? (
          <TableWrap>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Proposal</th>
                  <th>Status</th>
                  <th>Changes</th>
                  <th>Requested</th>
                  <th>Reviewed</th>
                  <th className="align-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {proposals.map((proposal) => (
                  <tr key={proposal.id}>
                    <td>
                      <strong>{proposal.title}</strong>
                      <div className="muted small">{proposal.description}</div>
                      <div className="muted small">
                        <InlineCode>{proposal.id}</InlineCode>
                      </div>
                    </td>
                    <td>
                      <StatusBadge status={proposal.status} />
                    </td>
                    <td>{proposal.changeCount}</td>
                    <td>{formatDateTime(proposal.createdAt)}</td>
                    <td>{proposal.reviewedAt ? formatDateTime(proposal.reviewedAt) : '—'}</td>
                    <td>
                      <div className="row-actions">
                        {proposal.status === 'pending' && canReview ? (
                          <>
                            <Button size="sm" icon={<Check size={13} />} onClick={() => openReview(proposal)}>
                              Review
                            </Button>
                          </>
                        ) : null}
                        {proposal.status === 'approved' && canPublish ? (
                          <Button
                            size="sm"
                            variant="outline"
                            icon={<Check size={13} />}
                            onClick={() => setPublishing(proposal)}
                          >
                            Publish
                          </Button>
                        ) : null}
                        {proposal.status === 'pending' && !canReview ? (
                          <span className="muted small">Awaiting reviewer</span>
                        ) : null}
                        {proposal.status === 'approved' && !canPublish ? (
                          <span className="muted small">Awaiting publisher</span>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        ) : null}
      </Card>

      <Card
        title="Configuration snapshots"
        subtitle="Each publish records a snapshot; rollback restores it and records a new snapshot version."
        actions={
          <Button variant="outline" size="sm" icon={<RefreshCw size={14} />} onClick={() => snapshotsQuery.refetch()}>
            Refresh
          </Button>
        }
        padded={false}
      >
        {snapshotsQuery.isLoading ? <Spinner label="Loading snapshots…" /> : null}
        {snapshotsQuery.isError ? (
          <div className="pad-md">
            <ErrorBanner error={snapshotsQuery.error} onRetry={() => snapshotsQuery.refetch()} />
          </div>
        ) : null}
        {snapshotsQuery.isSuccess && snapshots.length === 0 ? (
          <div className="pad-md">
            <p className="muted">No snapshots yet. Publishing a proposal creates the first snapshot.</p>
          </div>
        ) : null}
        {snapshots.length > 0 ? (
          <TableWrap>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Version</th>
                  <th>Label</th>
                  <th>Objects</th>
                  <th>Created</th>
                  <th className="align-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {snapshots.map((snapshot) => (
                  <tr key={snapshot.id}>
                    <td>
                      <Badge tone="info">v{snapshot.version}</Badge>
                    </td>
                    <td>{snapshot.label}</td>
                    <td>{snapshot.objectCount}</td>
                    <td>{formatDateTime(snapshot.createdAt)}</td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`View snapshot ${snapshot.version}`}
                          title="View configuration JSON"
                          onClick={() => setViewingSnapshot(snapshot.id)}
                        >
                          <Eye size={16} />
                        </button>
                        {canPublish ? (
                          <button
                            type="button"
                            className="icon-btn icon-btn-danger"
                            aria-label={`Roll back to snapshot ${snapshot.version}`}
                            title="Roll back to this snapshot"
                            onClick={() => setRollingBack(snapshot)}
                          >
                            <RotateCcw size={16} />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        ) : null}
      </Card>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New configuration proposal"
        description="Propose one or more object or workflow patches. Nothing is applied at creation."
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={createMutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" form="proposal-form" loading={createMutation.isPending}>
              Create proposal
            </Button>
          </>
        }
      >
        <form id="proposal-form" className="form-stack" onSubmit={submitProposal} noValidate>
          {formError ? <p className="field-error">{formError}</p> : null}
          <div className="form-grid-2">
            <Field label="Title" htmlFor="proposal-title" required>
              <TextInput id="proposal-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Add budget field to project" />
            </Field>
            <Field label="Description" htmlFor="proposal-description" required>
              <TextInput
                id="proposal-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Why this change is needed"
              />
            </Field>
          </div>

          <div>
            <div className="section-title-row">
              <h3 className="section-title">Changes</h3>
              <Button variant="outline" size="sm" icon={<Plus size={14} />} onClick={() => setChanges((current) => [...current, blankChange()])}>
                Add change
              </Button>
            </div>
            <div className="step-draft-list">
              {changes.map((change, index) => (
                <div key={change.key} className="step-draft">
                  <div className="step-draft-head">
                    <strong>Change {index + 1}</strong>
                    <div className="row-gap">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          const example = change.kind === 'object' ? OBJECT_EXAMPLE : WORKFLOW_EXAMPLE
                          const parsed = JSON.parse(example) as Record<string, unknown>
                          if (change.developerName.trim()) parsed.developerName = change.developerName.trim()
                          updateChange(change.key, { documentJson: JSON.stringify(parsed, null, 2) })
                        }}
                        disabled={change.operation === 'delete'}
                      >
                        Fill example
                      </Button>
                      <button
                        type="button"
                        className="icon-btn icon-btn-danger"
                        aria-label={`Remove change ${index + 1}`}
                        onClick={() => setChanges((current) => current.filter((item) => item.key !== change.key))}
                        disabled={changes.length <= 1}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                  <div className="form-grid-2">
                    <Field label="Kind" htmlFor={`change-kind-${change.key}`}>
                      <SelectInput
                        id={`change-kind-${change.key}`}
                        value={change.kind}
                        onChange={(event) => updateChange(change.key, { kind: event.target.value as 'object' | 'workflow' })}
                      >
                        <option value="object">Object definition</option>
                        <option value="workflow">Workflow definition</option>
                      </SelectInput>
                    </Field>
                    <Field label="Operation" htmlFor={`change-op-${change.key}`}>
                      <SelectInput
                        id={`change-op-${change.key}`}
                        value={change.operation}
                        onChange={(event) => updateChange(change.key, { operation: event.target.value as 'upsert' | 'delete' })}
                      >
                        <option value="upsert">Upsert (create or update)</option>
                        <option value="delete">Delete target</option>
                      </SelectInput>
                    </Field>
                    <Field label="Developer name" htmlFor={`change-name-${change.key}`} required className="field-span-2">
                      <TextInput
                        id={`change-name-${change.key}`}
                        value={change.developerName}
                        onChange={(event) => updateChange(change.key, { developerName: event.target.value })}
                        placeholder={change.kind === 'object' ? 'project' : 'expense_approval__c'}
                      />
                    </Field>
                    {change.operation !== 'delete' ? (
                      <Field
                        label="Document JSON"
                        htmlFor={`change-doc-${change.key}`}
                        required
                        className="field-span-2"
                        hint="Full ObjectDefinition or WorkflowDefinition object."
                      >
                        <TextareaInput
                          id={`change-doc-${change.key}`}
                          rows={9}
                          className="mono-input"
                          value={change.documentJson}
                          onChange={(event) => updateChange(change.key, { documentJson: event.target.value })}
                          placeholder='{ "developerName": "...", ... }'
                        />
                      </Field>
                    ) : (
                      <p className="muted field-span-2">Delete removes the target definition when published.</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(reviewing)}
        onClose={() => setReviewing(null)}
        title={reviewing ? `Review proposal: ${reviewing.title}` : 'Review proposal'}
        description="Only pending proposals can be reviewed. Approval makes the proposal eligible for publishing."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setReviewing(null)} disabled={reviewMutation.isPending}>
              Cancel
            </Button>
            <Button
              variant="danger"
              icon={<X size={14} />}
              loading={reviewMutation.isPending && reviewMutation.variables?.body.approve === false}
              onClick={() => submitReview(false)}
            >
              Reject
            </Button>
            <Button
              icon={<Check size={14} />}
              loading={reviewMutation.isPending && reviewMutation.variables?.body.approve === true}
              onClick={() => submitReview(true)}
            >
              Approve
            </Button>
          </>
        }
      >
        {reviewing ? (
          <div className="form-stack">
            {reviewError ? <p className="field-error">{reviewError}</p> : null}
            <p className="muted">{reviewing.description}</p>
            <Field label="Review comment" htmlFor="review-comment" hint="Optional; stored with the review decision.">
              <TextareaInput
                id="review-comment"
                rows={3}
                value={reviewComment}
                onChange={(event) => setReviewComment(event.target.value)}
                placeholder="Looks good to publish"
              />
            </Field>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(publishing)}
        title="Publish proposal?"
        message={
          publishing
            ? `“${publishing.title}” will be applied atomically. A snapshot of the current configuration is created first.`
            : ''
        }
        confirmLabel="Publish"
        tone="primary"
        busy={publishMutation.isPending}
        onCancel={() => setPublishing(null)}
        onConfirm={() => {
          if (publishing) publishMutation.mutate(publishing)
        }}
      />

      <ConfirmDialog
        open={Boolean(rollingBack)}
        title="Roll back configuration?"
        message={
          rollingBack
            ? `Published configuration will be restored to snapshot v${rollingBack.version} (“${rollingBack.label}”). A new snapshot is recorded for the rollback.`
            : ''
        }
        confirmLabel="Roll back"
        busy={rollbackMutation.isPending}
        onCancel={() => setRollingBack(null)}
        onConfirm={() => {
          if (rollingBack) rollbackMutation.mutate(rollingBack)
        }}
      />

      <Modal
        open={Boolean(viewingSnapshot)}
        onClose={() => setViewingSnapshot(null)}
        title="Configuration snapshot"
        description={viewingSnapshot ? `Snapshot ${viewingSnapshot}` : undefined}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setViewingSnapshot(null)}>
              Close
            </Button>
            {snapshotQuery.data ? (
              <Button
                icon={<Download size={14} />}
                onClick={() => downloadText(JSON.stringify(snapshotQuery.data, null, 2), `aurora-snapshot-${viewingSnapshot}.json`)}
              >
                Download JSON
              </Button>
            ) : null}
          </>
        }
      >
        {snapshotQuery.isLoading ? <Spinner label="Loading snapshot…" /> : null}
        {snapshotQuery.isError ? <ErrorBanner error={snapshotQuery.error} /> : null}
        {snapshotQuery.data ? <JsonBlock value={snapshotQuery.data} maxHeight={420} /> : null}
      </Modal>

      <p className="muted small">
        <FileClock size={13} aria-hidden="true" /> Publishing requires the <InlineCode>proposals.publish</InlineCode>{' '}
        permission; reviewing requires <InlineCode>proposals.review</InlineCode>.
      </p>
    </div>
  )
}
