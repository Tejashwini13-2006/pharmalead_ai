'use client'

import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Bot, CheckCircle2, Copy, HelpCircle, Lightbulb, Mail, PhoneCall, RotateCcw, Send, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { PriorityBadge } from '@/components/common/badges'
import { NativeSelect } from '@/components/common/native-select'
import { PageHeader } from '@/components/common/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { buildAssistantBrief } from '@/lib/assistant'
import { leadsForEmployee } from '@/lib/lead-utils'
import { scoreLead } from '@/lib/scoring'
import { useStore } from '@/lib/store'
import { cn } from '@/lib/utils'

const QUICK_REFINES = ['Make shorter', 'More formal', 'Focus on pricing', 'Highlight urgency']
const QUICK_QUESTIONS = ['Why this score?', 'How to handle pricing objections?', 'Any tender or budget signals?', 'What is the next action?']

export function SalesAssistant() {
  const { leads, reps, currentEmployee, askAssistant, logLeadOutreach } = useStore()
  const params = useSearchParams()
  const leadParam = params.get('lead')
  const visible = useMemo(() => leadsForEmployee(currentEmployee, leads).filter((l) => l.status !== 'Closed'), [currentEmployee, leads])
  const [leadId, setLeadId] = useState(leadParam ?? visible[0]?.id ?? '')
  const [tab, setTab] = useState<'email' | 'call'>('email')

  useEffect(() => {
    if (leadParam) setLeadId(leadParam)
  }, [leadParam])

  const lead = visible.find((l) => l.id === leadId) ?? visible[0]

  const score = lead ? scoreLead(lead) : null
  const repName = lead ? (reps.find((r) => r.id === lead.assignedRepId)?.name ?? currentEmployee?.name ?? 'Your representative') : ''
  const brief = useMemo(() => (lead && score ? buildAssistantBrief(lead, score, repName) : null), [lead, score, repName])

  const [emailDraft, setEmailDraft] = useState('')
  const [callDraft, setCallDraft] = useState('')
  const [refineInput, setRefineInput] = useState('')
  const [refining, setRefining] = useState(false)
  const [logging, setLogging] = useState(false)

  const [question, setQuestion] = useState('')
  const [asking, setAsking] = useState(false)
  const [qaHistory, setQaHistory] = useState<{ q: string; a: string; provider: string }[]>([])

  useEffect(() => {
    if (brief) {
      setEmailDraft(brief.email)
      setCallDraft(brief.call)
    }
    setQaHistory([])
    setRefineInput('')
    setQuestion('')
  }, [lead?.id])

  if (!lead || !score || !brief) {
    return (
      <>
        <PageHeader title="Sales assistant" />
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No open leads available.</p>
      </>
    )
  }

  const activeDraft = tab === 'email' ? emailDraft : callDraft
  const setActiveDraft = tab === 'email' ? setEmailDraft : setCallDraft

  async function handleRefine(instruction: string) {
    if (!instruction.trim()) return
    setRefining(true)
    const res = await askAssistant({
      leadId: lead.id,
      action: 'refine',
      prompt: instruction.trim(),
      draftType: tab,
      currentDraft: activeDraft,
    })
    setRefining(false)
    if (!res.ok || !res.data) {
      toast.error(res.ok ? 'Could not refine draft' : res.error)
      return
    }
    setActiveDraft(res.data.reply)
    setRefineInput('')
    toast.success('Draft refined')
  }

  async function handleAsk(qText: string) {
    if (!qText.trim()) return
    setAsking(true)
    const res = await askAssistant({
      leadId: lead.id,
      action: 'ask',
      prompt: qText.trim(),
    })
    setAsking(false)
    if (!res.ok || !res.data) {
      toast.error(res.ok ? 'Could not get answer' : res.error)
      return
    }
    setQaHistory((prev) => [{ q: qText.trim(), a: res.data!.reply, provider: res.data!.provider }, ...prev])
    setQuestion('')
  }

  async function handleLogOutreach() {
    setLogging(true)
    const channel = tab === 'email' ? 'Email' : 'Call'
    const firstLine = activeDraft.split('\n').find((l) => l.trim())?.slice(0, 90) ?? ''
    const res = await logLeadOutreach(lead.id, {
      channel,
      summary: firstLine,
      markContacted: true,
    })
    setLogging(false)
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    toast.success(`${channel} outreach logged & lead marked Contacted`)
  }

  return (
    <>
      <PageHeader
        title="Sales assistant"
        description="Prepare for outreach with a lead summary, interactive Q&A, editable drafts and one-click outreach logging."
        actions={
          <NativeSelect
            aria-label="Select lead"
            value={lead.id}
            onChange={(e) => setLeadId(e.target.value)}
            options={visible.map((l) => ({ value: l.id, label: `${l.hospitalName} · ${l.productInterest}` }))}
            className="w-full sm:w-80"
          />
        }
      />
      <p className="flex items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
        <Bot className="size-4 shrink-0" aria-hidden="true" />
        Smart rule-based assistant active (no API key required). Ready for Gemini AI automatically when GEMINI_API_KEY is configured.
      </p>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div className="flex flex-col gap-4">
          <section className="flex flex-col gap-2 rounded-xl border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">Lead summary</h2>
              <PriorityBadge priority={score.priority} />
            </div>
            <p className="text-sm leading-relaxed text-foreground/90">{brief.summary}</p>
          </section>
          <section className="flex items-start gap-2 rounded-xl bg-teal-soft p-4 text-sm">
            <Lightbulb className="mt-0.5 size-4 shrink-0 text-teal" aria-hidden="true" />
            <p>
              <span className="font-semibold">Next best action: </span>
              {brief.nextAction}
            </p>
          </section>
          <section className="flex flex-col gap-2 rounded-xl border bg-card p-4">
            <h2 className="flex items-center gap-2 font-semibold">
              <HelpCircle className="size-4 text-teal" aria-hidden="true" />
              Discovery questions
            </h2>
            <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm">
              {brief.questions.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ol>
          </section>
          <section className="flex flex-col gap-2 rounded-xl border bg-card p-4">
            <h2 className="font-semibold">Key talking points</h2>
            <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
              {brief.points.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </section>
        </div>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div role="tablist" aria-label="Draft type" className="flex w-fit gap-1 rounded-lg bg-muted p-1">
              {(
                [
                  ['email', 'Email draft', Mail],
                  ['call', 'Call script', PhoneCall],
                ] as const
              ).map(([key, label, Icon]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  onClick={() => setTab(key)}
                  className={cn('inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium', tab === key ? 'bg-card shadow-xs' : 'text-muted-foreground')}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
            <Button type="button" size="sm" onClick={handleLogOutreach} disabled={logging}>
              <CheckCircle2 data-icon="inline-start" aria-hidden="true" />
              {logging ? 'Logging…' : 'Log Outreach & Mark Contacted'}
            </Button>
          </div>

          <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-semibold">
                {tab === 'email' ? <Mail className="size-4 text-teal" aria-hidden="true" /> : <PhoneCall className="size-4 text-teal" aria-hidden="true" />}
                {tab === 'email' ? 'Editable email draft' : 'Editable call script'}
              </h3>
              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setActiveDraft(tab === 'email' ? brief.email : brief.call)
                    toast.success('Reset to generated draft')
                  }}
                >
                  <RotateCcw data-icon="inline-start" aria-hidden="true" />
                  Reset
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    navigator.clipboard?.writeText(activeDraft)
                    toast.success(`${tab === 'email' ? 'Email draft' : 'Call script'} copied`)
                  }}
                >
                  <Copy data-icon="inline-start" aria-hidden="true" />
                  Copy
                </Button>
              </div>
            </div>
            <Textarea
              rows={11}
              value={activeDraft}
              onChange={(e) => setActiveDraft(e.target.value)}
              aria-label={tab === 'email' ? 'Email draft' : 'Call script'}
              className="font-sans text-sm leading-relaxed"
            />
            <div className="flex flex-wrap gap-1.5">
              {QUICK_REFINES.map((label) => (
                <button
                  key={label}
                  type="button"
                  disabled={refining}
                  onClick={() => void handleRefine(label)}
                  className="inline-flex items-center gap-1 rounded-full border bg-background px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-teal/50 hover:text-foreground disabled:opacity-50"
                >
                  <Sparkles className="size-3 text-teal" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void handleRefine(refineInput)
              }}
              className="flex gap-2"
            >
              <Input
                value={refineInput}
                onChange={(e) => setRefineInput(e.target.value)}
                placeholder="Custom refinement (e.g. mention 24h cold-chain delivery)"
                aria-label="Custom refinement instruction"
              />
              <Button type="submit" size="sm" variant="outline" disabled={refining || !refineInput.trim()}>
                {refining ? 'Refining…' : 'Refine'}
              </Button>
            </form>
          </section>

          <section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
            <h3 className="flex items-center gap-2 font-semibold">
              <Bot className="size-4 text-teal" aria-hidden="true" />
              Ask about this lead
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_QUESTIONS.map((qText) => (
                <button
                  key={qText}
                  type="button"
                  disabled={asking}
                  onClick={() => void handleAsk(qText)}
                  className="rounded-full border bg-background px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-teal/50 hover:text-foreground disabled:opacity-50"
                >
                  {qText}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void handleAsk(question)
              }}
              className="flex gap-2"
            >
              <Input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about score, pricing objections, tender signals, or next steps…"
                aria-label="Ask sales assistant"
              />
              <Button type="submit" size="sm" disabled={asking || !question.trim()}>
                <Send data-icon="inline-start" aria-hidden="true" />
                {asking ? 'Thinking…' : 'Ask'}
              </Button>
            </form>
            {qaHistory.length > 0 && (
              <ul className="flex flex-col gap-2.5 pt-1">
                {qaHistory.map((item, idx) => (
                  <li key={`${item.q}-${idx}`} className="rounded-lg border bg-muted/40 p-3 text-sm">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <p className="font-medium text-navy">{item.q}</p>
                      <span className="rounded bg-card px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground uppercase">
                        {item.provider}
                      </span>
                    </div>
                    <p className="leading-relaxed whitespace-pre-line text-foreground/90">{item.a}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  )
}
