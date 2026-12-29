import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Boxes, Plus, RefreshCw, Save, Trash2 } from 'lucide-react'
import { engineApi, financeApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import type { FieldDefinition, ObjectDefinition } from '../../api/types'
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
  PageHeader,
  SelectInput,
  Spinner,
  TableWrap,
  TextInput,
  TextareaInput,
} from '../../components/ui'
import { titleCase } from '../../lib/format'

const FIELD_TYPES = ['text', 'textarea', 'number', 'currency', 'date', 'boolean', 'email', 'url', 'status', 'singleSelect', 'relation', 'user', 'json']

interface DraftField {
  key: number
  name: string
  type: string
  required: boolean
  readOnly: boolean
  options: string
}

let fieldKey = 1
function blankField(): DraftField {
  return { key: fieldKey++, name: '', type: 'text', required: false, readOnly: false, options: '' }
}

function ObjectDetail({ definition }: { definition: ObjectDefinition }) {
  return (
    <div className="stack">
      <div className="object-detail-head">
        <div>
          <h2 className="card-title">{definition.label}</h2>
          <p className="card-subtitle">
            <InlineCode>{definition.developerName}</InlineCode> {definition.description ? `— ${definition.description}` : ''}
          </p>
        </div>
        <div className="row-gap">
          <Badge tone="info">Sharing: {definition.sharingDefault || 'private'}</Badge>
          <Link to={`/records/${encodeURIComponent(definition.developerName)}`} className="btn btn-primary btn-md">
            Open records
          </Link>
        </div>
      </div>

      <div>
        <h3 className="section-title">Fields</h3>
        <TableWrap>
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Type</th>
                <th>Flags</th>
                <th>Options / relation</th>
              </tr>
            </thead>
            <tbody>
              {definition.fields.map((field) => (
                <tr key={field.name}>
                  <td>
                    <strong>{field.label ?? titleCase(field.name)}</strong>
                    <div className="muted small">
                      <InlineCode>{field.name}</InlineCode>
                    </div>
                  </td>
                  <td>{field.type}</td>
                  <td>
                    <div className="badge-row">
                      {field.required ? <Badge tone="warning">required</Badge> : null}
                      {field.readOnly ? <Badge tone="neutral">read only</Badge> : null}
                      {!field.required && !field.readOnly ? <span className="muted">—</span> : null}
                    </div>
                  </td>
                  <td>
                    {field.options?.length ? field.options.join(', ') : field.relatedObject ? `→ ${field.relatedObject}` : '—'}
                  </td>
                </tr>
              ))}
              {definition.fields.length === 0 ? (
                <tr>
                  <td colSpan={4} className="muted">
                    No fields defined.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </TableWrap>
      </div>

      <div className="two-col">
        <div>
          <h3 className="section-title">Actions</h3>
          {definition.actions.length ? (
            <div className="chip-row">
              {definition.actions.map((action) => (
                <Badge key={action} tone="primary">
                  {action}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="muted">No actions declared.</p>
          )}
        </div>
        <div>
          <h3 className="section-title">Views</h3>
          {definition.views.length ? (
            <ul className="plain-list">
              {definition.views.map((view) => (
                <li key={view.name}>
                  <strong>{view.name}</strong> <span className="muted">({view.type})</span>
                  {view.fields?.length ? <span className="muted"> · {view.fields.join(', ')}</span> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No views declared.</p>
          )}
        </div>
      </div>

      {definition.relationships?.length ? (
        <div>
          <h3 className="section-title">Relationships</h3>
          <ul className="plain-list">
            {definition.relationships.map((relationship) => (
              <li key={relationship.name}>
                <strong>{relationship.name}</strong> → {relationship.relatedObject} <span className="muted">({relationship.type})</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

export function ObjectsPage() {
  const auth = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const canManage = auth.can('manage_metadata')
  const [selectedName, setSelectedName] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [developerName, setDeveloperName] = useState('')
  const [label, setLabel] = useState('')
  const [description, setDescription] = useState('')
  const [sharingDefault, setSharingDefault] = useState('private')
  const [actions, setActions] = useState('')
  const [fields, setFields] = useState<DraftField[]>([blankField()])
  const [formError, setFormError] = useState<string | null>(null)

  const objectsQuery = useQuery({
    queryKey: ['engine', 'objects'],
    queryFn: () => engineApi.objects(),
  })

  const seedCore = useMutation({
    mutationFn: () => engineApi.seed(),
    onSuccess: (result) => {
      toast.success('Core objects installed', `${result.published} object definition(s) published.`)
      queryClient.invalidateQueries({ queryKey: ['engine', 'objects'] })
    },
    onError: (error) => toast.error('Could not install core objects', errorMessage(error)),
  })

  const seedFinance = useMutation({
    mutationFn: () => financeApi.seedObjects(),
    onSuccess: (result) => {
      toast.success('Finance objects installed', `${result.published} object definition(s) published.`)
      queryClient.invalidateQueries({ queryKey: ['engine', 'objects'] })
    },
    onError: (error) => toast.error('Could not install finance objects', errorMessage(error)),
  })

  const createObject = useMutation({
    mutationFn: (definition: ObjectDefinition) => engineApi.saveObjectDraft(definition.developerName, definition),
    onSuccess: (saved) => {
      toast.success('Object draft saved', `${saved.label} is ready to use once published in configuration.`)
      queryClient.invalidateQueries({ queryKey: ['engine', 'objects'] })
      setCreateOpen(false)
      setSelectedName(saved.developerName)
    },
  })

  const objects = objectsQuery.data ?? []
  const selected = objects.find((item) => item.developerName === selectedName) ?? objects[0] ?? null

  const resetCreateForm = () => {
    setDeveloperName('')
    setLabel('')
    setDescription('')
    setSharingDefault('private')
    setActions('')
    setFields([blankField()])
    setFormError(null)
  }

  const updateField = (key: number, patch: Partial<DraftField>) => {
    setFields((current) => current.map((field) => (field.key === key ? { ...field, ...patch } : field)))
  }

  const submitObject = async (event: FormEvent) => {
    event.preventDefault()
    const cleanName = developerName.trim()
    if (!/^[a-z][a-z0-9_]*$/.test(cleanName)) {
      setFormError('Developer name must start with a lowercase letter and contain only lowercase letters, digits and underscores.')
      return
    }
    if (!label.trim()) {
      setFormError('Label is required.')
      return
    }
    const builtFields: FieldDefinition[] = []
    for (const field of fields) {
      const name = field.name.trim()
      if (!name) continue
      if (!/^[a-z][a-z0-9_]*$/.test(name)) {
        setFormError(`Field name “${name}” must start with a lowercase letter and use lowercase letters, digits and underscores.`)
        return
      }
      builtFields.push({
        name,
        type: field.type,
        required: field.required,
        readOnly: field.readOnly,
        defaultValue: null,
        options: field.options.trim()
          ? field.options
              .split(',')
              .map((option) => option.trim())
              .filter(Boolean)
          : null,
      })
    }
    if (builtFields.length === 0) {
      setFormError('Add at least one named field.')
      return
    }
    const definition: ObjectDefinition = {
      developerName: cleanName,
      label: label.trim(),
      description: description.trim() || null,
      fields: builtFields,
      actions: actions
        .split(',')
        .map((action) => action.trim())
        .filter(Boolean),
      views: [{ name: 'default', type: 'list', fields: builtFields.map((field) => field.name) }],
      relationships: [],
      sharingDefault,
    }
    setFormError(null)
    try {
      await createObject.mutateAsync(definition)
      resetCreateForm()
    } catch (error) {
      setFormError(errorMessage(error))
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        title="Objects"
        subtitle="Published metadata definitions that drive screens, validation, records and imports."
        actions={
          <>
            {canManage ? (
              <Button
                variant="outline"
                icon={<Save size={15} />}
                loading={seedCore.isPending}
                onClick={() => seedCore.mutate()}
              >
                Install core objects
              </Button>
            ) : null}
            {canManage ? (
              <Button
                variant="outline"
                icon={<Save size={15} />}
                loading={seedFinance.isPending}
                onClick={() => seedFinance.mutate()}
              >
                Install finance objects
              </Button>
            ) : null}
            <Button variant="outline" icon={<RefreshCw size={15} />} onClick={() => objectsQuery.refetch()}>
              Refresh
            </Button>
            {canManage ? (
              <Button
                icon={<Plus size={15} />}
                onClick={() => {
                  resetCreateForm()
                  setCreateOpen(true)
                }}
              >
                New object draft
              </Button>
            ) : null}
          </>
        }
      />

      {objectsQuery.isLoading ? <Spinner label="Loading object definitions…" /> : null}
      {objectsQuery.isError ? <ErrorBanner error={objectsQuery.error} onRetry={() => objectsQuery.refetch()} /> : null}

      {objectsQuery.isSuccess && objects.length === 0 ? (
        <EmptyState
          icon={<Boxes size={24} />}
          title="No published objects yet"
          description={
            canManage
              ? 'Install the core CRM and delivery objects, or seed the typed finance objects to get started.'
              : 'An administrator needs to install or publish object definitions for this organisation.'
          }
          action={
            canManage ? (
              <Button loading={seedCore.isPending} onClick={() => seedCore.mutate()}>
                Install core objects
              </Button>
            ) : undefined
          }
        />
      ) : null}

      {objects.length > 0 ? (
        <div className="master-detail">
          <Card title="Definitions" subtitle={`${objects.length} published object(s)`} padded={false}>
            <ul className="object-list">
              {objects.map((object) => (
                <li key={object.developerName}>
                  <button
                    type="button"
                    className={`object-list-item ${selected?.developerName === object.developerName ? 'object-list-item-active' : ''}`}
                    onClick={() => setSelectedName(object.developerName)}
                  >
                    <div>
                      <strong>{object.label}</strong>
                      <span className="muted small">{object.developerName}</span>
                    </div>
                    <span className="object-count">{object.fields.length} fields</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            {selected ? <ObjectDetail definition={selected} /> : <p className="muted">Select an object.</p>}
          </Card>
        </div>
      ) : null}

      <Card title="Governed metadata changes" subtitle="How to change an existing object safely">
        <p className="muted">
          Saving a draft for a <InlineCode>developerName</InlineCode> that already exists is rejected with{' '}
          <InlineCode>409 Conflict</InlineCode>. Create a configuration proposal with an object patch, have it reviewed,
          then publish it; every publish creates a snapshot you can roll back.
        </p>
        <div className="row-gap pad-top">
          <Link to="/proposals" className="btn btn-outline btn-md">
            Open proposals
          </Link>
          <Link to="/templates" className="btn btn-ghost btn-md">
            Browse templates
          </Link>
        </div>
        {!canManage ? (
          <p className="muted small pad-top">
            You need the <InlineCode>manage_metadata</InlineCode> permission to save drafts or seed objects.
          </p>
        ) : null}
      </Card>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New object draft"
        description="Draft definitions are stored for authoring. Existing developer names return 409 — use proposals for changes."
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={createObject.isPending}>
              Cancel
            </Button>
            <Button type="submit" form="object-create-form" loading={createObject.isPending}>
              Save draft
            </Button>
          </>
        }
      >
        <form id="object-create-form" className="form-stack" onSubmit={submitObject} noValidate>
          {formError ? <p className="field-error">{formError}</p> : null}
          <div className="form-grid-2">
            <Field label="Developer name" htmlFor="obj-dev-name" required hint="lowercase_with_underscores">
              <TextInput
                id="obj-dev-name"
                value={developerName}
                onChange={(event) => setDeveloperName(event.target.value)}
                placeholder="service_ticket"
              />
            </Field>
            <Field label="Label" htmlFor="obj-label" required>
              <TextInput id="obj-label" value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Service ticket" />
            </Field>
          </div>
          <Field label="Description" htmlFor="obj-description">
            <TextareaInput
              id="obj-description"
              rows={2}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>
          <div className="form-grid-2">
            <Field label="Actions" htmlFor="obj-actions" hint="Comma-separated action names, e.g. submit, approve">
              <TextInput id="obj-actions" value={actions} onChange={(event) => setActions(event.target.value)} placeholder="submit" />
            </Field>
            <Field label="Default sharing" htmlFor="obj-sharing">
              <SelectInput id="obj-sharing" value={sharingDefault} onChange={(event) => setSharingDefault(event.target.value)}>
                <option value="private">private</option>
                <option value="read">read</option>
                <option value="write">write</option>
              </SelectInput>
            </Field>
          </div>
          <div>
            <div className="section-title-row">
              <h3 className="section-title">Fields</h3>
              <Button variant="outline" size="sm" icon={<Plus size={14} />} onClick={() => setFields((current) => [...current, blankField()])}>
                Add field
              </Button>
            </div>
            <div className="draft-field-list">
              {fields.map((field) => (
                <div key={field.key} className="draft-field-row">
                  <TextInput
                    placeholder="field_name"
                    aria-label="Field name"
                    value={field.name}
                    onChange={(event) => updateField(field.key, { name: event.target.value })}
                  />
                  <SelectInput
                    aria-label="Field type"
                    value={field.type}
                    onChange={(event) => updateField(field.key, { type: event.target.value })}
                  >
                    {FIELD_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </SelectInput>
                  <TextInput
                    placeholder="options (comma separated)"
                    aria-label="Field options"
                    value={field.options}
                    onChange={(event) => updateField(field.key, { options: event.target.value })}
                  />
                  <label className="mini-check">
                    <input
                      type="checkbox"
                      checked={field.required}
                      onChange={(event) => updateField(field.key, { required: event.target.checked })}
                    />
                    Req
                  </label>
                  <label className="mini-check">
                    <input
                      type="checkbox"
                      checked={field.readOnly}
                      onChange={(event) => updateField(field.key, { readOnly: event.target.checked })}
                    />
                    RO
                  </label>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Remove field"
                    onClick={() => setFields((current) => current.filter((item) => item.key !== field.key))}
                    disabled={fields.length <= 1}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </form>
      </Modal>
    </div>
  )
}
