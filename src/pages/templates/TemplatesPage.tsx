import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Download, Eye, FileCode, LayoutTemplate, RefreshCw } from 'lucide-react'
import { importApi } from '../../api/aurora'
import { useToast } from '../../context/ToastContext'
import { Modal } from '../../components/Modal'
import {
  Badge,
  Button,
  Card,
  CopyButton,
  EmptyState,
  ErrorBanner,
  InlineCode,
  Notice,
  PageHeader,
  Spinner,
  TabBar,
  TextareaInput,
} from '../../components/ui'
import { downloadText, formatDateTime } from '../../lib/format'

export function TemplatesPage() {
  const toast = useToast()
  const [selected, setSelected] = useState<string | null>(null)
  const [tab, setTab] = useState<'patches' | 'manifest' | 'installation'>('patches')
  const [previewOpen, setPreviewOpen] = useState(false)

  const listQuery = useQuery({
    queryKey: ['templates'],
    queryFn: () => importApi.templates(),
    retry: false,
  })
  const detailQuery = useQuery({
    queryKey: ['template', selected],
    queryFn: () => importApi.template(selected ?? ''),
    enabled: Boolean(selected),
    retry: false,
  })
  const previewQuery = useQuery({
    queryKey: ['template-preview', selected],
    queryFn: () => importApi.previewTemplate(selected ?? ''),
    enabled: Boolean(selected && previewOpen),
    retry: false,
  })

  const templates = listQuery.data ?? []
  const active = detailQuery.data ?? null
  const preview = previewQuery.data ?? null

  return (
    <div className="page-stack">
      <PageHeader
        title="Templates"
        subtitle="Industry configuration templates with object definitions, workflows and role guidance. Templates never write metadata directly."
        actions={
          <Button variant="outline" icon={<RefreshCw size={15} />} onClick={() => listQuery.refetch()}>
            Refresh
          </Button>
        }
      />

      <Notice tone="info" title="Installing a template">
        Installation runs through the governed proposal pipeline: create a proposal containing the template's metadata
        patches, have it reviewed, then publish it. Existing developer names are not duplicated. Use the patches below
        as the source for your proposal.
      </Notice>

      {listQuery.isLoading ? <Spinner label="Loading templates…" /> : null}
      {listQuery.isError ? <ErrorBanner error={listQuery.error} onRetry={() => listQuery.refetch()} /> : null}

      {listQuery.isSuccess && templates.length === 0 ? (
        <EmptyState
          icon={<LayoutTemplate size={24} />}
          title="No templates available"
          description="No industry configuration templates are registered on this deployment."
        />
      ) : null}

      {templates.length > 0 ? (
        <div className="template-grid">
          {templates.map((template) => (
            <button
              key={template.developerName}
              type="button"
              className={`template-card ${selected === template.developerName ? 'template-card-active' : ''}`}
              onClick={() => {
                setSelected(template.developerName)
                setTab('patches')
              }}
            >
              <span className="template-card-icon">
                <LayoutTemplate size={20} aria-hidden="true" />
              </span>
              <div>
                <h3>{template.label}</h3>
                <p className="muted small">
                  <InlineCode>{template.developerName}</InlineCode> · v{template.version}
                </p>
                <p className="template-card-desc">{template.description}</p>
                <div className="badge-row pad-top-xs">
                  {template.metadataPatches.length} metadata patch(es)
                </div>
              </div>
            </button>
          ))}
        </div>
      ) : null}

      {selected ? (
        <Card
          title={active ? active.label : selected}
          subtitle={
            active ? (
              <>
                <InlineCode>{active.developerName}</InlineCode> · version {active.version}
              </>
            ) : undefined
          }
          actions={
            <>
              <Button
                variant="outline"
                size="sm"
                icon={<Eye size={14} />}
                onClick={() => setPreviewOpen(true)}
              >
                Preview installation
              </Button>
              {active ? (
                <Button
                  variant="outline"
                  size="sm"
                  icon={<Download size={14} />}
                  onClick={() => downloadText(active.yaml, `${active.developerName}-template.yaml`, 'text/yaml')}
                >
                  Download manifest
                </Button>
              ) : null}
              <Link to="/proposals" className="btn btn-primary btn-sm">
                Open proposals
              </Link>
            </>
          }
        >
          {detailQuery.isLoading ? <Spinner label="Loading template…" /> : null}
          {detailQuery.isError ? (
            <ErrorBanner error={detailQuery.error} onRetry={() => detailQuery.refetch()} />
          ) : null}
          {active ? (
            <div className="form-stack">
              <p>{active.description}</p>
              <TabBar
                tabs={[
                  { id: 'patches', label: 'Metadata patches', count: active.metadataPatches.length },
                  { id: 'manifest', label: 'Manifest YAML' },
                  { id: 'installation', label: 'Installation' },
                ]}
                value={tab}
                onChange={setTab}
              />
              {tab === 'patches' ? (
                <div className="stack">
                  {active.metadataPatches.length === 0 ? (
                    <p className="muted">This template has no metadata patches.</p>
                  ) : null}
                  {active.metadataPatches.map((patch, index) => (
                    <div key={`${patch.kind}-${patch.developerName}-${index}`} className="patch-card">
                      <div className="section-title-row">
                        <div className="row-gap">
                          <Badge tone={patch.kind === 'workflow' ? 'info' : 'primary'}>{patch.kind}</Badge>
                          <strong>{patch.developerName}</strong>
                          {patch.target ? (
                            <span className="muted small">
                              target: <InlineCode>{patch.target}</InlineCode>
                            </span>
                          ) : null}
                        </div>
                        <div className="row-gap">
                          <CopyButton value={patch.yaml} label="Copy YAML" />
                          <Button
                            variant="outline"
                            size="sm"
                            icon={<Download size={13} />}
                            onClick={() =>
                              downloadText(patch.yaml, `${patch.kind}-${patch.developerName}.yaml`, 'text/yaml')
                            }
                          >
                            Download
                          </Button>
                        </div>
                      </div>
                      <pre className="json-block patch-yaml">{patch.yaml}</pre>
                    </div>
                  ))}
                  {active.metadataPatches.length > 0 ? (
                    <div className="row-gap">
                      <CopyButton
                        value={active.metadataPatches
                          .map((patch) => `# ${patch.kind}: ${patch.developerName}\n${patch.yaml}`)
                          .join('\n\n')}
                        label="Copy all patch YAML"
                      />
                      <Link to="/proposals" className="btn btn-outline btn-sm">
                        Create a proposal with these patches
                      </Link>
                    </div>
                  ) : null}
                </div>
              ) : null}
              {tab === 'manifest' ? (
                <div className="stack">
                  <div className="row-gap">
                    <CopyButton value={active.yaml} label="Copy manifest" />
                  </div>
                  <pre className="json-block patch-yaml">{active.yaml}</pre>
                  <details>
                    <summary className="muted small">Read-only YAML viewer</summary>
                    <TextareaInput readOnly rows={16} className="mono-input pad-top-xs" value={active.yaml} aria-label="Template manifest YAML" />
                  </details>
                </div>
              ) : null}
              {tab === 'installation' ? (
                <div className="stack">
                  <Notice tone="info" title="Installation guidance">
                    {active.installation || 'No installation instructions were provided for this template.'}
                  </Notice>
                  <ol className="flow-list">
                    <li>Review each metadata patch above to understand the object definitions and workflows it adds.</li>
                    <li>Open Proposals and create a proposal whose changes contain the patches you want to install.</li>
                    <li>Have a reviewer approve the proposal, then a publisher publishes it atomically.</li>
                    <li>Each publish records a configuration snapshot; rollback is available from Proposals.</li>
                  </ol>
                  <div className="row-gap">
                    <Link to="/proposals" className="btn btn-primary btn-md">
                      Go to proposals
                    </Link>
                    <Link to="/templates" className="btn btn-ghost btn-md" onClick={() => setTab('patches')}>
                      Back to patches
                    </Link>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </Card>
      ) : null}

      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={preview ? `Installation preview: ${preview.label}` : 'Installation preview'}
        description="Exact patches and idempotent procedure returned by the preview endpoint. Nothing is written."
        size="xl"
        footer={
          <Button variant="outline" onClick={() => setPreviewOpen(false)}>
            Close
          </Button>
        }
      >
        {previewQuery.isLoading ? <Spinner label="Preparing preview…" /> : null}
        {previewQuery.isError ? <ErrorBanner error={previewQuery.error} /> : null}
        {preview ? (
          <div className="form-stack">
            <div className="badge-row">
              <Badge tone="info">{preview.developerName}</Badge>
              <Badge tone="neutral">v{preview.version}</Badge>
              <Badge tone="primary">{preview.metadataPatches.length} patches</Badge>
            </div>
            <p>{preview.installation}</p>
            <p className="muted small">
              <FileCode size={13} aria-hidden="true" /> Previewed locally from template definitions — no changes were
              made. Create a proposal to apply patches through review and publish.
            </p>
            <ul className="plain-list">
              {preview.metadataPatches.map((patch, index) => (
                <li key={index} className="recent-row">
                  <div>
                    <Badge tone={patch.kind === 'workflow' ? 'info' : 'primary'}>{patch.kind}</Badge>{' '}
                    <strong>{patch.developerName}</strong>
                    {patch.target ? (
                      <span className="muted small">
                        {' '}
                        → <InlineCode>{patch.target}</InlineCode>
                      </span>
                    ) : null}
                  </div>
                  <CopyButton value={patch.yaml} label="Copy" />
                </li>
              ))}
            </ul>
            <div className="row-gap">
              <Link to="/proposals" className="btn btn-primary btn-md" onClick={() => setPreviewOpen(false)}>
                Open proposals
              </Link>
              <Button
                variant="outline"
                icon={<Download size={14} />}
                onClick={() => {
                  downloadText(
                    JSON.stringify(preview.metadataPatches, null, 2),
                    `${preview.developerName}-patches.json`,
                  )
                  toast.success('Patches downloaded')
                }}
              >
                Download patches JSON
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <p className="muted small">Templates fetched from the backend registry · {formatDateTime(new Date().toISOString())}</p>
    </div>
  )
}
