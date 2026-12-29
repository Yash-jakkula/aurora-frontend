import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, Globe, Pencil, Plus, RefreshCw, Rocket, Trash2 } from 'lucide-react'
import { contentApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import type { JsonObject, PageBlockRequest, PageRequest, SiteRequest, SiteResponse } from '../../api/types'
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
  TextInput,
  TextareaInput,
} from '../../components/ui'
import { contentStatusLabel, formatDateTime, parseJson, safeJson } from '../../lib/format'
import { readLocal, scopedKey, writeLocal } from '../../lib/storage'

interface PageDraft {
  key: number
  developerName: string
  route: string
  audience: string
  blocksJson: string
}

interface LocalDraft {
  site: SiteResponse
  savedAt: string
}

let pageKey = 1

function blankPage(): PageDraft {
  return {
    key: pageKey++,
    developerName: 'home',
    route: '/',
    audience: 'public',
    blocksJson: safeJson([{ kind: 'hero', props: { heading: 'Welcome', subheading: 'Built with Aurora' } }]),
  }
}

function blocksToJson(blocks: PageBlockRequest[] | undefined): string {
  return safeJson(blocks && blocks.length ? blocks : [{ kind: 'hero', props: { heading: 'Welcome' } }])
}

function contentBadge(status: number) {
  const tone = status === 1 ? 'success' : status === 0 ? 'warning' : status === 2 ? 'danger' : 'neutral'
  return <Badge tone={tone}>{contentStatusLabel(status)}</Badge>
}

function blockSummary(block: PageBlockRequest): string {
  const props = block.props ?? {}
  const heading = props.heading ?? props.title ?? props.text ?? props.body ?? props.label
  return typeof heading === 'string' ? `${block.kind}: ${heading}` : block.kind
}

