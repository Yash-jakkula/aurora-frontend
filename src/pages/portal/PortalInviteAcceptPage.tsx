import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { ArrowLeft, CheckCircle2 } from 'lucide-react'
import { portalApi } from '../../api/aurora'
import type { PortalInviteResponse } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { useToast } from '../../context/ToastContext'
import {
  Button,
  Card,
  ErrorBanner,
  Field,
  InlineCode,
  KeyValue,
  Notice,
  PageHeader,
  TextInput,
} from '../../components/ui'
import { formatDateTime } from '../../lib/format'

export function PortalInviteAcceptPage() {
  const { inviteId = '' } = useParams<{ inviteId: string }>()
  const auth = useAuth()
  const toast = useToast()
  const [inviteInput, setInviteInput] = useState(inviteId)
  const [accepted, setAccepted] = useState<PortalInviteResponse | null>(null)
  const [error, setError] = useState<unknown>(null)

  const mutation = useMutation({
    mutationFn: (id: string) => portalApi.acceptInvite(id),
    onSuccess: (invite) => {
      setAccepted(invite)
      setError(null)
      toast.success('Invitation accepted', `Portal access activated for ${invite.email}.`)
    },
    onError: (err) => setError(err),
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!inviteInput.trim()) {
      setError(new Error('Enter the invitation id.'))
      return
    }
    setError(null)
    mutation.mutate(inviteInput.trim())
  }

  return (
    <div className="page-stack">
      {!auth.isPortalUser ? (
        <Link to="/portal" className="back-link">
          <ArrowLeft size={15} /> Back to portal invitations
        </Link>
      ) : null}
      <PageHeader
        title="Accept portal invitation"
        subtitle="Activate your customer portal contact mapping for the account you were invited to."
      />

      <div className="two-col">
        <Card title="Invitation" subtitle="Signed in as the invited contact.">
          <form className="form-stack" onSubmit={submit} noValidate>
            {error ? <ErrorBanner error={error} /> : null}
            {accepted ? (
              <Notice tone="success" title="Invitation accepted">
                You now have portal access for <strong>{accepted.email}</strong>.
              </Notice>
            ) : (
              <>
                <Field label="Invitation id" htmlFor="accept-invite-id" required hint="Provided in your invitation link or message.">
                  <TextInput
                    id="accept-invite-id"
                    value={inviteInput}
                    onChange={(event) => setInviteInput(event.target.value)}
                    placeholder="Invite UUID"
                  />
                </Field>
                <Button type="submit" loading={mutation.isPending} icon={<CheckCircle2 size={15} />}>
                  Accept invitation
                </Button>
              </>
            )}
          </form>
        </Card>

        <Card title="What happens next">
          {accepted ? (
            <>
              <dl className="detail-list">
                <KeyValue label="Invitation id">
                  <InlineCode>{accepted.id}</InlineCode>
                </KeyValue>
                <KeyValue label="Email">{accepted.email}</KeyValue>
                <KeyValue label="Customer record">
                  <InlineCode>{accepted.customerRecordId}</InlineCode>
                </KeyValue>
                <KeyValue label="Status">
                  <strong>{accepted.status}</strong>
                </KeyValue>
                <KeyValue label="User id">
                  <InlineCode>{accepted.userId ?? '—'}</InlineCode>
                </KeyValue>
                <KeyValue label="Created">{formatDateTime(accepted.createdAt)}</KeyValue>
              </dl>
              <div className="row-gap pad-top">
                <Link to="/portal" className="btn btn-primary btn-md">
                  Open customer portal
                </Link>
              </div>
            </>
          ) : (
            <ul className="bullet-list">
              <li>Your account must be signed in when accepting the invitation.</li>
              <li>The invitation must still be active (not revoked or already accepted).</li>
              <li>Once accepted, an active contact mapping lets you see only your customer&apos;s invoices.</li>
              <li>If you were onboarded as a PortalUser, you will be taken to the portal home after signing in.</li>
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
