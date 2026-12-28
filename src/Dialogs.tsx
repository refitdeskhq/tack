import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { search } from './fuzzy'
import { Icon, StatusIcon } from './icons'
import { SHORTCUTS, pretty } from './keys'
import { PEOPLE, PRIORITIES, STATUSES, type Issue, type PersonId, type PriorityId, type StatusId } from './model'

/** Keeps Tab inside, closes on Escape or a click outside, and gives focus back afterwards. */
export function Dialog({ label, className, onClose, children }: { label: string; className: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  return (
    <div className="veil" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div ref={box} className={`dialog ${className}`} role="dialog" aria-modal="true" aria-label={label}
        onKeyDown={e => {
          if (e.key === 'Escape') { e.stopPropagation(); onClose() }
          if (e.key !== 'Tab') return
          const stops = [...box.current!.querySelectorAll<HTMLElement>('input, textarea, select, button, a[href]')].filter(x => !x.hasAttribute('disabled'))
          const first = stops[0], last = stops.at(-1)
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus() }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus() }
        }}>{children}</div>
    </div>
  )
}

export const Keys = ({ keys }: { keys: string }) => <span className="keys">{pretty(keys).map((k, i) => <kbd key={i}>{k}</kbd>)}</span>

interface Entry { id: string; text: string; icon?: ReactNode; keys?: string; run: () => void }
export function Palette({ issues, usable, onRun, onOpen, onClose }: {
  issues: Issue[]; usable: (id: string) => boolean; onRun: (id: string) => void; onOpen: (id: string) => void; onClose: () => void
}) {
  const [text, setText] = useState(''), [at, setAt] = useState(0), list = useRef<HTMLDivElement>(null)
  const found = useMemo(() => {
    const all = SHORTCUTS.filter(s => s.id !== 'palette' && usable(s.id))
    const commands: Entry[] = (text ? search(text, all, s => s.label) : all).map(s => ({ id: s.id, text: s.label, keys: s.keys, run: () => onRun(s.id) }))
    const hits: Entry[] = text ? search(text, issues, i => `${i.id} ${i.title}`).slice(0, 8).map(i => ({ id: i.id, text: i.title, icon: <StatusIcon id={i.status} />, run: () => onOpen(i.id) })) : []
    const exact = /\d/.test(text) || hits.length > commands.length
    return exact ? [...hits, ...commands] : [...commands, ...hits]
  }, [text, issues]) // eslint-disable-line
  const here = Math.min(at, found.length - 1)
  useEffect(() => { list.current?.querySelector('.here')?.scrollIntoView?.({ block: 'nearest' }) }, [here])
  const go = (e: Entry | undefined) => { if (e) { onClose(); e.run() } }
  return (
    <Dialog label="Find anything" className="palette" onClose={onClose}>
      <input autoFocus role="combobox" aria-expanded="true" aria-controls="found" aria-activedescendant={found[here] ? `found-${found[here].id}` : undefined}
        placeholder="Find an issue or a command" aria-label="Find an issue or a command" value={text} onChange={e => { setText(e.target.value); setAt(0) }}
        onKeyDown={e => {
          const move = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
          if (move) { e.preventDefault(); setAt((here + move + found.length) % Math.max(1, found.length)) }
          if (e.key === 'Enter') { e.preventDefault(); go(found[here]) }
        }} />
      <div ref={list} id="found" role="listbox" aria-label="Results">
        {found.map((e, k) => (
          <div key={e.id} id={`found-${e.id}`} role="option" aria-selected={k === here} className={k === here ? 'option here' : 'option'} onMouseMove={() => k !== here && setAt(k)} onClick={() => go(e)}>
            {e.icon}{e.icon && <code>{e.id}</code>}<span>{e.text}</span>{e.keys && <Keys keys={e.keys} />}
          </div>
        ))}
        {!found.length && <p className="hint">No issue or command matches “{text}”.</p>}
      </div>
    </Dialog>
  )
}

export interface Draft { title: string; body: string; status: StatusId; priority: PriorityId; assignee: PersonId | null }
const KEPT = 'tack.draft'
export const keptDraft = (): Partial<Draft> => { try { return JSON.parse(sessionStorage.getItem(KEPT) ?? '{}') } catch { return {} } }
const keep = (d: Draft | null) => { try { if (d && (d.title || d.body)) sessionStorage.setItem(KEPT, JSON.stringify(d)); else sessionStorage.removeItem(KEPT) } catch { /* private window: the draft just isn't kept */ } }

export function Create({ status, onCreate, onClose }: { status: StatusId; onCreate: (d: Draft) => void; onClose: () => void }) {
  const [d, setD] = useState<Draft>(() => ({ title: '', body: '', priority: 0, assignee: null, ...keptDraft(), status }))
  const [missing, setMissing] = useState(false)
  const set = (part: Partial<Draft>) => { const next = { ...d, ...part }; setD(next); keep(next); if (part.title?.trim()) setMissing(false) }
  const send = () => { if (!d.title.trim()) { setMissing(true); return } keep(null); onCreate(d) }
  return (
    <Dialog label="New issue" className="create" onClose={onClose}>
      <form onSubmit={e => { e.preventDefault(); send() }} onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send() } }}>
        <input autoFocus className="big" placeholder="What needs doing?" aria-label="Title" aria-invalid={missing} aria-describedby={missing ? 'missing' : undefined} value={d.title} onChange={e => set({ title: e.target.value })} />
        {missing && <p id="missing" className="hint warn" role="alert">Give it a title first.</p>}
        <textarea className="body" rows={5} placeholder="Description (optional)" aria-label="Description" value={d.body} onChange={e => set({ body: e.target.value })} />
        <div className="props">
          <label>Status<select value={d.status} onChange={e => set({ status: e.target.value as StatusId })}>{STATUSES.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <label>Priority<select value={d.priority} onChange={e => set({ priority: Number(e.target.value) as PriorityId })}>{PRIORITIES.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label>Person<select value={d.assignee ?? ''} onChange={e => set({ assignee: (e.target.value || null) as PersonId | null })}><option value="">Nobody</option>{PEOPLE.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        </div>
        <footer><button type="button" onClick={onClose}>Close</button><button type="submit" className="main">Create issue <Keys keys="mod+enter" /></button></footer>
      </form>
    </Dialog>
  )
}

export function Help({ onClose, onHard }: { onClose: () => void; onHard: (what: 'many' | 'none' | 'samples') => void }) {
  return (
    <Dialog label="Shortcuts" className="help" onClose={onClose}>
      <header><h2>Shortcuts</h2><button autoFocus className="icon" aria-label="Close" onClick={onClose}><Icon name="close" /></button></header>
      <div className="sheets">
        {(['Move', 'Change', 'Go', 'App'] as const).map(g => (
          <section key={g}><h3>{g}</h3><dl>{SHORTCUTS.filter(s => s.group === g).map(s => <div key={s.id}><dt>{s.label}</dt><dd><Keys keys={s.keys} /></dd></div>)}</dl></section>
        ))}
        <section className="hard"><h3>Try the hard cases</h3>
          <p>
            <button onClick={() => onHard('many')}>2,000 issues</button><button onClick={() => onHard('none')}>No issues</button><button onClick={() => onHard('samples')}>Start again with samples</button>
            <a className="button" href="?slow=2500">Slow start</a><a className="button" href="?fail=read">Reading fails</a><a className="button" href="?fail=write">Saving fails</a><a className="button" href="?">Everything normal</a>
          </p>
        </section>
      </div>
    </Dialog>
  )
}
