import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, Database, Eye, Filter, Pencil, Plus, RefreshCw, Search, X } from 'lucide-react'
import { engineApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import type { FieldDefinition, JsonObject, ObjectDefinition, RecordEnvelope, RecordFilter } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { useToast } from '../../context/ToastContext'
import { ConfirmDialog } from '../../components/Modal'
import { RecordFormModal, fieldLabel } from '../../components/RecordFormModal'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  InlineCode,
  PageHeader,
  SelectInput,
  Spinner,
  StatusBadge,
  TableWrap,
  TextInput,
} from '../../components/ui'
import { formatDate, titleCase } from '../../lib/format'

const OPERATORS = [
  { value: 'eq', label: 'equals' },
  { value: 'ne', label: 'not equals' },
  { value: 'contains', label: 'contains' },
  { value: 'gt', label: 'greater than' },
  { value: 'gte', label: 'greater or equal' },
  { value: 'lt', label: 'less than' },
  { value: 'lte', label: 'less or equal' },
  { value: 'in', label: 'in list' },
]

interface FilterDraft {
  field: string
  operator: string
  value: string
}

function filterValueFor(field: FieldDefinition | undefined, operator: string, raw: string): unknown {
  const text = raw.trim()
  if (operator === 'in') {
    return text
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const numeric = Number(part)
        return Number.isFinite(numeric) && part !== '' ? numeric : part
      })
  }
  if (field) {
    const type = field.type.toLowerCase()
    if (['number', 'currency', 'decimal', 'integer', 'percent'].includes(type)) {
      const numeric = Number(text)
      return Number.isFinite(numeric) ? numeric : text
    }
    if (type === 'boolean') return text.toLowerCase() === 'true'
  }
  if (text.toLowerCase() === 'true') return true
  if (text.toLowerCase() === 'false') return false
  return text
}

function renderCellValue(value: unknown): string {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'object') {
    const json = JSON.stringify(value)
    return json.length > 60 ? `${json.slice(0, 60)}…` : json
  }
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) return formatDate(value)
  const text = String(value)
  return text.length > 80 ? `${text.slice(0, 80)}…` : text
}

function ObjectPicker({ objects }: { objects: ObjectDefinition[] }) {
  return (
    <div className="object-card-grid">
      {objects.map((object) => (
        <Link key={object.developerName} to={`/records/${encodeURIComponent(object.developerName)}`} className="object-card">
          <span className="object-card-icon">
            <Database size={20} aria-hidden="true" />
          </span>
          <div>
            <h3>{object.label}</h3>
            <p className="muted small">
              <InlineCode>{object.developerName}</InlineCode>
            </p>
            {object.description ? <p className="object-card-desc">{object.description}</p> : null}
            <p className="muted small">
              {object.fields.length} fields · {object.actions.length} action(s)
            </p>
          </div>
        </Link>
      ))}
    </div>
  )
}

