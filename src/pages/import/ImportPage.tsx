import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Play, RefreshCw, Upload } from 'lucide-react'
import { engineApi, importApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import type { ImportCommitResult, ImportPreview } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { useToast } from '../../context/ToastContext'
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
} from '../../components/ui'
import { fileToBase64, formatNumber, titleCase } from '../../lib/format'

export function ImportPage() {
  const auth = useAuth()
  const toast = useToast()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const canImport = auth.can('records.create')

  const [objectName, setObjectName] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [mapping, setMapping] = useState<Record<string, string>>({})
  const [commitResult, setCommitResult] = useState<ImportCommitResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  const objectsQuery = useQuery({
    queryKey: ['engine', 'objects'],
    queryFn: () => engineApi.objects(),
    enabled: canImport,
    retry: false,
  })
  const objects = objectsQuery.data ?? []
  const selectedObject = objects.find((object) => object.developerName === objectName) ?? null

  const previewMutation = useMutation({
    mutationFn: async () => {
      if (!objectName) throw new Error('Choose a target object.')
      if (!file) throw new Error('Choose a CSV or XLSX file.')
      const lower = file.name.toLowerCase()
      if (!lower.endsWith('.csv') && !lower.endsWith('.xlsx')) {
        throw new Error('Only .csv and .xlsx files are supported.')
      }
      const contentBase64 = await fileToBase64(file)
      return importApi.preview({ objectName, fileName: file.name, contentBase64 })
    },
    onSuccess: (result) => {
      setPreview(result)
      setCommitResult(null)
      setError(null)
      const nextMapping: Record<string, string> = {}
      for (const header of result.headers) {
        const suggestion = result.suggestedMapping.find((item) => item.column === header)
        nextMapping[header] = suggestion?.field ?? ''
      }
      setMapping(nextMapping)
      toast.success(
        'Preview ready',
        `${result.counts.validRows} valid row(s), ${result.counts.invalidRows} invalid, ${result.counts.duplicateRows} duplicate(s).`,
      )
    },
    onError: (err) => setError(errorMessage(err)),
  })

  const commitMutation = useMutation({
    mutationFn: () => {
      if (!preview) throw new Error('Run a preview first.')
      const approvedMapping: Record<string, string> = {}
      for (const [column, field] of Object.entries(mapping)) {
        if (field) approvedMapping[column] = field
      }
      if (Object.keys(approvedMapping).length === 0) {
        throw new Error('Map at least one column to a field before committing.')
      }
      return importApi.commit({ jobId: preview.jobId, approvedMapping })
    },
    onSuccess: (result) => {
      setCommitResult(result)
      setError(null)
      const issueCount = result.issues?.length ?? 0
      if (result.imported > 0) {
        toast.success('Import committed', `${result.imported} record(s) created, ${result.skipped} skipped, ${result.failed} failed.`)
      } else {
        toast.warning('Import completed with no new records', `${result.skipped} skipped, ${result.failed} failed.`)
      }
      if (issueCount > 0) toast.info(`${issueCount} issue(s) reported`, 'Review the commit details below.')
    },
    onError: (err) => setError(errorMessage(err)),
  })

  const mappedCount = useMemo(() => Object.values(mapping).filter(Boolean).length, [mapping])

  if (!canImport) {
    return (
      <div className="page-stack">
        <PageHeader title="Import" subtitle="Preview and commit CSV or XLSX records against a published object." />
        <EmptyState
          icon={<Upload size={24} />}
          title="Import requires records.create"
          description="Ask an Owner or Admin if you need to import records into your organisation."
        />
      </div>
    )
  }

  const reset = () => {
    setPreview(null)
    setCommitResult(null)
    setMapping({})
    setError(null)
    setFile(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  return (
    <div className="page-stack">
      <PageHeader
        title="Import records"
        subtitle="Upload CSV or XLSX, preview validation and column mappings, then commit valid records. No data is written during preview."
        actions={
          preview ? (
            <Button variant="outline" icon={<RefreshCw size={15} />} onClick={reset}>
              Start over
            </Button>
          ) : undefined
        }
      />

      {objectsQuery.isLoading ? <Spinner label="Loading objects…" /> : null}
      {objectsQuery.isError ? <ErrorBanner error={objectsQuery.error} onRetry={() => objectsQuery.refetch()} /> : null}

      {objectsQuery.isSuccess && objects.length === 0 ? (
        <EmptyState
          icon={<FileSpreadsheet size={24} />}
          title="No objects available for import"
          description="Install core or finance objects from the Objects screen before importing records."
          action={
            <Link to="/objects" className="btn btn-primary btn-md">
              Go to objects
            </Link>
          }
        />
      ) : null}

      {objects.length > 0 && !preview ? (
        <Card title="Choose a file" subtitle="The file must include a header row. CSV and XLSX are supported.">
          <form
            className="form-stack"
            onSubmit={(event) => {
              event.preventDefault()
              setError(null)
              previewMutation.mutate()
            }}
            noValidate
          >
            {error ? <p className="field-error">{error}</p> : null}
            <div className="form-grid-2">
              <Field label="Target object" htmlFor="import-object" required>
                <SelectInput
                  id="import-object"
                  value={objectName}
                  onChange={(event) => setObjectName(event.target.value)}
                >
                  <option value="">Select an object…</option>
                  {objects.map((object) => (
                    <option key={object.developerName} value={object.developerName}>
                      {object.label} ({object.developerName})
                    </option>
                  ))}
                </SelectInput>
              </Field>
              <Field label="Source file" htmlFor="import-file" required hint="CSV or XLSX with a header row.">
                <div className="file-input-row">
                  <input
                    ref={fileInputRef}
                    id="import-file"
                    type="file"
                    accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    className="visually-hidden"
                    onChange={(event) => {
                      setFile(event.target.files?.[0] ?? null)
                      setError(null)
                    }}
                  />
                  <Button variant="outline" icon={<Upload size={15} />} onClick={() => fileInputRef.current?.click()}>
                    Choose file
                  </Button>
                  <span className="muted small">{file ? file.name : 'No file selected'}</span>
                </div>
              </Field>
            </div>
            {selectedObject ? (
              <div className="notice notice-info">
                <div className="notice-body">
                  <strong>{selectedObject.label}</strong> fields:{' '}
                  {selectedObject.fields.map((field) => (
                    <InlineCode key={field.name}>{field.name}</InlineCode>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="row-gap">
              <Button type="submit" loading={previewMutation.isPending} disabled={!objectName || !file} icon={<Play size={15} />}>
                Preview import
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {preview ? (
        <>
          <Card
            title={`Preview: ${preview.fileName}`}
            subtitle={
              <>
                Target <InlineCode>{preview.objectName}</InlineCode> · Job <InlineCode>{preview.jobId}</InlineCode>
              </>
            }
          >
            <div className="stat-strip">
              <div className="stat-pill">
                <span className="muted small">Total rows</span>
                <strong>{formatNumber(preview.counts.totalRows)}</strong>
              </div>
              <div className="stat-pill">
                <span className="muted small">Valid</span>
                <strong className="text-success">{formatNumber(preview.counts.validRows)}</strong>
              </div>
              <div className="stat-pill">
                <span className="muted small">Invalid</span>
                <strong className="text-danger">{formatNumber(preview.counts.invalidRows)}</strong>
              </div>
              <div className="stat-pill">
                <span className="muted small">Duplicates</span>
                <strong>{formatNumber(preview.counts.duplicateRows)}</strong>
              </div>
            </div>
            {preview.issues?.length ? (
              <div className="notice notice-warning pad-top">
                <div className="notice-body">
                  <strong>{preview.issues.length} file-level issue(s):</strong>
                  <ul className="bullet-list">
                    {preview.issues.map((issue, index) => (
                      <li key={index}>
                        {issue.rowNumber ? `Row ${issue.rowNumber}: ` : ''}
                        {issue.field ? `${issue.field}: ` : ''}
                        {issue.message ?? issue.code ?? JSON.stringify(issue)}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : null}
            {error && !commitResult ? <p className="field-error pad-top">{error}</p> : null}
          </Card>

          <Card
            title="Column mapping"
            subtitle="Confirm which source column maps to each target field. Unmapped columns are ignored."
            actions={<Badge tone="info">{mappedCount} mapped</Badge>}
          >
            <TableWrap>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Source column</th>
                    <th>Suggested field</th>
                    <th>Confidence</th>
                    <th>Mapped target field</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.headers.map((header) => {
                    const suggestion = preview.suggestedMapping.find((item) => item.column === header)
                    return (
                      <tr key={header}>
                        <td>
                          <strong>{header}</strong>
                        </td>
                        <td>{suggestion ? <InlineCode>{suggestion.field}</InlineCode> : '—'}</td>
                        <td>
                          {suggestion ? (
                            <Badge tone={suggestion.recommended ? 'success' : 'warning'}>
                              {Math.round(suggestion.score * 100)}%{suggestion.recommended ? ' · recommended' : ''}
                            </Badge>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td>
                          <SelectInput
                            aria-label={`Map column ${header}`}
                            value={mapping[header] ?? ''}
                            onChange={(event) =>
                              setMapping((current) => ({ ...current, [header]: event.target.value }))
                            }
                          >
                            <option value="">Ignore column</option>
                            {selectedObject?.fields.map((field) => (
                              <option key={field.name} value={field.name}>
                                {titleCase(field.name)} ({field.name})
                              </option>
                            ))}
                            {!selectedObject &&
                              suggestion && (
                                <option value={suggestion.field}>{suggestion.field}</option>
                              )}
                          </SelectInput>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </TableWrap>
            <div className="row-gap pad-top">
              <Button
                icon={<CheckCircle2 size={15} />}
                loading={commitMutation.isPending}
                disabled={mappedCount === 0 || Boolean(commitResult?.imported)}
                onClick={() => commitMutation.mutate()}
              >
                Commit import ({mappedCount} column(s))
              </Button>
              <span className="muted small">
                Valid, non-duplicate rows are created through the engine. Repeated commits are idempotent.
              </span>
            </div>
          </Card>

          {commitResult ? (
            <Card title="Commit result" subtitle={`Job ${commitResult.jobId}`}>
              <div className="stat-strip">
                <div className="stat-pill">
                  <span className="muted small">Status</span>
                  <StatusBadge status={commitResult.status} />
                </div>
                <div className="stat-pill">
                  <span className="muted small">Imported</span>
                  <strong>{formatNumber(commitResult.imported)}</strong>
                </div>
                <div className="stat-pill">
                  <span className="muted small">Skipped</span>
                  <strong>{formatNumber(commitResult.skipped)}</strong>
                </div>
                <div className="stat-pill">
                  <span className="muted small">Failed</span>
                  <strong>{formatNumber(commitResult.failed)}</strong>
                </div>
              </div>
              {commitResult.issues?.length ? (
                <div className="notice notice-warning pad-top">
                  <div className="notice-body">
                    <strong>Issues</strong>
                    <ul className="bullet-list">
                      {commitResult.issues.map((issue, index) => (
                        <li key={index}>
                          {issue.rowNumber ? `Row ${issue.rowNumber}: ` : ''}
                          {issue.field ? `${issue.field}: ` : ''}
                          {issue.message ?? issue.code ?? JSON.stringify(issue)}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : null}
              <div className="row-gap pad-top">
                {commitResult.imported > 0 ? (
                  <Link to={`/records/${encodeURIComponent(preview.objectName)}`} className="btn btn-primary btn-md">
                    Open {preview.objectName} records
                  </Link>
                ) : null}
                <Button variant="outline" onClick={reset}>
                  Import another file
                </Button>
              </div>
            </Card>
          ) : null}

          <Card title="Row preview" subtitle={`${preview.rows.length} row(s) shown`} padded={false}>
            {preview.rows.length === 0 ? (
              <div className="pad-md">
                <p className="muted">The file contains no data rows.</p>
              </div>
            ) : (
              <TableWrap>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Status</th>
                      {preview.headers.map((header) => (
                        <th key={header}>{header}</th>
                      ))}
                      <th>Issues</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((row) => (
                      <tr key={row.number} className={row.issues.length ? 'row-warning' : ''}>
                        <td>{row.number}</td>
                        <td>
                          {row.issues.length ? (
                            <Badge tone="warning">Check</Badge>
                          ) : (
                            <Badge tone="success">Valid</Badge>
                          )}
                        </td>
                        {preview.headers.map((header) => (
                          <td key={header}>{row.values[header] ?? ''}</td>
                        ))}
                        <td className="small">
                          {row.issues.length ? (
                            row.issues
                              .map((issue) => `${issue.field ? `${issue.field}: ` : ''}${issue.message ?? issue.code ?? 'Issue'}`)
                              .join('; ')
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            )}
          </Card>
        </>
      ) : null}

      {error && preview ? (
        <div className="notice notice-danger">
          <div className="notice-body">
            <AlertTriangle size={14} aria-hidden="true" /> {error}
          </div>
        </div>
      ) : null}
    </div>
  )
}
