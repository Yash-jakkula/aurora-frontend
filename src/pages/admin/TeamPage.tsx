import { useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { RefreshCw, Search, UserPlus, Users } from 'lucide-react'
import { authApi, platformApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import type { UserResponse } from '../../api/types'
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
import { isPrivileged, ROLE_NAMES } from '../../lib/permissions'

export function TeamPage() {
  const auth = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const canOnboard = isPrivileged(auth.roleNames)

  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [role, setRole] = useState('Employee')
  const [verified, setVerified] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [onboarded, setOnboarded] = useState<UserResponse | null>(null)

  const query = useQuery({
    queryKey: ['platform', 'members'],
    queryFn: () => platformApi.members(),
    retry: false,
  })

  const mutation = useMutation({
    mutationFn: () =>
      authApi.onboardUser({
        username: username.trim(),
        email: email.trim(),
        password,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        isEmailVerified: verified,
        role,
      }),
    onSuccess: (user) => {
      toast.success('Team member onboarded', `${user.firstName} ${user.lastName} (${user.email}) as ${user.role}.`)
      setOnboarded(user)
      setOpen(false)
      setUsername('')
      setEmail('')
      setPassword('')
      setFirstName('')
      setLastName('')
      setRole('Employee')
      setVerified(true)
      setError(null)
      queryClient.invalidateQueries({ queryKey: ['platform', 'members'] })
    },
    onError: (err) => setError(errorMessage(err)),
  })

  const members = useMemo(() => query.data ?? [], [query.data])
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return members
    return members.filter(
      (member) =>
        member.username.toLowerCase().includes(term) ||
        member.email.toLowerCase().includes(term) ||
        member.roles.some((roleName) => roleName.toLowerCase().includes(term)),
    )
  }, [members, search])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!username.trim()) {
      setError('Username is required.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.')
      return
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    if (!firstName.trim() || !lastName.trim()) {
      setError('First name and last name are required.')
      return
    }
    setError(null)
    mutation.mutate()
  }

  return (
    <div className="page-stack">
      <PageHeader
        title="Team"
        subtitle="People in your organisation and the roles that determine what they can see and do."
        actions={
          <>
            <Button variant="outline" icon={<RefreshCw size={15} />} onClick={() => query.refetch()}>
              Refresh
            </Button>
            {canOnboard ? (
              <Button
                icon={<UserPlus size={15} />}
                onClick={() => {
                  setError(null)
                  setOpen(true)
                }}
              >
                Onboard user
              </Button>
            ) : null}
          </>
        }
      />

      {onboarded ? (
        <Notice tone="success" title="User onboarded">
          <strong>
            {onboarded.firstName} {onboarded.lastName}
          </strong>{' '}
          ({onboarded.email}) was created with role <strong>{onboarded.role}</strong>. They can now sign in with the
          password you set.
        </Notice>
      ) : null}

      {!canOnboard ? (
        <Notice tone="info" title="Onboarding is restricted">
          Only organisation Admins and Owners can add team members. You can still view the member directory below.
        </Notice>
      ) : null}

      <Card>
        <div className="toolbar-row">
          <div className="search-field-inline">
            <Search size={15} aria-hidden="true" />
            <TextInput
              aria-label="Filter team members"
              placeholder="Filter by name, email or role…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <span className="muted small">
            {filtered.length} of {members.length} member(s)
          </span>
        </div>
      </Card>

      {query.isLoading ? <Spinner label="Loading team members…" /> : null}
      {query.isError ? <ErrorBanner error={query.error} onRetry={() => query.refetch()} /> : null}

      <Card padded={false}>
        {query.isSuccess && members.length === 0 ? (
          <EmptyState
            icon={<Users size={22} />}
            title="No team members"
            description="Invite or onboard people to collaborate in this organisation."
          />
        ) : null}
        {query.isSuccess && members.length > 0 && filtered.length === 0 ? (
          <EmptyState
            icon={<Search size={22} />}
            title="No matching members"
            description={`No member matches “${search}”.`}
            action={
              <Button variant="outline" onClick={() => setSearch('')}>
                Clear filter
              </Button>
            }
          />
        ) : null}
        {filtered.length > 0 ? (
          <TableWrap>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Username</th>
                  <th>Email</th>
                  <th>Roles</th>
                  <th>User id</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((member) => (
                  <tr key={member.userId}>
                    <td>
                      <strong>{member.username}</strong>
                    </td>
                    <td>{member.email}</td>
                    <td>
                      <div className="chip-row">
                        {member.roles.map((roleName) => (
                          <Badge key={roleName} tone="primary">
                            {roleName}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="small">
                      <InlineCode>{member.userId}</InlineCode>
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
        title="Onboard team member"
        description="Creates a user in your organisation. The new user signs in through the login screen."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" form="onboard-form" loading={mutation.isPending}>
              Onboard user
            </Button>
          </>
        }
      >
        <form id="onboard-form" className="form-stack" onSubmit={submit} noValidate>
          {error ? <p className="field-error">{error}</p> : null}
          <div className="form-grid-2">
            <Field label="First name" htmlFor="onboard-first" required>
              <TextInput
                id="onboard-first"
                value={firstName}
                onChange={(event) => setFirstName(event.target.value)}
              />
            </Field>
            <Field label="Last name" htmlFor="onboard-last" required>
              <TextInput id="onboard-last" value={lastName} onChange={(event) => setLastName(event.target.value)} />
            </Field>
            <Field label="Username" htmlFor="onboard-username" required hint="Globally unique.">
              <TextInput
                id="onboard-username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="off"
              />
            </Field>
            <Field label="Email" htmlFor="onboard-email" required>
              <TextInput
                id="onboard-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="off"
              />
            </Field>
            <Field label="Temporary password" htmlFor="onboard-password" required hint="At least 8 characters.">
              <TextInput
                id="onboard-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
              />
            </Field>
            <Field label="Role" htmlFor="onboard-role" required hint="Determines permissions and workspace access.">
              <SelectInput id="onboard-role" value={role} onChange={(event) => setRole(event.target.value)}>
                {ROLE_NAMES.map((roleName) => (
                  <option key={roleName} value={roleName}>
                    {roleName}
                  </option>
                ))}
              </SelectInput>
            </Field>
          </div>
          <label className="checkbox-field">
            <input type="checkbox" checked={verified} onChange={(event) => setVerified(event.target.checked)} />
            <span className="checkbox-label">Mark email as verified</span>
          </label>
          {role === 'PortalUser' ? (
            <Notice tone="info" title="Portal user">
              Portal users cannot access staff screens. Invite them from the Customer portal screen and have them
              accept the invitation to activate their customer contact mapping.
            </Notice>
          ) : null}
        </form>
      </Modal>
    </div>
  )
}