export function RecordsPage() {
  const { objectName } = useParams<{ objectName?: string }>()
  const auth = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()

  const objectsQuery = useQuery({
    queryKey: ['engine', 'objects'],
    queryFn: () => engineApi.objects(),
  })

  const objects = objectsQuery.data ?? []
  const definition = useMemo(
    () => objects.find((item) => item.developerName === objectName) ?? null,
    [objects, objectName],
  )

  const [filters, setFilters] = useState<FilterDraft[]>([{ field: '', operator: 'eq', value: '' }])
  const [appliedFilters, setAppliedFilters] = useState<RecordFilter[]>([])
  const [sortBy, setSortBy] = useState('')
  const [descending, setDescending] = useState(false)
  const [take, setTake] = useState(50)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<RecordEnvelope | null>(null)
  const [archiving, setArchiving] = useState<RecordEnvelope | null>(null)

  useEffect(() => {
    setFilters([{ field: '', operator: 'eq', value: '' }])
    setAppliedFilters([])
    setSortBy('')
    setDescending(false)
    setFormOpen(false)
    setEditing(null)
  }, [objectName])

  const recordsQuery = useQuery({
    queryKey: ['records', objectName, appliedFilters, sortBy, descending, take],
    queryFn: () => {
      if (!objectName) return Promise.resolve([])
      if (appliedFilters.length > 0) {
        return engineApi.queryRecords(objectName, {
          filters: appliedFilters,
          sortBy: sortBy || null,
          descending,
          take,
        })
      }
      return engineApi.records(objectName, {
        sortBy: sortBy || undefined,
        descending,
        take,
      })
    },
    enabled: Boolean(objectName && definition),
    retry: false,
  })

  const createMutation = useMutation({
    mutationFn: (payload: JsonObject) => engineApi.createRecord(objectName ?? '', payload),
  })
  const patchMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: JsonObject }) =>
      engineApi.patchRecord(objectName ?? '', id, payload),
  })
  const archiveMutation = useMutation({
    mutationFn: (id: string) => engineApi.deleteRecord(objectName ?? '', id),
  })

  const applyFilters = () => {
    if (!definition) return
    const next: RecordFilter[] = []
    for (const draft of filters) {
      if (!draft.field || !draft.value.trim()) continue
      const fieldDef = definition.fields.find((field) => field.name === draft.field)
      next.push({
        field: draft.field,
        operator: draft.operator,
        value: filterValueFor(fieldDef, draft.operator, draft.value),
      })
    }
    setAppliedFilters(next)
  }

  const clearFilters = () => {
    setFilters([{ field: '', operator: 'eq', value: '' }])
    setAppliedFilters([])
  }

  const submitRecord = async (payload: JsonObject) => {
    if (editing) {
      await patchMutation.mutateAsync({ id: editing.id, payload })
      toast.success('Record updated', `${definition?.label ?? objectName} was updated.`)
      queryClient.invalidateQueries({ queryKey: ['record', objectName, editing.id] })
    } else {
      await createMutation.mutateAsync(payload)
      toast.success('Record created', `A new ${definition?.label ?? objectName} was created.`)
    }
    queryClient.invalidateQueries({ queryKey: ['records', objectName] })
    setFormOpen(false)
    setEditing(null)
  }

  const confirmArchive = async () => {
    if (!archiving) return
    try {
      await archiveMutation.mutateAsync(archiving.id)
      toast.success('Record archived', 'The record is hidden from active lists but retained for history.')
      queryClient.invalidateQueries({ queryKey: ['records', objectName] })
      setArchiving(null)
    } catch (error) {
      toast.error('Could not archive record', errorMessage(error))
    }
  }

  const canCreate = auth.can('records.create')
  const canUpdate = auth.can('records.update')
  const canDelete = auth.can('records.delete')

  const columns: FieldDefinition[] = useMemo(() => {
    if (!definition) return []
    const viewFields = definition.views.find((view) => view.fields?.length)?.fields
    const names = viewFields?.length ? viewFields : definition.fields.slice(0, 5).map((field) => field.name)
    const resolved = names
      .map((name) => definition.fields.find((field) => field.name === name))
      .filter((field): field is FieldDefinition => Boolean(field))
    return (resolved.length ? resolved : definition.fields.slice(0, 5))
  }, [definition])

  if (!objectName) {
    return (
      <div className="page-stack">
        <PageHeader
          title="Records"
          subtitle="Browse tenant-defined business objects. Every row and field respects your record-level permissions."
        />
        {objectsQuery.isLoading ? <Spinner label="Loading objects…" /> : null}
        {objectsQuery.isError ? <ErrorBanner error={objectsQuery.error} onRetry={() => objectsQuery.refetch()} /> : null}
        {objectsQuery.isSuccess && objects.length === 0 ? (
          <EmptyState
            icon={<Database size={24} />}
            title="No objects available"
            description="Install core objects from the Objects screen, then come back to create and manage records."
            action={
              <Link to="/objects" className="btn btn-primary btn-md">
                Go to objects
              </Link>
            }
          />
        ) : null}
        {objects.length > 0 ? <ObjectPicker objects={objects} /> : null}
      </div>
    )
  }

  if (objectsQuery.isLoading || (objectsQuery.isSuccess && !definition)) {
    if (objectsQuery.isLoading) return <Spinner label="Loading object…" />
    return (
      <div className="page-stack">
        <ErrorBanner error={new Error(`Object “${objectName}” was not found in published metadata.`)} />
        <Link to="/records" className="btn btn-outline btn-md">
          Back to objects
        </Link>
      </div>
    )
  }

  if (objectsQuery.isError) {
    return <ErrorBanner error={objectsQuery.error} onRetry={() => objectsQuery.refetch()} />
  }

  if (!definition) return null

  const records = recordsQuery.data ?? []

  return (
    <div className="page-stack">
      <PageHeader
        title={definition.label}
        subtitle={
          <>
            <InlineCode>{definition.developerName}</InlineCode> · {records.length} record(s) visible to you
          </>
        }
        actions={
          <>
            <Button variant="outline" icon={<RefreshCw size={15} />} onClick={() => recordsQuery.refetch()}>
              Refresh
            </Button>
            {canCreate ? (
              <Button
                icon={<Plus size={15} />}
                onClick={() => {
                  setEditing(null)
                  setFormOpen(true)
                }}
              >
                New {definition.label.toLowerCase()}
              </Button>
            ) : null}
          </>
        }
      />

      <Card>
        <div className="records-toolbar">
          <div className="filter-builder">
            {filters.map((draft, index) => (
              <div key={index} className="filter-row">
                <SelectInput
                  aria-label="Filter field"
                  value={draft.field}
                  onChange={(event) =>
                    setFilters((current) =>
                      current.map((item, i) => (i === index ? { ...item, field: event.target.value } : item)),
                    )
                  }
                >
                  <option value="">Choose field…</option>
                  {definition.fields.map((field) => (
                    <option key={field.name} value={field.name}>
                      {fieldLabel(field)}
                    </option>
                  ))}
                </SelectInput>
                <SelectInput
                  aria-label="Filter operator"
                  value={draft.operator}
                  onChange={(event) =>
                    setFilters((current) =>
                      current.map((item, i) => (i === index ? { ...item, operator: event.target.value } : item)),
                    )
                  }
                >
                  {OPERATORS.map((operator) => (
                    <option key={operator.value} value={operator.value}>
                      {operator.label}
                    </option>
                  ))}
                </SelectInput>
                <TextInput
                  aria-label="Filter value"
                  placeholder={draft.operator === 'in' ? 'value1, value2' : 'Value'}
                  value={draft.value}
                  onChange={(event) =>
                    setFilters((current) =>
                      current.map((item, i) => (i === index ? { ...item, value: event.target.value } : item)),
                    )
                  }
                />
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Remove filter"
                  onClick={() => setFilters((current) => current.filter((_, i) => i !== index))}
                >
                  <X size={16} />
                </button>
                {index === filters.length - 1 ? (
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<Filter size={14} />}
                    onClick={() => setFilters((current) => [...current, { field: '', operator: 'eq', value: '' }])}
                  >
                    Add
                  </Button>
                ) : null}
              </div>
            ))}
            <div className="filter-actions">
              <Button size="sm" icon={<Search size={14} />} onClick={applyFilters}>
                Apply filters
              </Button>
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                Clear
              </Button>
              {appliedFilters.length > 0 ? (
                <Badge tone="primary">{appliedFilters.length} filter(s) active</Badge>
              ) : null}
            </div>
          </div>
          <div className="sort-controls">
            <Field label="Sort by" htmlFor="records-sort">
              <SelectInput
                id="records-sort"
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value)}
              >
                <option value="">Default</option>
                {definition.fields.map((field) => (
                  <option key={field.name} value={field.name}>
                    {fieldLabel(field)}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field label="Order" htmlFor="records-order">
              <SelectInput
                id="records-order"
                value={descending ? 'desc' : 'asc'}
                onChange={(event) => setDescending(event.target.value === 'desc')}
              >
                <option value="asc">Ascending</option>
                <option value="desc">Descending</option>
              </SelectInput>
            </Field>
            <Field label="Limit" htmlFor="records-take">
              <SelectInput
                id="records-take"
                value={String(take)}
                onChange={(event) => setTake(Number(event.target.value))}
              >
                {[25, 50, 100, 200].map((limit) => (
                  <option key={limit} value={limit}>
                    {limit} rows
                  </option>
                ))}
              </SelectInput>
            </Field>
          </div>
        </div>
      </Card>

      <Card padded={false}>
        {recordsQuery.isLoading ? <Spinner label="Loading records…" /> : null}
        {recordsQuery.isError ? (
          <div className="pad-md">
            <ErrorBanner error={recordsQuery.error} onRetry={() => recordsQuery.refetch()} />
          </div>
        ) : null}
        {recordsQuery.isSuccess && records.length === 0 ? (
          <EmptyState
            icon={<Database size={22} />}
            title="No records yet"
            description={
              appliedFilters.length
                ? 'No records match the current filters. Try clearing or adjusting them.'
                : canCreate
                  ? 'Create your first record or import a CSV/XLSX file.'
                  : 'There are no records visible to your role yet.'
            }
            action={
              appliedFilters.length ? (
                <Button variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : canCreate ? (
                <div className="row-gap">
                  <Button
                    onClick={() => {
                      setEditing(null)
                      setFormOpen(true)
                    }}
                  >
                    <Plus size={15} /> New {definition.label.toLowerCase()}
                  </Button>
                  <Link to="/import" className="btn btn-outline btn-md">
                    Import file
                  </Link>
                </div>
              ) : undefined
            }
          />
        ) : null}
        {records.length > 0 ? (
          <TableWrap>
            <table className="data-table">
              <thead>
                <tr>
                  {columns.map((column) => (
                    <th key={column.name}>{fieldLabel(column)}</th>
                  ))}
                  <th>Status</th>
                  <th>Updated</th>
                  <th className="align-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.id}>
                    {columns.map((column, columnIndex) => (
                      <td key={column.name}>
                        {columnIndex === 0 ? (
                          <Link to={`/records/${encodeURIComponent(definition.developerName)}/${record.id}`} className="table-link">
                            {renderCellValue(record.data[column.name])}
                          </Link>
                        ) : (
                          renderCellValue(record.data[column.name])
                        )}
                      </td>
                    ))}
                    <td>
                      <StatusBadge status={record.status ?? (typeof record.data.status === 'string' ? record.data.status : null)} />
                    </td>
                    <td>{formatDate(record.updatedAt)}</td>
                    <td>
                      <div className="row-actions">
                        <Link
                          to={`/records/${encodeURIComponent(definition.developerName)}/${record.id}`}
                          className="icon-btn"
                          aria-label="View record"
                          title="View record"
                        >
                          <Eye size={16} />
                        </Link>
                        {canUpdate ? (
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label="Edit record"
                            title="Edit record"
                            onClick={() => {
                              setEditing(record)
                              setFormOpen(true)
                            }}
                          >
                            <Pencil size={16} />
                          </button>
                        ) : null}
                        {canDelete ? (
                          <button
                            type="button"
                            className="icon-btn icon-btn-danger"
                            aria-label="Archive record"
                            title="Archive record"
                            onClick={() => setArchiving(record)}
                          >
                            <Archive size={16} />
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

      <RecordFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false)
          setEditing(null)
        }}
        definition={definition}
        record={editing}
        onSubmit={submitRecord}
        submitting={createMutation.isPending || patchMutation.isPending}
      />

      <ConfirmDialog
        open={Boolean(archiving)}
        title={`Archive ${definition.label.toLowerCase()}?`}
        message="Archived records are hidden from active lists and queries, but retained for audit history."
        confirmLabel="Archive record"
        busy={archiveMutation.isPending}
        onCancel={() => setArchiving(null)}
        onConfirm={confirmArchive}
      />

      <div className="muted small">
        Tip: use the <strong>New</strong> form or import records from CSV/XLSX. Actions declared on {titleCase(definition.developerName)} are available on the record detail screen.
      </div>
    </div>
  )
}
