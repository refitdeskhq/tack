// Drawn by hand on a 16-pixel grid. A status is a square that fills up.
import type { ReactNode } from 'react'
import { PEOPLE, priorityName, statusName, type PersonId, type PriorityId, type StatusId } from './model'

const Svg = ({ children, label }: { children: ReactNode; label?: string }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"
    {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>{children}</svg>
)

const FILL: Record<StatusId, number> = { inbox: 0, todo: 0, doing: 4, review: 7, done: 11 }
export const StatusIcon = ({ id }: { id: StatusId }) => (
  <span className={`status status-${id}`}>
    <Svg label={statusName(id)}>
      <rect x="2.3" y="2.3" width="11.4" height="11.4" rx="3" strokeDasharray={id === 'inbox' ? '2.4 2.6' : undefined} />
      {FILL[id] > 0 && <rect x="2.5" y={13.5 - FILL[id]} width="11" height={FILL[id]} rx={id === 'done' ? 2.8 : 1.6} fill="currentColor" stroke="none" />}
      {id === 'done' && <path d="M5 8.2 7.2 10.4 11.2 5.9" stroke="var(--panel)" strokeWidth="1.8" />}
    </Svg>
  </span>
)

/** Tally marks: three for high, two for medium, one for low. Urgent gets a block of its own. */
export const PriorityIcon = ({ id }: { id: PriorityId }) => (
  <span className={`priority priority-${id}`}>
    <Svg label={priorityName(id)}>
      {id === 1 ? <><rect x="2" y="2" width="12" height="12" rx="3" fill="currentColor" stroke="none" /><path d="M8 4.9v3.6M8 11.1v.1" stroke="var(--panel)" strokeWidth="1.9" /></>
        : [4, 8, 12].map((x, k) => <path key={x} d={`M${x} 4v8`} opacity={id !== 0 && k < 5 - id ? 1 : 0.22} strokeWidth="2" />)}
    </Svg>
  </span>
)

export function Face({ id }: { id: PersonId | null }) {
  const p = PEOPLE.find(x => x.id === id)
  return p ? <span className="face" style={{ '--hue': p.hue } as React.CSSProperties} role="img" aria-label={p.name}>{p.name[0]}</span>
    : <span className="face nobody" role="img" aria-label="Nobody" />
}

const PATHS = {
  plus: 'M8 3v10M3 8h10', search: 'M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10ZM10.7 10.7 14 14', close: 'M4 4l8 8M12 4l-8 8', menu: 'M2.5 4.5h11M2.5 8h11M2.5 11.5h11',
  list: 'M6 4h7.5M6 8h7.5M6 12h7.5M2.6 4h.1M2.6 8h.1M2.6 12h.1', board: 'M2.5 3h3v10h-3zM6.5 3h3v6h-3zM10.5 3h3v8h-3z', open: 'M8 2.5v5.5l3.5 2M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12Z',
  tick: 'M3 8.5 6.5 12 13 4.5', undo: 'M3 6h6.5a3.5 3.5 0 0 1 0 7H6M3 6l3-3M3 6l3 3', trash: 'M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5', link: 'M6.8 9.2a2.6 2.6 0 0 0 3.7 0l2-2a2.6 2.6 0 0 0-3.7-3.7l-.6.6M9.2 6.8a2.6 2.6 0 0 0-3.7 0l-2 2a2.6 2.6 0 0 0 3.7 3.7l.6-.6',
  down: 'M4 6l4 4 4-4', warn: 'M8 2.5 14.5 13.5h-13ZM8 6.5v3M8 11.6v.1', keys: 'M1.8 4h12.4v8H1.8zM4.4 6.6h.1M7 6.6h.1M9.6 6.6h.1M11.6 6.6h.1M5 9.4h6', theme: 'M8 2a6 6 0 1 0 6 6 4.5 4.5 0 0 1-6-6Z', back: 'M10 3 5 8l5 5',
}
export const Icon = ({ name }: { name: keyof typeof PATHS }) => <Svg><path d={PATHS[name]} /></Svg>
