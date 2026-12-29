import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Archive,
  ArrowLeft,
  Download,
  FileText,
  Paperclip,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { contentApi, engineApi, platformApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import type { AccessExplanation, AttachmentResponse, JsonObject, RecordEnvelope } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { useToast } from '../../context/ToastContext'
import { ConfirmDialog } from '../../components/Modal'
import { RecordFormModal, fieldLabel } from '../../components/RecordFormModal'
import {
  Button,
  Card,
  ErrorBanner,
  Field,
  InlineCode,
  KeyValue,
  PageHeader,
  Spinner,
  StatusBadge,
  TextInput,
} from '../../components/ui'
import {
  downloadBlob,
  fileToBase64,
  formatBytes,
  formatDate,
  formatDateTime,
  titleCase,
} from '../../lib/format'

function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'object') return JSON.stringify(value, null, 2)
  const text = String(value)
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return formatDate(text)
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) return formatDateTime(text)
  return text
}

function AttachmentsSection({
  objectName,
  recordId,
  canRead,
  canUpdate,
}: {
  objectName: string
  recordId: string
  canRead: boolean
  canUpdate: boolean
}) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [blobName, setBlobName] = useState('')
  const [deleting, setDeleting] = useState<AttachmentResponse | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)

  const query = useQuery({
    queryKey: ['attachments', objectName, recordId],
    queryFn: () => contentApi.attachments(objectName, recordId),
    enabled: canRead,
    retry: false,
  })

  const upload = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('Choose a file to upload.')
      const content = await fileToBase64(file)
      return contentApi.createAttachment({
        recordObjectName: objectName,
        recordId,
        fileName: file.name,
        objectName: blobName.trim() || file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '-').toLowerCase() || 'file',
        contentType: file.type || 'application/octet-stream',
        content,
      })
    },
    onSuccess: () => {
      toast.success('Attachment uploaded', 'The file is now linked to this record.')
      setFile(null)
      setBlobName('')
      setUploadError(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      queryClient.invalidateQueries({ queryKey: ['attachments', objectName, recordId] })
    },
    onError: (error) => setUploadError(errorMessage(error)),
  })

  const remove = useMutation({
    mutationFn: (id: string) => contentApi.deleteAttachment(id),
    onSuccess: () => {
      toast.success('Attachment deleted')
      setDeleting(null)
      queryClient.invalidateQueries({ queryKey: ['attachments', objectName, recordId] })
    },
    onError: (error) => toast.error('Could not delete attachment', errorMessage(error)),
  })

  const download = async (attachment: AttachmentResponse) => {
    try {
      const blob = await contentApi.attachmentContent(attachment.id)
      downloadBlob(blob, attachment.fileName)
    } catch (error) {
      toast.error('Download failed', errorMessage(error))
    }
  }

  return (
    <Card title="Attachments" subtitle="Contracts, receipts, IDs and other supporting files.">
      {!canRead ? (
        <p className="muted">You need record read access to view attachments.</p>
      ) : query.isLoading ? (
        <Spinner label="Loading attachments…" />
      ) : query.isError ? (
        <ErrorBanner error={query.error} onRetry={() => query.refetch()} />
      ) : (query.data ?? []).length === 0 ? (
        <p className="muted">No attachments on this record yet.</p>
      ) : (
        <ul className="attachment-list">
          {(query.data ?? []).map((attachment) => (
            <li key={attachment.id} className="attachment-row">
              <span className="attachment-icon">
                <FileText size={17} aria-hidden="true" />
              </span>
              <div className="attachment-info">
                <strong>{attachment.fileName}</strong>
                <span className="muted small">
                  {attachment.contentType} · {formatBytes(attachment.size)} · {formatDateTime(attachment.createdAt)}
                </span>
              </div>
              <div className="row-actions">
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Download ${attachment.fileName}`}
                  onClick={() => download(attachment)}
                >
                  <Download size={16} />
                </button>
                {canUpdate ? (
                  <button
                    type="button"
                    className="icon-btn icon-btn-danger"
                    aria-label={`Delete ${attachment.fileName}`}
                    onClick={() => setDeleting(attachment)}
                  >
                    <Trash2 size={16} />
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      {canUpdate ? (
        <form
          className="attachment-upload"
          onSubmit={(event) => {
            event.preventDefault()
            if (!file) {
              setUploadError('Choose a file to upload.')
              return
            }
            setUploadError(null)
            upload.mutate()
          }}
        >
          <div className="section-title-row">
            <h3 className="section-title">Upload attachment</h3>
            <Button
              variant="outline"
              size="sm"
              icon={<Plus size={14} />}
              onClick={() => fileInputRef.current?.click()}
            >
              Choose file
            </Button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            className="visually-hidden"
            aria-label="Attachment file"
            onChange={(event) => {
              const selected = event.target.files?.[0] ?? null
              setFile(selected)
              if (selected) {
                setBlobName(selected.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '-').toLowerCase())
              }
            }}
          />
          {file ? (
            <p className="muted small">
              Selected: {file.name} ({formatBytes(file.size)})
            </p>
          ) : null}
          <div className="form-grid-2">
            <Field label="Blob name" htmlFor="attachment-blob-name" hint="Storage key under this tenant's files space.">
              <TextInput
                id="attachment-blob-name"
                value={blobName}
                onChange={(event) => setBlobName(event.target.value)}
                placeholder="contract"
              />
            </Field>
            <div className="field field-align-end">
              <Button type="submit" loading={upload.isPending} disabled={!file}>
                <Paperclip size={14} /> Upload
              </Button>
            </div>
          </div>
          {uploadError ? <p className="field-error">{uploadError}</p> : null}
        </form>
      ) : null}

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete attachment?"
        message={deleting ? `“${deleting.fileName}” and its stored bytes will be permanently deleted.` : ''}
        confirmLabel="Delete attachment"
        busy={remove.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting.id)
        }}
      />
    </Card>
  )
}

export function RecordDetailPage() {
  const { objectName = '', recordId = '' } = useParams<{ objectName: string; recordId: string }>()
  const navigate = useNavigate()
  const auth = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [editOpen, setEditOpen] = useState(false)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [explanation, setExplanation] = useState<AccessExplanation | null>(null)

  const objectQuery = useQuery({
    queryKey: ['engine', 'object', objectName],
    queryFn: () => engineApi.object(objectName),
    enabled: Boolean(objectName),
  })
  const recordQuery = useQuery({
    queryKey: ['record', objectName, recordId],
    queryFn: () => engineApi.record(objectName, recordId),
    enabled: Boolean(objectName && recordId),
    retry: false,
  })

  const patchMutation = useMutation({
    mutationFn: (payload: JsonObject) => engineApi.patchRecord(objectName, recordId, payload),
  })
  const archiveMutation = useMutation({
    mutationFn: () => engineApi.deleteRecord(objectName, recordId),
  })
  const actionMutation = useMutation({
    mutationFn: (action: string) => engineApi.runAction(objectName, recordId, action, {}),
  })
  const explainMutation = useMutation({
    mutationFn: () => platformApi.explainAccess(objectName, recordId),
    onSuccess: (data) => setExplanation(data),
    onError: (error) => toast.error('Could not explain access', errorMessage(error)),
  })

  const definition = objectQuery.data
  const record: RecordEnvelope | null = recordQuery.data ?? null

  const rows = useMemo(() => {
    if (!record) return []
    const known = definition?.fields ?? []
    const names = [...known.map((field) => field.name)]
    for (const key of Object.keys(record.data)) {
      if (!names.includes(key)) names.push(key)
    }
    return names.map((name) => {
      const field = known.find((item) => item.name === name)
      return {
        name,
        label: field ? fieldLabel(field) : titleCase(name),
        value: record.data[name],
      }
    })
  }, [definition, record])

  if (recordQuery.isLoading || objectQuery.isLoading) {
    return <Spinner label="Loading record…" />
  }

  if (recordQuery.isError || !record) {
    return (
      <div className="page-stack">
        <Link to={`/records/${encodeURIComponent(objectName)}`} className="back-link">
          <ArrowLeft size={15} /> Back to records
        </Link>
        <ErrorBanner
          error={recordQuery.error ?? new Error('Record not found.')}
          onRetry={() => recordQuery.refetch()}
        />
      </div>
    )
  }

  const label = definition?.label ?? titleCase(objectName)
  const titleValue =
    (typeof record.data.name === 'string' && record.data.name) ||
    (typeof record.data.title === 'string' && record.data.title) ||
    (typeof record.data.number === 'string' && record.data.number) ||
    `${label} record`

  const canUpdate = auth.can('records.update')
  const canDelete = auth.can('records.delete')
  const canRead = auth.can('records.read')

  const submitEdit = async (payload: JsonObject) => {
    await patchMutation.mutateAsync(payload)
    toast.success('Record updated')
    queryClient.invalidateQueries({ queryKey: ['record', objectName, recordId] })
    queryClient.invalidateQueries({ queryKey: ['records', objectName] })
    setEditOpen(false)
  }

  const runAction = async (action: string) => {
    try {
      const result = await actionMutation.mutateAsync(action)
      if (result.accepted) {
        toast.success(`Action “${action}” accepted`, result.message)
      } else {
        toast.warning(`Action “${action}” not accepted`, result.message)
      }
      queryClient.invalidateQueries({ queryKey: ['record', objectName, recordId] })
    } catch (error) {
      toast.error(`Action “${action}” failed`, errorMessage(error))
    }
  }

  const archive = async () => {
    try {
      await archiveMutation.mutateAsync()
      toast.success('Record archived')
      queryClient.invalidateQueries({ queryKey: ['records', objectName] })
      navigate(`/records/${encodeURIComponent(objectName)}`)
    } catch (error) {
      toast.error('Could not archive record', errorMessage(error))
    }
  }

  return (
    <div className="page-stack">
      <Link to={`/records/${encodeURIComponent(objectName)}`} className="back-link">
        <ArrowLeft size={15} /> Back to {label}
      </Link>
      <PageHeader
        title={titleValue}
        subtitle={
          <>
            {label} · <InlineCode>{record.id}</InlineCode>
          </>
        }
        actions={
          <>
            <Button variant="outline" icon={<RefreshCw size={15} />} onClick={() => recordQuery.refetch()}>
              Refresh
            </Button>
            <Button
              variant="outline"
              icon={<ShieldCheck size={15} />}
              loading={explainMutation.isPending}
              onClick={() => explainMutation.mutate()}
            >
              Explain access
            </Button>
            {canUpdate ? (
              <Button icon={<Pencil size={15} />} onClick={() => setEditOpen(true)}>
                Edit
              </Button>
            ) : null}
            {canDelete ? (
              <Button variant="danger" icon={<Archive size={15} />} onClick={() => setArchiveOpen(true)}>
                Archive
              </Button>
            ) : null}
          </>
        }
      />

      {explanation ? (
        <div className={`notice ${explanation.allowed ? 'notice-success' : 'notice-warning'}`}>
          <p className="notice-title">
            Access {explanation.allowed ? 'allowed' : 'denied'} — {explanation.reason}
          </p>
          {explanation.matchedRules?.length ? (
            <p className="small">Matched rules: {explanation.matchedRules.join(', ')}</p>
          ) : null}
        </div>
      ) : null}

      {definition && definition.actions.length > 0 ? (
        <Card title="Actions" subtitle="Declared business actions handled by the engine.">
          <div className="row-gap">
            {definition.actions.map((action) => (
              <Button
                key={action}
                variant="outline"
                icon={<Play size={14} />}
                loading={actionMutation.isPending && actionMutation.variables === action}
                onClick={() => runAction(action)}
                disabled={!canUpdate && !canRead}
              >
                {titleCase(action)}
              </Button>
            ))}
          </div>
        </Card>
      ) : null}

      <div className="two-col">
        <Card title="Details">
          <dl className="detail-list">
            <KeyValue label="Status">
              <StatusBadge status={record.status ?? (typeof record.data.status === 'string' ? record.data.status : null)} />
            </KeyValue>
            {rows.map((row) => (
              <KeyValue key={row.name} label={row.label}>
                {typeof row.value === 'object' && row.value !== null ? (
                  <pre className="json-block compact">{displayValue(row.value)}</pre>
                ) : (
                  <span className={row.value === null || row.value === undefined || row.value === '' ? 'muted' : ''}>
                    {displayValue(row.value)}
                  </span>
                )}
              </KeyValue>
            ))}
          </dl>
        </Card>
        <div className="stack">
          <Card title="Record metadata">
            <dl className="detail-list">
              <KeyValue label="Record id">
                <InlineCode>{record.id}</InlineCode>
              </KeyValue>
              <KeyValue label="Object">
                <InlineCode>{record.objectName}</InlineCode>
              </KeyValue>
              <KeyValue label="Owner">{record.ownerId ?? '—'}</KeyValue>
              <KeyValue label="Created">{formatDateTime(record.createdAt)}</KeyValue>
              <KeyValue label="Updated">{formatDateTime(record.updatedAt)}</KeyValue>
            </dl>
          </Card>
          <Card
            title="Raw data"
            actions={
              <button
                type="button"
                className="text-btn"
                onClick={() => {
                  void navigator.clipboard?.writeText(JSON.stringify(record.data, null, 2))
                  toast.success('Raw JSON copied')
                }}
              >
                Copy JSON
              </button>
            }
          >
            <pre className="json-block">{JSON.stringify(record.data, null, 2)}</pre>
          </Card>
        </div>
      </div>

      <AttachmentsSection objectName={objectName} recordId={recordId} canRead={canRead} canUpdate={canUpdate} />

      {definition ? (
        <RecordFormModal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          definition={definition}
          record={record}
          onSubmit={submitEdit}
          submitting={patchMutation.isPending}
        />
      ) : null}

      <ConfirmDialog
        open={archiveOpen}
        title={`Archive this ${label.toLowerCase()}?`}
        message={
          <>
            The record <InlineCode>{record.id}</InlineCode> will be hidden from active lists and queries.
          </>
        }
        confirmLabel="Archive record"
        busy={archiveMutation.isPending}
        onCancel={() => setArchiveOpen(false)}
        onConfirm={archive}
      />
      {objectQuery.isError ? (
        <p className="muted small">
          Object metadata could not be loaded ({errorMessage(objectQuery.error)}); showing raw record fields only.
        </p>
      ) : null}
    </div>
  )
}
