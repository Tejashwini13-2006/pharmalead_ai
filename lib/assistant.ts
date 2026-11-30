import { findIntentSignals, type LeadScore } from './scoring'
import type { Lead, ProductInterest } from './types'

const TALKING_POINTS: Record<ProductInterest, string[]> = {
  'Oncology Diagnostics': ['Validated IHC and molecular panels with fast turnaround', 'On-site training for pathology staff', 'Bundled reagent supply contracts'],
  'Cardiology Therapeutics': ['Guideline-aligned portfolio for ACS and heart failure', 'Cold-chain assured distribution', 'Clinical education sessions for cardiology teams'],
  'Diabetes Care': ['Complete range from oral agents to insulin devices', 'Patient adherence and education programmes', 'Flexible monthly supply schedules'],
  'Critical Care & Antibiotics': ['Reserve and broad-spectrum antibiotics with stewardship support', 'Emergency 24-hour replenishment', 'ICU protocol consultation'],
  'Vaccines & Immunology': ['WHO-prequalified vaccines with temperature monitoring', 'Support for immunisation camps', 'Batch traceability documentation'],
  'Respiratory Care': ['Inhalers, nebulisation and ventilator consumables', 'Seasonal demand planning', 'Device technique training'],
  Neurology: ['Anti-epileptic and neuro-critical portfolio', 'Specialist medical liaison access', 'Patient support programmes'],
  'General Medicines': ['Broad formulary coverage at competitive rates', 'Consolidated invoicing', 'Reliable monthly replenishment'],
}

export function buildAssistantBrief(lead: Lead, score: LeadScore, repName: string) {
  const firstName = lead.contactPerson.replace(/^(Dr\.?|Mr\.?|Ms\.?|Mrs\.?)\s+/i, '').split(' ')[0]
  const salutation = lead.contactPerson.startsWith('Dr') ? `Dr. ${lead.contactPerson.split(' ').slice(-1)[0]}` : firstName
  const signals = findIntentSignals(lead)
  const points = TALKING_POINTS[lead.productInterest]

  const summary = `${lead.hospitalName} (${lead.hospitalType}, ${lead.city}) is enquiring about ${lead.productInterest} for its ${lead.department} department. Prototype score ${score.total}/100 — ${score.priority} priority.${signals.length ? ` Buying signals detected: ${signals.join(', ')}.` : ''}`

  const questions = [
    `What volumes does the ${lead.department} department consume each month today?`,
    'Who else is involved in the purchase decision (procurement, pharmacy committee, finance)?',
    'Is there an active tender or a budget cycle we should align with?',
    'Which supplier do you currently use, and what would you like to improve?',
    !lead.expectedQuantity ? 'Could you share an expected quantity so we can prepare accurate pricing?' : 'Would a phased supply schedule work for the quantity you mentioned?',
  ]

  const email = `Subject: ${lead.productInterest} — next steps for ${lead.hospitalName} (${lead.reference})

Dear ${salutation},

Thank you for your inquiry regarding ${lead.productInterest.toLowerCase()} for ${lead.hospitalName}. I'm ${repName}, and I'll be your point of contact.

Based on your requirements, I'd like to share how we can help:
${points.map((p) => `• ${p}`).join('\n')}

Could we schedule a 20-minute call this week to understand your ${lead.department.toLowerCase()} team's needs in more detail${lead.expectedQuantity ? ` and discuss pricing for around ${lead.expectedQuantity.toLocaleString('en-IN')} units` : ''}?

Warm regards,
${repName}
PharmaLead AI`

  const call = `Opening: "Good morning ${salutation}, this is ${repName} from PharmaLead, following up on your ${lead.productInterest} inquiry, reference ${lead.reference}. Is this a good time for five minutes?"

Context: Confirm their requirement — "${lead.requirements.slice(0, 140)}${lead.requirements.length > 140 ? '…' : ''}"

Value: ${points[0]}. ${points[1]}.

Close: Offer a product demo or sample kit and agree on a follow-up date.`

  return { summary, questions, email, call, points, nextAction: score.nextAction }
}

