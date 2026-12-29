import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Plug, Plus, RefreshCw, XCircle, Zap } from 'lucide-react'
import { connectApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import type { ConnectionTestResponse } from '../../api/types'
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
} from '../../components/ui'
import { formatDateTime } from '../../lib/format'
import { ConnectNav } from './ConnectNav'

export function ConnectionsPage() {
  const auth = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const canManage = auth.can('connect.integrations.manage')

  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [baseUrl, setBaseUrl] = useState('')
  const [authType, setAuthType] = useState('api-key')
  const [allowedHosts, setAllowedHosts] = useState('')
  const [secret, setSecret] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [testResult, setTestResult] = useState<ConnectionTestResponse | null>(null)

  const query = useQuery({
    queryKey: ['connect', 'connections'],
    queryFn: () => connectApi.connections(),
    enabled: canManage,
    retry: false,
  })

  const createMutation = useMutation({
    mutationFn: () =>
      connectApi.createConnection({
        name: name.trim(),
        baseUrl: baseUrl.trim(),
        authType: authType.trim() || 'none',
        allowedHosts: allowedHosts
          .split(',')
          .map((host) => host.trim())
          .filter(Boolean),
        secret: secret.trim() || null,
      }),
    onSuccess: (connection) => {
      toast.success('Connection registered', `${connection.name} → ${connection.baseUrl}`)
      queryClient.invalidateQueries({ queryKey: ['connect', 'connections'] })
      setOpen(false)
      setName('')
      setBaseUrl('')
      setAuthType('api-key')
      setAllowedHosts('')
      setSecret('')
      setError(null)
    },
    onError: (err) => setError(errorMessage(err)),
  })

  const testMutation = useMutation({
    mutationFn: (id: string) => connectApi.testConnection(id),
    onSuccess: (result) => {
      setTestResult(result)
      if (result.reachable) {
        toast.success('Connection reachable', result.detail)
      } else {
        toast.warning('Connection not reachable', result.detail)
      }
    },
    onError: (err) => toast.error('Connection test failed', errorMessage(err)),
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) {
      setError('Connection name is required.')
      return
    }
    let parsed: URL
    try {
      parsed = new URL(baseUrl.trim())
    } catch {
      setError('Base URL must be an absolute URL, for example https://erp.example.com.')
      return
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      setError('Base URL must use http or https.')
      return
    }
    const hosts = allowedHosts
      .split(',')
      .map((host) => host.trim())
      .filter(Boolean)
    if (hosts.length === 0) {
      setError('Add at least one allowed host. It must include the base URL host.')
      return
    }
    if (!hosts.some((host) => host.toLowerCase() === parsed.hostname.toLowerCase())) {
      setError(`Allowed hosts must include the base URL host (${parsed.hostname}).`)
      return
    }
    setError(null)
    createMutation.mutate()
  }

  const suggestHost = (value: string) => {
    setBaseUrl(value)
    try {
      const host = new URL(value).hostname
      if (host && !allowedHosts.trim()) setAllowedHosts(host)
    } catch {
      // Ignore until the URL is complete.
    }
  }

  if (!canManage) {
    return (
      <div className="page-stack">
        <PageHeader title="Connections" subtitle="Registered external systems and outbound host allowlists." />
        <EmptyState
          icon={<Plug size={24} />}
          title="Connect requires connect.integrations.manage"
          description="Ask an Owner or Admin if you need to manage external integrations."
        />
      </div>
    )
  }

  const connections = query.data ?? []

  return (
    <div className="page-stack">
      <PageHeader
        title="Connections"
        subtitle="Register external systems Aurora may integrate with. Secrets are envelope-encrypted at rest and never returned."
        actions={
          <>
            <Button variant="outline" icon={<RefreshCw size={15} />} onClick={() => query.refetch()}>
              Refresh
            </Button>
            <Button
              icon={<Plus size={15} />}
              onClick={() => {
                setError(null)
                setOpen(true)
              }}
            >
              New connection
            </Button>
          </>
        }
      />
      <ConnectNav />

      <Notice tone="info" title="Connection testing uses the deterministic local mock">
        Testing a connection verifies that stored credentials can be decrypted locally and that the allowed hosts list
        agrees with the base URL. No outbound network request is made in this release.
      </Notice>

      {query.isLoading ? <Spinner label="Loading connections…" /> : null}
      {query.isError ? <ErrorBanner error={query.error} onRetry={() => query.refetch()} /> : null}

      {testResult ? (
        <Card
          title="Connection test result"
          subtitle={`${testResult.name} · ${testResult.id}`}
          actions={
            <Button variant="ghost" size="sm" onClick={() => setTestResult(null)}>
              Dismiss
            </Button>
          }
        >
          <div className={`notice ${testResult.reachable ? 'notice-success' : 'notice-danger'}`}>
            <div className="notice-body row-gap">
              {testResult.reachable ? <CheckCircle2 size={16} aria-hidden="true" /> : <XCircle size={16} aria-hidden="true" />}
              <span>
                <strong>{testResult.reachable ? 'Reachable' : 'Not reachable'}:</strong> {testResult.detail}
              </span>
            </div>
          </div>
        </Card>
      ) : null}

      <Card padded={false}>
        {query.isSuccess && connections.length === 0 ? (
          <EmptyState
            icon={<Plug size={22} />}
            title="No connections registered"
            description="Register an external system with its base URL, auth type and host allowlist."
            action={
              <Button icon={<Plus size={15} />} onClick={() => setOpen(true)}>
                New connection
              </Button>
            }
          />
        ) : null}
        {connections.length > 0 ? (
          <TableWrap>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Base URL</th>
                  <th>Auth type</th>
                  <th>Allowed hosts</th>
                  <th>Created</th>
                  <th className="align-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {connections.map((connection) => (
                  <tr key={connection.id}>
                    <td>
                      <strong>{connection.name}</strong>
                      <div className="muted small">
                        <InlineCode>{connection.id}</InlineCode>
                      </div>
                    </td>
                    <td className="break-all">{connection.baseUrl}</td>
                    <td>
                      <Badge tone="info">{connection.authType}</Badge>
                    </td>
                    <td>
                      <div className="chip-row">
                        {connection.allowedHosts.map((host) => (
                          <InlineCode key={host}>{host}</InlineCode>
                        ))}
                      </div>
                    </td>
                    <td>{formatDateTime(connection.createdAt)}</td>
                    <td>
                      <div className="row-actions">
                        <Button
                          variant="outline"
                          size="sm"
                          icon={<Zap size={13} />}
                          loading={testMutation.isPending && testMutation.variables === connection.id}
                          onClick={() => testMutation.mutate(connection.id)}
                        >
                          Test
                        </Button>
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
        open={open}
        onClose={() => setOpen(false)}
        title="New connection"
        description="Outbound calls are restricted to the allowed hosts list, which must include the base URL host."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={createMutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" form="connection-form" loading={createMutation.isPending}>
              Register connection
            </Button>
          </>
        }
      >
        <form id="connection-form" className="form-stack" onSubmit={submit} noValidate>
          {error ? <p className="field-error">{error}</p> : null}
          <Field label="Name" htmlFor="conn-name" required>
            <TextInput
              id="conn-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="ERP"
            />
          </Field>
          <Field label="Base URL" htmlFor="conn-url" required hint="Must be an absolute http(s) URL.">
            <TextInput
              id="conn-url"
              value={baseUrl}
              onChange={(event) => suggestHost(event.target.value)}
              placeholder="https://erp.example.com"
            />
          </Field>
          <Field label="Auth type" htmlFor="conn-auth" required>
            <SelectInput id="conn-auth" value={authType} onChange={(event) => setAuthType(event.target.value)}>
              <option value="none">None</option>
              <option value="api-key">API key</option>
              <option value="bearer">Bearer token</option>
              <option value="basic">Basic auth</option>
              <option value="oauth2">OAuth 2.0</option>
            </SelectInput>
          </Field>
          <Field
            label="Allowed hosts"
            htmlFor="conn-hosts"
            required
            hint="Comma-separated hostnames. Must include the base URL host."
          >
            <TextInput
              id="conn-hosts"
              value={allowedHosts}
              onChange={(event) => setAllowedHosts(event.target.value)}
              placeholder="erp.example.com"
            />
          </Field>
          <Field
            label="Secret"
            htmlFor="conn-secret"
            hint="Optional. Envelope-encrypted at rest and never returned by the API."
          >
            <TextInput
              id="conn-secret"
              type="password"
              autoComplete="new-password"
              value={secret}
              onChange={(event) => setSecret(event.target.value)}
              placeholder="Credentials or API key"
            />
          </Field>
        </form>
      </Modal>
    </div>
  )
}
