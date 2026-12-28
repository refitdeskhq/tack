import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Detail } from './Detail'
import { Create, Help, Keys, Palette } from './Dialogs'
import { Icon } from './icons'
import { keysFor, reader, stroke } from './keys'
import { type LabelId, type StatusId, statusName } from './model'
import { Picker, type PickField } from './Picker'
import { byRank, grouped, parse } from './query'
import { read, write, type Route, type View } from './route'
import { many, samples } from './seed'
import type { Tracker } from './tracker'
import { Board, List, besideStatus, boardStep } from './Views'

type Open = { kind: 'palette' } | { kind: 'help' } | { kind: 'create'; status: StatusId } | { kind: 'pick'; field: PickField; ids: string[]; near: DOMRect | null } | null
interface Note { id: number; text: string; undo?: boolean }

const VIEWS: { id: View; name: string; icon: 'list' | 'open' | 'board' }[] = [
  { id: 'all', name: 'All issues', icon: 'list' }, { id: 'open', name: 'Open work', icon: 'open' }, { id: 'board', name: 'Board', icon: 'board' },
]
const useWidth = () => useSyncExternalStore(fn => { addEventListener('resize', fn); return () => removeEventListener('resize', fn) }, () => innerWidth)
const useRoute = () => {
  const hash = useSyncExternalStore(fn => { addEventListener('hashchange', fn); return () => removeEventListener('hashchange', fn) }, () => location.hash)
  return useMemo(() => read(hash), [hash])
}
const go = (r: Route, replace = false) => {
  const to = write(r)
  if (to === location.hash) return
  if (replace) { history.replaceState(null, '', to); dispatchEvent(new HashChangeEvent('hashchange')) } else location.hash = to
}

