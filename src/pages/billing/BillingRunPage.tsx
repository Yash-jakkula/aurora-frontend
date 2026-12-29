import { useMemo, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Check, FileText, RefreshCw, X } from 'lucide-react'
import { billingApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import type { BillingItem, GenerateInvoiceResult } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { useToast } from '../../context/ToastContext'
import { Modal } from '../../components/Modal'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  InlineCode,
  KeyValue,
  PageHeader,
  Spinner,
  StatusBadge,
  TableWrap,
  TextInput,
} from '../../components/ui'
import { formatDate, formatDateTime, formatNumber, formatMoney } from '../../lib/format'

export function BillingRunPage() {
  const { runId = '' } = useParams<{ runId: string }>()
  const auth = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const canManage = auth.can('manage_billing')

  const [selected, setSelected] = useState<string[]>([])
  const [decision, setDecision] = useState<'exclude' | 'include'>('exclude')
  const [reason, setReason] = useState('')
  const [reviewError, setReviewError] = useState<string | null>(null)
  const [generateOpen, setGenerateOpen] = useState(false)
  const [generated, setGenerated] = useState<GenerateInvoiceResult | null>(null)

  const runQuery = useQuery({
    queryKey: ['billing', 'run', runId],
    queryFn: () => billingApi.run(runId),
    enabled: Boolean(runId),
    retry: false,
  })
  const itemsQuery = useQuery({
    queryKey: ['billing', 'items', runId],
    queryFn: () => billingApi.runItems(runId),
    enabled: Boolean(runId),
    retry: false,
  })

  const reviewMutation = useMutation({
    mutationFn: () =>
      billingApi.reviewRun(runId, {
        itemIds: selected,
        decision,
        reason: reason.trim() || null,
      }),
    onSuccess: (run) => {
      toast.success(
        decision === 'exclude' ? 'Items excluded' : 'Items included',
        `${selected.length} item(s) updated. Run total: ${formatMoney(run.totalAmount)}.`,
      )
      setSelected([])
      setReason('')
      setReviewError(null)
      queryClient.invalidateQueries({ queryKey: ['billing', 'run', runId] })
      queryClient.invalidateQueries({ queryKey: ['billing', 'items', runId] })
      queryClient.invalidateQueries({ queryKey: ['billing', 'runs'] })
    },
    onError: (error) => setReviewError(errorMessage(error)),
  })

  const generateMutation = useMutation({
    mutationFn: () => billingApi.generateInvoice(runId),
    onSuccess: (result) => {
      setGenerated(result)
      setGenerateOpen(false)
      toast.success('Invoices generated', `${result.invoiceCount} invoice(s) for ${formatMoney(result.totalAmount)}.`)
      queryClient.invalidateQueries({ queryKey: ['billing', 'run', runId] })
      queryClient.invalidateQueries({ queryKey: ['billing', 'items', runId] })
      queryClient.invalidateQueries({ queryKey: ['billing', 'runs'] })
      queryClient.invalidateQueries({ queryKey: ['finance', 'invoices'] })
      queryClient.invalidateQueries({ queryKey: ['finance', 'dashboard'] })
    },
    onError: (error) => {
      toast.error('Invoice generation failed', errorMessage(error))
      setGenerateOpen(false)
    },
  })

  const run = runQuery.data
  const items = useMemo(() => itemsQuery.data ?? [], [itemsQuery.data])
  const eligibleItems = items.filter((item) => item.status !== 'excluded')
  const selectable = items.filter((item) =>
    decision === 'exclude' ? item.status !== 'excluded' : item.status === 'excluded',
  )
  const allSelectableSelected = selectable.length > 0 && selectable.every((item) => selected.includes(item.id))

  const toggle = (id: string) => {
    setSelected((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]))
  }

  const toggleAll = () => {
    if (allSelectableSelected) {
      setSelected((current) => current.filter((id) => !selectable.some((item) => item.id === id)))
    } else {
      setSelected((current) => [...new Set([...current, ...selectable.map((item) => item.id)])])
    }
  }

  const submitReview = (event: FormEvent) => {
    event.preventDefault()
    if (selected.length === 0) {
      setReviewError('Select at least one item.')
      return
    }
    setReviewError(null)
    reviewMutation.mutate()
  }

  if (runQuery.isLoading) return <Spinner label="Loading billing run…" />

  if (runQuery.isError || !run) {
    return (
      <div className="page-stack">
        <Link to="/billing" className="back-link">
          <ArrowLeft size={15} /> Back to billing runs
        </Link>
        <ErrorBanner error={runQuery.error ?? new Error('Billing run not found.')} onRetry={() => runQuery.refetch()} />
      </div>
    )
  }

  const reviewItems: BillingItem[] = items

  return (
    <div className="page-stack">
      <Link to="/billing" className="back-link">
        <ArrowLeft size={15} /> Back to billing runs
      </Link>
      <PageHeader
        title={run.sourceId ? 'Retainer billing run' : 'Billing run'}
        subtitle={
          <>
            <InlineCode>{run.id}</InlineCode> · period {formatDate(run.periodStart)} → {formatDate(run.periodEnd)}
          </>
        }
        actions={
          <>
            <Button
              variant="outline"
              icon={<RefreshCw size={15} />}
              onClick={() => {
                runQuery.refetch()
                itemsQuery.refetch()
              }}
            >
              Refresh
            </Button>
            {canManage ? (
              <Button
                icon={<FileText size={15} />}
                onClick={() => setGenerateOpen(true)}
                disabled={run.status === 'failed' || eligibleItems.length === 0}
              >
                Generate invoices
              </Button>
            ) : null}
          </>
        }
      />

      {run.error ? (
        <div className="notice notice-danger">
          <div className="notice-body">
            <strong>Run error:</strong> {run.error}
          </div>
        </div>
      ) : null}

      <div className="metric-grid">
        <article className="metric-card accent-indigo">
          <div className="metric-card-top">
            <span className="metric-label">Run status</span>
          </div>
          <p className="metric-value metric-value-text">
            <StatusBadge status={run.status} />
          </p>
          <p className="metric-rule">Started by {run.startedBy}</p>
        </article>
        <article className="metric-card accent-cyan">
          <div className="metric-card-top">
            <span className="metric-label">Staged items</span>
          </div>
          <p className="metric-value">{formatNumber(run.itemCount)}</p>
          <p className="metric-rule">{run.excludedCount} excluded from invoicing</p>
        </article>
        <article className="metric-card accent-amber">
          <div className="metric-card-top">
            <span className="metric-label">Eligible total</span>
          </div>
          <p className="metric-value">{formatMoney(run.totalAmount)}</p>
          <p className="metric-rule">Sum of non-excluded item amounts</p>
        </article>
        <article className="metric-card accent-slate">
          <div className="metric-card-top">
            <span className="metric-label">Invoiced</span>
          </div>
          <p className="metric-value">{formatMoney(run.invoicedAmount)}</p>
          <p className="metric-rule">{run.invoiceCount} invoice(s) generated</p>
        </article>
      </div>

      <div className="two-col">
        <Card title="Run details">
          <dl className="detail-list">
            <KeyValue label="Period">
              {formatDate(run.periodStart)} → {formatDate(run.periodEnd)}
            </KeyValue>
            <KeyValue label="Sources">{run.sources.length ? run.sources.join(', ') : 'All active sources'}</KeyValue>
            <KeyValue label="Started">{formatDateTime(run.startedAt)}</KeyValue>
            <KeyValue label="Completed">{formatDateTime(run.completedAt)}</KeyValue>
            {run.sourceId ? (
              <KeyValue label="Retainer source">
                <InlineCode>{run.sourceId}</InlineCode>
              </KeyValue>
            ) : null}
            {run.nextDueDate ? <KeyValue label="Next due date">{formatDate(run.nextDueDate)}</KeyValue> : null}
          </dl>
        </Card>
        <Card title="How invoicing works">
          <ol className="flow-list">
            <li>Exclude any items that should not be billed under contract.</li>
            <li>Include previously excluded items if the decision changes.</li>
            <li>
              Generate draft invoices — items are grouped one invoice per customer and currency. Repeating the call is
              idempotent for already-invoiced items.
            </li>
          </ol>
        </Card>
      </div>

      {canManage ? (
        <Card title="Review items" subtitle="Select items, then exclude or include them with an audited reason.">
          <form className="form-stack" onSubmit={submitReview} noValidate>
            {reviewError ? <p className="field-error">{reviewError}</p> : null}
            <div className="form-grid-3">
              <Field label="Decision" htmlFor="review-decision">
                <div className="segmented">
                  <button
                    type="button"
                    className={`segment ${decision === 'exclude' ? 'segment-active' : ''}`}
                    onClick={() => {
                      setDecision('exclude')
                      setSelected([])
                    }}
                  >
                    Exclude ({items.filter((item) => item.status !== 'excluded').length})
                  </button>
                  <button
                    type="button"
                    className={`segment ${decision === 'include' ? 'segment-active' : ''}`}
                    onClick={() => {
                      setDecision('include')
                      setSelected([])
                    }}
                  >
                    Include ({items.filter((item) => item.status === 'excluded').length})
                  </button>
                </div>
              </Field>
              <Field label="Reason" htmlFor="review-reason" hint="Optional; stored with the audited decision.">
                <TextInput
                  id="review-reason"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="Not billable under contract"
                />
              </Field>
              <div className="field field-align-end">
                <Button type="submit" loading={reviewMutation.isPending} disabled={selected.length === 0}>
                  {decision === 'exclude' ? 'Exclude selected' : 'Include selected'} ({selected.length})
                </Button>
              </div>
            </div>
          </form>
        </Card>
      ) : null}

      <Card title="Run items" subtitle={`${items.length} staged item(s)`} padded={false}>
        {itemsQuery.isLoading ? <Spinner label="Loading run items…" /> : null}
        {itemsQuery.isError ? (
          <div className="pad-md">
            <ErrorBanner error={itemsQuery.error} onRetry={() => itemsQuery.refetch()} />
          </div>
        ) : null}
        {itemsQuery.isSuccess && items.length === 0 ? (
          <EmptyState
            icon={<FileText size={22} />}
            title="No items staged"
            description="No eligible records matched this run's sources, filters and period. Check source fields, filter JSON and service dates."
          />
        ) : null}
        {items.length > 0 ? (
          <TableWrap>
            <table className="data-table">
              <thead>
                <tr>
                  {canManage ? (
                    <th className="col-check">
                      <input
                        type="checkbox"
                        aria-label="Select all selectable items"
                        checked={allSelectableSelected}
                        disabled={selectable.length === 0}
                        onChange={toggleAll}
                      />
                    </th>
                  ) : null}
                  <th>Customer</th>
                  <th>Description</th>
                  <th>Source record</th>
                  <th className="align-right">Qty</th>
                  <th className="align-right">Unit price</th>
                  <th className="align-right">Amount</th>
                  <th>Service date</th>
                  <th>Status</th>
                  <th>Invoice</th>
                </tr>
              </thead>
              <tbody>
                {reviewItems.map((item) => {
                  const disabled = decision === 'exclude' ? item.status === 'excluded' : item.status !== 'excluded'
                  return (
                    <tr key={item.id} className={item.status === 'excluded' ? 'row-muted' : ''}>
                      {canManage ? (
                        <td className="col-check">
                          <input
                            type="checkbox"
                            aria-label={`Select item ${item.description}`}
                            checked={selected.includes(item.id)}
                            disabled={disabled}
                            onChange={() => toggle(item.id)}
                          />
                        </td>
                      ) : null}
                      <td>
                        <strong>{item.customerName}</strong>
                      </td>
                      <td>
                        {item.description}
                        {item.reason ? <div className="muted small">Reason: {item.reason}</div> : null}
                      </td>
                      <td className="small">
                        <InlineCode>{item.sourceObject}</InlineCode>
                        <div className="muted">
                          <InlineCode>{item.recordId}</InlineCode>
                        </div>
                      </td>
                      <td className="align-right">{formatNumber(item.quantity)}</td>
                      <td className="align-right">{formatMoney(item.unitPrice, item.currency)}</td>
                      <td className="align-right">{formatMoney(item.amount, item.currency)}</td>
                      <td>{formatDate(item.serviceDate)}</td>
                      <td>
                        <StatusBadge status={item.status} />
                      </td>
                      <td>
                        {item.invoiceId ? (
                          <Link to="/finance/invoices" className="inline-link">
                            {item.invoiceNumber ?? 'View invoice'}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </TableWrap>
        ) : null}
      </Card>

      {generated ? (
        <Card
          title="Generated invoices"
          subtitle={`${generated.invoiceCount} invoice(s), ${generated.itemCount} item(s), ${formatMoney(generated.totalAmount)}`}
          actions={
            <Button variant="ghost" size="sm" onClick={() => setGenerated(null)}>
              Dismiss
            </Button>
          }
        >
          <ul className="plain-list">
            {generated.invoices.map((invoice) => (
              <li key={invoice.invoiceId} className="recent-row">
                <div>
                  <strong>{invoice.number}</strong> · {invoice.customerName}
                  <div className="muted small">
                    {invoice.lineCount} line(s) · <InlineCode>{invoice.invoiceId}</InlineCode>
                  </div>
                </div>
                <strong>{formatMoney(invoice.amount, invoice.currency)}</strong>
              </li>
            ))}
          </ul>
          <div className="row-gap pad-top">
            <Link to="/finance/invoices" className="btn btn-outline btn-md">
              Open invoices
            </Link>
          </div>
        </Card>
      ) : null}

      {!canManage ? (
        <p className="muted small">
          Review decisions and invoice generation require the <InlineCode>manage_billing</InlineCode> permission.
        </p>
      ) : null}

      <Modal
        open={generateOpen}
        onClose={() => setGenerateOpen(false)}
        title="Generate draft invoices?"
        description="Eligible, non-excluded items are grouped into one draft invoice per customer and currency."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setGenerateOpen(false)} disabled={generateMutation.isPending}>
              Cancel
            </Button>
            <Button
              icon={<Check size={14} />}
              loading={generateMutation.isPending}
              onClick={() => generateMutation.mutate()}
            >
              Generate invoices
            </Button>
          </>
        }
      >
        <p>
          {eligibleItems.length} eligible item(s) totalling {formatMoney(run.totalAmount)} will be invoiced. Already
          invoiced items are skipped idempotently.
        </p>
      </Modal>

      <span className="visually-hidden">
        <X size={1} aria-hidden="true" />
        <Badge>review</Badge>
      </span>
    </div>
  )
}
