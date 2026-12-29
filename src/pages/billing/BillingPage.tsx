import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarClock, Eye, Play, Plus, RefreshCw, Repeat } from 'lucide-react'
import { billingApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import type { BillingSourceDefinition, SaveBillingSourceRequest } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { useToast } from '../../context/ToastContext'
import { Modal } from '../../components/Modal'
import {
  Badge,
  Button,
  Card,
  CheckboxField,
  EmptyState,
  ErrorBanner,
  Field,
  InlineCode,
  PageHeader,
  SelectInput,
  Spinner,
  StatusBadge,
  TabBar,
  TableWrap,
  TextInput,
  TextareaInput,
} from '../../components/ui'
import { formatDate, formatDateTime, formatMoney, parseJson, todayIso } from '../../lib/format'
import { FinanceNav } from '../finance/FinanceNav'

interface SourceForm {
  developerName: string
  label: string
  description: string
  objectName: string
  amountField: string
  customerField: string
  descriptionField: string
  filterExpressionJson: string
  currency: string
  serviceDateField: string
  invoiceGroupBy: string
  lineGroupBy: string
  scheduleJson: string
  active: boolean
}

const EMPTY_SOURCE: SourceForm = {
  developerName: '',
  label: '',
  description: '',
  objectName: '',
  amountField: 'amount',
  customerField: 'customer',
  descriptionField: 'description',
  filterExpressionJson: '',
  currency: 'INR',
  serviceDateField: '',
  invoiceGroupBy: '',
  lineGroupBy: '',
  scheduleJson: '',
  active: true,
}

export function BillingPage() {
  const auth = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const canManage = auth.can('manage_billing')
  const [tab, setTab] = useState<'runs' | 'sources'>('runs')

  const [sourceOpen, setSourceOpen] = useState(false)
  const [editingSource, setEditingSource] = useState<BillingSourceDefinition | null>(null)
  const [sourceForm, setSourceForm] = useState<SourceForm>(EMPTY_SOURCE)
  const [sourceError, setSourceError] = useState<string | null>(null)

  const [runOpen, setRunOpen] = useState(false)
  const [periodStart, setPeriodStart] = useState(`${todayIso().slice(0, 8)}01`)
  const [periodEnd, setPeriodEnd] = useState(todayIso())
  const [selectedSources, setSelectedSources] = useState<string[]>([])
  const [runError, setRunError] = useState<string | null>(null)

  const [retainerOpen, setRetainerOpen] = useState(false)
  const [retainerSourceId, setRetainerSourceId] = useState('')
  const [retainerAsOf, setRetainerAsOf] = useState(todayIso())
  const [retainerError, setRetainerError] = useState<string | null>(null)

  const runsQuery = useQuery({
    queryKey: ['billing', 'runs'],
    queryFn: () => billingApi.runs(),
    retry: false,
  })
  const sourcesQuery = useQuery({
    queryKey: ['billing', 'sources'],
    queryFn: () => billingApi.sources(),
    retry: false,
  })

  const runs = runsQuery.data ?? []
  const sources = sourcesQuery.data ?? []
  const retainerSources = sources.filter((source) => source.scheduleJson)

  const saveSource = useMutation({
    mutationFn: (body: SaveBillingSourceRequest) => billingApi.saveSource(body),
    onSuccess: (saved) => {
      toast.success('Billing source saved', `${saved.label} (${saved.developerName})`)
      queryClient.invalidateQueries({ queryKey: ['billing', 'sources'] })
      setSourceOpen(false)
      setEditingSource(null)
      setSourceError(null)
    },
    onError: (error) => setSourceError(errorMessage(error)),
  })

  const createRun = useMutation({
    mutationFn: () =>
      billingApi.createRun({
        periodStart,
        periodEnd,
        sources: selectedSources.length > 0 ? selectedSources : null,
      }),
    onSuccess: (run) => {
      toast.success('Billing run created', `${run.itemCount} item(s) staged for review.`)
      queryClient.invalidateQueries({ queryKey: ['billing', 'runs'] })
      setRunOpen(false)
      setRunError(null)
      navigate(`/billing/runs/${run.id}`)
    },
    onError: (error) => setRunError(errorMessage(error)),
  })

  const createRetainer = useMutation({
    mutationFn: () => billingApi.createRetainerRun({ sourceId: retainerSourceId, asOf: retainerAsOf || null }),
    onSuccess: (run) => {
      toast.success('Retainer run created', `Next due date: ${run.nextDueDate ? formatDate(run.nextDueDate) : 'n/a'}.`)
      queryClient.invalidateQueries({ queryKey: ['billing', 'runs'] })
      setRetainerOpen(false)
      setRetainerError(null)
      navigate(`/billing/runs/${run.id}`)
    },
    onError: (error) => setRetainerError(errorMessage(error)),
  })

  const openSource = (source?: BillingSourceDefinition) => {
    if (source) {
      setEditingSource(source)
      setSourceForm({
        developerName: source.developerName,
        label: source.label,
        description: source.description ?? '',
        objectName: source.objectName,
        amountField: source.amountField,
        customerField: source.customerField,
        descriptionField: source.descriptionField,
        filterExpressionJson: source.filterExpressionJson ?? '',
        currency: source.currency ?? '',
        serviceDateField: source.serviceDateField ?? '',
        invoiceGroupBy: source.invoiceGroupBy ?? '',
        lineGroupBy: source.lineGroupBy ?? '',
        scheduleJson: source.scheduleJson ?? '',
        active: source.active,
      })
    } else {
      setEditingSource(null)
      setSourceForm(EMPTY_SOURCE)
    }
    setSourceError(null)
    setSourceOpen(true)
  }

  const submitSource = (event: FormEvent) => {
    event.preventDefault()
    const form = sourceForm
    if (!/^[a-z0-9][a-z0-9-]*$/.test(form.developerName.trim())) {
      setSourceError('Developer name must use lowercase letters, digits and hyphens (e.g. billable-timesheets).')
      return
    }
    if (!form.label.trim()) {
      setSourceError('Label is required.')
      return
    }
    if (!form.objectName.trim() || !form.amountField.trim() || !form.customerField.trim() || !form.descriptionField.trim()) {
      setSourceError('Object name, amount field, customer field and description field are required.')
      return
    }
    const filterText = form.filterExpressionJson.trim()
    if (filterText) {
      const parsed = parseJson<unknown>(filterText)
      if (!parsed.ok) {
        setSourceError(`Filter expression JSON: ${parsed.error}`)
        return
      }
      if (!parsed.value || typeof parsed.value !== 'object' || Array.isArray(parsed.value)) {
        setSourceError('Filter expression must be a JSON object of field-to-literal pairs.')
        return
      }
    }
    const scheduleText = form.scheduleJson.trim()
    if (scheduleText) {
      const parsed = parseJson<unknown>(scheduleText)
      if (!parsed.ok) {
        setSourceError(`Schedule JSON: ${parsed.error}`)
        return
      }
    }
    setSourceError(null)
    saveSource.mutate({
      developerName: form.developerName.trim(),
      label: form.label.trim(),
      description: form.description.trim() || null,
      objectName: form.objectName.trim(),
      amountField: form.amountField.trim(),
      customerField: form.customerField.trim(),
      descriptionField: form.descriptionField.trim(),
      filterExpressionJson: filterText || null,
      currency: form.currency.trim() || null,
      serviceDateField: form.serviceDateField.trim() || null,
      invoiceGroupBy: form.invoiceGroupBy.trim() || null,
      lineGroupBy: form.lineGroupBy.trim() || null,
      scheduleJson: scheduleText || null,
      active: form.active,
    })
  }

  const submitRun = (event: FormEvent) => {
    event.preventDefault()
    if (!periodStart || !periodEnd) {
      setRunError('Period start and end dates are required.')
      return
    }
    if (periodEnd < periodStart) {
      setRunError('Period end must be on or after period start.')
      return
    }
    setRunError(null)
    createRun.mutate()
  }

  const submitRetainer = (event: FormEvent) => {
    event.preventDefault()
    if (!retainerSourceId) {
      setRetainerError('Choose a retainer source with schedule metadata.')
      return
    }
    setRetainerError(null)
    createRetainer.mutate()
  }

  const updateSourceForm = <K extends keyof SourceForm>(key: K, value: SourceForm[K]) =>
    setSourceForm((current) => ({ ...current, [key]: value }))

  return (
    <div className="page-stack">
      <PageHeader
        title="Billing runs"
        subtitle="Turn eligible records into staged invoice lines, review them, then generate draft invoices per customer."
        actions={
          <>
            <Button
              variant="outline"
              icon={<RefreshCw size={15} />}
              onClick={() => {
                runsQuery.refetch()
                sourcesQuery.refetch()
              }}
            >
              Refresh
            </Button>
            {canManage ? (
              <>
                <Button variant="outline" icon={<Plus size={15} />} onClick={() => openSource()}>
                  New source
                </Button>
                <Button
                  icon={<Play size={15} />}
                  onClick={() => {
                    setSelectedSources([])
                    setRunError(null)
                    setRunOpen(true)
                  }}
                >
                  New run
                </Button>
              </>
            ) : null}
          </>
        }
      />
      <FinanceNav />

      {!canManage ? (
        <div className="notice notice-info">
          <div className="notice-body">
            You can inspect billing sources and runs. Creating sources, starting runs, reviewing items and generating
            invoices require the <code className="inline-code">manage_billing</code> permission.
          </div>
        </div>
      ) : null}

      <Card>
        <div className="toolbar-row">
          <TabBar
            tabs={[
              { id: 'runs', label: 'Runs', count: runs.length },
              { id: 'sources', label: 'Sources', count: sources.length },
            ]}
            value={tab}
            onChange={setTab}
          />
          {canManage ? (
            <div className="row-gap">
              <Button
                variant="outline"
                size="sm"
                icon={<CalendarClock size={14} />}
                onClick={() => {
                  setRetainerSourceId(retainerSources[0]?.id ?? '')
                  setRetainerAsOf(todayIso())
                  setRetainerError(null)
                  setRetainerOpen(true)
                }}
              >
                Retainer run
              </Button>
            </div>
          ) : null}
        </div>
      </Card>

      {tab === 'runs' ? (
        <>
          {runsQuery.isLoading ? <Spinner label="Loading billing runs…" /> : null}
          {runsQuery.isError ? <ErrorBanner error={runsQuery.error} onRetry={() => runsQuery.refetch()} /> : null}
          <Card padded={false}>
            {runsQuery.isSuccess && runs.length === 0 ? (
              <EmptyState
                icon={<Repeat size={22} />}
                title="No billing runs yet"
                description={
                  canManage
                    ? 'Configure a billing source, then start a run for a period to stage billable items.'
                    : 'Billing runs started by your finance team will appear here.'
                }
                action={
                  canManage ? (
                    <div className="row-gap">
                      <Button variant="outline" onClick={() => openSource()}>
                        New source
                      </Button>
                      <Button icon={<Play size={15} />} onClick={() => setRunOpen(true)}>
                        New run
                      </Button>
                    </div>
                  ) : undefined
                }
              />
            ) : null}
            {runs.length > 0 ? (
              <TableWrap>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Run</th>
                      <th>Status</th>
                      <th>Period</th>
                      <th>Sources</th>
                      <th className="align-right">Items</th>
                      <th className="align-right">Excluded</th>
                      <th className="align-right">Total</th>
                      <th className="align-right">Invoiced</th>
                      <th>Started</th>
                      <th className="align-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {runs.map((run) => (
                      <tr key={run.id}>
                        <td>
                          <Link to={`/billing/runs/${run.id}`} className="table-link">
                            {run.sourceId ? 'Retainer run' : 'Period run'}
                          </Link>
                          <div className="muted small">
                            <InlineCode>{run.id}</InlineCode>
                          </div>
                        </td>
                        <td>
                          <StatusBadge status={run.status} />
                        </td>
                        <td>
                          {formatDate(run.periodStart)} → {formatDate(run.periodEnd)}
                        </td>
                        <td>{run.sources.length ? run.sources.join(', ') : '—'}</td>
                        <td className="align-right">{run.itemCount}</td>
                        <td className="align-right">{run.excludedCount}</td>
                        <td className="align-right">{formatMoney(run.totalAmount)}</td>
                        <td className="align-right">{formatMoney(run.invoicedAmount)}</td>
                        <td>{formatDateTime(run.startedAt)}</td>
                        <td>
                          <div className="row-actions">
                            <Link to={`/billing/runs/${run.id}`} className="icon-btn" aria-label="Open billing run">
                              <Eye size={16} />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            ) : null}
          </Card>
        </>
      ) : (
        <>
          {sourcesQuery.isLoading ? <Spinner label="Loading billing sources…" /> : null}
          {sourcesQuery.isError ? <ErrorBanner error={sourcesQuery.error} onRetry={() => sourcesQuery.refetch()} /> : null}
          <Card padded={false}>
            {sourcesQuery.isSuccess && sources.length === 0 ? (
              <EmptyState
                icon={<Repeat size={22} />}
                title="No billing sources"
                description="A billing source maps an engine object's fields to invoice lines using declarative rules."
                action={
                  canManage ? (
                    <Button icon={<Plus size={15} />} onClick={() => openSource()}>
                      New source
                    </Button>
                  ) : undefined
                }
              />
            ) : null}
            {sources.length > 0 ? (
              <TableWrap>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Source</th>
                      <th>Object</th>
                      <th>Field mapping</th>
                      <th>Filter</th>
                      <th>Active</th>
                      <th className="align-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sources.map((source) => (
                      <tr key={source.id}>
                        <td>
                          <strong>{source.label}</strong>
                          <div className="muted small">
                            <InlineCode>{source.developerName}</InlineCode>
                          </div>
                          {source.description ? <div className="muted small">{source.description}</div> : null}
                        </td>
                        <td>
                          <InlineCode>{source.objectName}</InlineCode>
                        </td>
                        <td className="small">
                          amount: <InlineCode>{source.amountField}</InlineCode>
                          <br />
                          customer: <InlineCode>{source.customerField}</InlineCode>
                          <br />
                          description: <InlineCode>{source.descriptionField}</InlineCode>
                        </td>
                        <td className="small">
                          {source.filterExpressionJson ? <InlineCode>{source.filterExpressionJson}</InlineCode> : '—'}
                          {source.scheduleJson ? (
                            <div className="pad-top-xs">
                              <Badge tone="info">Recurring schedule</Badge>
                            </div>
                          ) : null}
                        </td>
                        <td>
                          <Badge tone={source.active ? 'success' : 'neutral'}>{source.active ? 'Active' : 'Inactive'}</Badge>
                        </td>
                        <td>
                          <div className="row-actions">
                            {canManage ? (
                              <Button variant="outline" size="sm" onClick={() => openSource(source)}>
                                Edit
                              </Button>
                            ) : (
                              <span className="muted small">Read only</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            ) : null}
          </Card>
        </>
      )}

      <Modal
        open={sourceOpen}
        onClose={() => setSourceOpen(false)}
        title={editingSource ? `Edit billing source: ${editingSource.developerName}` : 'New billing source'}
        description="Sources are evaluated dynamically when a run collects items. No code is deployed."
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setSourceOpen(false)} disabled={saveSource.isPending}>
              Cancel
            </Button>
            <Button type="submit" form="billing-source-form" loading={saveSource.isPending}>
              Save source
            </Button>
          </>
        }
      >
        <form id="billing-source-form" className="form-stack" onSubmit={submitSource} noValidate>
          {sourceError ? <p className="field-error">{sourceError}</p> : null}
          <div className="form-grid-2">
            <Field label="Developer name" htmlFor="bs-dev" required hint="Upsert key, e.g. billable-timesheets">
              <TextInput
                id="bs-dev"
                value={sourceForm.developerName}
                onChange={(event) => updateSourceForm('developerName', event.target.value)}
                disabled={Boolean(editingSource)}
              />
            </Field>
            <Field label="Label" htmlFor="bs-label" required>
              <TextInput
                id="bs-label"
                value={sourceForm.label}
                onChange={(event) => updateSourceForm('label', event.target.value)}
              />
            </Field>
          </div>
          <Field label="Description" htmlFor="bs-desc">
            <TextInput
              id="bs-desc"
              value={sourceForm.description}
              onChange={(event) => updateSourceForm('description', event.target.value)}
            />
          </Field>
          <div className="form-grid-2">
            <Field label="Object name" htmlFor="bs-object" required hint="Engine object queried for records.">
              <TextInput
                id="bs-object"
                value={sourceForm.objectName}
                onChange={(event) => updateSourceForm('objectName', event.target.value)}
                placeholder="timesheet__c"
              />
            </Field>
            <Field label="Currency" htmlFor="bs-currency" hint="Default when records do not include a currency.">
              <SelectInput
                id="bs-currency"
                value={sourceForm.currency}
                onChange={(event) => updateSourceForm('currency', event.target.value)}
              >
                <option value="">None</option>
                {['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD'].map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field label="Amount field" htmlFor="bs-amount" required>
              <TextInput
                id="bs-amount"
                value={sourceForm.amountField}
                onChange={(event) => updateSourceForm('amountField', event.target.value)}
              />
            </Field>
            <Field label="Customer field" htmlFor="bs-customer" required>
              <TextInput
                id="bs-customer"
                value={sourceForm.customerField}
                onChange={(event) => updateSourceForm('customerField', event.target.value)}
              />
            </Field>
            <Field label="Description field" htmlFor="bs-description" required>
              <TextInput
                id="bs-description"
                value={sourceForm.descriptionField}
                onChange={(event) => updateSourceForm('descriptionField', event.target.value)}
              />
            </Field>
            <Field label="Service date field" htmlFor="bs-service-date">
              <TextInput
                id="bs-service-date"
                value={sourceForm.serviceDateField}
                onChange={(event) => updateSourceForm('serviceDateField', event.target.value)}
                placeholder="date"
              />
            </Field>
            <Field label="Invoice group by" htmlFor="bs-invoice-group" hint="Group items into one invoice per value.">
              <TextInput
                id="bs-invoice-group"
                value={sourceForm.invoiceGroupBy}
                onChange={(event) => updateSourceForm('invoiceGroupBy', event.target.value)}
                placeholder="customer"
              />
            </Field>
            <Field label="Line group by" htmlFor="bs-line-group" hint="Combine lines with the same value.">
              <TextInput
                id="bs-line-group"
                value={sourceForm.lineGroupBy}
                onChange={(event) => updateSourceForm('lineGroupBy', event.target.value)}
                placeholder="project"
              />
            </Field>
          </div>
          <Field
            label="Filter expression JSON"
            htmlFor="bs-filter"
            hint='Field-to-literal pairs, e.g. {"status":"approved","billable":true}'
          >
            <TextareaInput
              id="bs-filter"
              rows={2}
              className="mono-input"
              value={sourceForm.filterExpressionJson}
              onChange={(event) => updateSourceForm('filterExpressionJson', event.target.value)}
            />
          </Field>
          <Field
            label="Schedule JSON"
            htmlFor="bs-schedule"
            hint="Optional recurring retainer metadata: customer, amount, frequency, start/end date, currency, description."
          >
            <TextareaInput
              id="bs-schedule"
              rows={3}
              className="mono-input"
              value={sourceForm.scheduleJson}
              onChange={(event) => updateSourceForm('scheduleJson', event.target.value)}
            />
          </Field>
          <CheckboxField
            label="Active"
            hint="Inactive sources are skipped by period runs unless explicitly selected."
            checked={sourceForm.active}
            onChange={(checked) => updateSourceForm('active', checked)}
          />
        </form>
      </Modal>

      <Modal
        open={runOpen}
        onClose={() => setRunOpen(false)}
        title="Start billing run"
        description="Collects eligible records for the period into staged items. The run starts in review status; no invoices are created yet."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setRunOpen(false)} disabled={createRun.isPending}>
              Cancel
            </Button>
            <Button type="submit" form="billing-run-form" loading={createRun.isPending}>
              Start run
            </Button>
          </>
        }
      >
        <form id="billing-run-form" className="form-stack" onSubmit={submitRun} noValidate>
          {runError ? <p className="field-error">{runError}</p> : null}
          <div className="form-grid-2">
            <Field label="Period start" htmlFor="br-start" required>
              <TextInput id="br-start" type="date" value={periodStart} onChange={(event) => setPeriodStart(event.target.value)} />
            </Field>
            <Field label="Period end" htmlFor="br-end" required>
              <TextInput id="br-end" type="date" value={periodEnd} onChange={(event) => setPeriodEnd(event.target.value)} />
            </Field>
          </div>
          <div>
            <p className="field-label">Sources</p>
            <p className="field-hint">Leave all unchecked to evaluate every active source.</p>
            <div className="checkbox-stack pad-top-xs">
              {sources.map((source) => (
                <CheckboxField
                  key={source.developerName}
                  label={`${source.label} (${source.developerName})`}
                  hint={source.active ? undefined : 'Inactive source'}
                  checked={selectedSources.includes(source.developerName)}
                  onChange={(checked) =>
                    setSelectedSources((current) =>
                      checked ? [...current, source.developerName] : current.filter((name) => name !== source.developerName),
                    )
                  }
                />
              ))}
              {sources.length === 0 ? <p className="muted small">No sources are configured yet.</p> : null}
            </div>
          </div>
        </form>
      </Modal>

      <Modal
        open={retainerOpen}
        onClose={() => setRetainerOpen(false)}
        title="Create retainer run"
        description="Creates a billing run for due recurring retainer occurrences from a source's schedule metadata and advances its next due date."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setRetainerOpen(false)} disabled={createRetainer.isPending}>
              Cancel
            </Button>
            <Button type="submit" form="retainer-form" loading={createRetainer.isPending}>
              Create retainer run
            </Button>
          </>
        }
      >
        <form id="retainer-form" className="form-stack" onSubmit={submitRetainer} noValidate>
          {retainerError ? <p className="field-error">{retainerError}</p> : null}
          {retainerSources.length === 0 ? (
            <p className="muted">
              No source has schedule metadata yet. Edit a billing source and provide a schedule JSON to use retainers.
            </p>
          ) : null}
          <Field label="Retainer source" htmlFor="retainer-source" required>
            <SelectInput
              id="retainer-source"
              value={retainerSourceId}
              onChange={(event) => setRetainerSourceId(event.target.value)}
            >
              <option value="">Select source…</option>
              {retainerSources.map((source) => (
                <option key={source.id} value={source.id}>
                  {source.label} ({source.developerName})
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field label="As of date" htmlFor="retainer-asof" hint="Defaults to today when left blank.">
            <TextInput
              id="retainer-asof"
              type="date"
              value={retainerAsOf}
              onChange={(event) => setRetainerAsOf(event.target.value)}
            />
          </Field>
        </form>
      </Modal>
    </div>
  )
}
