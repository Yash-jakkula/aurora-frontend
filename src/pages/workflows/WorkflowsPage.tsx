import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Clock, Play, Plus, RefreshCw, Trash2, Workflow } from 'lucide-react'
import { engineApi, workflowsApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import type { WorkflowDefinition, WorkflowStep } from '../../api/types'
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
  PageHeader,
  SelectInput,
  Spinner,
  TextInput,
  TextareaInput,
} from '../../components/ui'
import { formatDateTime, parseJson } from '../../lib/format'
import { readLocal, scopedKey, writeLocal } from '../../lib/storage'

interface StepDraft {
  key: number
  name: string
  approverRole: string
  actions: string
  conditionJson: string
  amountThreshold: string
}

interface SavedRunRef {
  id: string
  definitionName: string
  createdAt: string
}

let stepKey = 1
function blankStep(): StepDraft {
  return { key: stepKey++, name: '', approverRole: '', actions: '', conditionJson: '', amountThreshold: '' }
}

function StepSummary({ step }: { step: WorkflowStep }) {
  return (
    <div className="workflow-step">
      <div className="workflow-step-dot" aria-hidden="true" />
      <div>
        <strong>{step.name}</strong>
        <div className="badge-row pad-top-xs">
          {step.approverRole ? <Badge tone="primary">Approver: {step.approverRole}</Badge> : <Badge tone="info">Auto-run</Badge>}
          {step.amountThreshold !== null && step.amountThreshold !== undefined ? (
            <Badge tone="warning">Threshold: {step.amountThreshold}</Badge>
          ) : null}
          {step.actions?.length ? <Badge tone="neutral">Actions: {step.actions.join(', ')}</Badge> : null}
        </div>
        {step.conditionJson && step.conditionJson !== '{}' ? (
          <p className="muted small">Condition: <InlineCode>{step.conditionJson}</InlineCode></p>
        ) : null}
      </div>
    </div>
  )
}

