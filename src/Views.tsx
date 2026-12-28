// The two ways to look at issues: a list and a board. Both draw the same groups and share one cursor.
import { memo, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Face, Icon, PriorityIcon, StatusIcon } from './icons'
import { LABELS, STATUSES, labelName, statusName, type Issue, type StatusId } from './model'
import { Windowed } from './Windowed'

export interface Group { status: StatusId; issues: Issue[] }
export interface ViewProps {
  groups: Group[]
  cursor: string | null
  selected: ReadonlySet<string>
  compact: boolean
  box: RefObject<HTMLDivElement | null>
  onCursor: (id: string) => void
  onOpen: (id: string) => void
  onSelect: (id: string, range: boolean) => void
  onNew: (status: StatusId) => void
}

const Labels = ({ issue }: { issue: Issue }) => issue.labels.map(id => (
  <span className="label" key={id}><i className="dot" style={{ '--hue': LABELS.find(l => l.id === id)!.hue } as React.CSSProperties} />{labelName(id)}</span>
))

interface RowProps { issue: Issue; here: boolean; picked: boolean; anyPicked: boolean; onCursor: ViewProps['onCursor']; onOpen: ViewProps['onOpen']; onSelect: ViewProps['onSelect'] }
const Row = memo(function Row({ issue, here, picked, anyPicked, onCursor, onOpen, onSelect }: RowProps) {
  return (
    <div role="option" id={`row-${issue.id}`} data-issue={issue.id} aria-selected={picked} aria-label={`${issue.id}, ${issue.title}, ${statusName(issue.status)}`}
      className={`row${here ? ' here' : ''}${picked ? ' picked' : ''}${anyPicked ? ' picking' : ''}`}
      onMouseMove={() => !here && onCursor(issue.id)} onClick={e => (e.shiftKey || e.metaKey || e.ctrlKey ? onSelect(issue.id, e.shiftKey) : onOpen(issue.id))}>
      <span className="check" aria-hidden="true" onClick={e => { e.stopPropagation(); onSelect(issue.id, e.shiftKey) }}><i>{picked && <Icon name="tick" />}</i></span>
      <PriorityIcon id={issue.priority} />
      <code>{issue.id}</code>
      <StatusIcon id={issue.status} />
      <span className="title">{issue.title}</span>
      <span className="labels"><Labels issue={issue} /></span>
      <Face id={issue.assignee} />
    </div>
  )
})

export function List({ groups, cursor, selected, compact, box, onCursor, onOpen, onSelect, onNew }: ViewProps) {
  const [closed, setClosed] = useState<ReadonlySet<StatusId>>(new Set())
  const items = useMemo(() => groups.filter(g => g.issues.length).flatMap(g => [g, ...(closed.has(g.status) ? [] : g.issues)]), [groups, closed])
  const sizes = useMemo(() => items.map(i => ('issues' in i ? 38 : compact ? 60 : 40)), [items, compact])
  const follow = useMemo(() => items.findIndex(i => !('issues' in i) && i.id === cursor), [items, cursor])
  return (
    <Windowed box={box} className="list" sizes={sizes} follow={follow} tabIndex={0} role="listbox" aria-multiselectable="true" aria-label="Issues" data-home
      aria-activedescendant={follow >= 0 ? `row-${cursor}` : undefined}
      row={k => {
        const item = items[k]
        if (!('issues' in item)) return <Row key={item.id} issue={item} here={item.id === cursor} picked={selected.has(item.id)} anyPicked={selected.size > 0} {...{ onCursor, onOpen, onSelect }} />
        const shut = closed.has(item.status)
        return (
          <div className="group" key={item.status} role="presentation">
            <button tabIndex={-1} aria-expanded={!shut} onClick={() => { const c = new Set(closed); if (!c.delete(item.status)) c.add(item.status); setClosed(c) }}>
              <span className={shut ? 'turn shut' : 'turn'}><Icon name="down" /></span><b>{statusName(item.status)}</b><small>{item.issues.length}</small>
            </button>
            <button tabIndex={-1} className="icon" aria-label={`New issue in ${statusName(item.status)}`} onClick={() => onNew(item.status)}><Icon name="plus" /></button>
          </div>
        )
      }} />
  )
}

const CARD = 104
interface Drag { id: string; x: number; y: number; dx: number; dy: number; wide: number; to: { status: StatusId; index: number } | null }