export function App({ tracker }: { tracker: Tracker }) {
  const snap = useSyncExternalStore(tracker.subscribe, tracker.get)
  const route = useRoute(), narrow = useWidth() < 760
  const [cursorId, setCursor] = useState<string | null>(null), [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [open, setOpen] = useState<Open>(null), [note, setNote] = useState<Note | null>(null), [side, setSide] = useState(false)
  const box = useRef<HTMLDivElement>(null), filter = useRef<HTMLInputElement>(null), anchor = useRef<string | null>(null)

  const groups = useMemo(() => {
    const g = grouped(snap.issues.values(), parse(route.q))
    return route.view === 'open' ? g.filter(x => x.status !== 'done') : g
  }, [snap.issues, route.q, route.view])
  const shown = useMemo(() => groups.flatMap(g => g.issues.map(i => i.id)), [groups])
  // The cursor can point at an issue that was just filtered out or deleted. Then the nearest one takes over.
  const places = useRef<string[]>([])
  const cursor = useMemo(() => {
    if (cursorId && shown.includes(cursorId)) return cursorId
    const was = cursorId ? places.current.indexOf(cursorId) : 0
    return shown[Math.min(Math.max(was, 0), shown.length - 1)] ?? null
  }, [cursorId, shown])
  useEffect(() => { places.current = shown; if (cursor !== cursorId) setCursor(cursor) }, [shown, cursor, cursorId])

  const issue = route.issue ? snap.issues.get(route.issue) : undefined
  const say = useCallback((text: string, undo = false) => setNote({ id: Date.now() + Math.random(), text, undo }), [])
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), 6000); return () => clearTimeout(t) }, [note])
  const home = useCallback(() => requestAnimationFrame(() => { if (!latest.current.open) box.current?.focus({ preventScroll: true }) }), [])
  const close = useCallback(() => { setOpen(null); home() }, [home])
  const targets = () => (selected.size ? shown.filter(id => selected.has(id)) : issue ? [issue.id] : cursor ? [cursor] : [])
  useEffect(() => { if (snap.phase === 'ready' && !route.issue) home() }, [snap.phase, route.view, route.issue, home])
  useEffect(() => { if (route.issue) setCursor(route.issue) }, [route.issue]) // a link or the back button moves the cursor too
  useEffect(() => { document.title = issue ? `${issue.id} ${issue.title} · Tack` : 'Tack' }, [issue])

  const showIssue = useCallback((id: string) => { setCursor(id); go({ ...read(location.hash), issue: id }) }, [])
  const select = useCallback((id: string, range: boolean) => {
    setSelected(old => {
      const next = new Set(old)
      if (range && anchor.current && shown.includes(anchor.current)) {
        const [a, b] = [shown.indexOf(anchor.current), shown.indexOf(id)].sort((x, y) => x - y)
        shown.slice(a, b + 1).forEach(x => next.add(x))
      } else { if (!next.delete(id)) next.add(id); anchor.current = id }
      return next
    })
    setCursor(id)
  }, [shown])

  const removeThem = (ids: string[]) => {
    const change = tracker.remove(ids)
    if (!change) return
    setSelected(new Set())
    if (route.issue && ids.includes(route.issue)) go({ ...route, issue: null })
    say(change.label, true)
  }
  const step = (by: 1 | -1, extend = false) => {
    const next = route.view === 'board' ? boardStep(groups, cursor, by > 0 ? 'down' : 'up') : shown[Math.max(0, Math.min(shown.length - 1, shown.indexOf(cursor ?? '') + by))]
    if (!next) return
    if (extend) setSelected(old => new Set([...old, ...(cursor ? [cursor] : []), next]))
    setCursor(next)
    if (route.issue) go({ ...route, issue: next }, true)
  }
  const moveCard = (id: string, status: StatusId, before: string | null) => {
    const column = [...snap.issues.values()].filter(i => i.status === status && i.id !== id).sort(byRank)
    const at = before ? column.findIndex(i => i.id === before) : column.length
    const change = tracker.move(id, status, at)
    setCursor(id)
    if (change && change.label.startsWith('Moved')) say(change.label, true)
  }

  const run = (id: string) => {
    const ids = targets(), view = route.view
    const pick = (field: PickField) => ids.length && setOpen({ kind: 'pick', field, ids, near: document.getElementById(`row-${ids.length === 1 ? ids[0] : cursor}`)?.getBoundingClientRect() ?? null })
    const nudge = (by: 1 | -1) => {
      const g = cursor && groups.find(x => x.issues.some(i => i.id === cursor))
      if (!g || view !== 'board') return step(by, true)
      const k = g.issues.findIndex(i => i.id === cursor), before = g.issues[by > 0 ? k + 2 : k - 1]
      if (by < 0 && !before) return
      moveCard(cursor, g.status, before?.id ?? null)
    }
    const across = (by: 1 | -1) => {
      const now = cursor && snap.issues.get(cursor), to = now && view === 'board' && besideStatus(now.status, by)
      if (to) moveCard(cursor, to, groups.find(g => g.status === to)?.issues[0]?.id ?? null)
    }
    const back = () => {
      if (route.issue) return go({ ...route, issue: null })
      if (selected.size) return setSelected(new Set())
      if (route.q) go({ ...route, q: '' }, true)
    }
    const again = (r: { label: string; kept: number } | null, word: string) => r && say(`${word}: ${r.label}${r.kept ? '. Newer edits were kept.' : ''}`)
    const actions: Record<string, () => unknown> = {
      down: () => step(1), up: () => step(-1), open: () => cursor && showIssue(cursor), back, select: () => cursor && select(cursor, false),
      selectDown: () => nudge(1), selectUp: () => nudge(-1), selectAll: () => setSelected(new Set(shown)),
      create: () => setOpen({ kind: 'create', status: 'inbox' }), status: () => pick('status'), priority: () => pick('priority'), assignee: () => pick('assignee'), labels: () => pick('labels'),
      moveLeft: () => across(-1), moveRight: () => across(1), remove: () => ids.length && removeThem(ids),
      undo: () => again(tracker.undo(), 'Undone'), redo: () => again(tracker.redo(), 'Done again'),
      goAll: () => go({ ...route, view: 'all', issue: null }), goMine: () => go({ ...route, view: 'open', issue: null }), goBoard: () => go({ ...route, view: 'board', issue: null }),
      palette: () => setOpen({ kind: 'palette' }), filter: () => { if (route.issue && innerWidth < 1180) go({ ...route, issue: null }); requestAnimationFrame(() => filter.current?.select()) }, help: () => setOpen({ kind: 'help' }),
      theme: () => {
        const dark = (document.documentElement.dataset.theme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark'
        document.documentElement.dataset.theme = dark ? 'light' : 'dark'
        try { localStorage.setItem('tack.theme', dark ? 'light' : 'dark') } catch { /* private window */ }
      },
    }
    actions[id]?.()
  }

  // One listener for the whole app. It always sees the latest state through the ref.
  const latest = useRef({ run, close, open, cursor, groups, view: route.view, phase: snap.phase })
  latest.current = { run, close, open, cursor, groups, view: route.view, phase: snap.phase }
  useEffect(() => {
    const next = reader()
    const onKey = (e: KeyboardEvent) => {
      const now = latest.current, s = stroke(e), el = e.target as HTMLElement
      if (e.isComposing || now.phase !== 'ready') return
      const typing = el.matches?.('input, textarea, select, [contenteditable]')
      if (now.open) { // the dialog on top handles its own keys, unless focus has slipped out of it
        const dialog = document.querySelector<HTMLElement>('[role=dialog]')
        if (dialog && !dialog.contains(el)) { if (s === 'escape') now.close(); else dialog.querySelector<HTMLElement>('input, button')?.focus() }
        return
      }
      if (typing && s !== 'mod+k') return
      if (s === 'enter' && el.matches?.('button, a')) return // a focused button keeps its own Enter
      if (now.view === 'board' && (s === 'arrowleft' || s === 'arrowright')) { e.preventDefault(); setCursor(boardStep(now.groups, now.cursor, s === 'arrowleft' ? 'left' : 'right')); return }
      const id = next(s)
      if (id) { e.preventDefault(); now.run(id) }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  const usable = (id: string) => ({ undo: snap.canUndo, redo: snap.canRedo, moveLeft: route.view === 'board', moveRight: route.view === 'board', back: false, up: false, down: false, selectDown: false, selectUp: false } as Record<string, boolean>)[id] ?? (['status', 'priority', 'assignee', 'labels', 'remove', 'open', 'select'].includes(id) ? targets().length > 0 : true)
  const picked = open?.kind === 'pick' ? open.ids.map(id => snap.issues.get(id)).filter(i => i !== undefined) : []
  const setLabel = (label: LabelId, add: boolean) => tracker.updateEach(picked.map(i => i.id), i => ({ labels: add ? [...i.labels.filter(l => l !== label), label] : i.labels.filter(l => l !== label) }), picked.length === 1 ? `Labelled ${picked[0].id}` : `Labelled ${picked.length} issues`)
  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify([...snap.issues.values()], null, 1)], { type: 'application/json' }))
    Object.assign(document.createElement('a'), { href: url, download: 'tack-issues.json' }).click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const counts: Record<View, number> = { all: snap.issues.size, open: [...snap.issues.values()].filter(i => i.status !== 'done').length, board: snap.issues.size }
  const viewProps = { groups, cursor, selected, compact: narrow, box, onCursor: setCursor, onOpen: showIssue, onSelect: select, onNew: (status: StatusId) => setOpen({ kind: 'create', status }) }

  return (
    <div className={`app${issue || route.issue ? ' with-detail' : ''}${side ? ' side-open' : ''}`}>
      <a className="skip" href="#main" onClick={e => { e.preventDefault(); box.current?.focus() }}>Skip to issues</a>
      <nav className="side" aria-label="Views">
        <p className="brand"><svg viewBox="0 0 16 16" width="20" height="20" aria-hidden="true"><rect x="1" y="1" width="6" height="6" rx="1.4" fill="var(--go)" /><rect x="9" y="1" width="6" height="6" rx="1.4" fill="var(--go)" /><rect x="1" y="9" width="6" height="6" rx="1.4" fill="var(--go)" /><rect x="9.4" y="9.6" width="5.4" height="5.4" rx="1.3" fill="var(--stop)" transform="rotate(14 12 12)" /></svg>Tack</p>
        <button className="find" onClick={() => run('palette')}><Icon name="search" /><span>Find anything</span><Keys keys="mod+k" /></button>
        <ul>
          {VIEWS.map(v => <li key={v.id}><a href={write({ view: v.id, issue: null, q: route.q })} aria-current={route.view === v.id ? 'page' : undefined} onClick={() => setSide(false)}><Icon name={v.icon} /><span>{v.name}</span><small>{snap.phase === 'ready' ? counts[v.id] : ''}</small></a></li>)}
        </ul>
        <div className="foot">
          <button onClick={() => run('help')}><Icon name="keys" /><span>Shortcuts</span><Keys keys="?" /></button>
          <button onClick={() => run('theme')}><Icon name="theme" /><span>Light or dark</span></button>
          <p role="status" className={`saving ${snap.saving}`}>{snap.phase !== 'ready' ? '' : snap.saving === 'saving' ? 'Saving…' : snap.saving === 'failed' ? 'Not saved' : 'Saved on this device'}</p>
          <p className="study">A study build by Refit Desk for the Clone Hackathon. Made-up data.</p>
        </div>
      </nav>
      <button className="shade" aria-label="Close menu" tabIndex={-1} onClick={() => setSide(false)} />

      <main id="main">
        <header className="bar">
          <button className="icon only-narrow" aria-label="Menu" aria-expanded={side} onClick={() => setSide(!side)}><Icon name="menu" /></button>
          <h1>{VIEWS.find(v => v.id === route.view)!.name}</h1>
          <div className="filter">
            <Icon name="search" />
            <input ref={filter} type="search" value={route.q} placeholder="Filter: words, @mei, #bug, p:high" aria-label="Filter issues" onChange={e => { setCursor(null); go({ ...route, q: e.target.value }, true) }} // start again from the first match
              onKeyDown={e => { if (e.key === 'Escape') { if (route.q) go({ ...route, q: '' }, true); else home() } if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); home() } }} />
            {route.q ? <button className="icon" aria-label="Clear the filter" onClick={() => { go({ ...route, q: '' }, true); home() }}><Icon name="close" /></button> : <Keys keys="/" />}
          </div>
          <button className="main" onClick={() => run('create')}><Icon name="plus" /><span>New issue</span></button>
        </header>

        {snap.saving === 'failed' && snap.phase === 'ready' && (
          <div className="alarm" role="alert"><Icon name="warn" /><p><b>Your changes aren't being saved.</b> They are still here in this tab. Keep it open.</p>
            <button onClick={() => tracker.flush()}>Try again</button><button onClick={download}>Download a copy</button></div>
        )}

        {snap.phase === 'loading' && <div className="list loading" aria-busy="true" aria-label="Loading issues">{Array.from({ length: 12 }, (_, k) => <div className="row" key={k}><i style={{ width: `${34 + ((k * 37) % 40)}%` }} /></div>)}</div>}
        {snap.phase === 'unreadable' && (
          <div className="blank"><h2>Your issues couldn't be read</h2><p>The browser wouldn't open what is saved here. Nothing has been changed or deleted.</p>
            <p><button className="main" onClick={() => tracker.load()}>Try again</button></p></div>
        )}
        {snap.phase === 'ready' && (shown.length || route.view === 'board' && !route.q ? (route.view === 'board' ? <Board {...viewProps} onDrop={moveCard} /> : <List {...viewProps} />)
          : route.q ? <div className="blank"><h2>Nothing matches “{route.q}”</h2><p>Try fewer words, or one filter at a time.</p><p><button className="main" onClick={() => { go({ ...route, q: '' }, true); home() }}>Clear the filter</button></p></div>
            : <div className="blank"><h2>{snap.issues.size ? 'All done' : 'No issues yet'}</h2><p>{snap.issues.size ? 'Every issue here is finished.' : 'Write down the first thing that needs doing.'}</p><p><button className="main" onClick={() => run('create')}>New issue <Keys keys="c" /></button></p></div>)}

        {selected.size > 0 && (
          <div className="bulk" role="toolbar" aria-label="Selected issues"><b>{selected.size} selected</b>
            {(['status', 'priority', 'assignee', 'labels'] as const).map(f => <button key={f} onClick={() => run(f)}>{{ status: 'Status', priority: 'Priority', assignee: 'Person', labels: 'Labels' }[f]}<Keys keys={keysForId(f)} /></button>)}
            <button onClick={() => removeThem(targets())}><Icon name="trash" />Delete</button><button className="icon" aria-label="Clear selection" onClick={() => { setSelected(new Set()); home() }}><Icon name="close" /></button></div>
        )}
      </main>

      {snap.phase === 'ready' && (issue ? (
        <Detail key={issue.id} issue={issue} log={snap.log} onClose={() => go({ ...route, issue: null })}
          onTitle={title => tracker.update([issue.id], { title }, undefined, `title ${issue.id}`)} onBody={body => tracker.update([issue.id], { body }, undefined, `body ${issue.id}`)}
          onPick={(field, near) => setOpen({ kind: 'pick', field, ids: [issue.id], near })} onDelete={() => removeThem([issue.id])}
          onCopy={() => { (navigator.clipboard?.writeText(location.href) ?? Promise.reject()).then(() => say('Link copied'), () => say('The browser blocked copying. The address bar has the link.')) }} />
      ) : route.issue && (
        <aside className="detail" aria-label="Missing issue"><header><button className="icon" aria-label="Back to the list" onClick={() => go({ ...route, issue: null })}><Icon name="back" /></button><code>{route.issue}</code></header>
          <div className="blank"><h2>{route.issue} isn't here</h2><p>It may have been deleted, or made on another device.</p><p><button onClick={() => go({ ...route, issue: null })}>Back to the list</button></p></div></aside>
      ))}

      <div className="low" aria-label="Quick actions"><button onClick={() => run('palette')}><Icon name="search" />Find</button><button className="main" onClick={() => run('create')}><Icon name="plus" />New</button><button disabled={!snap.canUndo} onClick={() => run('undo')}><Icon name="undo" />Undo</button></div>

      <div className="notes" role="status" aria-live="polite">{note && <p key={note.id}><span>{note.text}</span>{note.undo && <button onClick={() => { run('undo'); home() }}>Undo</button>}</p>}</div>

      {open?.kind === 'pick' && picked.length > 0 && <Picker field={open.field} issues={picked} near={open.near} onClose={close} onLabel={setLabel}
        onPick={to => { const change = tracker.update(open.ids, to); if (change && (to.status || open.ids.length > 1)) say(change.label, true); close() }} />}
      {open?.kind === 'palette' && <Palette issues={[...snap.issues.values()]} usable={usable} onRun={id => { setOpen(null); requestAnimationFrame(() => latest.current.run(id)) }} onOpen={showIssue} onClose={close} />}
      {open?.kind === 'help' && <Help onClose={close} onHard={what => { void tracker.startWith(what === 'many' ? many() : what === 'none' ? [] : samples()); setSelected(new Set()); go({ view: route.view, issue: null, q: '' }); close() }} />}
      {open?.kind === 'create' && <Create status={open.status} onClose={close} onCreate={d => {
        const made = tracker.create(d)
        close()
        if (!made) return
        setCursor(made.id)
        const hidden = !grouped([made], parse(route.q)).some(g => g.issues.length)
        say(hidden ? `Created ${made.id}. The filter is hiding it.` : `Created ${made.id} in ${statusName(made.status)}`, true)
      }} />}
    </div>
  )
}
const keysForId = (f: PickField) => keysFor(f)[0].toLowerCase()
