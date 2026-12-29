import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { LogIn } from 'lucide-react'
import { authApi } from '../../api/aurora'
import { useAuth } from '../../auth/AuthContext'
import { useToast } from '../../context/ToastContext'
import { Button, ErrorBanner, Field, TextInput } from '../../components/ui'
import { AuthLayout } from './AuthLayout'

interface LocationState {
  from?: { pathname?: string }
}

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const auth = useAuth()
  const toast = useToast()
  const [usernameOrEmail, setUsernameOrEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<{ usernameOrEmail?: string; password?: string }>({})
  const [submitError, setSubmitError] = useState<unknown>(null)
  const [submitting, setSubmitting] = useState(false)

  const validate = () => {
    const next: typeof errors = {}
    if (!usernameOrEmail.trim()) next.usernameOrEmail = 'Enter your username or email.'
    if (!password) next.password = 'Enter your password.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!validate()) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      const response = await authApi.login({
        usernameOrEmail: usernameOrEmail.trim(),
        password,
      })
      auth.login(response)
      toast.success(`Welcome back, ${response.user.firstName}`)
      const state = location.state as LocationState | null
      const target =
        response.user.role === 'PortalUser'
          ? '/portal'
          : state?.from?.pathname && state.from.pathname !== '/login'
            ? state.from.pathname
            : '/dashboard'
      navigate(target, { replace: true })
    } catch (error) {
      setSubmitError(error)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Sign in to Aurora"
      subtitle="Use your work account to access your organisation’s workspace."
      footer={
        <p>
          New to Aurora? <Link to="/register">Create an organisation</Link>
        </p>
      }
    >
      <form className="form-stack" onSubmit={onSubmit} noValidate>
        {submitError ? <ErrorBanner error={submitError} /> : null}
        <Field label="Username or email" htmlFor="login-username" error={errors.usernameOrEmail} required>
          <TextInput
            id="login-username"
            name="usernameOrEmail"
            autoComplete="username"
            placeholder="you@company.com"
            value={usernameOrEmail}
            onChange={(event) => setUsernameOrEmail(event.target.value)}
            aria-invalid={Boolean(errors.usernameOrEmail)}
          />
        </Field>
        <Field label="Password" htmlFor="login-password" error={errors.password} required>
          <TextInput
            id="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={Boolean(errors.password)}
          />
        </Field>
        <div className="form-inline-actions">
          <Link to="/reset-password" className="text-link">
            Forgot password?
          </Link>
          <Link to="/verify-email" className="text-link">
            Verify email
          </Link>
        </div>
        <Button type="submit" loading={submitting} icon={<LogIn size={16} />} className="btn-block">
          Sign in
        </Button>
      </form>
      <div className="auth-tip">
        <strong>Tip:</strong> Email verification and password reset use the MVP verification code{' '}
        <code className="inline-code">123456</code>.
      </div>
    </AuthLayout>
  )
}
