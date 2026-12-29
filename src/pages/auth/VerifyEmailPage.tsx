import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { MailCheck } from 'lucide-react'
import { authApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import { Button, ErrorBanner, Field, Notice, TextInput } from '../../components/ui'
import { AuthLayout } from './AuthLayout'

export function VerifyEmailPage() {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [errors, setErrors] = useState<{ email?: string; code?: string }>({})
  const [submitError, setSubmitError] = useState<unknown>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const next: typeof errors = {}
    if (!email.trim()) next.email = 'Email is required.'
    if (!code.trim()) next.code = 'Verification code is required.'
    setErrors(next)
    if (Object.keys(next).length > 0) return
    setSubmitting(true)
    setSubmitError(null)
    setSuccess(null)
    try {
      const response = await authApi.verifyEmail({ email: email.trim(), code: code.trim() })
      setSuccess(response.message || 'Email verified successfully.')
    } catch (error) {
      setSubmitError(error)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Verify your email"
      subtitle="Enter your email and the verification code sent to you."
      footer={
        <p>
          <Link to="/login">Back to sign in</Link>
        </p>
      }
    >
      <form className="form-stack" onSubmit={onSubmit} noValidate>
        {submitError ? <ErrorBanner error={submitError} /> : null}
        {success ? (
          <Notice tone="success" title="Email verified">
            {success} <Link to="/login">Sign in</Link>
          </Notice>
        ) : null}
        <Notice tone="info">MVP verification code: <code className="inline-code">123456</code></Notice>
        <Field label="Email" htmlFor="verify-email" error={errors.email} required>
          <TextInput
            id="verify-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        <Field label="Verification code" htmlFor="verify-code" error={errors.code} required>
          <TextInput
            id="verify-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
        </Field>
        <Button type="submit" loading={submitting} icon={<MailCheck size={16} />} className="btn-block">
          Verify email
        </Button>
        {submitError ? (
          <p className="muted small">{errorMessage(submitError)}</p>
        ) : null}
      </form>
    </AuthLayout>
  )
}
