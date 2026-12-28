// One issue, open for reading and editing. Text saves as you type; Escape in the title puts the old one back.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { Change } from './changes'
import { Face, Icon, PriorityIcon, StatusIcon } from './icons'
import { labelName, personName, priorityName, statusName, type Issue } from './model'
import type { PickField } from './Picker'

export function ago(then: number, now = Date.now()): string {
  const m = Math.round((now - then) / 60_000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  if (m < 1440) return `${Math.round(m / 60)} h ago`
  return new Date(then).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

/** What happened to one issue, newest first, read from the same changes that undo uses. */
export function story(log: readonly Change[], id: string): { at: number; what: string }[] {
  const out: { at: number; what: string }[] = []
  for (const c of log) for (const s of c.steps) {
    if (s.kind === 'add' && s.issue.id === id) out.push({ at: c.at, what: 'Created' })
    if (s.kind !== 'edit' || s.id !== id) continue
    const t = s.to
    const what = t.status !== undefined ? `Moved to ${statusName(t.status)}` : t.priority !== undefined ? `Priority set to ${priorityName(t.priority)}`
      : t.assignee !== undefined ? `Given to ${personName(t.assignee)}` : t.labels !== undefined ? `Labels: ${t.labels.map(labelName).join(', ') || 'none'}`
        : t.title !== undefined ? 'Title edited' : t.body !== undefined ? 'Description edited' : null
    if (!what) continue
    if (out.at(-1)?.what === what && c.at - out.at(-1)!.at < 60_000) out[out.length - 1].at = c.at
    else out.push({ at: c.at, what })
  }
  return out.reverse()
}

function Grow({ value, onChange, className, label, placeholder, onKeyDown, box }: {
  value: string; onChange: (v: string) => void; className: string; label: string; placeholder?: string
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void; box?: RefObject<HTMLTextAreaElement | null>
}) {
  const own = useRef<HTMLTextAreaElement>(null), ref = box ?? own
  useLayoutEffect(() => { const el = ref.current!; el.style.height = '0'; el.style.height = `${el.scrollHeight}px` }, [value, ref])
  return <textarea ref={ref} rows={1} className={className} aria-label={label} placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} onKeyDown={onKeyDown} />
}

export function Detail({ issue, log, onTitle, onBody, onPick, onDelete, onClose, onCopy }: {
  issue: Issue; log: readonly Change[]
  onTitle: (t: string) => void; onBody: (t: string) => void; onPick: (field: PickField, near: DOMRect) => void
  onDelete: () => void; onClose: () => void; onCopy: () => void
}) {
  const [title, setTitle] = useState(issue.title), before = useRef(issue.title)
  useEffect(() => { setTitle(issue.title) }, [issue.id, issue.title])
  useEffect(() => { before.current = issue.title }, [issue.id]) // eslint-disable-line
  const prop = (field: PickField, icon: React.ReactNode, text: string) => (
    <button className="prop" onClick={e => onPick(field, e.currentTarget.getBoundingClientRect())}>{icon}<span>{text}</span></button>
  )
  return (
    <aside className="detail" aria-label={`Issue ${issue.id}`}>
      <header>
        <button className="icon" aria-label="Back to the list" onClick={onClose}><Icon name="back" /></button>
        <code>{issue.id}</code>
        <button className="icon" aria-label="Copy link" onClick={onCopy}><Icon name="link" /></button>
        <button className="icon" aria-label={`Delete ${issue.id}`} onClick={onDelete}><Icon name="trash" /></button>
      </header>
      <div className="scroll">
        <Grow className="big" label="Title" value={title} onChange={v => { const t = v.replace(/\n/g, ' '); setTitle(t); if (t.trim()) onTitle(t.trim()) }}
          onKeyDown={e => {
            if (e.key === 'Enter') { e.preventDefault(); before.current = issue.title; e.currentTarget.blur() }
            if (e.key === 'Escape') { e.stopPropagation(); setTitle(before.current); onTitle(before.current); e.currentTarget.blur() }
          }} />
        {!title.trim() && <p className="hint warn">An issue needs a title, so the last one is kept.</p>}
        <div className="props">
          {prop('status', <StatusIcon id={issue.status} />, statusName(issue.status))}
          {prop('priority', <PriorityIcon id={issue.priority} />, priorityName(issue.priority))}
          {prop('assignee', <Face id={issue.assignee} />, personName(issue.assignee))}
          {prop('labels', <Icon name="plus" />, issue.labels.map(labelName).join(', ') || 'Labels')}
        </div>
        <Grow className="body" label="Description" placeholder="What happens, and what should happen instead?" value={issue.body} onChange={onBody}
          onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); e.currentTarget.blur() } }} />
        <h2>History</h2>
        <ol className="story">
          {story(log, issue.id).map((s, k) => <li key={k}><span>{s.what}</span><time>{ago(s.at)}</time></li>)}
          {!story(log, issue.id).some(s => s.what === 'Created') && <li><span>Created</span><time>{ago(issue.created)}</time></li>}
        </ol>
      </div>
    </aside>
  )
}
