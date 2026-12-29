import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { KeyRound } from 'lucide-react'
import { authApi } from '../../api/aurora'
import { Button, ErrorBanner, Field, Notice, TextInput } from '../../components/ui'
import { AuthLayout } from './AuthLayout'

export function ResetPasswordPage() {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitError, setSubmitError] = useState<unknown>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const next: Record<string, string> = {}
    if (!email.trim()) next.email = 'Email is required.'
    if (!code.trim()) next.code = 'Verification code is required.'
    if (newPassword.length < 8) next.newPassword = 'New password must be at least 8 characters.'
    if (confirmPassword !== newPassword) next.confirmPassword = 'Passwords do not match.'
    setErrors(next)
    if (Object.keys(next).length > 0) return
    setSubmitting(true)
    setSubmitError(null)
    setSuccess(null)
    try {
      const response = await authApi.resetPassword({
        email: email.trim(),
        code: code.trim(),
        newPassword,
      })
      setSuccess(response.message || 'Password reset successfully.')
      setNewPassword('')
      setConfirmPassword('')
    } catch (error) {
      setSubmitError(error)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Verify your identity with the email code and choose a new password."
      footer={
        <p>
          <Link to="/login">Back to sign in</Link>
        </p>
      }
    >
      <form className="form-stack" onSubmit={onSubmit} noValidate>
        {submitError ? <ErrorBanner error={submitError} /> : null}
        {success ? (
          <Notice tone="success" title="Password updated">
            {success} <Link to="/login">Sign in with your new password</Link>
          </Notice>
        ) : null}
        <Notice tone="info">MVP verification code: <code className="inline-code">123456</code></Notice>
        <Field label="Email" htmlFor="reset-email" error={errors.email} required>
          <TextInput
            id="reset-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        <Field label="Verification code" htmlFor="reset-code" error={errors.code} required>
          <TextInput
            id="reset-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
        </Field>
        <Field label="New password" htmlFor="reset-password" error={errors.newPassword} required>
          <TextInput
            id="reset-password"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
          />
        </Field>
        <Field label="Confirm new password" htmlFor="reset-confirm" error={errors.confirmPassword} required>
          <TextInput
            id="reset-confirm"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
          />
        </Field>
        <Button type="submit" loading={submitting} icon={<KeyRound size={16} />} className="btn-block">
          Reset password
        </Button>
      </form>
    </AuthLayout>
  )
}
