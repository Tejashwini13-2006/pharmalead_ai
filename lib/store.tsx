'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { scoreLead } from './scoring'
import type {
  AppNotification,
  Availability,
  Employee,
  EmployeeRole,
  FollowUpType,
  Hospital,
  HospitalType,
  InquiryStatus,
  Lead,
  LeadSource,
  Opportunity,
  OpportunityStage,
  ProductInterest,
  SalesRep,
} from './types'

interface State {
  hydrated: boolean
  hospitals: Hospital[]
  reps: SalesRep[]
  employees: Employee[]
  leads: Lead[]
  opportunities: Opportunity[]
  notifications: AppNotification[]
  currentHospital: Hospital | null
  currentEmployee: Employee | null
}

type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string }

export interface InquiryInput {
  productInterest: ProductInterest
  department: string
  requirements: string
  expectedQuantity?: number
  additionalInfo?: string
}

export interface ManualLeadInput extends InquiryInput {
  hospitalName: string
  contactPerson: string
  email: string
  phone: string
  city: string
  state: string
  hospitalType: HospitalType
  source: LeadSource
}

export interface RepInput {
  name: string
  email: string
  phone: string
  city: string
  state: string
  territory: string[]
  products: ProductInterest[]
  segments: HospitalType[]
  capacity: number
  availability: Availability
}

export interface HospitalProfileInput {
  name: string
  contactPerson: string
  phone: string
  city: string
  state: string
  type: HospitalType
  department: string
}

interface Store extends State {
  refresh: () => Promise<void>
  registerHospital: (data: Omit<Hospital, 'id' | 'createdAt' | 'isSample'> & { password: string }) => Promise<Result>
  loginHospital: (email: string, password: string) => Promise<Result>
  logoutHospital: () => Promise<void>
  updateHospitalProfile: (data: HospitalProfileInput) => Promise<Result>
  submitInquiry: (data: InquiryInput) => Promise<Lead | null>
  addInquiryComment: (leadId: string, comment: string) => Promise<Result>
  loginEmployee: (email: string, password: string) => Promise<Result<Employee>>
  logoutEmployee: () => Promise<void>
  addLead: (data: ManualLeadInput) => Promise<Lead | null>
  setLeadStatus: (id: string, status: InquiryStatus) => Promise<void>
  updateLeadDetails: (id: string, fields: Partial<ManualLeadInput>) => Promise<Result>
  addLeadNote: (id: string, note: string) => Promise<Result>
  logLeadOutreach: (id: string, data: { channel: 'Call' | 'Email'; summary: string; markContacted?: boolean }) => Promise<Result>
  qualifyLead: (id: string) => Promise<void>
  assignLead: (leadId: string, repId: string) => Promise<void>
  setOpportunityStage: (oppId: string, stage: OpportunityStage) => Promise<void>
  scheduleFollowUp: (oppId: string, data: { date: string; type: FollowUpType; notes: string }) => Promise<void>
  completeFollowUp: (oppId: string, followUpId: string) => Promise<void>
  addEmployee: (data: { name: string; email: string; password: string; role: EmployeeRole; repId?: string }) => Promise<Result>
  toggleEmployeeActive: (id: string) => Promise<void>
  addRep: (data: RepInput) => Promise<Result<SalesRep>>
  updateRep: (id: string, data: Partial<RepInput>) => Promise<Result<SalesRep>>
  askAssistant: (data: {
    leadId: string
    action: 'ask' | 'refine'
    prompt: string
    draftType?: 'email' | 'call'
    currentDraft?: string
  }) => Promise<Result<{ reply: string; provider: string }>>
  markNotificationRead: (id: string) => Promise<void>
  markAllNotificationsRead: () => Promise<void>
}

const StoreContext = createContext<Store | null>(null)

const EMPTY_STATE: State = {
  hydrated: false,
  hospitals: [],
  reps: [],
  employees: [],
  leads: [],
  opportunities: [],
  notifications: [],
  currentHospital: null,
  currentEmployee: null,
}

