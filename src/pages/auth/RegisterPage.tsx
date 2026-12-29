import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Building2 } from 'lucide-react'
import { authApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { useToast } from '../../context/ToastContext'
import { Button, CheckboxField, ErrorBanner, Field, SelectInput, TextInput } from '../../components/ui'
import { ROLE_NAMES } from '../../lib/permissions'
import { AuthLayout } from './AuthLayout'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

interface FormState {
  username: string
  email: string
  password: string
  firstName: string
  lastName: string
  organisationName: string
  businessArea: string
  organisationEmail: string
  role: string
  isOrganisationEmailVerified: boolean
  isEmailVerified: boolean
}

const INITIAL: FormState = {
  username: '',
  email: '',
  password: '',
  firstName: '',
  lastName: '',
  organisationName: '',
  businessArea: '',
  organisationEmail: '',
  role: 'Admin',
  isOrganisationEmailVerified: false,
  isEmailVerified: false,
}

type Errors = Partial<Record<keyof FormState, string>>

export function RegisterPage() {
  const navigate = useNavigate()
  const auth = useAuth()
  const toast = useToast()
  const [form, setForm] = useState<FormState>(INITIAL)
  const [errors, setErrors] = useState<Errors>({})
  const [submitError, setSubmitError] = useState<unknown>(null)
  const [submitting, setSubmitting] = useState(false)

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }))
  }

  const validate = () => {
    const next: Errors = {}
    if (!form.username.trim()) next.username = 'Username is required.'
    else if (form.username.trim().length > 100) next.username = 'Username must be at most 100 characters.'
    if (!form.email.trim()) next.email = 'Email is required.'
    else if (!EMAIL_RE.test(form.email.trim())) next.email = 'Enter a valid email address.'
    if (form.password.length < 8) next.password = 'Password must be at least 8 characters.'
    if (!form.firstName.trim()) next.firstName = 'First name is required.'
    if (!form.lastName.trim()) next.lastName = 'Last name is required.'
    if (!form.organisationName.trim()) next.organisationName = 'Organisation name is required.'
    if (!form.businessArea.trim()) next.businessArea = 'Business area is required.'
    if (!form.organisationEmail.trim()) next.organisationEmail = 'Organisation email is required.'
    else if (!EMAIL_RE.test(form.organisationEmail.trim())) next.organisationEmail = 'Enter a valid organisation email.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!validate()) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      const response = await authApi.register({
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password,
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        organisationName: form.organisationName.trim(),
        businessArea: form.businessArea.trim(),
        organisationEmail: form.organisationEmail.trim(),
        isOrganisationEmailVerified: form.isOrganisationEmailVerified,
        isEmailVerified: form.isEmailVerified,
        role: form.role,
      })
      auth.login(response)
      toast.success('Organisation created', `Welcome to Aurora, ${response.user.firstName}.`)
      navigate('/dashboard', { replace: true })
    } catch (error) {
      setSubmitError(error)
      toast.error('Registration failed', errorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Create your organisation"
      subtitle="Set up a tenant, its first admin and default roles in one step."
      footer={
        <p>
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      }
    >
      <form className="form-stack" onSubmit={onSubmit} noValidate>
        {submitError ? <ErrorBanner error={submitError} /> : null}
        <div className="form-grid-2">
          <Field label="First name" htmlFor="reg-first" error={errors.firstName} required>
            <TextInput
              id="reg-first"
              value={form.firstName}
              onChange={(event) => update('firstName', event.target.value)}
              autoComplete="given-name"
            />
          </Field>
          <Field label="Last name" htmlFor="reg-last" error={errors.lastName} required>
            <TextInput
              id="reg-last"
              value={form.lastName}
              onChange={(event) => update('lastName', event.target.value)}
              autoComplete="family-name"
            />
          </Field>
        </div>
        <div className="form-grid-2">
          <Field label="Username" htmlFor="reg-username" error={errors.username} required>
            <TextInput
              id="reg-username"
              value={form.username}
              onChange={(event) => update('username', event.target.value)}
              autoComplete="username"
            />
          </Field>
          <Field label="Work email" htmlFor="reg-email" error={errors.email} required>
            <TextInput
              id="reg-email"
              type="email"
              value={form.email}
              onChange={(event) => update('email', event.target.value)}
              autoComplete="email"
            />
          </Field>
        </div>
        <Field label="Password" htmlFor="reg-password" error={errors.password} hint="At least 8 characters." required>
          <TextInput
            id="reg-password"
            type="password"
            value={form.password}
            onChange={(event) => update('password', event.target.value)}
            autoComplete="new-password"
          />
        </Field>
        <div className="form-grid-2">
          <Field label="Organisation name" htmlFor="reg-org" error={errors.organisationName} required>
            <TextInput
              id="reg-org"
              value={form.organisationName}
              onChange={(event) => update('organisationName', event.target.value)}
              autoComplete="organization"
            />
          </Field>
          <Field label="Business area" htmlFor="reg-area" error={errors.businessArea} required>
            <TextInput
              id="reg-area"
              placeholder="e.g. Consulting"
              value={form.businessArea}
              onChange={(event) => update('businessArea', event.target.value)}
            />
          </Field>
        </div>
        <div className="form-grid-2">
          <Field label="Organisation email" htmlFor="reg-org-email" error={errors.organisationEmail} required>
            <TextInput
              id="reg-org-email"
              type="email"
              value={form.organisationEmail}
              onChange={(event) => update('organisationEmail', event.target.value)}
            />
          </Field>
          <Field label="Your role" htmlFor="reg-role" required>
            <SelectInput id="reg-role" value={form.role} onChange={(event) => update('role', event.target.value)}>
              {ROLE_NAMES.filter((role) => role !== 'PortalUser').map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </SelectInput>
          </Field>
        </div>
        <div className="checkbox-stack">
          <CheckboxField
            label="Mark my email as verified"
            checked={form.isEmailVerified}
            onChange={(value) => update('isEmailVerified', value)}
          />
          <CheckboxField
            label="Mark organisation email as verified"
            checked={form.isOrganisationEmailVerified}
            onChange={(value) => update('isOrganisationEmailVerified', value)}
          />
        </div>
        <Button type="submit" loading={submitting} icon={<Building2 size={16} />} className="btn-block">
          Create organisation
        </Button>
      </form>
    </AuthLayout>
  )
}
