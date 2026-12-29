import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound, Plus, RefreshCw, ShieldOff } from 'lucide-react'
import { connectApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import type { ApiClientCreatedResponse, ApiClientResponse } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { useToast } from '../../context/ToastContext'
import { ConfirmDialog, Modal } from '../../components/Modal'
import {
  Badge,
  Button,
  Card,
  CopyButton,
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
import { ROLE_NAMES } from '../../lib/permissions'
import { ConnectNav } from './ConnectNav'

export function ApiClientsPage() {
  const auth = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const canManage = auth.can('connect.integrations.manage')

  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [role, setRole] = useState('Employee')
  const [allowedIps, setAllowedIps] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<ApiClientCreatedResponse | null>(null)
  const [revoking, setRevoking] = useState<ApiClientResponse | null>(null)

  const query = useQuery({
    queryKey: ['connect', 'api-clients'],
    queryFn: () => connectApi.apiClients(),
    enabled: canManage,
    retry: false,
  })

  const createMutation = useMutation({
    mutationFn: () =>
      connectApi.createApiClient({
        name: name.trim(),
        role,
        allowedIps: allowedIps
          .split(',')
          .map((ip) => ip.trim())
          .filter(Boolean),
      }),
    onSuccess: (result) => {
      toast.success('API client created', `${result.client.name} (role: ${result.client.role}). Copy the credentials now.`)
      setCreated(result)
      setOpen(false)
      setName('')
      setRole('Employee')
      setAllowedIps('')
      setError(null)
      queryClient.invalidateQueries({ queryKey: ['connect', 'api-clients'] })
    },
    onError: (err) => setError(errorMessage(err)),
  })

  const revokeMutation = useMutation({
    mutationFn: (id: string) => connectApi.revokeApiClient(id),
    onSuccess: () => {
      toast.success('API client revoked', 'Its credentials will no longer authenticate.')
      setRevoking(null)
      queryClient.invalidateQueries({ queryKey: ['connect', 'api-clients'] })
    },
    onError: (err) => {
      toast.error('Could not revoke API client', errorMessage(err))
      setRevoking(null)
    },
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) {
      setError('Client name is required.')
      return
    }
    if (!role.trim()) {
      setError('Role is required.')
      return
    }
    setError(null)
    createMutation.mutate()
  }

  if (!canManage) {
    return (
      <div className="page-stack">
        <PageHeader title="API clients" subtitle="Machine-to-machine credentials scoped to a role." />
        <EmptyState
          icon={<KeyRound size={24} />}
          title="API clients require connect.integrations.manage"
          description="Ask an Owner or Admin if you need machine credentials for integrations."
        />
      </div>
    )
  }

  const clients = query.data ?? []

  return (
    <div className="page-stack">
      <PageHeader
        title="API clients"
        subtitle="Machine-to-machine credentials with a bound role and optional IP allowlist. Secrets are shown once at creation."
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
              New API client
            </Button>
          </>
        }
      />
      <ConnectNav />

      {created ? (
        <Card
          title="API client credentials — shown once"
          subtitle={`${created.client.name} · role ${created.client.role}`}
          actions={
            <Button variant="ghost" size="sm" onClick={() => setCreated(null)}>
              Dismiss
            </Button>
          }
        >
          <div className="form-stack">
            <Notice tone="warning" title="Copy these credentials now">
              Aurora stores only SHA-256 hashes of the client id and secret. Neither value can be retrieved again after
              you dismiss this panel.
            </Notice>
            <div className="form-grid-2">
              <Field label="Client id" htmlFor="api-client-id">
                <TextInput id="api-client-id" readOnly value={created.clientId} className="mono-input" />
              </Field>
              <Field label="Client secret" htmlFor="api-client-secret">
                <TextInput id="api-client-secret" readOnly value={created.clientSecret} className="mono-input" />
              </Field>
            </div>
            <div className="row-gap">
              <CopyButton value={created.clientId} label="Copy client id" />
              <CopyButton value={created.clientSecret} label="Copy client secret" />
              <CopyButton
                value={`client_id=${created.clientId}\nclient_secret=${created.clientSecret}`}
                label="Copy both"
              />
            </div>
            <p className="muted small">
              Client id hint stored by Aurora: <InlineCode>{created.client.clientIdHint}</InlineCode>
            </p>
          </div>
        </Card>
      ) : null}

      {query.isLoading ? <Spinner label="Loading API clients…" /> : null}
      {query.isError ? <ErrorBanner error={query.error} onRetry={() => query.refetch()} /> : null}

      <Card padded={false}>
        {query.isSuccess && clients.length === 0 ? (
          <EmptyState
            icon={<KeyRound size={22} />}
            title="No API clients yet"
            description="Create a machine client with a role and optional IP allowlist for server-to-server integrations."
            action={
              <Button icon={<Plus size={15} />} onClick={() => setOpen(true)}>
                New API client
              </Button>
            }
          />
        ) : null}
        {clients.length > 0 ? (
          <TableWrap>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Client id hint</th>
                  <th>Allowed IPs</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th className="align-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {clients.map((client) => (
                  <tr key={client.id}>
                    <td>
                      <strong>{client.name}</strong>
                      <div className="muted small">
                        <InlineCode>{client.id}</InlineCode>
                      </div>
                    </td>
                    <td>
                      <Badge tone="info">{client.role}</Badge>
                    </td>
                    <td>
                      <InlineCode>{client.clientIdHint}</InlineCode>
                    </td>
                    <td>
                      {client.allowedIps.length > 0 ? (
                        <div className="chip-row">
                          {client.allowedIps.map((ip) => (
                            <InlineCode key={ip}>{ip}</InlineCode>
                          ))}
                        </div>
                      ) : (
                        <span className="muted small">Any IP</span>
                      )}
                    </td>
                    <td>
                      <Badge tone={client.revoked ? 'danger' : 'success'}>
                        {client.revoked ? 'Revoked' : 'Active'}
                      </Badge>
                    </td>
                    <td>{formatDateTime(client.createdAt)}</td>
                    <td>
                      <div className="row-actions">
                        {!client.revoked ? (
                          <Button
                            variant="outline"
                            size="sm"
                            icon={<ShieldOff size={13} />}
                            className="btn-danger-text"
                            onClick={() => setRevoking(client)}
                          >
                            Revoke
                          </Button>
                        ) : (
                          <span className="muted small">No actions</span>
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

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="New API client"
        description="Credentials inherit the selected role's permissions. Secrets are returned only once."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={createMutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" form="api-client-form" loading={createMutation.isPending}>
              Create client
            </Button>
          </>
        }
      >
        <form id="api-client-form" className="form-stack" onSubmit={submit} noValidate>
          {error ? <p className="field-error">{error}</p> : null}
          <Field label="Client name" htmlFor="api-client-name" required>
            <TextInput
              id="api-client-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Reporting integration"
            />
          </Field>
          <Field label="Role" htmlFor="api-client-role" required hint="The client can do exactly what this role permits.">
            <SelectInput id="api-client-role" value={role} onChange={(event) => setRole(event.target.value)}>
              {ROLE_NAMES.map((roleName) => (
                <option key={roleName} value={roleName}>
                  {roleName}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field
            label="Allowed IPs"
            htmlFor="api-client-ips"
            hint="Optional comma-separated IP addresses. Leave blank to allow any source IP."
          >
            <TextInput
              id="api-client-ips"
              value={allowedIps}
              onChange={(event) => setAllowedIps(event.target.value)}
              placeholder="203.0.113.10, 198.51.100.7"
            />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(revoking)}
        title="Revoke API client?"
        message={
          revoking
            ? `“${revoking.name}” (${revoking.clientIdHint}) will immediately stop authenticating. This cannot be undone.`
            : ''
        }
        confirmLabel="Revoke client"
        busy={revokeMutation.isPending}
        onCancel={() => setRevoking(null)}
        onConfirm={() => {
          if (revoking) revokeMutation.mutate(revoking.id)
        }}
      />
    </div>
  )
}
