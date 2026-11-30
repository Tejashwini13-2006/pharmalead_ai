'use client'

import { useState } from 'react'
import { Send } from 'lucide-react'
import { toast } from 'sonner'
import { StatusBadge } from '@/components/common/badges'
import { InquiryTimeline } from '@/components/hospital/inquiry-timeline'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { formatDate, formatDateTime } from '@/lib/format'
import { useStore } from '@/lib/store'
import type { Lead } from '@/lib/types'

export function InquiryList({ inquiries, emptyText }: { inquiries: Lead[]; emptyText: string }) {
  const { addInquiryComment } = useStore()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [comment, setComment] = useState('')
  const [sending, setSending] = useState(false)
  const selected = inquiries.find((i) => i.id === selectedId) ?? null

  if (!inquiries.length) {
    return <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">{emptyText}</p>
  }

  async function handleComment(e: React.FormEvent) {
    e.preventDefault()
    if (!selected || comment.trim().length < 3) return
    setSending(true)
    const res = await addInquiryComment(selected.id, comment.trim())
    setSending(false)
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    setComment('')
    toast.success('Follow-up comment sent')
  }

  return (
    <>
      <div className="overflow-hidden rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">Reference</th>
              <th scope="col" className="px-4 py-3 font-medium">Product interest</th>
              <th scope="col" className="hidden px-4 py-3 font-medium md:table-cell">Department</th>
              <th scope="col" className="hidden px-4 py-3 font-medium sm:table-cell">Submitted</th>
              <th scope="col" className="px-4 py-3 font-medium">Status</th>
              <th scope="col" className="px-4 py-3 font-medium"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {inquiries.map((i) => (
              <tr key={i.id} className="transition-colors hover:bg-muted/40">
                <td className="px-4 py-3 font-mono text-xs font-medium text-navy">{i.reference}</td>
                <td className="px-4 py-3 font-medium">{i.productInterest}</td>
                <td className="hidden px-4 py-3 text-muted-foreground md:table-cell">{i.department}</td>
                <td className="hidden px-4 py-3 text-muted-foreground sm:table-cell">{formatDate(i.createdAt)}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={i.status} />
                </td>
                <td className="px-4 py-3 text-right">
                  <button type="button" onClick={() => setSelectedId(i.id)} className="text-sm font-medium text-teal hover:underline">
                    Track
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Dialog
        open={!!selected}
        onOpenChange={(o) => {
          if (!o) {
            setSelectedId(null)
            setComment('')
          }
        }}
      >
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>{selected.reference}</DialogTitle>
                <DialogDescription>
                  {selected.productInterest} · {selected.department}
                </DialogDescription>
              </DialogHeader>
              <InquiryTimeline status={selected.status} />
              <dl className="grid gap-3 rounded-lg bg-muted/50 p-3 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">Requirements</dt>
                  <dd className="mt-0.5 leading-relaxed">{selected.requirements}</dd>
                </div>
                {selected.expectedQuantity ? (
                  <div>
                    <dt className="text-xs text-muted-foreground">Expected quantity</dt>
                    <dd className="mt-0.5">{selected.expectedQuantity.toLocaleString('en-IN')} units</dd>
                  </div>
                ) : null}
                <div>
                  <dt className="text-xs text-muted-foreground">Last updated</dt>
                  <dd className="mt-0.5">{formatDate(selected.updatedAt)}</dd>
                </div>
              </dl>

              <div className="flex flex-col gap-3">
                <h3 className="text-sm font-semibold">Activity &amp; updates</h3>
                <ol className="flex flex-col gap-2.5 border-l pl-4">
                  {selected.activity
                    .filter((a) => !a.internal)
                    .map((a) => (
                      <li key={a.id} className="relative text-sm">
                        <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-card bg-teal" aria-hidden="true" />
                        <p>{a.message}</p>
                        <p className="text-xs text-muted-foreground">
                          {a.actor} · {formatDateTime(a.at)}
                        </p>
                      </li>
                    ))}
                </ol>
                <form onSubmit={handleComment} className="flex gap-2">
                  <Input
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Add a follow-up comment or question…"
                    aria-label="Follow-up comment"
                  />
                  <Button type="submit" size="sm" disabled={sending || comment.trim().length < 3}>
                    <Send data-icon="inline-start" aria-hidden="true" />
                    {sending ? 'Sending…' : 'Send'}
                  </Button>
                </form>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