export function Board({ groups, cursor, selected, box, onCursor, onOpen, onSelect, onNew, onDrop }: ViewProps & { onDrop: (id: string, status: StatusId, before: string | null) => void }) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const held = useRef<{ id: string; x: number; y: number; card: HTMLElement; live: boolean; timer: number } | null>(null)
  const columns = useRef(new Map<StatusId, HTMLElement>())

  // Once a finger has lifted a card, moving it must not scroll the page. React's own touch handlers can't stop that.
  useEffect(() => {
    const el = box.current!, hold = (e: TouchEvent) => { if (held.current?.live) e.preventDefault() }
    el.addEventListener('touchmove', hold, { passive: false })
    return () => el.removeEventListener('touchmove', hold)
  }, [box])

  const place = (x: number, y: number): Drag['to'] => {
    for (const [status, el] of columns.current) {
      const r = el.getBoundingClientRect()
      if (x < r.left || x > r.right) continue
      const scroller = el.querySelector('.cards')!, top = scroller.getBoundingClientRect().top
      const size = groups.find(g => g.status === status)!.issues.length
      return { status, index: Math.max(0, Math.min(size, Math.round((y - top + scroller.scrollTop) / CARD))) }
    }
    return null
  }
  const lift = (x: number, y: number) => {
    const h = held.current!, r = h.card.getBoundingClientRect()
    h.live = true
    setDrag({ id: h.id, x, y, dx: h.x - r.left, dy: h.y - r.top, wide: r.width, to: place(x, y) })
  }
  const end = (drop: boolean) => {
    const h = held.current
    if (h) clearTimeout(h.timer)
    held.current = null
    if (drag && drop && drag.to) {
      const column = groups.find(g => g.status === drag.to!.status)!.issues
      const rest = column.slice(drag.to.index).find(i => i.id !== drag.id)
      onDrop(drag.id, drag.to.status, rest?.id ?? null)
    }
    setDrag(null)
  }
  const moving = drag && groups.flatMap(g => g.issues).find(i => i.id === drag.id)

  return (
    <div className={drag ? 'board dragging' : 'board'} ref={box} tabIndex={0} role="group" aria-label="Board" data-home
      onPointerMove={e => {
        const h = held.current
        if (!h) return
        if (h.live) { e.preventDefault(); setDrag(d => d && { ...d, x: e.clientX, y: e.clientY, to: place(e.clientX, e.clientY) }) }
        else if (Math.hypot(e.clientX - h.x, e.clientY - h.y) > 5) {
          if (e.pointerType === 'touch') end(false) // a finger that moves straight away is scrolling
          else { e.currentTarget.setPointerCapture(e.pointerId); lift(e.clientX, e.clientY) }
        }
      }}
      onPointerUp={() => end(true)} onPointerCancel={() => end(false)}>
      {groups.map(g => {
        const follow = g.issues.findIndex(i => i.id === cursor)
        return (
          <section className="column" key={g.status} aria-label={`${statusName(g.status)}, ${g.issues.length}`} ref={el => { if (el) columns.current.set(g.status, el); else columns.current.delete(g.status) }}>
            <header><StatusIcon id={g.status} /><b>{statusName(g.status)}</b><small>{g.issues.length}</small>
              <button tabIndex={-1} className="icon" aria-label={`New issue in ${statusName(g.status)}`} onClick={() => onNew(g.status)}><Icon name="plus" /></button></header>
            <Windowed className="cards" sizes={g.issues.map(() => CARD)} follow={follow} role="listbox" aria-label={statusName(g.status)}
              row={k => {
                const issue = g.issues[k]
                return (
                  <div key={issue.id} style={{ height: CARD }} className="slot">
                    {drag?.to?.status === g.status && drag.to.index === k && <i className="line" />}
                    <article role="option" aria-selected={selected.has(issue.id)} data-issue={issue.id} id={`row-${issue.id}`}
                      className={`card${issue.id === cursor ? ' here' : ''}${selected.has(issue.id) ? ' picked' : ''}${drag?.id === issue.id ? ' lifted' : ''}`}
                      onMouseMove={() => issue.id !== cursor && !drag && onCursor(issue.id)}
                      onPointerDown={e => {
                        if (e.button) return
                        const card = e.currentTarget, x = e.clientX, y = e.clientY
                        held.current = { id: issue.id, x, y, card, live: false, timer: e.pointerType === 'touch' ? window.setTimeout(() => { if (held.current) lift(x, y) }, 280) : 0 }
                      }}
                      onClick={e => { if (e.shiftKey || e.metaKey || e.ctrlKey) onSelect(issue.id, false); else onOpen(issue.id) }}>
                      <div><code>{issue.id}</code><Face id={issue.assignee} /></div>
                      <p>{issue.title}</p>
                      <div><PriorityIcon id={issue.priority} /><span className="labels"><Labels issue={issue} /></span></div>
                    </article>
                    {drag?.to?.status === g.status && drag.to.index === k + 1 && k === g.issues.length - 1 && <i className="line end" />}
                  </div>
                )
              }} />
            {!g.issues.length && <p className="hint">{drag?.to?.status === g.status ? 'Drop it here' : 'Nothing here'}</p>}
          </section>
        )
      })}
      {drag && moving && (
        <article className="card ghost" style={{ width: drag.wide, transform: `translate(${drag.x - drag.dx}px, ${drag.y - drag.dy}px) rotate(1.2deg)` }}>
          <div><code>{moving.id}</code><Face id={moving.assignee} /></div><p>{moving.title}</p><div><PriorityIcon id={moving.priority} /></div>
        </article>
      )}
    </div>
  )
}

/** The cards in reading order, for moving the cursor with the arrow keys on the board. */
export function boardStep(groups: Group[], cursor: string | null, key: 'up' | 'down' | 'left' | 'right'): string | null {
  const c = groups.findIndex(g => g.issues.some(i => i.id === cursor))
  if (c < 0) return groups.find(g => g.issues.length)?.issues[0].id ?? null
  const r = groups[c].issues.findIndex(i => i.id === cursor)
  if (key === 'up' || key === 'down') return groups[c].issues[r + (key === 'down' ? 1 : -1)]?.id ?? cursor
  for (let k = c + (key === 'right' ? 1 : -1); k >= 0 && k < groups.length; k += key === 'right' ? 1 : -1)
    if (groups[k].issues.length) return groups[k].issues[Math.min(r, groups[k].issues.length - 1)].id
  return cursor
}
export const besideStatus = (id: StatusId, by: 1 | -1): StatusId | null => STATUSES[STATUSES.findIndex(s => s.id === id) + by]?.id ?? null
