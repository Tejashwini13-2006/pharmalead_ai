'use client'

import { useState } from 'react'
import Link from 'next/link'
import { CheckCircle2, Clock3, FilePlus2, FileText, Mail, MapPin, Pencil, Phone, Stethoscope } from 'lucide-react'
import { toast } from 'sonner'
import { SampleTag } from '@/components/common/badges'
import { FormField } from '@/components/common/form-field'
import { NativeSelect } from '@/components/common/native-select'
import { PageHeader } from '@/components/common/page-header'
import { StatCard } from '@/components/common/stat-card'
import { InquiryList } from '@/components/hospital/inquiry-list'
import { Button, buttonVariants } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { CITIES, CITY_STATE, DEPARTMENTS, HOSPITAL_TYPES, STATES } from '@/lib/constants'
import { useStore } from '@/lib/store'
import type { HospitalType } from '@/lib/types'
import { cn } from '@/lib/utils'

export function HospitalDashboard() {
  const { currentHospital: h, leads, updateHospitalProfile } = useStore()
  const [editOpen, setEditOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    name: '',
    contactPerson: '',
    phone: '',
    city: '',
    state: '',
    type: '',
    department: '',
  })

  if (!h) return null
  const mine = leads.filter((l) => l.hospitalId === h.id)
  const completed = mine.filter((l) => l.status === 'Closed').length

  function openEdit() {
    if (!h) return
    setForm({
      name: h.name,
      contactPerson: h.contactPerson,
      phone: h.phone,
      city: h.city,
      state: h.state,
      type: h.type,
      department: h.department,
    })
    setError('')
    setEditOpen(true)
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setSaving(true)
    const res = await updateHospitalProfile({
      name: form.name.trim(),
      contactPerson: form.contactPerson.trim(),
      phone: form.phone.trim(),
      city: form.city,
      state: form.state,
      type: form.type as HospitalType,
      department: form.department,
    })
    setSaving(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    toast.success('Hospital profile updated')
    setEditOpen(false)
  }

  return (
    <>
      <PageHeader
        title={`Welcome back, ${h.contactPerson.replace(/^(Dr\.?|Mr\.?|Ms\.?|Mrs\.?)\s+/i, '').split(' ')[0]}`}
        description={`Here's the latest on inquiries from ${h.name}.`}
        actions={
          <Link href="/hospital/inquiries/new" className={cn(buttonVariants({ size: 'lg' }), 'h-10 px-4')}>
            <FilePlus2 data-icon="inline-start" aria-hidden="true" />
            Submit New Inquiry
          </Link>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Total inquiries" value={mine.length} icon={FileText} />
            <StatCard label="Pending" value={mine.length - completed} icon={Clock3} tone="warning" hint="Awaiting completion" />
            <StatCard label="Completed" value={completed} icon={CheckCircle2} tone="success" />
          </div>
          <section aria-labelledby="recent-heading" className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 id="recent-heading" className="text-lg font-semibold">Recent inquiries</h2>
              <Link href="/hospital/inquiries" className="text-sm font-medium text-teal hover:underline">
                View all
              </Link>
            </div>
            <InquiryList inquiries={mine.slice(0, 5)} emptyText="You haven't submitted any inquiries yet." />
          </section>
        </div>
        <aside aria-labelledby="profile-heading" className="h-fit rounded-xl border bg-card p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 id="profile-heading" className="font-semibold">Hospital profile</h2>
              {h.isSample && <SampleTag />}
            </div>
            <Button type="button" size="xs" variant="outline" onClick={openEdit}>
              <Pencil data-icon="inline-start" aria-hidden="true" />
              Edit
            </Button>
          </div>
          <p className="mt-3 font-heading text-lg font-semibold text-navy">{h.name}</p>
          <p className="text-sm text-muted-foreground">{h.type}</p>
          <ul className="mt-4 flex flex-col gap-3 text-sm">
            <li className="flex items-center gap-2.5">
              <Stethoscope className="size-4 text-muted-foreground" aria-hidden="true" />
              {h.department}
            </li>
            <li className="flex items-center gap-2.5">
              <MapPin className="size-4 text-muted-foreground" aria-hidden="true" />
              {h.city}, {h.state}
            </li>
            <li className="flex items-center gap-2.5">
              <Phone className="size-4 text-muted-foreground" aria-hidden="true" />
              {h.phone}
            </li>
            <li className="flex items-center gap-2.5 break-all">
              <Mail className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              {h.email}
            </li>
          </ul>
        </aside>
      </div>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit hospital profile</DialogTitle>
            <DialogDescription>Keep your organisation and contact details up to date.</DialogDescription>
          </DialogHeader>
          <form id="hosp-profile-form" onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-2">
            <FormField id="hp-name" label="Hospital name" className="sm:col-span-2">
              <Input id="hp-name" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
            </FormField>
            <FormField id="hp-contact" label="Contact person">
              <Input id="hp-contact" value={form.contactPerson} onChange={(e) => setForm((p) => ({ ...p, contactPerson: e.target.value }))} />
            </FormField>
            <FormField id="hp-phone" label="Phone">
              <Input id="hp-phone" value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} />
            </FormField>
            <FormField id="hp-city" label="City">
              <NativeSelect
                id="hp-city"
                value={form.city}
                options={CITIES.includes(form.city) ? CITIES : [form.city, ...CITIES]}
                onChange={(e) => {
                  const c = e.target.value
                  setForm((p) => ({ ...p, city: c, ...(CITY_STATE[c] ? { state: CITY_STATE[c] } : {}) }))
                }}
              />
            </FormField>
            <FormField id="hp-state" label="State">
              <NativeSelect
                id="hp-state"
                value={form.state}
                options={STATES.includes(form.state) ? STATES : [form.state, ...STATES]}
                onChange={(e) => setForm((p) => ({ ...p, state: e.target.value }))}
              />
            </FormField>
            <FormField id="hp-type" label="Hospital type">
              <NativeSelect id="hp-type" value={form.type} options={HOSPITAL_TYPES} onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))} />
            </FormField>
            <FormField id="hp-dept" label="Department">
              <NativeSelect id="hp-dept" value={form.department} options={DEPARTMENTS} onChange={(e) => setForm((p) => ({ ...p, department: e.target.value }))} />
            </FormField>
            {error && <p className="text-xs text-destructive sm:col-span-2">{error}</p>}
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="hosp-profile-form" disabled={saving}>
              {saving ? 'Saving…' : 'Save profile'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
