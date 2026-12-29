import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, FileText, History, Save, Send } from 'lucide-react'
import { contentApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import type { PublishDocumentResponse } from '../../api/types'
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
  Notice,
  PageHeader,
  SelectInput,
  Spinner,
  TableWrap,
  TextInput,
  TextareaInput,
} from '../../components/ui'
import { contentStatusLabel, formatDateTime, textToBase64 } from '../../lib/format'

const CONTENT_TYPES = [
  { value: 'text/markdown', label: 'Markdown (text/markdown)' },
  { value: 'text/plain', label: 'Plain text (text/plain)' },
  { value: 'text/html', label: 'HTML (text/html)' },
  { value: 'application/json', label: 'JSON (application/json)' },
]

function statusTone(status: number): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 0) return 'warning'
  if (status === 1) return 'success'
  if (status === 2) return 'danger'
  return 'neutral'
}

export function DocumentsPage() {
  const auth = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const canManage = auth.can('manage_content')

  const [space, setSpace] = useState('kb')
  const [key, setKey] = useState('readme')
  const [contentType, setContentType] = useState('text/markdown')
  const [content, setContent] = useState('')
  const [activeDoc, setActiveDoc] = useState<{ space: string; key: string } | null>(null)
  const [lastSaved, setLastSaved] = useState<{ version: number; space: string; key: string } | null>(null)
  const [publishVersion, setPublishVersion] = useState('')
  const [publishedResult, setPublishedResult] = useState<PublishDocumentResponse | null>(null)
  const [preview, setPreview] = useState<{ text: string; space: string; key: string } | null>(null)
  const [previewError, setPreviewError] = useState<unknown>(null)
  const [formError, setFormError] = useState<string | null>(null)

  const versionsQuery = useQuery({
    queryKey: ['content', 'versions', activeDoc?.space, activeDoc?.key],
    queryFn: () => contentApi.versions(activeDoc?.space ?? '', activeDoc?.key ?? ''),
    enabled: Boolean(activeDoc),
    retry: false,
  })

  const saveMutation = useMutation({
    mutationFn: () => {
      if (space.trim().length === 0) throw new Error('Space is required.')
      if (key.trim().length === 0) throw new Error('Key is required.')
      if (!content.trim()) throw new Error('Write some content before saving a draft.')
      return contentApi.saveDocument(space.trim(), key.trim(), {
        content: textToBase64(content),
        contentType,
      })
    },
    onSuccess: (version) => {
      toast.success('Draft saved', `Version ${version.version} stored for ${version.space}/${version.key}.`)
      setLastSaved({ version: version.version, space: version.space, key: version.key })
      setActiveDoc({ space: version.space, key: version.key })
      setPublishedResult(null)
      setFormError(null)
      queryClient.invalidateQueries({ queryKey: ['content', 'versions', version.space, version.key] })
    },
    onError: (error) => setFormError(errorMessage(error)),
  })

  const publishMutation = useMutation({
    mutationFn: (version?: number) => {
      const target = activeDoc ?? { space: space.trim(), key: key.trim() }
      if (!target.space || !target.key) throw new Error('Enter a space and key first.')
      return contentApi.publishDocument(target.space, target.key, version)
    },
    onSuccess: (result) => {
      toast.success(
        'Document published',
        `Version ${result.version} is now live${result.archivedVersions.length ? `; archived: ${result.archivedVersions.join(', ')}` : ''}.`,
      )
      setPublishedResult(result)
      setPublishVersion('')
      queryClient.invalidateQueries({ queryKey: ['content', 'versions'] })
      const target = activeDoc ?? { space: space.trim(), key: key.trim() }
      setActiveDoc(target)
    },
    onError: (error) => toast.error('Publish failed', errorMessage(error)),
  })

  const loadVersions = () => {
    if (!space.trim() || !key.trim()) {
      setFormError('Enter a space and key to load version history.')
      return
    }
    setFormError(null)
    setActiveDoc({ space: space.trim(), key: key.trim() })
  }

  const loadPublished = async () => {
    const target = activeDoc ?? { space: space.trim(), key: key.trim() }
    if (!target.space || !target.key) {
      setFormError('Enter a space and key to preview the published document.')
      return
    }
    setPreviewError(null)
    try {
      const text = await contentApi.publishedDocument(target.space, target.key)
      setPreview({ text, space: target.space, key: target.key })
    } catch (error) {
      setPreviewError(error)
      toast.error('No published version available', errorMessage(error))
    }
  }

  const submitPublish = (event: FormEvent) => {
    event.preventDefault()
    let version: number | undefined
    if (publishVersion.trim()) {
      version = Number(publishVersion)
      if (!Number.isInteger(version) || version <= 0) {
        toast.error('Invalid version', 'Version must be a positive integer.')
        return
      }
    }
    publishMutation.mutate(version)
  }

  const versions = versionsQuery.data ?? []

  return (
    <div className="page-stack">
      <PageHeader
        title="Documents"
        subtitle="Immutable versioned content with explicit draft, publish and archive states. Only the published version is public."
      />

      {!canManage ? (
        <Notice tone="warning" title="Read-only document access">
          Saving drafts, publishing and viewing version history require <InlineCode>manage_content</InlineCode>. You
          can still preview published documents.
        </Notice>
      ) : null}

      <div className="two-col">
        <Card
          title="Document editor"
          subtitle="Choose the content space and key, write your draft, then save."
          actions={
            canManage ? (
              <Button
                icon={<Save size={15} />}
                loading={saveMutation.isPending}
                onClick={() => saveMutation.mutate()}
              >
                Save draft
              </Button>
            ) : undefined
          }
        >
          <div className="form-stack">
            {formError ? <p className="field-error">{formError}</p> : null}
            <div className="form-grid-2">
              <Field label="Space" htmlFor="doc-space" required hint="e.g. kb, policies, legal">
                <TextInput
                  id="doc-space"
                  value={space}
                  onChange={(event) => setSpace(event.target.value)}
                  placeholder="kb"
                />
              </Field>
              <Field label="Key" htmlFor="doc-key" required hint="e.g. readme, refund-policy">
                <TextInput
                  id="doc-key"
                  value={key}
                  onChange={(event) => setKey(event.target.value)}
                  placeholder="readme"
                />
              </Field>
            </div>
            <div className="form-grid-2">
              <Field label="Content type" htmlFor="doc-type" required>
                <SelectInput id="doc-type" value={contentType} onChange={(event) => setContentType(event.target.value)}>
                  {CONTENT_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </SelectInput>
              </Field>
              <div className="field field-align-end">
                <div className="row-gap">
                  <Button variant="outline" icon={<History size={14} />} onClick={loadVersions}>
                    Load history
                  </Button>
                  <Button variant="ghost" icon={<Eye size={14} />} onClick={loadPublished}>
                    Preview published
                  </Button>
                </div>
              </div>
            </div>
            <Field
              label="Draft content"
              htmlFor="doc-content"
              hint="Content is encoded as UTF-8 bytes on the client and sent as base64."
              required
            >
              <TextareaInput
                id="doc-content"
                rows={16}
                className="mono-input"
                value={content}
                onChange={(event) => setContent(event.target.value)}
                placeholder={'# Welcome\n\nWrite your document content here…'}
              />
            </Field>
            {lastSaved ? (
              <p className="muted small">
                Last saved version <strong>{lastSaved.version}</strong> for{' '}
                <InlineCode>
                  {lastSaved.space}/{lastSaved.key}
                </InlineCode>
                .
              </p>
            ) : null}
          </div>
        </Card>

        <div className="stack">
          <Card
            title="Publish"
            subtitle="Publishing promotes one draft and archives the previously published version atomically."
          >
            <form className="form-stack" onSubmit={submitPublish} noValidate>
              <Field
                label="Draft version (optional)"
                htmlFor="doc-publish-version"
                hint="Leave blank to publish the newest draft, or enter a specific draft version."
              >
                <TextInput
                  id="doc-publish-version"
                  type="number"
                  min="1"
                  value={publishVersion}
                  onChange={(event) => setPublishVersion(event.target.value)}
                  placeholder="Newest draft"
                />
              </Field>
              <Button
                type="submit"
                icon={<Send size={15} />}
                loading={publishMutation.isPending}
                disabled={!canManage}
              >
                Publish document
              </Button>
              {activeDoc ? (
                <p className="muted small">
                  Target: <InlineCode>{activeDoc.space}</InlineCode> / <InlineCode>{activeDoc.key}</InlineCode>
                </p>
              ) : (
                <p className="muted small">Target: the space and key currently in the editor.</p>
              )}
            </form>
            {publishedResult ? (
              <div className="notice notice-success pad-top">
                <div className="notice-body">
                  Published <InlineCode>{publishedResult.space}/{publishedResult.key}</InlineCode> version{' '}
                  <strong>{publishedResult.version}</strong>.
                  {publishedResult.archivedVersions.length > 0
                    ? ` Archived previous version(s): ${publishedResult.archivedVersions.join(', ')}.`
                    : ' No previous published version was archived.'}
                </div>
              </div>
            ) : null}
          </Card>

          <Card title="State model" subtitle="Numeric enum returned by the API">
            <ul className="plain-list">
              <li>
                <Badge tone="warning">0 · Draft</Badge> Saved but not public
              </li>
              <li>
                <Badge tone="success">1 · Published</Badge> Served at the public content URL
              </li>
              <li>
                <Badge tone="danger">2 · Archived</Badge> Retained for history, never public
              </li>
            </ul>
          </Card>
        </div>
      </div>

      <Card
        title="Version history"
        subtitle={
          activeDoc ? (
            <>
              <InlineCode>
                {activeDoc.space}/{activeDoc.key}
              </InlineCode>
            </>
          ) : (
            'Enter a space and key, then choose Load history.'
          )
        }
        padded={false}
      >
        {!activeDoc ? (
          <div className="pad-md">
            <EmptyState
              icon={<History size={22} />}
              title="No document selected"
              description="Enter a space and key and choose Load history to inspect drafts, published and archived versions."
            />
          </div>
        ) : versionsQuery.isLoading ? (
          <Spinner label="Loading versions…" />
        ) : versionsQuery.isError ? (
          <div className="pad-md">
            <ErrorBanner error={versionsQuery.error} onRetry={() => versionsQuery.refetch()} />
          </div>
        ) : versions.length === 0 ? (
          <div className="pad-md">
            <EmptyState
              icon={<FileText size={22} />}
              title="No versions yet"
              description="Save a draft to create version 1."
            />
          </div>
        ) : (
          <TableWrap>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Version</th>
                  <th>Status</th>
                  <th>Content type</th>
                  <th>Content hash</th>
                  <th>Object key</th>
                  <th>Updated</th>
                  <th className="align-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {versions.map((version) => (
                  <tr key={version.version}>
                    <td>
                      <strong>v{version.version}</strong>
                    </td>
                    <td>
                      <Badge tone={statusTone(version.status)}>{contentStatusLabel(version.status)}</Badge>
                    </td>
                    <td>{version.contentType}</td>
                    <td className="small">
                      <InlineCode>{version.contentHash.slice(0, 16)}…</InlineCode>
                    </td>
                    <td className="small">
                      <InlineCode>{version.objectKey}</InlineCode>
                    </td>
                    <td>{formatDateTime(version.updatedAt)}</td>
                    <td>
                      <div className="row-actions">
                        {version.status === 0 && canManage ? (
                          <Button
                            variant="outline"
                            size="sm"
                            loading={publishMutation.isPending && publishMutation.variables === version.version}
                            onClick={() => publishMutation.mutate(version.version)}
                          >
                            Publish v{version.version}
                          </Button>
                        ) : (
                          <span className="muted small">—</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>

      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title="Published document"
        description={preview ? `${preview.space}/${preview.key}` : undefined}
        size="lg"
        footer={
          preview ? (
            <>
              <Button variant="outline" onClick={() => setPreview(null)}>
                Close
              </Button>
            </>
          ) : undefined
        }
      >
        {preview ? <pre className="json-block document-preview">{preview.text}</pre> : null}
      </Modal>

      {previewError ? <ErrorBanner error={previewError} /> : null}
    </div>
  )
}