export function WorkflowsPage() {
  const auth = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const canManage = auth.can('workflows.manage')
  const [definitionOpen, setDefinitionOpen] = useState(false)
  const [runOpen, setRunOpen] = useState(false)
  const [editingName, setEditingName] = useState<string | null>(null)
  const [lookupId, setLookupId] = useState('')

  // Definition form state
  const [developerName, setDeveloperName] = useState('')
  const [label, setLabel] = useState('')
  const [objectName, setObjectName] = useState('')
  const [triggerAction, setTriggerAction] = useState('submit')
  const [conditionJson, setConditionJson] = useState('{}')
  const [steps, setSteps] = useState<StepDraft[]>([blankStep()])
  const [formError, setFormError] = useState<string | null>(null)

  // Start run state
  const [runDefinition, setRunDefinition] = useState('')
  const [runRecordId, setRunRecordId] = useState('')
  const [runContext, setRunContext] = useState('{}')
  const [runError, setRunError] = useState<string | null>(null)

  const definitionsQuery = useQuery({
    queryKey: ['workflow', 'definitions'],
    queryFn: () => workflowsApi.definitions(),
  })
  const objectsQuery = useQuery({
    queryKey: ['engine', 'objects'],
    queryFn: () => engineApi.objects(),
  })

  const definitions = useMemo(() => definitionsQuery.data ?? [], [definitionsQuery.data])
  const selectedRunDef = definitions.find((def) => def.developerName === runDefinition) ?? definitions[0] ?? null

  const recordsQuery = useQuery({
    queryKey: ['records', selectedRunDef?.objectName],
    queryFn: () => engineApi.records(selectedRunDef?.objectName ?? ''),
    enabled: runOpen && Boolean(selectedRunDef?.objectName) && auth.can('records.read'),
    retry: false,
  })

  const recentKey = scopedKey(auth.tenantId, 'workflow.runs')
  const [recentRuns, setRecentRuns] = useState<SavedRunRef[]>(() => readLocal<SavedRunRef[]>(recentKey, []))
  useEffect(() => {
    setRecentRuns(readLocal<SavedRunRef[]>(recentKey, []))
  }, [recentKey])

  const saveMutation = useMutation({
    mutationFn: (definition: WorkflowDefinition) => workflowsApi.saveDefinition(definition),
    onSuccess: (saved) => {
      toast.success('Workflow saved', `${saved.label} (${saved.developerName}) is now available.`)
      queryClient.invalidateQueries({ queryKey: ['workflow', 'definitions'] })
      setDefinitionOpen(false)
    },
  })

  const runMutation = useMutation({
    mutationFn: () => {
      if (!selectedRunDef) throw new Error('Choose a workflow definition.')
      const contextResult = parseJson<Record<string, unknown>>(runContext || '{}')
      if (!contextResult.ok) throw new Error(`Context JSON: ${contextResult.error}`)
      return workflowsApi.startRun({
        definitionName: selectedRunDef.developerName,
        objectName: selectedRunDef.objectName,
        recordId: runRecordId.trim(),
        context: contextResult.value,
      })
    },
    onSuccess: (run) => {
      toast.success('Workflow run started', `Run ${run.id} is ${run.status}.`)
      const next = [
        { id: run.id, definitionName: run.definitionName, createdAt: run.createdAt },
        ...readLocal<SavedRunRef[]>(recentKey, []).filter((item) => item.id !== run.id),
      ].slice(0, 10)
      writeLocal(recentKey, next)
      setRecentRuns(next)
      setRunOpen(false)
      navigate(`/workflows/runs/${run.id}`)
    },
  })

  const resetDefinitionForm = () => {
    setDeveloperName('')
    setLabel('')
    setObjectName('')
    setTriggerAction('submit')
    setConditionJson('{}')
    setSteps([blankStep()])
    setFormError(null)
    setEditingName(null)
  }

  const openEdit = (definition: WorkflowDefinition) => {
    setEditingName(definition.developerName)
    setDeveloperName(definition.developerName)
    setLabel(definition.label)
    setObjectName(definition.objectName)
    setTriggerAction(definition.triggerAction ?? '')
    setConditionJson(definition.conditionJson ?? '{}')
    setSteps(
      definition.steps.length
        ? definition.steps.map((step) => ({
            key: stepKey++,
            name: step.name,
            approverRole: step.approverRole ?? '',
            actions: (step.actions ?? []).join(', '),
            conditionJson: step.conditionJson ?? '',
            amountThreshold: step.amountThreshold !== null && step.amountThreshold !== undefined ? String(step.amountThreshold) : '',
          }))
        : [blankStep()],
    )
    setFormError(null)
    setDefinitionOpen(true)
  }

  const updateStep = (key: number, patch: Partial<StepDraft>) => {
    setSteps((current) => current.map((step) => (step.key === key ? { ...step, ...patch } : step)))
  }

  const submitDefinition = async (event: FormEvent) => {
    event.preventDefault()
    if (!developerName.trim()) {
      setFormError('Developer name is required.')
      return
    }
    if (!label.trim()) {
      setFormError('Label is required.')
      return
    }
    if (!objectName.trim()) {
      setFormError('Object name is required.')
      return
    }
    const mainCondition = parseJson<Record<string, unknown>>(conditionJson.trim() || '{}')
    if (!mainCondition.ok) {
      setFormError(`Workflow condition JSON: ${mainCondition.error}`)
      return
    }
    const builtSteps: WorkflowStep[] = []
    for (const step of steps) {
      if (!step.name.trim()) {
        setFormError('Every step needs a name.')
        return
      }
      let stepCondition: string | null = null
      if (step.conditionJson.trim()) {
        const parsed = parseJson<Record<string, unknown>>(step.conditionJson)
        if (!parsed.ok) {
          setFormError(`Step “${step.name}” condition JSON: ${parsed.error}`)
          return
        }
        stepCondition = step.conditionJson.trim()
      }
      let threshold: number | null = null
      if (step.amountThreshold.trim()) {
        threshold = Number(step.amountThreshold)
        if (!Number.isFinite(threshold)) {
          setFormError(`Step “${step.name}” amount threshold must be a number.`)
          return
        }
      }
      builtSteps.push({
        name: step.name.trim(),
        actions: step.actions
          .split(',')
          .map((action) => action.trim())
          .filter(Boolean),
        approverRole: step.approverRole.trim() || null,
        conditionJson: stepCondition,
        amountThreshold: threshold,
      })
    }
    if (builtSteps.length === 0) {
      setFormError('Add at least one step.')
      return
    }
    const definition: WorkflowDefinition = {
      developerName: developerName.trim(),
      label: label.trim(),
      objectName: objectName.trim(),
      triggerAction: triggerAction.trim() || null,
      conditionJson: conditionJson.trim() || '{}',
      steps: builtSteps,
    }
    setFormError(null)
    try {
      await saveMutation.mutateAsync(definition)
      resetDefinitionForm()
    } catch (error) {
      setFormError(errorMessage(error))
    }
  }

  const submitRun = async (event: FormEvent) => {
    event.preventDefault()
    if (!selectedRunDef) {
      setRunError('Choose a workflow definition.')
      return
    }
    if (!runRecordId.trim()) {
      setRunError('Record id is required.')
      return
    }
    const parsed = parseJson<Record<string, unknown>>(runContext || '{}')
    if (!parsed.ok) {
      setRunError(`Context JSON: ${parsed.error}`)
      return
    }
    setRunError(null)
    try {
      await runMutation.mutateAsync()
    } catch (error) {
      setRunError(errorMessage(error))
    }
  }

  const objects = objectsQuery.data ?? []
  const roleOptions = auth.roles.map((role) => role.name)

  return (
    <div className="page-stack">
      <PageHeader
        title="Workflows"
        subtitle="Declarative approval automation with conditions, role-based steps and amount thresholds."
        actions={
          <>
            <Button variant="outline" icon={<RefreshCw size={15} />} onClick={() => definitionsQuery.refetch()}>
              Refresh
            </Button>
            {canManage ? (
              <Button
                variant="outline"
                icon={<Plus size={15} />}
                onClick={() => {
                  resetDefinitionForm()
                  setDefinitionOpen(true)
                }}
              >
                New definition
              </Button>
            ) : null}
            <Button
              icon={<Play size={15} />}
              onClick={() => {
                setRunDefinition(definitions[0]?.developerName ?? '')
                setRunRecordId('')
                setRunContext('{}')
                setRunError(null)
                setRunOpen(true)
              }}
              disabled={definitions.length === 0}
            >
              Start run
            </Button>
          </>
        }
      />

      {definitionsQuery.isLoading ? <Spinner label="Loading workflow definitions…" /> : null}
      {definitionsQuery.isError ? (
        <ErrorBanner error={definitionsQuery.error} onRetry={() => definitionsQuery.refetch()} />
      ) : null}

      {definitionsQuery.isSuccess && definitions.length === 0 ? (
        <EmptyState
          icon={<Workflow size={24} />}
          title="No workflow definitions yet"
          description={
            canManage
              ? 'Create a workflow to route record submissions through role-based approvals.'
              : 'An administrator can create a declarative workflow definition for your organisation.'
          }
          action={
            canManage ? (
              <Button
                icon={<Plus size={15} />}
                onClick={() => {
                  resetDefinitionForm()
                  setDefinitionOpen(true)
                }}
              >
                New definition
              </Button>
            ) : undefined
          }
        />
      ) : null}

      {definitions.length > 0 ? (
        <div className="workflow-grid">
          {definitions.map((definition) => (
            <Card
              key={definition.developerName}
              title={definition.label}
              subtitle={
                <>
                  <InlineCode>{definition.developerName}</InlineCode> · object <InlineCode>{definition.objectName}</InlineCode>
                </>
              }
              actions={
                <>
                  {canManage ? (
                    <Button variant="ghost" size="sm" onClick={() => openEdit(definition)}>
                      Edit
                    </Button>
                  ) : null}
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<Play size={13} />}
                    onClick={() => {
                      setRunDefinition(definition.developerName)
                      setRunRecordId('')
                      setRunContext('{}')
                      setRunError(null)
                      setRunOpen(true)
                    }}
                  >
                    Run
                  </Button>
                </>
              }
            >
              <div className="workflow-meta">
                <Badge tone="info">Trigger: {definition.triggerAction || 'manual'}</Badge>
                {definition.conditionJson && definition.conditionJson !== '{}' ? (
                  <Badge tone="neutral">Condition: {definition.conditionJson}</Badge>
                ) : (
                  <Badge tone="neutral">No condition</Badge>
                )}
              </div>
              <div className="workflow-steps">
                {definition.steps.map((step, index) => (
                  <StepSummary key={`${definition.developerName}-${index}`} step={step} />
                ))}
              </div>
            </Card>
          ))}
        </div>
      ) : null}

      <div className="two-col">
        <Card title="Recent runs" subtitle="Runs started from this browser are kept here for quick access.">
          {recentRuns.length === 0 ? (
            <p className="muted">No recent runs yet. Start a workflow run and it will appear here.</p>
          ) : (
            <ul className="plain-list">
              {recentRuns.map((run) => (
                <li key={run.id} className="recent-row">
                  <div>
                    <Link to={`/workflows/runs/${run.id}`} className="inline-link">
                      {run.definitionName}
                    </Link>
                    <div className="muted small">
                      <InlineCode>{run.id}</InlineCode> · {formatDateTime(run.createdAt)}
                    </div>
                  </div>
                  <Link to={`/workflows/runs/${run.id}`} className="btn btn-outline btn-sm">
                    View run <ArrowRight size={13} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Look up a run" subtitle="Paste a workflow run id to inspect its approvals and status.">
          <form
            className="inline-form"
            onSubmit={(event) => {
              event.preventDefault()
              if (lookupId.trim()) navigate(`/workflows/runs/${lookupId.trim()}`)
            }}
          >
            <TextInput
              aria-label="Workflow run id"
              placeholder="Run id (UUID)"
              value={lookupId}
              onChange={(event) => setLookupId(event.target.value)}
            />
            <Button type="submit" variant="outline" disabled={!lookupId.trim()}>
              Open run
            </Button>
          </form>
          <p className="muted small pad-top">
            Pending approvals are available in <Link to="/approvals">Approvals</Link>. Record actions named{' '}
            <InlineCode>submit</InlineCode> can also start workflows automatically.
          </p>
        </Card>
      </div>

      <Modal
        open={definitionOpen}
        onClose={() => setDefinitionOpen(false)}
        title={editingName ? `Edit workflow: ${editingName}` : 'New workflow definition'}
        description="Definitions are evaluated by the declarative rule engine — never compiled code."
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setDefinitionOpen(false)} disabled={saveMutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" form="workflow-definition-form" loading={saveMutation.isPending}>
              Save definition
            </Button>
          </>
        }
      >
        <form id="workflow-definition-form" className="form-stack" onSubmit={submitDefinition} noValidate>
          {formError ? <p className="field-error">{formError}</p> : null}
          <div className="form-grid-2">
            <Field label="Developer name" htmlFor="wf-name" required hint="Stable identifier, e.g. expense_approval__c">
              <TextInput
                id="wf-name"
                value={developerName}
                onChange={(event) => setDeveloperName(event.target.value)}
                disabled={Boolean(editingName)}
              />
            </Field>
            <Field label="Label" htmlFor="wf-label" required>
              <TextInput id="wf-label" value={label} onChange={(event) => setLabel(event.target.value)} />
            </Field>
          </div>
          <div className="form-grid-2">
            <Field label="Object name" htmlFor="wf-object" required>
              {objects.length > 0 ? (
                <SelectInput id="wf-object" value={objectName} onChange={(event) => setObjectName(event.target.value)}>
                  <option value="">Select object…</option>
                  {objects.map((object) => (
                    <option key={object.developerName} value={object.developerName}>
                      {object.label} ({object.developerName})
                    </option>
                  ))}
                  {objectName && !objects.some((object) => object.developerName === objectName) ? (
                    <option value={objectName}>{objectName}</option>
                  ) : null}
                </SelectInput>
              ) : (
                <TextInput
                  id="wf-object"
                  value={objectName}
                  onChange={(event) => setObjectName(event.target.value)}
                  placeholder="expense__c"
                />
              )}
            </Field>
            <Field label="Trigger action" htmlFor="wf-trigger" hint="The record action that starts this workflow.">
              <TextInput
                id="wf-trigger"
                value={triggerAction}
                onChange={(event) => setTriggerAction(event.target.value)}
                placeholder="submit"
              />
            </Field>
          </div>
          <Field
            label="Condition JSON"
            htmlFor="wf-condition"
            hint='Declarative rule JSON; "{}" means no condition. Example: {"status":"submitted"}'
          >
            <TextareaInput
              id="wf-condition"
              rows={2}
              value={conditionJson}
              onChange={(event) => setConditionJson(event.target.value)}
              className="mono-input"
            />
          </Field>

          <div>
            <div className="section-title-row">
              <h3 className="section-title">Steps</h3>
              <Button variant="outline" size="sm" icon={<Plus size={14} />} onClick={() => setSteps((current) => [...current, blankStep()])}>
                Add step
              </Button>
            </div>
            <div className="step-draft-list">
              {steps.map((step, index) => (
                <div key={step.key} className="step-draft">
                  <div className="step-draft-head">
                    <strong>Step {index + 1}</strong>
                    <button
                      type="button"
                      className="icon-btn icon-btn-danger"
                      aria-label={`Remove step ${index + 1}`}
                      onClick={() => setSteps((current) => current.filter((item) => item.key !== step.key))}
                      disabled={steps.length <= 1}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <div className="form-grid-2">
                    <Field label="Step name" htmlFor={`step-name-${step.key}`} required>
                      <TextInput
                        id={`step-name-${step.key}`}
                        value={step.name}
                        onChange={(event) => updateStep(step.key, { name: event.target.value })}
                        placeholder="Finance approval"
                      />
                    </Field>
                    <Field
                      label="Approver role"
                      htmlFor={`step-role-${step.key}`}
                      hint="Leave blank to run actions immediately."
                    >
                      {roleOptions.length > 0 ? (
                        <SelectInput
                          id={`step-role-${step.key}`}
                          value={step.approverRole}
                          onChange={(event) => updateStep(step.key, { approverRole: event.target.value })}
                        >
                          <option value="">No approval (auto-run)</option>
                          {roleOptions.map((role) => (
                            <option key={role} value={role}>
                              {role}
                            </option>
                          ))}
                        </SelectInput>
                      ) : (
                        <TextInput
                          id={`step-role-${step.key}`}
                          value={step.approverRole}
                          onChange={(event) => updateStep(step.key, { approverRole: event.target.value })}
                          placeholder="Finance"
                        />
                      )}
                    </Field>
                    <Field label="Actions" htmlFor={`step-actions-${step.key}`} hint="Comma-separated action names.">
                      <TextInput
                        id={`step-actions-${step.key}`}
                        value={step.actions}
                        onChange={(event) => updateStep(step.key, { actions: event.target.value })}
                        placeholder="notify"
                      />
                    </Field>
                    <Field label="Amount threshold" htmlFor={`step-threshold-${step.key}`} hint="Checks record amount or total.">
                      <TextInput
                        id={`step-threshold-${step.key}`}
                        type="number"
                        step="any"
                        value={step.amountThreshold}
                        onChange={(event) => updateStep(step.key, { amountThreshold: event.target.value })}
                      />
                    </Field>
                    <Field
                      label="Step condition JSON"
                      htmlFor={`step-condition-${step.key}`}
                      className="field-span-2"
                      hint="Optional declarative condition for this step."
                    >
                      <TextareaInput
                        id={`step-condition-${step.key}`}
                        rows={2}
                        value={step.conditionJson}
                        onChange={(event) => updateStep(step.key, { conditionJson: event.target.value })}
                        className="mono-input"
                      />
                    </Field>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </form>
      </Modal>

      <Modal
        open={runOpen}
        onClose={() => setRunOpen(false)}
        title="Start workflow run"
        description="Start a run for an existing record. If the workflow condition does not match, the backend rejects the run."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setRunOpen(false)} disabled={runMutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" form="start-run-form" loading={runMutation.isPending}>
              Start run
            </Button>
          </>
        }
      >
        <form id="start-run-form" className="form-stack" onSubmit={submitRun} noValidate>
          {runError ? <p className="field-error">{runError}</p> : null}
          <Field label="Workflow definition" htmlFor="run-definition" required>
            <SelectInput
              id="run-definition"
              value={runDefinition}
              onChange={(event) => setRunDefinition(event.target.value)}
            >
              {definitions.map((definition) => (
                <option key={definition.developerName} value={definition.developerName}>
                  {definition.label} ({definition.developerName})
                </option>
              ))}
            </SelectInput>
          </Field>
          {selectedRunDef ? (
            <p className="muted small">
              Target object: <InlineCode>{selectedRunDef.objectName}</InlineCode>
            </p>
          ) : null}
          <Field
            label="Record id"
            htmlFor="run-record"
            required
            hint={
              recordsQuery.isLoading
                ? 'Loading records…'
                : (recordsQuery.data ?? []).length > 0
                  ? 'Pick a record from the list or paste its id.'
                  : 'Paste the UUID of the target record.'
            }
          >
            <TextInput
              id="run-record"
              list="run-record-options"
              value={runRecordId}
              onChange={(event) => setRunRecordId(event.target.value)}
              placeholder="Record UUID"
            />
            <datalist id="run-record-options">
              {(recordsQuery.data ?? []).slice(0, 100).map((record) => (
                <option key={record.id} value={record.id}>
                  {typeof record.data.name === 'string' ? record.data.name : String(record.data.title ?? record.id)}
                </option>
              ))}
            </datalist>
          </Field>
          <Field label="Context JSON" htmlFor="run-context" hint="Optional context object accepted by the workflow contract.">
            <TextareaInput
              id="run-context"
              rows={3}
              value={runContext}
              onChange={(event) => setRunContext(event.target.value)}
              className="mono-input"
            />
          </Field>
          {selectedRunDef?.conditionJson && selectedRunDef.conditionJson !== '{}' ? (
            <p className="muted small">
              Condition: <InlineCode>{selectedRunDef.conditionJson}</InlineCode>
            </p>
          ) : null}
        </form>
      </Modal>

      <div className="muted small">
        <Clock size={13} aria-hidden="true" /> Workflows with no approver role execute their action steps immediately.
      </div>
    </div>
  )
}
