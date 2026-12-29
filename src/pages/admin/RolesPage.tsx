import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, RefreshCw, Save, ShieldCheck, Trash2 } from 'lucide-react'
import { platformApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { useToast } from '../../context/ToastContext'
import { ConfirmDialog } from '../../components/Modal'
import {
  Badge,
  Button,
  Card,
  CheckboxField,
  EmptyState,
  ErrorBanner,
  Field,
  InlineCode,
  Notice,
  PageHeader,
  Spinner,
  TextInput,
} from '../../components/ui'
import { KNOWN_PERMISSIONS, PRIVILEGED_ROLES } from '../../lib/permissions'

const GROUP_LABELS: Array<{ label: string; match: (permission: string) => boolean }> = [
  { label: 'Wildcard', match: (permission) => permission === '*' },
  { label: 'Metadata & records', match: (permission) => permission === 'manage_metadata' || permission.startsWith('records.') },
  { label: 'Platform administration', match: (permission) => permission.startsWith('platform.') },
  { label: 'Workflows', match: (permission) => permission.startsWith('workflows.') },
  { label: 'Proposals', match: (permission) => permission.startsWith('proposals.') },
  { label: 'Finance', match: (permission) => /^(invoices|payments|expenses|vendors|bills|finance)\./.test(permission) },
  { label: 'Billing', match: (permission) => permission === 'manage_billing' },
  { label: 'Content', match: (permission) => permission === 'manage_content' },
  { label: 'Connect', match: (permission) => permission.startsWith('connect.') },
  { label: 'Portal', match: (permission) => permission.startsWith('portal.') },
]

export function RolesPage() {
  const auth = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const canManage = auth.can('platform.roles.manage')

  const [selectedName, setSelectedName] = useState<string | null>(null)
  const [draft, setDraft] = useState<string[]>([])
  const [customPermission, setCustomPermission] = useState('')
  const [pendingSave, setPendingSave] = useState(false)

  const query = useQuery({
    queryKey: ['platform', 'roles'],
    queryFn: () => platformApi.roles(),
    retry: false,
  })

  const roles = useMemo(() => query.data ?? [], [query.data])
  const selected = roles.find((role) => role.name === selectedName) ?? null
  const isPrivilegedRole = selected ? (PRIVILEGED_ROLES as readonly string[]).includes(selected.name) : false

  useEffect(() => {
    if (!selectedName && roles.length > 0) setSelectedName(roles[0].name)
  }, [roles, selectedName])

  useEffect(() => {
    if (selected) setDraft(selected.permissions)
  }, [selected])

  const mutation = useMutation({
    mutationFn: () => {
      if (!selected) throw new Error('Choose a role first.')
      return platformApi.setRolePermissions(selected.name, { permissions: draft })
    },
    onSuccess: (result) => {
      toast.success('Role permissions saved', `${result.role}: ${result.permissions.length} permission(s).`)
      queryClient.invalidateQueries({ queryKey: ['platform', 'roles'] })
      setPendingSave(false)
      void auth.refreshIdentity()
    },
    onError: (error) => {
      setPendingSave(false)
      toast.error('Could not save role permissions', errorMessage(error))
    },
  })

  const toggle = (permission: string, checked: boolean) => {
    setDraft((current) =>
      checked
        ? current.includes(permission)
          ? current
          : [...current, permission]
        : current.filter((value) => value !== permission),
    )
  }

  const addCustom = (event: FormEvent) => {
    event.preventDefault()
    const value = customPermission.trim()
    if (!value) return
    if (value.includes(' ')) {
      toast.error('Invalid permission', 'Permission keys cannot contain spaces.')
      return
    }
    if (!draft.includes(value)) setDraft((current) => [...current, value])
    setCustomPermission('')
  }

  const allPermissions = useMemo(() => {
    const known = new Set(KNOWN_PERMISSIONS)
    const extras = draft.filter((permission) => !known.has(permission))
    return [...KNOWN_PERMISSIONS, ...extras]
  }, [draft])

  const grouped = useMemo(
    () =>
      GROUP_LABELS.map((group) => ({
        label: group.label,
        permissions: allPermissions.filter((permission) => group.match(permission)),
      })).filter((group) => group.permissions.length > 0),
    [allPermissions],
  )

  const assigned = grouped.flatMap((group) => group.permissions)
  const ungrouped = allPermissions.filter((permission) => !assigned.includes(permission))

  const dirty = selected
    ? draft.length !== selected.permissions.length ||
      draft.some((permission) => !selected.permissions.includes(permission))
    : false

  const effectiveWildcard = draft.includes('*')
  const activeRole = auth.roleNames.includes(selected?.name ?? '')

  const togglePermission = (permission: string, checked: boolean) => {
    if (permission === '*') {
      setDraft(checked ? ['*'] : [])
      return
    }
    if (effectiveWildcard) return
    toggle(permission, checked)
  }

  return (
    <div className="page-stack">
      <PageHeader
        title="Roles & permissions"
        subtitle="Inspect and tune what each role can do. Owner, Admin and System are always authorised via wildcard permissions."
        actions={
          <Button variant="outline" icon={<RefreshCw size={15} />} onClick={() => query.refetch()}>
            Refresh
          </Button>
        }
      />

      {!canManage ? (
        <Notice tone="info" title="Read-only view">
          Changing role permissions requires <InlineCode>platform.roles.manage</InlineCode>, which is granted to Owners
          and Admins. You can still inspect each role's permissions below.
        </Notice>
      ) : null}

      {query.isLoading ? <Spinner label="Loading roles…" /> : null}
      {query.isError ? <ErrorBanner error={query.error} onRetry={() => query.refetch()} /> : null}

      {query.isSuccess && roles.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck size={22} />}
          title="No roles found"
          description="Default roles are created when the organisation is registered."
        />
      ) : null}

      {roles.length > 0 ? (
        <div className="roles-layout">
          <Card title="Roles" subtitle={`${roles.length} role(s) in this tenant`} padded={false}>
            <ul className="role-list">
              {roles.map((role) => (
                <li key={role.name}>
                  <button
                    type="button"
                    className={`role-list-item ${selectedName === role.name ? 'role-list-item-active' : ''}`}
                    onClick={() => {
                      setSelectedName(role.name)
                      setCustomPermission('')
                    }}
                  >
                    <span>
                      <strong>{role.name}</strong>
                      {auth.roleNames.includes(role.name) ? (
                        <span className="role-you-tag">
                          <Badge tone="info">You</Badge>
                        </span>
                      ) : null}
                    </span>
                    <span className="muted small">{role.permissions.length} permission(s)</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>

          <div className="stack">
            {selected ? (
              <Card
                title={selected.name}
                subtitle={
                  <>Permission set for the {selected.name} role. This role is assigned to {selected.permissions.length === 0 ? 'no permissions' : `${selected.permissions.length} explicit permission(s)`}.</>
                }
                actions={
                  canManage && !isPrivilegedRole ? (
                    <Button
                      icon={<Save size={14} />}
                      size="sm"
                      disabled={!dirty}
                      onClick={() => setPendingSave(true)}
                    >
                      Save changes
                    </Button>
                  ) : undefined
                }
              >
                <div className="form-stack">
                  {isPrivilegedRole ? (
                    <Notice tone="warning" title="Built-in privileged role">
                      {selected.name} is always authorised through the <InlineCode>*</InlineCode> wildcard permission and
                      bypasses individual permission checks. Its stored permission list is not used for authorization.
                    </Notice>
                  ) : null}
                  {activeRole && !isPrivilegedRole ? (
                    <Notice tone="info" title="This is one of your roles">
                      Saving changes here updates your own permissions. The interface refreshes your session identity
                      immediately after saving.
                    </Notice>
                  ) : null}
                  {dirty ? (
                    <Notice tone="warning" title="Unsaved changes">
                      Saving replaces the role's entire permission set. Removed permissions take effect immediately for
                      every user with this role.
                    </Notice>
                  ) : null}
                  {effectiveWildcard ? (
                    <Notice tone="info" title="Wildcard selected">
                      The <InlineCode>*</InlineCode> permission grants every action. Individual permissions cannot be
                      selected while the wildcard is active.
                    </Notice>
                  ) : null}

                  {canManage && !isPrivilegedRole ? (
                    <form className="inline-add-form" onSubmit={addCustom} noValidate>
                      <Field label="Add custom permission" htmlFor="custom-permission" hint="Exact key or prefix wildcard such as invoices.*">
                        <TextInput
                          id="custom-permission"
                          value={customPermission}
                          onChange={(event) => setCustomPermission(event.target.value)}
                          placeholder="reports.export"
                        />
                      </Field>
                      <Button type="submit" variant="outline" icon={<Plus size={14} />}>
                        Add permission
                      </Button>
                    </form>
                  ) : null}

                  <div className="permission-groups">
                    {grouped.map((group) => (
                      <div key={group.label} className="permission-group">
                        <h3 className="section-title">{group.label}</h3>
                        <div className="permission-grid">
                          {group.permissions.map((permission) => {
                            const checked = draft.includes(permission)
                            const locked = !canManage || isPrivilegedRole || (effectiveWildcard && permission !== '*')
                            return (
                              <div key={permission} className="permission-item">
                                <CheckboxField
                                  label={permission}
                                  checked={checked}
                                  disabled={locked}
                                  onChange={(value) => togglePermission(permission, value)}
                                />
                                {canManage && !isPrivilegedRole && !KNOWN_PERMISSIONS.includes(permission) && !effectiveWildcard ? (
                                  <button
                                    type="button"
                                    className="icon-btn icon-btn-danger"
                                    aria-label={`Remove custom permission ${permission}`}
                                    title="Remove custom permission"
                                    onClick={() => toggle(permission, false)}
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                ) : null}
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    ))}
                    {ungrouped.length > 0 ? (
                      <div className="permission-group">
                        <h3 className="section-title">Other</h3>
                        <div className="permission-grid">
                          {ungrouped.map((permission) => (
                            <CheckboxField
                              key={permission}
                              label={permission}
                              checked={draft.includes(permission)}
                              disabled={!canManage || isPrivilegedRole || effectiveWildcard}
                              onChange={(value) => togglePermission(permission, value)}
                            />
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>

                  <p className="muted small">
                    Permission matching supports exact keys, <InlineCode>*</InlineCode>, and prefix wildcards such as{' '}
                    <InlineCode>invoices.*</InlineCode> which matches any permission starting with{' '}
                    <InlineCode>invoices.</InlineCode>.
                  </p>
                </div>
              </Card>
            ) : null}
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={pendingSave}
        title={`Save permissions for ${selected?.name ?? 'role'}?`}
        message={
          <span>
            The permission set for <strong>{selected?.name}</strong> will be replaced with {draft.length} permission(s).
            Users with this role are affected immediately.
          </span>
        }
        confirmLabel="Save permissions"
        tone="primary"
        busy={mutation.isPending}
        onCancel={() => setPendingSave(false)}
        onConfirm={() => mutation.mutate()}
      />
    </div>
  )
}