async function apiJson<T>(url: string, init?: RequestInit): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    })
    const payload = (await res.json().catch(() => ({}))) as T & { error?: string }
    if (!res.ok) {
      return { ok: false, error: payload.error ?? 'Request failed.' }
    }
    return { ok: true, data: payload }
  } catch {
    return { ok: false, error: 'Network error. Please try again.' }
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>(EMPTY_STATE)

  const refresh = useCallback(async () => {
    const res = await apiJson<Omit<State, 'hydrated'>>('/api/bootstrap', { cache: 'no-store' })
    if (res.ok) {
      setState({ ...res.data, hydrated: true })
    } else {
      setState((s) => ({ ...s, hydrated: true }))
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const registerHospital: Store['registerHospital'] = async (data) => {
    const res = await apiJson<{ hospital: Hospital }>('/api/auth/hospital/register', {
      method: 'POST',
      body: JSON.stringify(data),
    })
    if (!res.ok) return { ok: false, error: res.error }
    return { ok: true }
  }

  const loginHospital: Store['loginHospital'] = async (email, password) => {
    const res = await apiJson<{ hospital: Hospital }>('/api/auth/hospital/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    if (!res.ok) return { ok: false, error: res.error }
    await refresh()
    return { ok: true }
  }

  const logoutHospital: Store['logoutHospital'] = async () => {
    await apiJson('/api/auth/hospital/logout', { method: 'POST' })
    await refresh()
  }

  const updateHospitalProfile: Store['updateHospitalProfile'] = async (data) => {
    const res = await apiJson<{ hospital: Hospital }>('/api/hospital/profile', {
      method: 'PATCH',
      body: JSON.stringify(data),
    })
    if (!res.ok) return { ok: false, error: res.error }
    setState((s) => ({
      ...s,
      currentHospital: res.data.hospital,
      hospitals: s.hospitals.map((h) => (h.id === res.data.hospital.id ? res.data.hospital : h)),
    }))
    return { ok: true }
  }

  const submitInquiry: Store['submitInquiry'] = async (data) => {
    const res = await apiJson<{ lead: Lead }>('/api/leads', {
      method: 'POST',
      body: JSON.stringify({ mode: 'hospital-inquiry', ...data }),
    })
    if (!res.ok) {
      toast.error(res.error)
      return null
    }
    setState((s) => ({ ...s, leads: [res.data.lead, ...s.leads] }))
    return res.data.lead
  }

  const addInquiryComment: Store['addInquiryComment'] = async (leadId, comment) => {
    const res = await apiJson<{ lead: Lead }>(`/api/hospital/inquiries/${leadId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ comment }),
    })
    if (!res.ok) return { ok: false, error: res.error }
    setState((s) => ({
      ...s,
      leads: s.leads.map((l) => (l.id === leadId ? res.data.lead : l)),
    }))
    return { ok: true }
  }

  const loginEmployee: Store['loginEmployee'] = async (email, password) => {
    const res = await apiJson<{ employee: Employee }>('/api/auth/employee/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    if (!res.ok) return { ok: false, error: res.error }
    await refresh()
    return { ok: true, data: res.data.employee }
  }

  const logoutEmployee: Store['logoutEmployee'] = async () => {
    await apiJson('/api/auth/employee/logout', { method: 'POST' })
    await refresh()
  }

  const addLead: Store['addLead'] = async (data) => {
    const res = await apiJson<{ lead: Lead; notifications?: AppNotification[] }>('/api/leads', {
      method: 'POST',
      body: JSON.stringify({ mode: 'manual', ...data }),
    })
    if (!res.ok) {
      toast.error(res.error)
      return null
    }
    setState((s) => ({
      ...s,
      leads: [res.data.lead, ...s.leads],
      notifications: res.data.notifications ?? s.notifications,
    }))
    return res.data.lead
  }

  const setLeadStatus: Store['setLeadStatus'] = async (id, status) => {
    const res = await apiJson<{ lead: Lead; opportunities: Opportunity[] }>(`/api/leads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    })
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    setState((s) => ({
      ...s,
      leads: s.leads.map((l) => (l.id === id ? res.data.lead : l)),
      opportunities: res.data.opportunities,
    }))
  }

  const updateLeadDetails: Store['updateLeadDetails'] = async (id, fields) => {
    const res = await apiJson<{ lead: Lead; opportunities: Opportunity[] }>(`/api/leads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ fields }),
    })
    if (!res.ok) return { ok: false, error: res.error }
    setState((s) => ({
      ...s,
      leads: s.leads.map((l) => (l.id === id ? res.data.lead : l)),
      opportunities: res.data.opportunities,
    }))
    return { ok: true }
  }

  const addLeadNote: Store['addLeadNote'] = async (id, note) => {
    const res = await apiJson<{ lead: Lead; opportunities: Opportunity[] }>(`/api/leads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ note }),
    })
    if (!res.ok) return { ok: false, error: res.error }
    setState((s) => ({
      ...s,
      leads: s.leads.map((l) => (l.id === id ? res.data.lead : l)),
      opportunities: res.data.opportunities,
    }))
    return { ok: true }
  }

  const logLeadOutreach: Store['logLeadOutreach'] = async (id, data) => {
    const res = await apiJson<{ lead: Lead; opportunities: Opportunity[] }>(`/api/leads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ outreach: data }),
    })
    if (!res.ok) return { ok: false, error: res.error }
    setState((s) => ({
      ...s,
      leads: s.leads.map((l) => (l.id === id ? res.data.lead : l)),
      opportunities: res.data.opportunities,
    }))
    return { ok: true }
  }

  const qualifyLead: Store['qualifyLead'] = async (id) => {
    const res = await apiJson<{ lead: Lead; opportunities: Opportunity[] }>(`/api/leads/${id}/qualify`, {
      method: 'POST',
    })
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    setState((s) => ({
      ...s,
      leads: s.leads.map((l) => (l.id === id ? res.data.lead : l)),
      opportunities: res.data.opportunities,
    }))
  }

  const assignLead: Store['assignLead'] = async (leadId, repId) => {
    const res = await apiJson<{ lead: Lead; opportunities: Opportunity[]; notifications: AppNotification[] }>(
      `/api/leads/${leadId}/assign`,
      {
        method: 'POST',
        body: JSON.stringify({ repId }),
      },
    )
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    setState((s) => ({
      ...s,
      leads: s.leads.map((l) => (l.id === leadId ? res.data.lead : l)),
      opportunities: res.data.opportunities,
      notifications: res.data.notifications,
    }))
  }

  const setOpportunityStage: Store['setOpportunityStage'] = async (oppId, stage) => {
    const res = await apiJson<{ lead: Lead | null; opportunities: Opportunity[] }>(`/api/opportunities/${oppId}`, {
      method: 'PATCH',
      body: JSON.stringify({ stage }),
    })
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    setState((s) => ({
      ...s,
      leads: res.data.lead ? s.leads.map((l) => (l.id === res.data.lead!.id ? res.data.lead! : l)) : s.leads,
      opportunities: res.data.opportunities,
    }))
  }

  const scheduleFollowUp: Store['scheduleFollowUp'] = async (oppId, data) => {
    const res = await apiJson<{ lead: Lead | null; opportunities: Opportunity[] }>(`/api/opportunities/${oppId}/follow-ups`, {
      method: 'POST',
      body: JSON.stringify(data),
    })
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    setState((s) => ({
      ...s,
      leads: res.data.lead ? s.leads.map((l) => (l.id === res.data.lead!.id ? res.data.lead! : l)) : s.leads,
      opportunities: res.data.opportunities,
    }))
  }

  const completeFollowUp: Store['completeFollowUp'] = async (oppId, followUpId) => {
    const res = await apiJson<{ lead: Lead | null; opportunities: Opportunity[] }>(
      `/api/opportunities/${oppId}/follow-ups/${followUpId}`,
      { method: 'PATCH' },
    )
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    setState((s) => ({
      ...s,
      leads: res.data.lead ? s.leads.map((l) => (l.id === res.data.lead!.id ? res.data.lead! : l)) : s.leads,
      opportunities: res.data.opportunities,
    }))
  }

  const addEmployee: Store['addEmployee'] = async (data) => {
    const res = await apiJson<{ employee: Employee }>('/api/employees', {
      method: 'POST',
      body: JSON.stringify(data),
    })
    if (!res.ok) return { ok: false, error: res.error }
    setState((s) => ({ ...s, employees: [...s.employees, res.data.employee] }))
    return { ok: true }
  }

  const toggleEmployeeActive: Store['toggleEmployeeActive'] = async (id) => {
    const res = await apiJson<{ employee: Employee }>(`/api/employees/${id}`, {
      method: 'PATCH',
    })
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    setState((s) => ({
      ...s,
      employees: s.employees.map((e) => (e.id === id ? res.data.employee : e)),
    }))
  }

  const addRep: Store['addRep'] = async (data) => {
    const res = await apiJson<{ rep: SalesRep }>('/api/reps', {
      method: 'POST',
      body: JSON.stringify(data),
    })
    if (!res.ok) return { ok: false, error: res.error }
    setState((s) => ({ ...s, reps: [...s.reps, res.data.rep].sort((a, b) => a.name.localeCompare(b.name)) }))
    return { ok: true, data: res.data.rep }
  }

  const updateRep: Store['updateRep'] = async (id, data) => {
    const res = await apiJson<{ rep: SalesRep }>(`/api/reps/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    })
    if (!res.ok) return { ok: false, error: res.error }
    setState((s) => ({
      ...s,
      reps: s.reps.map((r) => (r.id === id ? res.data.rep : r)),
    }))
    return { ok: true, data: res.data.rep }
  }

  const askAssistant: Store['askAssistant'] = async (data) => {
    const res = await apiJson<{ reply: string; provider: string }>('/api/assistant', {
      method: 'POST',
      body: JSON.stringify(data),
    })
    if (!res.ok) return { ok: false, error: res.error }
    return { ok: true, data: res.data }
  }

  const markNotificationRead = useCallback(async (id: string) => {
    const res = await apiJson(`/api/notifications/${id}`, { method: 'PATCH' })
    if (res.ok) {
      setState((s) => ({
        ...s,
        notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
      }))
    }
  }, [])

  const markAllNotificationsRead = useCallback(async () => {
    const res = await apiJson('/api/notifications/read-all', { method: 'POST' })
    if (res.ok) {
      setState((s) => ({
        ...s,
        notifications: s.notifications.map((n) => ({ ...n, read: true })),
      }))
    }
  }, [])

  const value: Store = {
    ...state,
    refresh,
    registerHospital,
    loginHospital,
    logoutHospital,
    updateHospitalProfile,
    submitInquiry,
    addInquiryComment,
    loginEmployee,
    logoutEmployee,
    addLead,
    setLeadStatus,
    updateLeadDetails,
    addLeadNote,
    logLeadOutreach,
    qualifyLead,
    assignLead,
    setOpportunityStage,
    scheduleFollowUp,
    completeFollowUp,
    addEmployee,
    toggleEmployeeActive,
    addRep,
    updateRep,
    askAssistant,
    markNotificationRead,
    markAllNotificationsRead,
  }

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used inside StoreProvider')
  return ctx
}

export function useScoredLeads(leads: Lead[]) {
  return useMemo(() => leads.map((l) => ({ lead: l, score: scoreLead(l) })), [leads])
}
