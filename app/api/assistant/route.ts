import { NextResponse } from 'next/server'
import { answerAssistantQuestion, buildAssistantBrief, refineAssistantDraft } from '@/lib/assistant'
import { scoreLead } from '@/lib/scoring'
import { getEmployeeSession } from '@/lib/server/auth'
import { getDb, getLeadWithActivity, rowToRep } from '@/lib/server/db'

async function callGeminiIfConfigured(prompt: string): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) return null

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
      },
    )
    if (!res.ok) return null
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
    }
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim()
    return text || null
  } catch {
    return null
  }
}

export async function POST(request: Request) {
  try {
    const employee = await getEmployeeSession()
    if (!employee) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = (await request.json()) as Record<string, unknown>
    const leadId = String(body.leadId ?? '').trim()
    const action = String(body.action ?? 'ask') as 'ask' | 'refine'
    const prompt = String(body.prompt ?? '').trim()
    const draftType = (body.draftType === 'call' ? 'call' : 'email') as 'email' | 'call'
    const currentDraft = String(body.currentDraft ?? '')

    if (!leadId) return NextResponse.json({ error: 'Lead ID is required.' }, { status: 400 })
    if (!prompt) return NextResponse.json({ error: 'Enter a question or refinement instruction.' }, { status: 400 })

    const db = getDb()
    const lead = getLeadWithActivity(db, leadId)
    if (!lead) return NextResponse.json({ error: 'Lead not found.' }, { status: 404 })
    if (employee.role === 'Sales Representative' && lead.assignedRepId !== employee.repId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const repRow = lead.assignedRepId
      ? (db.prepare('SELECT * FROM sales_reps WHERE id = ?').get(lead.assignedRepId) as Record<string, unknown> | undefined)
      : undefined
    const repName = repRow ? rowToRep(repRow).name : employee.name
    const score = scoreLead(lead)
    const brief = buildAssistantBrief(lead, score, repName)

    const contextPrompt =
      action === 'refine'
        ? `You are a pharmaceutical B2B sales assistant. Refine the following ${draftType} draft for ${lead.hospitalName} (${lead.hospitalType}, ${lead.city}, ${lead.department}, product: ${lead.productInterest}, score: ${score.total}/100) according to this instruction: "${prompt}".\n\nCurrent draft:\n${currentDraft}\n\nReturn only the updated ${draftType} draft.`
        : `You are a pharmaceutical B2B sales assistant. Answer this sales rep question concisely for ${lead.hospitalName} (${lead.hospitalType}, ${lead.city}, ${lead.department}, product: ${lead.productInterest}, expected quantity: ${lead.expectedQuantity ?? 'not stated'}, score: ${score.total}/100, summary: ${brief.summary}).\n\nQuestion: ${prompt}`

    const geminiText = await callGeminiIfConfigured(contextPrompt)
    if (geminiText) {
      return NextResponse.json({ reply: geminiText, provider: 'gemini' })
    }

    const fallback =
      action === 'refine'
        ? refineAssistantDraft(lead, score, repName, draftType, currentDraft || (draftType === 'email' ? brief.email : brief.call), prompt)
        : answerAssistantQuestion(lead, score, repName, prompt)

    return NextResponse.json({ reply: fallback, provider: 'rule-based' })
  } catch (err) {
    console.error('Assistant request failed:', err)
    return NextResponse.json({ error: 'Failed to generate assistant response.' }, { status: 500 })
  }
}