export function answerAssistantQuestion(lead: Lead, score: LeadScore, repName: string, question: string): string {
  const q = question.trim().toLowerCase()
  const signals = findIntentSignals(lead)
  const points = TALKING_POINTS[lead.productInterest]

  if (q.includes('score') || q.includes('why') || q.includes('priority') || q.includes('qualif')) {
    const top = [...score.factors].sort((a, b) => b.points / b.max - a.points / a.max).slice(0, 3)
    return [
      `${lead.hospitalName} scored ${score.total}/100 (${score.priority} priority).`,
      `Top drivers: ${top.map((f) => `${f.label} (${f.points}/${f.max} — ${f.detail})`).join('; ')}.`,
      score.gaps.length ? `Gaps to clarify: ${score.gaps.join('; ')}.` : 'No major qualification gaps detected.',
      `Recommended next step: ${score.nextAction}`,
    ].join('\n\n')
  }

  if (q.includes('objection') || q.includes('price') || q.includes('pricing') || q.includes('discount') || q.includes('competitor')) {
    return [
      `Pricing & Objection Strategy for ${lead.hospitalName} (${lead.hospitalType}):`,
      `• Anchor value on ${points[0]} and ${points[1].toLowerCase()}.`,
      lead.expectedQuantity
        ? `• With ~${lead.expectedQuantity.toLocaleString('en-IN')} units/month, propose tiered rate-contract slabs or quarterly supply commitments rather than flat discounting.`
        : '• Ask for monthly volume commitments before quoting bulk slab rates.',
      '• If they mention an incumbent supplier, ask about turnaround delays, cold-chain documentation, or stock-outs to position PharmaLead as a reliable secondary or primary partner.',
    ].join('\n')
  }

  if (q.includes('tender') || q.includes('contract') || q.includes('budget') || q.includes('intent')) {
    return signals.length
      ? `Buying signals detected in this inquiry: ${signals.join(', ')}. Align with ${lead.contactPerson} on tender submission timelines, formulary approval requirements, and compliance documentation this week.`
      : `No explicit tender or budget keywords were detected in "${lead.requirements.slice(0, 100)}…". During your call, confirm whether procurement goes through a formal tender, rate contract, or direct purchase order.`
  }

  if (q.includes('next') || q.includes('action') || q.includes('plan') || q.includes('follow')) {
    return [
      `Action plan for ${repName} on ${lead.hospitalName}:`,
      `1. ${score.nextAction}`,
      `2. Share 2–3 product highlights: ${points.slice(0, 2).join('; ')}.`,
      `3. Confirm monthly consumption in ${lead.department} and decision-makers (procurement + pharmacy committee).`,
    ].join('\n')
  }

  return [
    `Brief for ${lead.hospitalName} (${lead.city}, ${lead.department}):`,
    `• Product focus: ${lead.productInterest} — ${points[0]}.`,
    `• Lead score: ${score.total}/100 (${score.priority} priority)${signals.length ? ` with signals: ${signals.join(', ')}` : ''}.`,
    `• Suggested next step: ${score.nextAction}`,
  ].join('\n')
}

export function refineAssistantDraft(
  lead: Lead,
  score: LeadScore,
  repName: string,
  draftType: 'email' | 'call',
  currentDraft: string,
  instruction: string,
): string {
  const instr = instruction.trim().toLowerCase()
  const base = buildAssistantBrief(lead, score, repName)
  const points = TALKING_POINTS[lead.productInterest]
  const salutation = lead.contactPerson.startsWith('Dr') ? `Dr. ${lead.contactPerson.split(' ').slice(-1)[0]}` : lead.contactPerson.split(' ')[0]

  if (instr.includes('short') || instr.includes('concise') || instr.includes('brief')) {
    if (draftType === 'email') {
      return `Subject: ${lead.productInterest} inquiry — ${lead.hospitalName} (${lead.reference})

Dear ${salutation},

I'm ${repName} from PharmaLead, following up on your ${lead.productInterest.toLowerCase()} inquiry (${lead.reference}). We can support your ${lead.department.toLowerCase()} team with ${points[0].toLowerCase()}.

Are you available for a brief 15-minute call this week${lead.expectedQuantity ? ` to discuss supply for ~${lead.expectedQuantity.toLocaleString('en-IN')} units` : ''}?

Best regards,
${repName}`
    }
    return `Hi ${salutation}, ${repName} here from PharmaLead regarding your ${lead.productInterest} inquiry (${lead.reference}). We'd love to share ${points[0].toLowerCase()} and confirm your monthly ${lead.department} volume. Can we schedule a 15-minute demo this week?`
  }

  if (instr.includes('urgent') || instr.includes('fast') || instr.includes('priority')) {
    const note =
      draftType === 'email'
        ? '\n\nGiven your timeline, we can prioritize sample dispatch and expedited commercial pricing within 24 hours.'
        : '\n\nUrgency note: Offer 24-hour expedited quotation and priority onboarding for immediate supply.'
    return `${currentDraft.trim()}${note}`
  }

  if (instr.includes('price') || instr.includes('pricing') || instr.includes('roi') || instr.includes('commercial') || instr.includes('quote')) {
    const pricingLine = lead.expectedQuantity
      ? `Based on your indicative volume of ${lead.expectedQuantity.toLocaleString('en-IN')} units, we can offer structured annual rate-contract pricing and consolidated invoicing.`
      : 'Once you share your estimated monthly volume, we will prepare tiered rate-contract pricing and sample kits.'
    if (draftType === 'email') {
      return `${currentDraft.trim()}\n\n${pricingLine}`
    }
    return `${currentDraft.trim()}\n\nCommercial hook: ${pricingLine}`
  }

  if (instr.includes('formal') || instr.includes('executive')) {
    if (draftType === 'email') {
      return `Subject: Institutional Partnership Proposal — ${lead.productInterest} (${lead.reference})

Respected ${salutation},

Thank you for reaching out to PharmaLead AI regarding ${lead.productInterest} for ${lead.hospitalName}. As your dedicated representative, I would be pleased to arrange a formal product briefing and commercial proposal for your ${lead.department} and procurement teams.

Key capabilities include:
${points.map((p) => `• ${p}`).join('\n')}

Kindly let us know a convenient slot for an introductory discussion this week.

Sincerely,
${repName}
PharmaLead AI`
    }
    return base.call
  }

  // Custom instruction appended cleanly to the draft
  const cleanInstr = instruction.trim()
  return `${currentDraft.trim()}\n\n[Tailored note: ${cleanInstr.charAt(0).toUpperCase() + cleanInstr.slice(1)} — ${points[2]}]`
}
