// The small menu behind S, P, A and L. A menu beside the issue on a computer, a sheet from the bottom on a phone.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { score } from './fuzzy'
import { Face, Icon, PriorityIcon, StatusIcon } from './icons'
import { LABELS, PEOPLE, PRIORITIES, STATUSES, type Issue, type LabelId, type Patch } from './model'

export type PickField = 'status' | 'priority' | 'assignee' | 'labels'
interface Option { id: string; name: string; icon: ReactNode; to: Patch | LabelId; on: 'all' | 'some' | 'none' }
const TITLE: Record<PickField, string> = { status: 'Move to', priority: 'Set priority', assignee: 'Give to', labels: 'Labels' }

function optionsFor(field: PickField, issues: Issue[]): Option[] {
  const on = (test: (i: Issue) => boolean) => { const n = issues.filter(test).length; return n === 0 ? 'none' : n === issues.length ? 'all' : 'some' }
  if (field === 'status') return STATUSES.map(s => ({ id: s.id, name: s.name, icon: <StatusIcon id={s.id} />, to: { status: s.id }, on: on(i => i.status === s.id) }))
  if (field === 'priority') return PRIORITIES.map(p => ({ id: String(p.id), name: p.name, icon: <PriorityIcon id={p.id} />, to: { priority: p.id }, on: on(i => i.priority === p.id) }))
  if (field === 'assignee') return [{ id: 'nobody', name: 'Nobody', icon: <Face id={null} />, to: { assignee: null }, on: on(i => i.assignee === null) },
    ...PEOPLE.map(p => ({ id: p.id, name: p.name, icon: <Face id={p.id} />, to: { assignee: p.id }, on: on(i => i.assignee === p.id) }) as Option)]
  return LABELS.map(l => ({ id: l.id, name: l.name, icon: <i className="dot" style={{ '--hue': l.hue } as React.CSSProperties} />, to: l.id, on: on(i => i.labels.includes(l.id)) }))
}

interface Props {
  field: PickField
  issues: Issue[]
  near: DOMRect | null
  onPick: (to: Patch) => void
  onLabel: (label: LabelId, add: boolean) => void
  onClose: () => void
}

export function Picker({ field, issues, near, onPick, onLabel, onClose }: Props) {
  const [text, setText] = useState(''), box = useRef<HTMLDivElement>(null)
  const all = optionsFor(field, issues), shown = text ? all.filter(o => score(text, o.name) > 0) : all
  const [at, setAt] = useState(() => Math.max(0, all.findIndex(o => o.on === 'all')))
  const here = Math.min(at, shown.length - 1)
  const [spot, setSpot] = useState<React.CSSProperties>({ opacity: 0 }) // not visibility: a hidden box can't take focus

  useLayoutEffect(() => {
    const el = box.current!, w = el.offsetWidth, h = el.offsetHeight
    if (innerWidth < 760) { setSpot({}); return } // the stylesheet turns it into a sheet
    const x = near ? near.left + Math.min(48, near.width / 2) : (innerWidth - w) / 2, below = near ? near.bottom + 6 : innerHeight / 4
    const y = below + h < innerHeight - 8 ? below : Math.max(8, (near?.top ?? innerHeight) - h - 6)
    setSpot({ left: Math.max(8, Math.min(x, innerWidth - w - 8)), top: y })
  }, [near])
  useEffect(() => { box.current?.querySelector(`[data-at="${here}"]`)?.scrollIntoView?.({ block: 'nearest' }) }, [here])

  const choose = (o: Option | undefined) => {
    if (!o) return
    if (typeof o.to === 'string') onLabel(o.to, o.on !== 'all') // stays open, so several can be set
    else onPick(o.to)
  }
  return (
    <div className="veil clear" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div ref={box} className="picker" style={spot} role="dialog" aria-modal="true" aria-label={`${TITLE[field]}${issues.length > 1 ? `, ${issues.length} issues` : ''}`}>
        <input autoFocus role="combobox" aria-expanded="true" aria-controls="options" aria-activedescendant={shown[here] ? `option-${shown[here].id}` : undefined}
          placeholder={issues.length > 1 ? `${TITLE[field]} (${issues.length} issues)` : TITLE[field]} aria-label={TITLE[field]} value={text}
          onChange={e => { setText(e.target.value); setAt(0) }}
          onKeyDown={e => {
            const move = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
            if (move) { e.preventDefault(); setAt((here + move + shown.length) % Math.max(1, shown.length)) }
            else if (e.key === 'Enter') { e.preventDefault(); choose(shown[here]) }
            else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); onClose() }
            e.stopPropagation()
          }} />
        <div id="options" role="listbox" aria-label={TITLE[field]} aria-multiselectable={field === 'labels'}>
          {shown.map((o, k) => (
            <div key={o.id} id={`option-${o.id}`} data-at={k} role="option" aria-selected={o.on === 'all'} className={k === here ? 'option here' : 'option'}
              onMouseMove={() => k !== here && setAt(k)} onClick={() => choose(o)}>
              {o.icon}<span>{o.name}</span>{o.on === 'all' ? <Icon name="tick" /> : o.on === 'some' ? <small>some</small> : null}
            </div>
          ))}
          {!shown.length && <p className="hint">Nothing called “{text}”</p>}
        </div>
        {field === 'labels' && <button className="sheet-done" onClick={onClose}>Done</button>}
      </div>
    </div>
  )
}
