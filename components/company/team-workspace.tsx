'use client'

import { useState } from 'react'
import { Pencil, Plus, ShieldCheck, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { AvailabilityBadge } from '@/components/common/badges'
import { FormField } from '@/components/common/form-field'
import { NativeSelect } from '@/components/common/native-select'
import { PageHeader } from '@/components/common/page-header'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { CITIES, CITY_STATE, HOSPITAL_TYPES, PRODUCTS, ROLES, STATES } from '@/lib/constants'
import { formatDate } from '@/lib/format'
import { useStore } from '@/lib/store'
import type { Availability, EmployeeRole, HospitalType, ProductInterest, SalesRep } from '@/lib/types'
import { cn } from '@/lib/utils'

const EMPTY_EMP = { name: '', email: '', password: '', role: 'Sales Representative', repId: '' }
const AVAILABILITIES: Availability[] = ['Available', 'Busy', 'On Leave']

interface RepFormState {
  name: string
  email: string
  phone: string
  city: string
  state: string
  territoryText: string
  products: ProductInterest[]
  segments: HospitalType[]
  capacity: string
  availability: Availability
}

const EMPTY_REP: RepFormState = {
  name: '',
  email: '',
  phone: '',
  city: 'Bengaluru',
  state: 'Karnataka',
  territoryText: 'Bengaluru',
  products: ['General Medicines'],
  segments: ['Multispecialty Hospital', 'General Hospital'],
  capacity: '8',
  availability: 'Available',
}

function repToForm(rep: SalesRep): RepFormState {
  return {
    name: rep.name,
    email: rep.email,
    phone: rep.phone,
    city: rep.city,
    state: rep.state,
    territoryText: rep.territory.join(', '),
    products: rep.products,
    segments: rep.segments,
    capacity: String(rep.capacity),
    availability: rep.availability,
  }
}

export function TeamWorkspace() {
  const { employees, reps, currentEmployee, addEmployee, toggleEmployeeActive, addRep, updateRep } = useStore()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_EMP)
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const [repDialogOpen, setRepDialogOpen] = useState(false)
  const [editingRep, setEditingRep] = useState<SalesRep | null>(null)
  const [repForm, setRepForm] = useState<RepFormState>(EMPTY_REP)
  const [repSubmitting, setRepSubmitting] = useState(false)
  const [repErrors, setRepErrors] = useState<Record<string, string>>({})

  const isAdmin = currentEmployee?.role === 'Administrator'

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (form.name.trim().length < 2) next.name = 'Enter a full name.'
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) next.email = 'Enter a valid email.'
    if (form.password.length < 8) next.password = 'Use at least 8 characters.'
    if (form.role === 'Sales Representative' && !form.repId) next.repId = 'Link a representative profile.'
    setErrors(next)
    if (Object.keys(next).length) return
    setSubmitting(true)
    const res = await addEmployee({
      name: form.name.trim(),
      email: form.email.trim(),
      password: form.password,
      role: form.role as EmployeeRole,
      repId: form.role === 'Sales Representative' ? form.repId : undefined,
    })
    setSubmitting(false)
    if (!res.ok) {
      setErrors({ email: res.error })
      return
    }
    toast.success('Employee account created')
    setForm(EMPTY_EMP)
    setOpen(false)
  }

  function openCreateRep() {
    setEditingRep(null)
    setRepForm(EMPTY_REP)
    setRepErrors({})
    setRepDialogOpen(true)
  }

  function openEditRep(rep: SalesRep) {
    setEditingRep(rep)
    setRepForm(repToForm(rep))
    setRepErrors({})
    setRepDialogOpen(true)
  }

  function toggleProduct(p: ProductInterest) {
    setRepForm((prev) => ({
      ...prev,
      products: prev.products.includes(p) ? prev.products.filter((x) => x !== p) : [...prev.products, p],
    }))
  }

  function toggleSegment(s: HospitalType) {
    setRepForm((prev) => ({
      ...prev,
      segments: prev.segments.includes(s) ? prev.segments.filter((x) => x !== s) : [...prev.segments, s],
    }))
  }

  async function submitRep(e: React.FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (repForm.name.trim().length < 2) next.name = 'Enter full name.'
    if (!/^\S+@\S+\.\S+$/.test(repForm.email.trim())) next.email = 'Enter a valid email.'
    if (!repForm.phone.trim()) next.phone = 'Enter a phone number.'
    if (!repForm.city.trim()) next.city = 'Select a city.'
    if (!repForm.state.trim()) next.state = 'Select a state.'
    if (repForm.products.length === 0) next.products = 'Select at least one product.'
    if (repForm.segments.length === 0) next.segments = 'Select at least one segment.'
    const cap = Number(repForm.capacity)
    if (!Number.isInteger(cap) || cap < 1 || cap > 50) next.capacity = 'Enter capacity between 1 and 50.'
    setRepErrors(next)
    if (Object.keys(next).length) return

    const territory = repForm.territoryText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)

    const payload = {
      name: repForm.name.trim(),
      email: repForm.email.trim().toLowerCase(),
      phone: repForm.phone.trim(),
      city: repForm.city.trim(),
      state: repForm.state.trim(),
      territory: territory.length ? territory : [repForm.city.trim()],
      products: repForm.products,
      segments: repForm.segments,
      capacity: cap,
      availability: repForm.availability,
    }

    setRepSubmitting(true)
    const res = editingRep ? await updateRep(editingRep.id, payload) : await addRep(payload)
    setRepSubmitting(false)
    if (!res.ok) {
      setRepErrors({ form: res.error })
      return
    }
    toast.success(editingRep ? 'Representative profile updated' : 'Representative added')
    setRepDialogOpen(false)
  }

  return (
    <>
      <PageHeader
        title="Team & access"
        description="Role-based access: administrators manage accounts and representative profiles, managers oversee all leads, representatives see their own."
        actions={
          isAdmin && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={openCreateRep}>
                <Plus data-icon="inline-start" aria-hidden="true" />
                Add representative
              </Button>
              <Button onClick={() => setOpen(true)}>
                <UserPlus data-icon="inline-start" aria-hidden="true" />
                Add employee
              </Button>
            </div>
          )
        }
      />
      {!isAdmin && (
        <p className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm text-muted-foreground">
          <ShieldCheck className="size-4" aria-hidden="true" />
          Only administrators can create or edit accounts and representative profiles.
        </p>
      )}
      <section aria-labelledby="emp-h" className="flex flex-col gap-3">
        <h2 id="emp-h" className="font-semibold">Employee accounts</h2>
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Name</th>
                <th scope="col" className="px-4 py-3 font-medium">Role</th>
                <th scope="col" className="px-4 py-3 font-medium">Created</th>
                <th scope="col" className="px-4 py-3 font-medium">Status</th>
                <th scope="col" className="px-4 py-3 font-medium"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {employees.map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium">{e.name}</p>
                    <p className="text-xs text-muted-foreground">{e.email}</p>
                  </td>
                  <td className="px-4 py-3">{e.role}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(e.createdAt)}</td>
                  <td className="px-4 py-3">
                    <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', e.active ? 'bg-success/10 text-success' : 'bg-muted text-muted-foreground')}>
                      {e.active ? 'Active' : 'Deactivated'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {isAdmin && e.id !== currentEmployee?.id && (
                      <Button size="sm" variant="ghost" onClick={() => void toggleEmployeeActive(e.id)}>
                        {e.active ? 'Deactivate' : 'Reactivate'}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section aria-labelledby="reps-h" className="flex flex-col gap-3">
        <h2 id="reps-h" className="font-semibold">Sales representative profiles</h2>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {reps.map((r) => (
            <div key={r.id} className="flex flex-col gap-2.5 rounded-xl border bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium">{r.name}</p>
                <div className="flex items-center gap-1.5">
                  <AvailabilityBadge availability={r.availability} />
                  {isAdmin && (
                    <Button type="button" size="icon-xs" variant="ghost" aria-label={`Edit ${r.name}`} onClick={() => openEditRep(r)}>
                      <Pencil className="size-3.5" />
                    </Button>
                  )}
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                {r.city}, {r.state} · Capacity {r.capacity}
              </p>
              <p className="text-xs">
                <span className="text-muted-foreground">Territory: </span>
                {r.territory.join(', ')}
              </p>
              <p className="text-xs">
                <span className="text-muted-foreground">Products: </span>
                {r.products.join(', ')}
              </p>
              <p className="text-xs">
                <span className="text-muted-foreground">Segments: </span>
                {r.segments.join(', ')}
              </p>
              {isAdmin && (
                <div className="mt-auto flex items-center justify-between gap-2 border-t pt-2.5">
                  <span className="text-xs text-muted-foreground">Availability</span>
                  <NativeSelect
                    aria-label={`Availability for ${r.name}`}
                    value={r.availability}
                    options={AVAILABILITIES}
                    className="h-7 w-32 text-xs"
                    onChange={async (e) => {
                      const nextAvail = e.target.value as Availability
                      const res = await updateRep(r.id, { availability: nextAvail })
                      if (res.ok) toast.success(`${r.name} marked ${nextAvail}`)
                      else toast.error(res.error)
                    }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add employee</DialogTitle>
            <DialogDescription>Saved to the local SQLite database with encrypted password hashing.</DialogDescription>
          </DialogHeader>
          <form id="emp-form" onSubmit={submit} noValidate className="grid gap-4">
            <FormField id="emp-name" label="Full name" error={errors.name}>
              <Input id="emp-name" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
            </FormField>
            <FormField id="emp-email" label="Work email" error={errors.email}>
              <Input id="emp-email" type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} />
            </FormField>
            <FormField id="emp-pass" label="Temporary password" error={errors.password}>
              <Input id="emp-pass" type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))} />
            </FormField>
            <FormField id="emp-role" label="Role">
              <NativeSelect id="emp-role" value={form.role} options={ROLES} onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))} />
            </FormField>
            {form.role === 'Sales Representative' && (
              <FormField id="emp-rep" label="Representative profile" error={errors.repId}>
                <NativeSelect
                  id="emp-rep"
                  value={form.repId}
                  placeholder="Select a profile"
                  options={reps.map((r) => ({ value: r.id, label: `${r.name} · ${r.city}` }))}
                  onChange={(e) => setForm((p) => ({ ...p, repId: e.target.value }))}
                />
              </FormField>
            )}
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="emp-form" disabled={submitting}>
              {submitting ? 'Creating…' : 'Create account'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={repDialogOpen} onOpenChange={setRepDialogOpen}>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingRep ? `Edit ${editingRep.name}` : 'Add sales representative'}</DialogTitle>
            <DialogDescription>Configure territory, product specializations, hospital segments, capacity and availability.</DialogDescription>
          </DialogHeader>
          <form id="rep-form" onSubmit={submitRep} noValidate className="grid gap-4 sm:grid-cols-2">
            <FormField id="rep-name" label="Full name" error={repErrors.name}>
              <Input id="rep-name" value={repForm.name} onChange={(e) => setRepForm((p) => ({ ...p, name: e.target.value }))} />
            </FormField>
            <FormField id="rep-email" label="Work email" error={repErrors.email}>
              <Input id="rep-email" type="email" value={repForm.email} onChange={(e) => setRepForm((p) => ({ ...p, email: e.target.value }))} />
            </FormField>
            <FormField id="rep-phone" label="Phone" error={repErrors.phone}>
              <Input id="rep-phone" value={repForm.phone} onChange={(e) => setRepForm((p) => ({ ...p, phone: e.target.value }))} placeholder="+91 98860 11009" />
            </FormField>
            <FormField id="rep-cap" label="Lead capacity" error={repErrors.capacity}>
              <Input
                id="rep-cap"
                inputMode="numeric"
                value={repForm.capacity}
                onChange={(e) => setRepForm((p) => ({ ...p, capacity: e.target.value.replace(/\D/g, '').slice(0, 2) }))}
              />
            </FormField>
            <FormField id="rep-city" label="Base city" error={repErrors.city}>
              <NativeSelect
                id="rep-city"
                value={repForm.city}
                options={CITIES.includes(repForm.city) ? CITIES : [repForm.city, ...CITIES]}
                onChange={(e) => {
                  const c = e.target.value
                  setRepForm((p) => ({ ...p, city: c, ...(CITY_STATE[c] ? { state: CITY_STATE[c] } : {}) }))
                }}
              />
            </FormField>
            <FormField id="rep-state" label="State" error={repErrors.state}>
              <NativeSelect
                id="rep-state"
                value={repForm.state}
                options={STATES.includes(repForm.state) ? STATES : [repForm.state, ...STATES]}
                onChange={(e) => setRepForm((p) => ({ ...p, state: e.target.value }))}
              />
            </FormField>
            <FormField id="rep-territory" label="Territory cities" hint="Comma-separated (e.g. Bengaluru, Mysuru)">
              <Input id="rep-territory" value={repForm.territoryText} onChange={(e) => setRepForm((p) => ({ ...p, territoryText: e.target.value }))} />
            </FormField>
            <FormField id="rep-avail" label="Availability">
              <NativeSelect
                id="rep-avail"
                value={repForm.availability}
                options={AVAILABILITIES}
                onChange={(e) => setRepForm((p) => ({ ...p, availability: e.target.value as Availability }))}
              />
            </FormField>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-sm font-medium">Product specializations</span>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {PRODUCTS.map((p) => (
                  <label key={p} className="flex items-center gap-2 text-xs">
                    <input type="checkbox" checked={repForm.products.includes(p)} onChange={() => toggleProduct(p)} className="accent-teal" />
                    {p}
                  </label>
                ))}
              </div>
              {repErrors.products && <p className="text-xs text-destructive">{repErrors.products}</p>}
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-sm font-medium">Hospital segments</span>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {HOSPITAL_TYPES.map((s) => (
                  <label key={s} className="flex items-center gap-2 text-xs">
                    <input type="checkbox" checked={repForm.segments.includes(s)} onChange={() => toggleSegment(s)} className="accent-teal" />
                    {s}
                  </label>
                ))}
              </div>
              {repErrors.segments && <p className="text-xs text-destructive">{repErrors.segments}</p>}
            </div>
            {repErrors.form && <p className="text-xs text-destructive sm:col-span-2">{repErrors.form}</p>}
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRepDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="rep-form" disabled={repSubmitting}>
              {repSubmitting ? 'Saving…' : editingRep ? 'Save changes' : 'Add representative'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