export function SitesPage() {
  const auth = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const canManage = auth.can('manage_content')
  const draftsKey = scopedKey(auth.tenantId, 'content.siteDrafts')

  const [drafts, setDrafts] = useState<Record<string, LocalDraft>>(() => readLocal(draftsKey, {}))
  useEffect(() => {
    setDrafts(readLocal(draftsKey, {}))
  }, [draftsKey])

  const [editorOpen, setEditorOpen] = useState(false)
  const [editing, setEditing] = useState<SiteResponse | null>(null)
  const [previewing, setPreviewing] = useState<SiteResponse | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  const [developerName, setDeveloperName] = useState('')
  const [name, setName] = useState('')
  const [audience, setAudience] = useState('public')
  const [domains, setDomains] = useState('')
  const [guestRole, setGuestRole] = useState('')
  const [themeJson, setThemeJson] = useState('{}')
  const [seoJson, setSeoJson] = useState('{}')
  const [navigationJson, setNavigationJson] = useState('[]')
  const [pages, setPages] = useState<PageDraft[]>([blankPage()])

  const query = useQuery({
    queryKey: ['content', 'sites'],
    queryFn: () => contentApi.sites(),
    retry: false,
  })

  const saveDraft = (site: SiteResponse) => {
    setDrafts((current) => {
      const next = { ...current, [site.developerName]: { site, savedAt: new Date().toISOString() } }
      writeLocal(draftsKey, next)
      return next
    })
  }

  const removeDraft = (siteDeveloperName: string) => {
    setDrafts((current) => {
      const next = { ...current }
      delete next[siteDeveloperName]
      writeLocal(draftsKey, next)
      return next
    })
  }

  const saveMutation = useMutation({
    mutationFn: (body: SiteRequest) =>
      editing ? contentApi.updateSite(editing.developerName, body) : contentApi.createSite(body),
    onSuccess: (site) => {
      saveDraft(site)
      toast.success(
        editing ? 'Site draft saved' : 'Site created',
        `${site.name} is at version ${site.version} (${contentStatusLabel(site.status)}).`,
      )
      queryClient.invalidateQueries({ queryKey: ['content', 'sites'] })
      setEditorOpen(false)
      setEditing(null)
      setFormError(null)
    },
    onError: (error) => setFormError(errorMessage(error)),
  })

  const publishMutation = useMutation({
    mutationFn: (siteDeveloperName: string) => contentApi.publishSite(siteDeveloperName),
    onSuccess: (site) => {
      saveDraft(site)
      toast.success('Site published', `${site.name} version ${site.version} is live.`)
      queryClient.invalidateQueries({ queryKey: ['content', 'sites'] })
    },
    onError: (error) => toast.error('Publish failed', errorMessage(error)),
  })

  const publishedSites = query.data ?? []
  const localDraftList = useMemo(() => Object.values(drafts), [drafts])

  const merged = useMemo(() => {
    const map = new Map<string, { site: SiteResponse; published: SiteResponse | null; draft: LocalDraft | null }>()
    for (const site of publishedSites) map.set(site.developerName, { site, published: site, draft: null })
    for (const local of localDraftList) {
      const existing = map.get(local.site.developerName)
      const published = existing?.published ?? (local.site.status === 1 ? local.site : null)
      map.set(local.site.developerName, { site: local.site, published, draft: local })
    }
    return [...map.values()]
  }, [publishedSites, localDraftList])

  const openEditor = (site?: SiteResponse) => {
    if (site) {
      setEditing(site)
      setDeveloperName(site.developerName)
      setName(site.name)
      setAudience(site.audience || 'public')
      setDomains((site.domains ?? []).join(', '))
      setGuestRole(site.guestRole ?? '')
      setThemeJson(safeJson(site.theme ?? {}))
      setSeoJson(safeJson(site.seo ?? {}))
      setNavigationJson(safeJson(site.navigation ?? []))
      setPages(
        site.pages.length > 0
          ? site.pages.map((page) => ({
              key: pageKey++,
              developerName: page.developerName,
              route: page.route,
              audience: page.audience || 'public',
              blocksJson: blocksToJson(page.blocks),
            }))
          : [blankPage()],
      )
    } else {
      setEditing(null)
      setDeveloperName('')
      setName('')
      setAudience('public')
      setDomains('')
      setGuestRole('')
      setThemeJson('{}')
      setSeoJson('{}')
      setNavigationJson('[]')
      setPages([blankPage()])
    }
    setFormError(null)
    setEditorOpen(true)
  }

  const updatePage = (key: number, patch: Partial<PageDraft>) => {
    setPages((current) => current.map((page) => (page.key === key ? { ...page, ...patch } : page)))
  }

  const submitSite = (event: FormEvent) => {
    event.preventDefault()
    if (!/^[a-z0-9][a-z0-9-]*$/.test(developerName.trim())) {
      setFormError('Developer name must use lowercase letters, digits and hyphens (e.g. acme-site).')
      return
    }
    if (!name.trim()) {
      setFormError('Site name is required.')
      return
    }
    if (!audience.trim()) {
      setFormError('Audience is required.')
      return
    }
    if (pages.length === 0) {
      setFormError('Add at least one page.')
      return
    }
    const themeResult = parseJson<JsonObject>(themeJson.trim() || '{}')
    if (!themeResult.ok) {
      setFormError(`Theme JSON: ${themeResult.error}`)
      return
    }
    const seoResult = parseJson<JsonObject>(seoJson.trim() || '{}')
    if (!seoResult.ok) {
      setFormError(`SEO JSON: ${seoResult.error}`)
      return
    }
    const navResult = parseJson<unknown>(navigationJson.trim() || '[]')
    if (!navResult.ok) {
      setFormError(`Navigation JSON: ${navResult.error}`)
      return
    }
    if (!Array.isArray(navResult.value)) {
      setFormError('Navigation must be a JSON array.')
      return
    }
    const builtPages: PageRequest[] = []
    for (let i = 0; i < pages.length; i++) {
      const page = pages[i]
      if (!page.developerName.trim()) {
        setFormError(`Page ${i + 1}: developer name is required.`)
        return
      }
      if (!page.route.trim().startsWith('/')) {
        setFormError(`Page ${i + 1}: route must start with “/”.`)
        return
      }
      if (!page.audience.trim()) {
        setFormError(`Page ${i + 1}: audience is required.`)
        return
      }
      const blocksResult = parseJson<unknown>(page.blocksJson.trim() || '[]')
      if (!blocksResult.ok) {
        setFormError(`Page ${i + 1} blocks JSON: ${blocksResult.error}`)
        return
      }
      if (!Array.isArray(blocksResult.value)) {
        setFormError(`Page ${i + 1}: blocks must be a JSON array.`)
        return
      }
      const blocks: PageBlockRequest[] = []
      for (const raw of blocksResult.value) {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
          setFormError(`Page ${i + 1}: each block must be an object with kind and props.`)
          return
        }
        const record = raw as Record<string, unknown>
        if (typeof record.kind !== 'string' || !record.kind.trim()) {
          setFormError(`Page ${i + 1}: every block needs a kind.`)
          return
        }
        blocks.push({
          kind: record.kind.trim(),
          props:
            record.props && typeof record.props === 'object' && !Array.isArray(record.props)
              ? (record.props as JsonObject)
              : null,
        })
      }
      builtPages.push({
        developerName: page.developerName.trim(),
        route: page.route.trim(),
        audience: page.audience.trim(),
        blocks,
      })
    }
    const body: SiteRequest = {
      developerName: developerName.trim(),
      name: name.trim(),
      domains: domains
        .split(',')
        .map((domain) => domain.trim())
        .filter(Boolean),
      audience: audience.trim(),
      theme: themeResult.value,
      navigation: navResult.value as SiteRequest['navigation'],
      guestRole: guestRole.trim() || null,
      seo: seoResult.value,
      pages: builtPages,
    }
    setFormError(null)
    saveMutation.mutate(body)
  }

  return (
    <div className="page-stack">
      <PageHeader
        title="Sites"
        subtitle="Compose websites from declarative page block trees. Drafts stay private until published atomically."
        actions={
          <>
            <Button variant="outline" icon={<RefreshCw size={15} />} onClick={() => query.refetch()}>
              Refresh
            </Button>
            {canManage ? (
              <Button icon={<Plus size={15} />} onClick={() => openEditor()}>
                New site
              </Button>
            ) : null}
          </>
        }
      />

      <Notice tone="info" title="Published sites are served publicly">
        The public sites endpoint lists published sites and their published pages. Drafts saved from this browser are
        tracked here so you can continue editing and publish them. Saving an update to a published site creates a new
        draft version; publishing promotes the newest draft.
      </Notice>

      {query.isLoading ? <Spinner label="Loading sites…" /> : null}
      {query.isError ? <ErrorBanner error={query.error} onRetry={() => query.refetch()} /> : null}

      {query.isSuccess && merged.length === 0 ? (
        <EmptyState
          icon={<Globe size={24} />}
          title="No sites yet"
          description={
            canManage
              ? 'Create your first site with a page and block tree, preview it, then publish when ready.'
              : 'Published sites will appear here. Content managers can create sites with the manage_content permission.'
          }
          action={
            canManage ? (
              <Button icon={<Plus size={15} />} onClick={() => openEditor()}>
                New site
              </Button>
            ) : undefined
          }
        />
      ) : null}

      {merged.length > 0 ? (
        <div className="site-grid">
          {merged.map(({ site, published, draft }) => (
            <Card
              key={site.developerName}
              title={
                <span className="row-gap">
                  {site.name} {contentBadge(site.status)} {published && draft && draft.site.status !== 1 ? <Badge tone="info">Newer draft</Badge> : null}
                </span>
              }
              subtitle={
                <>
                  <InlineCode>{site.developerName}</InlineCode> · {site.audience} · v{site.version}
                </>
              }
              actions={
                <>
                  <Button variant="ghost" size="sm" icon={<Eye size={14} />} onClick={() => setPreviewing(published ?? site)}>
                    Preview
                  </Button>
                  {canManage ? (
                    <>
                      <Button variant="ghost" size="sm" icon={<Pencil size={14} />} onClick={() => openEditor(site)}>
                        Edit
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        icon={<Rocket size={14} />}
                        loading={publishMutation.isPending && publishMutation.variables === site.developerName}
                        onClick={() => publishMutation.mutate(site.developerName)}
                      >
                        Publish
                      </Button>
                    </>
                  ) : null}
                </>
              }
            >
              <dl className="detail-list compact">
                <div className="kv-row">
                  <dt>Domains</dt>
                  <dd>{site.domains?.length ? site.domains.join(', ') : '—'}</dd>
                </div>
                <div className="kv-row">
                  <dt>Pages</dt>
                  <dd>
                    {site.pages.length} page(s): {site.pages.map((page) => page.route).join(', ') || '—'}
                  </dd>
                </div>
                <div className="kv-row">
                  <dt>Published at</dt>
                  <dd>{site.publishedAt ? formatDateTime(site.publishedAt) : 'Not published'}</dd>
                </div>
                {published && published.version !== site.version ? (
                  <div className="kv-row">
                    <dt>Live version</dt>
                    <dd>
                      v{published.version} {contentBadge(published.status)}
                    </dd>
                  </div>
                ) : null}
              </dl>
              {site.pages.length > 0 ? (
                <div className="site-pages-list">
                  {site.pages.map((page) => (
                    <div key={`${site.developerName}-${page.developerName}`} className="site-page-row">
                      <div>
                        <strong>{page.route}</strong> <span className="muted small">({page.developerName})</span>
                      </div>
                      <div className="chip-row">
                        {page.blocks.map((block, index) => (
                          <Badge key={index} tone="neutral">
                            {blockSummary(block)}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
              {draft && draft.site.status !== 1 ? (
                <button type="button" className="text-btn small" onClick={() => removeDraft(site.developerName)}>
                  Forget local draft entry
                </button>
              ) : null}
            </Card>
          ))}
        </div>
      ) : null}

      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editing ? `Edit site: ${editing.developerName}` : 'New site'}
        description={
          editing
            ? 'Saving creates a new draft version. The published site is untouched until you publish.'
            : 'Create a draft site (version 1). Nothing is public until you publish.'
        }
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setEditorOpen(false)} disabled={saveMutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" form="site-form" loading={saveMutation.isPending}>
              {editing ? 'Save new draft' : 'Create site draft'}
            </Button>
          </>
        }
      >
        <form id="site-form" className="form-stack" onSubmit={submitSite} noValidate>
          {formError ? <p className="field-error">{formError}</p> : null}
          <div className="form-grid-2">
            <Field label="Developer name" htmlFor="site-dev" required hint="Lowercase letters, digits and hyphens.">
              <TextInput
                id="site-dev"
                value={developerName}
                onChange={(event) => setDeveloperName(event.target.value)}
                disabled={Boolean(editing)}
                placeholder="acme-site"
              />
            </Field>
            <Field label="Site name" htmlFor="site-name" required>
              <TextInput
                id="site-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Acme Site"
              />
            </Field>
            <Field label="Audience" htmlFor="site-audience" required>
              <SelectInput
                id="site-audience"
                value={audience}
                onChange={(event) => setAudience(event.target.value)}
              >
                {['public', 'authenticated', 'private'].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field label="Domains" htmlFor="site-domains" hint="Comma-separated hostnames.">
              <TextInput
                id="site-domains"
                value={domains}
                onChange={(event) => setDomains(event.target.value)}
                placeholder="acme.example.com, www.acme.example.com"
              />
            </Field>
            <Field label="Guest role" htmlFor="site-guest-role" hint="Optional role assumed by anonymous visitors.">
              <TextInput
                id="site-guest-role"
                value={guestRole}
                onChange={(event) => setGuestRole(event.target.value)}
                placeholder="Guest"
              />
            </Field>
            <Field label="Theme JSON" htmlFor="site-theme">
              <TextInput
                id="site-theme"
                className="mono-input"
                value={themeJson}
                onChange={(event) => setThemeJson(event.target.value)}
                placeholder='{"primary":"#4f46e5"}'
              />
            </Field>
          </div>
          <div className="form-grid-2">
            <Field label="SEO JSON" htmlFor="site-seo">
              <TextareaInput
                id="site-seo"
                rows={2}
                className="mono-input"
                value={seoJson}
                onChange={(event) => setSeoJson(event.target.value)}
                placeholder='{"title":"Acme"}'
              />
            </Field>
            <Field label="Navigation JSON array" htmlFor="site-nav">
              <TextareaInput
                id="site-nav"
                rows={2}
                className="mono-input"
                value={navigationJson}
                onChange={(event) => setNavigationJson(event.target.value)}
                placeholder='[{"label":"Home","route":"/"}]'
              />
            </Field>
          </div>

          <div>
            <div className="section-title-row">
              <h3 className="section-title">Pages</h3>
              <Button
                variant="outline"
                size="sm"
                icon={<Plus size={14} />}
                onClick={() => setPages((current) => [...current, { ...blankPage(), developerName: `page-${current.length + 1}`, route: `/page-${current.length + 1}` }])}
              >
                Add page
              </Button>
            </div>
            <div className="step-draft-list">
              {pages.map((page, index) => (
                <div key={page.key} className="step-draft">
                  <div className="step-draft-head">
                    <strong>Page {index + 1}</strong>
                    <button
                      type="button"
                      className="icon-btn icon-btn-danger"
                      aria-label={`Remove page ${index + 1}`}
                      disabled={pages.length <= 1}
                      onClick={() => setPages((current) => current.filter((item) => item.key !== page.key))}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <div className="form-grid-3">
                    <Field label="Developer name" htmlFor={`page-dev-${page.key}`} required>
                      <TextInput
                        id={`page-dev-${page.key}`}
                        value={page.developerName}
                        onChange={(event) => updatePage(page.key, { developerName: event.target.value })}
                      />
                    </Field>
                    <Field label="Route" htmlFor={`page-route-${page.key}`} required>
                      <TextInput
                        id={`page-route-${page.key}`}
                        value={page.route}
                        onChange={(event) => updatePage(page.key, { route: event.target.value })}
                        placeholder="/"
                      />
                    </Field>
                    <Field label="Audience" htmlFor={`page-aud-${page.key}`} required>
                      <SelectInput
                        id={`page-aud-${page.key}`}
                        value={page.audience}
                        onChange={(event) => updatePage(page.key, { audience: event.target.value })}
                      >
                        {['public', 'authenticated', 'private'].map((value) => (
                          <option key={value} value={value}>
                            {value}
                          </option>
                        ))}
                      </SelectInput>
                    </Field>
                  </div>
                  <Field
                    label="Blocks JSON"
                    htmlFor={`page-blocks-${page.key}`}
                    hint='Array of { "kind": string, "props": object } renderer blocks.'
                    required
                  >
                    <TextareaInput
                      id={`page-blocks-${page.key}`}
                      rows={5}
                      className="mono-input"
                      value={page.blocksJson}
                      onChange={(event) => updatePage(page.key, { blocksJson: event.target.value })}
                    />
                  </Field>
                </div>
              ))}
            </div>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(previewing)}
        onClose={() => setPreviewing(null)}
        title={previewing ? `Preview: ${previewing.name}` : 'Site preview'}
        description={previewing ? `${previewing.developerName} · version ${previewing.version}` : undefined}
        size="lg"
        footer={
          <Button variant="outline" onClick={() => setPreviewing(null)}>
            Close
          </Button>
        }
      >
        {previewing ? (
          <div className="site-preview">
            {previewing.pages.length === 0 ? <p className="muted">This site has no pages yet.</p> : null}
            {previewing.pages.map((page) => (
              <section key={page.id} className="site-preview-page">
                <header className="site-preview-page-head">
                  <strong>{page.route}</strong>
                  <span className="muted small">
                    {page.developerName} · {page.audience} · v{page.version}
                  </span>
                </header>
                {page.blocks.length === 0 ? <p className="muted small">No blocks on this page.</p> : null}
                {page.blocks.map((block, index) => {
                  const props = block.props ?? {}
                  const heading = props.heading ?? props.title
                  const body = props.body ?? props.subheading ?? props.text
                  return (
                    <article key={index} className="site-preview-block">
                      <Badge tone="info">{block.kind}</Badge>
                      {typeof heading === 'string' ? <h3>{heading}</h3> : null}
                      {typeof body === 'string' ? <p>{body}</p> : null}
                      {typeof heading !== 'string' && typeof body !== 'string' ? (
                        <pre className="json-block compact">{safeJson(block.props ?? {})}</pre>
                      ) : null}
                    </article>
                  )
                })}
              </section>
            ))}
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
