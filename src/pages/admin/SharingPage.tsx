import { useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { CircleHelp, Plus, RefreshCw, Share2 } from 'lucide-react'
import { engineApi, platformApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import type { AccessExplanation } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { useToast } from '../../context/ToastContext'
import {
  Badge,
  Button,
  Card,
  CheckboxField,
  EmptyState,
  ErrorBanner,
  Field,
  InlineCode,
  KeyValue,
  Notice,
  PageHeader,
  SelectInput,
  Spinner,
  TabBar,
  TextInput,
  TextareaInput,
} from '../../components/ui'
import { parseJson } from '../../lib/format'
import { ROLE_NAMES } from '../../lib/permissions'

type Tab = 'defaults' | 'grants' | 'rules' | 'fields' | 'explain'

function ObjectPicker({
  id,
  value,
  objects,
  onChange,
  required,
}: {
  id: string
  value: string
  objects: Array<{ developerName: string; label: string }>
  onChange: (value: string) => void
  required?: boolean
}) {
  if (objects.length === 0) {
    return (
      <TextInput
        id={id}
        value={value}
        required={required}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Object developer name (e.g. customer)"
      />
    )
  }
  return (
    <SelectInput id={id} value={value} required={required} onChange={(event) => onChange(event.target.value)}>
      <option value="">Select an object…</option>
      {objects.map((object) => (
        <option key={object.developerName} value={object.developerName}>
          {object.label} ({object.developerName})
        </option>
      ))}
    </SelectInput>
  )
}

export function SharingPage() {
  const auth = useAuth()
  const toast = useToast()
  const canManage = auth.can('platform.sharing.manage')

  const [tab, setTab] = useState<Tab>('defaults')

  const objectsQuery = useQuery({
    queryKey: ['engine', 'objects'],
    queryFn: () => engineApi.objects(),
    retry: false,
  })
  const objects = useMemo(() => objectsQuery.data ?? [], [objectsQuery.data])

  const [defaultObject, setDefaultObject] = useState('')
  const [defaultAccess, setDefaultAccess] = useState<'private' | 'read' | 'write'>('private')

  const [grantObject, setGrantObject] = useState('')
  const [grantRecordId, setGrantRecordId] = useState('')
  const [grantGranteeType, setGrantGranteeType] = useState('user')
  const [grantGrantee, setGrantGrantee] = useState('')
  const [grantAccess, setGrantAccess] = useState<'read' | 'write'>('read')

  const [ruleObject, setRuleObject] = useState('')
  const [ruleGranteeType, setRuleGranteeType] = useState('role')
  const [ruleGrantee, setRuleGrantee] = useState('Sales')
  const [ruleAccess, setRuleAccess] = useState<'read' | 'write'>('read')
  const [ruleConditions, setRuleConditions] = useState('{\n  "region": "south"\n}')

  const [fieldObject, setFieldObject] = useState('')
  const [fieldRole, setFieldRole] = useState('Employee')
  const [fieldName, setFieldName] = useState('')
  const [fieldCanRead, setFieldCanRead] = useState(true)
  const [fieldCanEdit, setFieldCanEdit] = useState(false)

  const [explainObject, setExplainObject] = useState('')
  const [explainRecordId, setExplainRecordId] = useState('')
  const [explanation, setExplanation] = useState<AccessExplanation | null>(null)
  const [explainError, setExplainError] = useState<unknown>(null)

  const defaultsMutation = useMutation({
    mutationFn: () => platformApi.setSharingDefaults({ objectName: defaultObject, defaultAccess }),
    onSuccess: (result) => {
      toast.success('Sharing default saved', `${result.objectName}: ${result.defaultAccess}`)
      setDefaultObject('')
    },
    onError: (error) => toast.error('Could not save sharing default', errorMessage(error)),
  })

  const grantMutation = useMutation({
    mutationFn: () =>
      platformApi.createSharingGrant({
        objectName: grantObject,
        recordId: grantRecordId.trim(),
        granteeType: grantGranteeType.trim(),
        grantee: grantGrantee.trim(),
        access: grantAccess,
      }),
    onSuccess: () => {
      toast.success('Record grant saved', `Upserted ${grantAccess} access for ${grantGrantee}.`)
      setGrantRecordId('')
      setGrantGrantee('')
    },
    onError: (error) => toast.error('Could not create grant', errorMessage(error)),
  })

  const ruleMutation = useMutation({
    mutationFn: (conditions: Record<string, unknown>) =>
      platformApi.createSharingRule({
        objectName: ruleObject,
        granteeType: ruleGranteeType.trim(),
        grantee: ruleGrantee.trim(),
        access: ruleAccess,
        conditions,
      }),
    onSuccess: (rule) => {
      toast.success('Sharing rule created', `Rule ${rule.id} grants ${rule.access} to ${rule.grantee}.`)
    },
    onError: (error) => toast.error('Could not create sharing rule', errorMessage(error)),
  })

  const fieldMutation = useMutation({
    mutationFn: () =>
      platformApi.setFieldPermission({
        objectName: fieldObject,
        roleName: fieldRole,
        fieldName: fieldName.trim(),
        canRead: fieldCanRead,
        canEdit: fieldCanEdit,
      }),
    onSuccess: (result) => {
      toast.success(
        'Field permission saved',
        `${result.objectName}.${result.fieldName} for ${result.roleName}: read=${result.canRead}, edit=${result.canEdit}.`,
      )
    },
    onError: (error) => toast.error('Could not save field permission', errorMessage(error)),
  })

  const explainMutation = useMutation({
    mutationFn: () => platformApi.explainAccess(explainObject, explainRecordId.trim()),
    onSuccess: (result) => {
      setExplanation(result)
      setExplainError(null)
    },
    onError: (error) => {
      setExplanation(null)
      setExplainError(error)
    },
  })

  const submitDefaults = (event: FormEvent) => {
    event.preventDefault()
    if (!defaultObject) {
      toast.error('Object required', 'Choose or enter an object name.')
      return
    }
    defaultsMutation.mutate()
  }

  const submitGrant = (event: FormEvent) => {
    event.preventDefault()
    if (!grantObject || !grantRecordId.trim() || !grantGrantee.trim()) {
      toast.error('Missing fields', 'Object, record id and grantee are required.')
      return
    }
    grantMutation.mutate()
  }

  const submitRule = (event: FormEvent) => {
    event.preventDefault()
    if (!ruleObject || !ruleGrantee.trim()) {
      toast.error('Missing fields', 'Object and grantee are required.')
      return
    }
    const parsed = parseJson<unknown>(ruleConditions)
    if (!parsed.ok) {
      toast.error('Condition JSON', parsed.error)
      return
    }
    if (!parsed.value || typeof parsed.value !== 'object' || Array.isArray(parsed.value)) {
      toast.error('Condition JSON', 'Conditions must be a JSON object of field/value pairs.')
      return
    }
    ruleMutation.mutate(parsed.value as Record<string, unknown>)
  }

  const submitField = (event: FormEvent) => {
    event.preventDefault()
    if (!fieldObject || !fieldName.trim()) {
      toast.error('Missing fields', 'Object and field name are required.')
      return
    }
    fieldMutation.mutate()
  }

  const submitExplain = (event: FormEvent) => {
    event.preventDefault()
    setExplainError(null)
    if (!explainObject || !explainRecordId.trim()) {
      setExplainError(new Error('Object and record id are required.'))
      return
    }
    explainMutation.mutate()
  }

  const roleOptions = useMemo(() => {
    const set = new Set<string>(ROLE_NAMES)
    for (const role of auth.roles) set.add(role.name)
    return [...set]
  }, [auth.roles])

  if (!canManage && tab !== 'explain') {
    return (
      <div className="page-stack">
        <PageHeader
          title="Sharing & access"
          subtitle="Sharing defaults, record grants, condition rules, field permissions and access debugging."
        />
        <EmptyState
          icon={<Share2 size={24} />}
          title="Sharing administration requires platform.sharing.manage"
          description="Ask an Owner or Admin if you need to change sharing defaults, grants, rules or field permissions."
          action={
            <Button variant="outline" onClick={() => setTab('explain')}>
              Explain my access
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <div className="page-stack">
      <PageHeader
        title="Sharing & access"
        subtitle="Control who can see or edit records by default, through exceptions, by condition, and at the field level."
        actions={
          <Button
            variant="outline"
            icon={<RefreshCw size={15} />}
            onClick={() => objectsQuery.refetch()}
          >
            Refresh objects
          </Button>
        }
      />

      {objectsQuery.isLoading ? <Spinner label="Loading objects…" /> : null}
      {objectsQuery.isError ? (
        <Notice tone="warning" title="Objects could not be loaded">
          {errorMessage(objectsQuery.error)} — enter object developer names manually in the forms below.
        </Notice>
      ) : null}

      <Card>
        <div className="toolbar-row">
          <TabBar
            tabs={[
              ...(tab === 'explain' || canManage
                ? ([
                    { id: 'defaults', label: 'Defaults' },
                    { id: 'grants', label: 'Record grants' },
                    { id: 'rules', label: 'Sharing rules' },
                    { id: 'fields', label: 'Field permissions' },
                  ] as Array<{ id: Tab; label: string }>)
                : []),
              { id: 'explain', label: 'Explain access' },
            ]}
            value={tab}
            onChange={setTab}
          />
          <span className="muted small">Evaluated by the engine on every read and write path</span>
        </div>
      </Card>

      {tab === 'defaults' ? (
        <Card
          title="Default record access"
          subtitle="Controls whether new and owned records for an object are visible or writable to other users by default."
        >
          <form className="form-stack" onSubmit={submitDefaults} noValidate>
            <div className="form-grid-2">
              <Field label="Object" htmlFor="share-default-object" required>
                <ObjectPicker
                  id="share-default-object"
                  value={defaultObject}
                  objects={objects}
                  onChange={setDefaultObject}
                  required
                />
              </Field>
              <Field label="Default access" htmlFor="share-default-access" required hint="Private restricts to the owner and explicit grants.">
                <SelectInput
                  id="share-default-access"
                  value={defaultAccess}
                  onChange={(event) => setDefaultAccess(event.target.value as 'private' | 'read' | 'write')}
                >
                  <option value="private">private — owner and grants only</option>
                  <option value="read">read — organisation-wide read</option>
                  <option value="write">write — organisation-wide read/write</option>
                </SelectInput>
              </Field>
            </div>
            <div className="row-gap">
              <Button type="submit" loading={defaultsMutation.isPending}>
                Save default access
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {tab === 'grants' ? (
        <Card
          title="Record grant"
          subtitle="Grants read or write access to a single record for a user or role. Re-submitting the same key upserts the grant."
        >
          <form className="form-stack" onSubmit={submitGrant} noValidate>
            <div className="form-grid-2">
              <Field label="Object" htmlFor="share-grant-object" required>
                <ObjectPicker
                  id="share-grant-object"
                  value={grantObject}
                  objects={objects}
                  onChange={setGrantObject}
                  required
                />
              </Field>
              <Field label="Record id" htmlFor="share-grant-record" required hint="UUID of the engine record.">
                <TextInput
                  id="share-grant-record"
                  value={grantRecordId}
                  onChange={(event) => setGrantRecordId(event.target.value)}
                  placeholder="Record UUID"
                />
              </Field>
              <Field label="Grantee type" htmlFor="share-grant-type" required>
                <SelectInput
                  id="share-grant-type"
                  value={grantGranteeType}
                  onChange={(event) => setGrantGranteeType(event.target.value)}
                >
                  <option value="user">user</option>
                  <option value="role">role</option>
                </SelectInput>
              </Field>
              <Field
                label="Grantee"
                htmlFor="share-grant-grantee"
                required
                hint={grantGranteeType === 'user' ? 'User id from Team.' : 'Role name, e.g. Finance.'}
              >
                <TextInput
                  id="share-grant-grantee"
                  value={grantGrantee}
                  onChange={(event) => setGrantGrantee(event.target.value)}
                  placeholder={grantGranteeType === 'user' ? 'User UUID' : 'Finance'}
                />
              </Field>
              <Field label="Access" htmlFor="share-grant-access" required>
                <SelectInput
                  id="share-grant-access"
                  value={grantAccess}
                  onChange={(event) => setGrantAccess(event.target.value as 'read' | 'write')}
                >
                  <option value="read">read</option>
                  <option value="write">write</option>
                </SelectInput>
              </Field>
            </div>
            <div className="row-gap">
              <Button type="submit" icon={<Plus size={14} />} loading={grantMutation.isPending}>
                Save record grant
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {tab === 'rules' ? (
        <Card
          title="Condition-based sharing rule"
          subtitle="Grants access when a record's fields match every condition in the JSON object."
        >
          <form className="form-stack" onSubmit={submitRule} noValidate>
            <div className="form-grid-2">
              <Field label="Object" htmlFor="share-rule-object" required>
                <ObjectPicker
                  id="share-rule-object"
                  value={ruleObject}
                  objects={objects}
                  onChange={setRuleObject}
                  required
                />
              </Field>
              <Field label="Grantee type" htmlFor="share-rule-type" required>
                <SelectInput
                  id="share-rule-type"
                  value={ruleGranteeType}
                  onChange={(event) => setRuleGranteeType(event.target.value)}
                >
                  <option value="role">role</option>
                  <option value="user">user</option>
                </SelectInput>
              </Field>
              <Field
                label="Grantee"
                htmlFor="share-rule-grantee"
                required
                hint={ruleGranteeType === 'role' ? 'Role name, e.g. Sales or Project Manager.' : 'User id from Team.'}
              >
                {ruleGranteeType === 'role' ? (
                  <SelectInput
                    id="share-rule-grantee"
                    value={ruleGrantee}
                    onChange={(event) => setRuleGrantee(event.target.value)}
                  >
                    {roleOptions.map((roleName) => (
                      <option key={roleName} value={roleName}>
                        {roleName}
                      </option>
                    ))}
                  </SelectInput>
                ) : (
                  <TextInput
                    id="share-rule-grantee"
                    value={ruleGrantee}
                    onChange={(event) => setRuleGrantee(event.target.value)}
                    placeholder="User UUID"
                  />
                )}
              </Field>
              <Field label="Access" htmlFor="share-rule-access" required>
                <SelectInput
                  id="share-rule-access"
                  value={ruleAccess}
                  onChange={(event) => setRuleAccess(event.target.value as 'read' | 'write')}
                >
                  <option value="read">read</option>
                  <option value="write">write</option>
                </SelectInput>
              </Field>
            </div>
            <Field
              label="Conditions JSON"
              htmlFor="share-rule-conditions"
              required
              hint='Field/value pairs, e.g. {"region":"south","status":"active"}'
            >
              <TextareaInput
                id="share-rule-conditions"
                rows={4}
                className="mono-input"
                value={ruleConditions}
                onChange={(event) => setRuleConditions(event.target.value)}
              />
            </Field>
            <div className="row-gap">
              <Button type="submit" icon={<Plus size={14} />} loading={ruleMutation.isPending}>
                Create sharing rule
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {tab === 'fields' ? (
        <Card
          title="Field permission"
          subtitle="Hides sensitive fields or makes them read-only for a role. The engine strips unreadable fields and rejects edits to non-editable fields."
        >
          <form className="form-stack" onSubmit={submitField} noValidate>
            <div className="form-grid-2">
              <Field label="Object" htmlFor="share-field-object" required>
                <ObjectPicker
                  id="share-field-object"
                  value={fieldObject}
                  objects={objects}
                  onChange={setFieldObject}
                  required
                />
              </Field>
              <Field label="Role" htmlFor="share-field-role" required>
                <SelectInput
                  id="share-field-role"
                  value={fieldRole}
                  onChange={(event) => setFieldRole(event.target.value)}
                >
                  {roleOptions.map((roleName) => (
                    <option key={roleName} value={roleName}>
                      {roleName}
                    </option>
                  ))}
                </SelectInput>
              </Field>
              <Field label="Field name" htmlFor="share-field-name" required hint="Field developer name from the object definition.">
                <TextInput
                  id="share-field-name"
                  value={fieldName}
                  onChange={(event) => setFieldName(event.target.value)}
                  placeholder="email"
                />
              </Field>
            </div>
            <div className="row-gap">
              <CheckboxField
                label="Can read"
                checked={fieldCanRead}
                onChange={(checked) => {
                  setFieldCanRead(checked)
                  if (!checked) setFieldCanEdit(false)
                }}
              />
              <CheckboxField
                label="Can edit"
                hint={fieldCanRead ? undefined : 'Editing requires read access.'}
                checked={fieldCanEdit}
                disabled={!fieldCanRead}
                onChange={setFieldCanEdit}
              />
            </div>
            <div className="row-gap">
              <Button type="submit" loading={fieldMutation.isPending}>
                Save field permission
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {tab === 'explain' ? (
        <div className="two-col">
          <Card
            title="Explain my access"
            subtitle="Returns the decision, human-readable reason and matched rules for the current user on one record."
          >
            <form className="form-stack" onSubmit={submitExplain} noValidate>
              {explainError ? <ErrorBanner error={explainError} /> : null}
              <Field label="Object" htmlFor="share-explain-object" required>
                <ObjectPicker
                  id="share-explain-object"
                  value={explainObject}
                  objects={objects}
                  onChange={setExplainObject}
                  required
                />
              </Field>
              <Field label="Record id" htmlFor="share-explain-record" required>
                <TextInput
                  id="share-explain-record"
                  value={explainRecordId}
                  onChange={(event) => setExplainRecordId(event.target.value)}
                  placeholder="Record UUID"
                />
              </Field>
              <div className="row-gap">
                <Button type="submit" icon={<CircleHelp size={15} />} loading={explainMutation.isPending}>
                  Explain access
                </Button>
              </div>
            </form>
          </Card>
          <Card title="Decision" subtitle="Access decisions are additive: owner, grants, rules and defaults are evaluated in order.">
            {explanation ? (
              <div className="form-stack">
                <div className="row-gap">
                  <Badge tone={explanation.allowed ? 'success' : 'danger'}>
                    {explanation.allowed ? 'Allowed' : 'Denied'}
                  </Badge>
                </div>
                <dl className="detail-list">
                  <KeyValue label="Reason">{explanation.reason}</KeyValue>
                  <KeyValue label="Matched rules">
                    {explanation.matchedRules.length > 0 ? (
                      <div className="chip-row">
                        {explanation.matchedRules.map((rule) => (
                          <InlineCode key={rule}>{rule}</InlineCode>
                        ))}
                      </div>
                    ) : (
                      '—'
                    )}
                  </KeyValue>
                </dl>
              </div>
            ) : (
              <p className="muted">
                Run an explanation to see whether you can read the record and which sharing rules matched. Records you
                cannot see return 404 unless you are an Owner or Admin.
              </p>
            )}
          </Card>
        </div>
      ) : null}
    </div>
  )
}
