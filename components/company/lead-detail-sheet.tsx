'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Bot, Mail, MapPin, Pencil, Phone, PhoneCall, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { SampleTag, StatusBadge } from '@/components/common/badges'
import { FormField } from '@/components/common/form-field'
import { NativeSelect } from '@/components/common/native-select'
import { ScoreBreakdown } from '@/components/company/score-breakdown'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { CITIES, CITY_STATE, DEPARTMENTS, HOSPITAL_TYPES, INQUIRY_STATUSES, PRODUCTS, STATES } from '@/lib/constants'
import { formatDate, formatDateTime } from '@/lib/format'
import { canManageLeads } from '@/lib/lead-utils'
import { scoreLead } from '@/lib/scoring'
import { useStore } from '@/lib/store'
import type { HospitalType, InquiryStatus, ProductInterest } from '@/lib/types'

export function LeadDetailSheet({ leadId, onClose }: { leadId: string | null; onClose: () => void }) {
  const { leads, reps, currentEmployee, setLeadStatus, qualifyLead, updateLeadDetails, addLeadNote, logLeadOutreach } = useStore()
  const lead = leads.find((l) => l.id === leadId)
  const rep = reps.find((r) => r.id === lead?.assignedRepId)
  const manage = currentEmployee ? canManageLeads(currentEmployee.role) : false

  const [editing, setEditing] = useState(false)
  const [savingEdit, setSavingEdit] = useState(false)
  const [editError, setEditError] = useState('')
  const [form, setForm] = useState({
    hospitalName: '',
    contactPerson: '',
    email: '',
    phone: '',
    city: '',
    state: '',
    hospitalType: '',
    department: '',
    productInterest: '',
    expectedQuantity: '',
    requirements: '',
    additionalInfo: '',
  })

  const [note, setNote] = useState('')
  const [savingNote, setSavingNote] = useState(false)

  const [outreachChannel, setOutreachChannel] = useState<'Call' | 'Email'>('Call')
  const [outreachSummary, setOutreachSummary] = useState('')
  const [markContacted, setMarkContacted] = useState(true)
  const [loggingOutreach, setLoggingOutreach] = useState(false)

  useEffect(() => {
    setEditing(false)
    setEditError('')
    setNote('')
    setOutreachSummary('')
    if (lead) {
      setForm({
        hospitalName: lead.hospitalName,
        contactPerson: lead.contactPerson,
        email: lead.email,
        phone: lead.phone,
        city: lead.city,
        state: lead.state,
        hospitalType: lead.hospitalType,
        department: lead.department,
        productInterest: lead.productInterest,
        expectedQuantity: lead.expectedQuantity ? String(lead.expectedQuantity) : '',
        requirements: lead.requirements,
        additionalInfo: lead.additionalInfo ?? '',
      })
    }
  }, [leadId, lead?.updatedAt])

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!lead) return
    setEditError('')
    setSavingEdit(true)
    const res = await updateLeadDetails(lead.id, {
      hospitalName: form.hospitalName.trim(),
      contactPerson: form.contactPerson.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      city: form.city,
      state: form.state,
      hospitalType: form.hospitalType as HospitalType,
      department: form.department,
      productInterest: form.productInterest as ProductInterest,
      expectedQuantity: form.expectedQuantity ? Number(form.expectedQuantity) : undefined,
      requirements: form.requirements.trim(),
      additionalInfo: form.additionalInfo.trim() || undefined,
    })
    setSavingEdit(false)
    if (!res.ok) {
      setEditError(res.error)
      return
    }
    toast.success('Lead details saved')
    setEditing(false)
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault()
    if (!lead || !note.trim()) return
    setSavingNote(true)
    const res = await addLeadNote(lead.id, note.trim())
    setSavingNote(false)
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    setNote('')
    toast.success('Internal note added')
  }

  async function handleLogOutreach(e: React.FormEvent) {
    e.preventDefault()
    if (!lead) return
    setLoggingOutreach(true)
    const res = await logLeadOutreach(lead.id, {
      channel: outreachChannel,
      summary: outreachSummary.trim(),
      markContacted,
    })
    setLoggingOutreach(false)
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    setOutreachSummary('')
    toast.success(`${outreachChannel} outreach logged`)
  }

  return (
    <Sheet open={!!lead} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        {lead && (
          <>
            <SheetHeader className="border-b">
              <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-muted-foreground">{lead.reference}</span>
                  <StatusBadge status={lead.status} />
                  {lead.isSample && <SampleTag />}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setEditing((v) => !v)}
                >
                  {editing ? <X data-icon="inline-start" aria-hidden="true" /> : <Pencil data-icon="inline-start" aria-hidden="true" />}
                  {editing ? 'Cancel' : 'Edit lead'}
                </Button>
              </div>
              <SheetTitle className="text-lg">{lead.hospitalName}</SheetTitle>
              <SheetDescription>
                {lead.hospitalType} · {lead.productInterest}
              </SheetDescription>
            </SheetHeader>
            <div className="flex flex-col gap-6 px-4 pb-6">
              {editing ? (
                <form onSubmit={saveEdit} className="grid gap-3 rounded-xl border bg-muted/30 p-4 sm:grid-cols-2">
                  <FormField id="el-hospital" label="Hospital name" className="sm:col-span-2">
                    <Input id="el-hospital" value={form.hospitalName} onChange={(e) => setForm((p) => ({ ...p, hospitalName: e.target.value }))} />
                  </FormField>
                  <FormField id="el-contact" label="Contact person">
                    <Input id="el-contact" value={form.contactPerson} onChange={(e) => setForm((p) => ({ ...p, contactPerson: e.target.value }))} />
                  </FormField>
                  <FormField id="el-phone" label="Phone">
                    <Input id="el-phone" value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} />
                  </FormField>
                  <FormField id="el-email" label="Email" className="sm:col-span-2">
                    <Input id="el-email" type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} />
                  </FormField>
                  <FormField id="el-city" label="City">
                    <NativeSelect
                      id="el-city"
                      value={form.city}
                      options={CITIES.includes(form.city) ? CITIES : [form.city, ...CITIES]}
                      onChange={(e) => {
                        const c = e.target.value
                        setForm((p) => ({ ...p, city: c, ...(CITY_STATE[c] ? { state: CITY_STATE[c] } : {}) }))
                      }}
                    />
                  </FormField>
                  <FormField id="el-state" label="State">
                    <NativeSelect
                      id="el-state"
                      value={form.state}
                      options={STATES.includes(form.state) ? STATES : [form.state, ...STATES]}
                      onChange={(e) => setForm((p) => ({ ...p, state: e.target.value }))}
                    />
                  </FormField>
                  <FormField id="el-type" label="Hospital type">
                    <NativeSelect id="el-type" value={form.hospitalType} options={HOSPITAL_TYPES} onChange={(e) => setForm((p) => ({ ...p, hospitalType: e.target.value }))} />
                  </FormField>
                  <FormField id="el-dept" label="Department">
                    <NativeSelect id="el-dept" value={form.department} options={DEPARTMENTS} onChange={(e) => setForm((p) => ({ ...p, department: e.target.value }))} />
                  </FormField>
                  <FormField id="el-product" label="Product interest">
                    <NativeSelect id="el-product" value={form.productInterest} options={PRODUCTS} onChange={(e) => setForm((p) => ({ ...p, productInterest: e.target.value }))} />
                  </FormField>
                  <FormField id="el-qty" label="Expected quantity" optional>
                    <Input
                      id="el-qty"
                      inputMode="numeric"
                      value={form.expectedQuantity}
                      onChange={(e) => setForm((p) => ({ ...p, expectedQuantity: e.target.value.replace(/\D/g, '').slice(0, 7) }))}
                    />
                  </FormField>
                  <FormField id="el-req" label="Requirements" className="sm:col-span-2">
                    <Textarea id="el-req" rows={3} value={form.requirements} onChange={(e) => setForm((p) => ({ ...p, requirements: e.target.value }))} />
                  </FormField>
                  <FormField id="el-notes" label="Additional notes" optional className="sm:col-span-2">
                    <Textarea id="el-notes" rows={2} value={form.additionalInfo} onChange={(e) => setForm((p) => ({ ...p, additionalInfo: e.target.value }))} />
                  </FormField>
                  {editError && <p className="text-xs text-destructive sm:col-span-2">{editError}</p>}
                  <div className="flex justify-end gap-2 sm:col-span-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => setEditing(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" size="sm" disabled={savingEdit}>
                      {savingEdit ? 'Saving…' : 'Save changes'}
                    </Button>
                  </div>
                </form>
              ) : (
                <>
                  <section aria-label="Contact" className="grid gap-2 text-sm sm:grid-cols-2">
                    <p className="font-medium sm:col-span-2">{lead.contactPerson}</p>
                    <p className="flex items-center gap-2 text-muted-foreground">
                      <Phone className="size-4" aria-hidden="true" /> {lead.phone}
                    </p>
                    <p className="flex items-center gap-2 break-all text-muted-foreground">
                      <Mail className="size-4 shrink-0" aria-hidden="true" /> {lead.email}
                    </p>
                    <p className="flex items-center gap-2 text-muted-foreground">
                      <MapPin className="size-4" aria-hidden="true" /> {lead.city}, {lead.state}
                    </p>
                    <p className="text-muted-foreground">Source: {lead.source}</p>
                  </section>

                  <section aria-labelledby="req-h" className="flex flex-col gap-2 rounded-xl bg-muted/50 p-4 text-sm">
                    <h3 id="req-h" className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      Requirements · {lead.department}
                    </h3>
                    <p className="leading-relaxed">{lead.requirements}</p>
                    {lead.expectedQuantity ? <p className="text-muted-foreground">Expected quantity: {lead.expectedQuantity.toLocaleString('en-IN')} units</p> : null}
                    {lead.additionalInfo && <p className="text-muted-foreground">Notes: {lead.additionalInfo}</p>}
                  </section>
                </>
              )}

              <section aria-label="Management" className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5 text-sm">
                  <span className="font-medium">Inquiry status</span>
                  <NativeSelect
                    value={lead.status}
                    options={INQUIRY_STATUSES}
                    onChange={(e) => {
                      void setLeadStatus(lead.id, e.target.value as InquiryStatus)
                      toast.success(`Status updated to ${e.target.value}`)
                    }}
                  />
                </label>
                <div className="flex flex-col gap-1.5 text-sm">
                  <span className="font-medium">Assigned representative</span>
                  <p className="flex h-8 items-center">{rep ? `${rep.name} · ${rep.city}` : <span className="text-muted-foreground">Unassigned</span>}</p>
                </div>
                <div className="flex flex-wrap gap-2 sm:col-span-2">
                  {manage && !lead.qualified && (
                    <Button
                      onClick={() => {
                        void qualifyLead(lead.id)
                        toast.success('Lead qualified')
                      }}
                    >
                      Mark as qualified
                    </Button>
                  )}
                  {manage && (
                    <Link href={`/company/assignment?lead=${lead.id}`} className={buttonVariants({ variant: 'outline' })}>
                      {rep ? 'Reassign' : 'Assign representative'}
                    </Link>
                  )}
                  <Link href={`/company/assistant?lead=${lead.id}`} className={buttonVariants({ variant: 'outline' })}>
                    <Bot data-icon="inline-start" aria-hidden="true" />
                    Sales assistant
                  </Link>
                </div>
              </section>

              <section aria-labelledby="outreach-h" className="flex flex-col gap-3 rounded-xl border bg-card p-4">
                <h3 id="outreach-h" className="flex items-center gap-2 text-sm font-semibold">
                  <PhoneCall className="size-4 text-teal" aria-hidden="true" />
                  Record outreach
                </h3>
                <form onSubmit={handleLogOutreach} className="flex flex-col gap-3">
                  <div className="grid gap-2 sm:grid-cols-[140px_1fr]">
                    <NativeSelect
                      aria-label="Outreach channel"
                      value={outreachChannel}
                      options={['Call', 'Email']}
                      onChange={(e) => setOutreachChannel(e.target.value as 'Call' | 'Email')}
                    />
                    <Input
                      value={outreachSummary}
                      onChange={(e) => setOutreachSummary(e.target.value)}
                      placeholder="Brief summary (e.g. shared pricing deck)"
                      aria-label="Outreach summary"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs text-muted-foreground">
                      <input type="checkbox" checked={markContacted} onChange={(e) => setMarkContacted(e.target.checked)} className="accent-teal" />
                      Mark as Contacted (if Submitted / Under Review)
                    </label>
                    <Button type="submit" size="sm" variant="outline" disabled={loggingOutreach}>
                      {loggingOutreach ? 'Logging…' : 'Log outreach'}
                    </Button>
                  </div>
                </form>
              </section>

              <section aria-labelledby="score-h" className="flex flex-col gap-3">
                <h3 id="score-h" className="font-semibold">
                  Qualification score
                </h3>
                <ScoreBreakdown score={scoreLead(lead)} />
              </section>

              <section aria-labelledby="act-h" className="flex flex-col gap-3">
                <h3 id="act-h" className="font-semibold">
                  Activity &amp; internal notes
                </h3>
                <form onSubmit={handleAddNote} className="flex gap-2">
                  <Input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Add internal note for your team…"
                    aria-label="Internal note"
                  />
                  <Button type="submit" size="sm" variant="outline" disabled={savingNote || !note.trim()}>
                    <Plus data-icon="inline-start" aria-hidden="true" />
                    {savingNote ? 'Saving…' : 'Add note'}
                  </Button>
                </form>
                <ol className="flex flex-col gap-3 border-l pl-4">
                  {lead.activity.map((a) => (
                    <li key={a.id} className="relative text-sm">
                      <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-card bg-teal" aria-hidden="true" />
                      <p className="flex flex-wrap items-center gap-1.5">
                        <span>{a.message}</span>
                        {a.internal && (
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">Internal</span>
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {a.actor} · {formatDateTime(a.at)}
                      </p>
                    </li>
                  ))}
                </ol>
                <p className="text-xs text-muted-foreground">Created {formatDate(lead.createdAt)}</p>
              </section>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
