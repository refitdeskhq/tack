// The one place that holds issues. Screens read from it and call its actions; they never edit issues themselves.
import { apply, between, edit, invert, type Change, type Issues, type Step } from './changes'
import { priorityName, personName, statusName, type Issue, type Patch, type StatusId } from './model'
import { byRank } from './query'
import type { Store } from './storage'

export type Saving = 'saved' | 'saving' | 'failed'
export interface Snapshot {
  phase: 'loading' | 'ready' | 'unreadable'
  issues: Issues
  log: readonly Change[]
  saving: Saving
  canUndo: boolean
  canRedo: boolean
}
export interface Link { send(change: Change): void; receive(fn: (change: Change) => void): void }

const MERGE_MS = 1500
const count = (n: number) => (n === 1 ? '' : ` ${n} issues`)

export class Tracker {
  private snap: Snapshot = { phase: 'loading', issues: new Map(), log: [], saving: 'saved', canUndo: false, canRedo: false }
  private listeners = new Set<() => void>()
  private past: Change[] = []
  private future: Change[] = []
  private unsaved: Change[] = []
  private writing = false
  private tick = 0
  private lastAt = 0

  constructor(
    private store: Store,
    private sample: () => Issue[],
    private link?: Link,
    private clock: () => number = Date.now,
    private newId: () => string = () => crypto.randomUUID(),
  ) {
    link?.receive(change => this.commit(change, false))
  }

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn) } }
  get = () => this.snap

  private set(part: Partial<Snapshot>) {
    this.snap = { ...this.snap, ...part, canUndo: this.past.length > 0, canRedo: this.future.length > 0 }
    this.listeners.forEach(fn => fn())
  }

  async load() {
    this.set({ phase: 'loading' })
    try {
      const { issues, log, fresh } = await this.store.load()
      const list = fresh ? this.sample() : issues
      if (fresh) await this.store.replace(list).catch(() => this.set({ saving: 'failed' }))
      this.lastAt = log.at(-1)?.at ?? 0
      this.set({ phase: 'ready', issues: new Map(list.map(i => [i.id, i])), log })
    } catch {
      this.set({ phase: 'unreadable' }) // nothing is written, so whatever is saved stays as it is
    }
  }

  /** Swaps in a whole new list. Used by "Start with samples" and the hard cases. */
  async startWith(issues: Issue[]) {
    this.past = []; this.future = []; this.unsaved = []
    this.set({ phase: 'ready', issues: new Map(issues.map(i => [i.id, i])), log: [], saving: 'saving' })
    await this.store.replace(issues).then(() => this.set({ saving: 'saved' }), () => this.set({ saving: 'failed' }))
  }

  // ---- making changes ----

  /** Always later than the change before, so the history can be put back in order after a reload. */
  private now() { return (this.lastAt = Math.max(this.clock(), this.lastAt + 1)) }

  private commit(change: Change, mine: boolean) {
    this.snap = { ...this.snap, issues: apply(this.snap.issues, change), log: [...this.snap.log, change].slice(-400) }
    if (mine) { this.unsaved.push(change); this.link?.send(change); void this.flush() }
    this.set({})
  }

  private run(label: string, steps: (Step | null)[], mergeKey?: string): Change | null {
    const real = steps.filter((s): s is Step => s !== null)
    if (!real.length) return null
    const at = this.now(), change: Change = { id: this.newId(), at, label, steps: real }
    const last = this.past.at(-1)
    // Typing saves often but undoes in one go: a quick run of edits to the same field becomes one undo step.
    if (mergeKey && last?.label === label && at - last.at < MERGE_MS && last.steps.length === 1 && this.mergeKey === mergeKey) {
      const a = last.steps[0], b = real[0]
      if (a.kind === 'edit' && b.kind === 'edit') this.past[this.past.length - 1] = { ...last, at, steps: [{ ...b, from: { ...b.from, ...a.from } }] }
    } else this.past.push(change)
    this.mergeKey = mergeKey ?? null
    if (this.past.length > 200) this.past.shift()
    this.future = []
    this.commit(change, true)
    return change
  }
  private mergeKey: string | null = null

  create(input: { title: string } & Patch): Issue | null {
    const title = input.title.trim()
    if (!title) return null
    const all = [...this.snap.issues.values()], status = input.status ?? 'inbox', at = this.clock()
    // Numbers also count past issues deleted in the last 400 changes, so an old link doesn't open a different issue.
    const used = this.snap.log.flatMap(c => c.steps).map(s => (s.kind === 'edit' ? 0 : s.issue.n))
    const n = Math.max(0, ...all.map(i => i.n), ...used) + 1
    const top = all.filter(i => i.status === status).sort(byRank)[0]
    const issue: Issue = {
      id: `TCK-${n}`, n, title, body: input.body ?? '', status, priority: input.priority ?? 0, assignee: input.assignee ?? null,
      labels: input.labels ?? [], rank: between(undefined, top?.rank) ?? 0, created: at, updated: at,
    }
    this.run(`Created ${issue.id}`, [{ kind: 'add', issue }])
    return issue
  }

  update(ids: string[], to: Patch, label?: string, mergeKey?: string) {
    const issues = ids.map(id => this.snap.issues.get(id)).filter(i => i !== undefined)
    const one = issues.length === 1 ? ` ${issues[0].id}` : ''
    const what = label ?? (
      to.status !== undefined ? `Moved${one || count(issues.length)} to ${statusName(to.status)}`
        : to.priority !== undefined ? `Set${one || count(issues.length)} to ${priorityName(to.priority)}`
          : to.assignee !== undefined ? `Gave${one || count(issues.length)} to ${personName(to.assignee)}`
            : `Edited${one || count(issues.length)}`)
    return this.run(what, issues.map(i => edit(i, to)), mergeKey)
  }

  /** Each issue gets its own patch, but it is one step to undo. */
  updateEach(ids: string[], to: (issue: Issue) => Patch, label: string) {
    return this.run(label, ids.map(id => { const i = this.snap.issues.get(id); return i ? edit(i, to(i)) : null }))
  }

  remove(ids: string[]) {
    const issues = ids.map(id => this.snap.issues.get(id)).filter(i => i !== undefined)
    return this.run(`Deleted ${issues.length === 1 ? issues[0].id : `${issues.length} issues`}`, issues.map(issue => ({ kind: 'remove', issue })))
  }

  /** Puts an issue at a place in a column. `index` counts the column without the issue itself. */
  move(id: string, status: StatusId, index: number) {
    const issue = this.snap.issues.get(id)
    if (!issue) return null
    const column = [...this.snap.issues.values()].filter(i => i.status === status && i.id !== id).sort(byRank)
    const at = Math.max(0, Math.min(index, column.length))
    const rank = between(column[at - 1]?.rank, column[at]?.rank)
    const label = issue.status === status ? `Reordered ${id}` : `Moved ${id} to ${statusName(status)}`
    if (rank !== null) return this.run(label, [edit(issue, { status, rank })])
    // No room between the neighbours: space the whole column out again, as part of the same change.
    const order = [...column.slice(0, at), issue, ...column.slice(at)]
    return this.run(label, order.map((i, k) => edit(i, { status, rank: k * 1024 })))
  }

  undo() { return this.step(this.past, this.future) }
  redo() { return this.step(this.future, this.past) }
  private step(from: Change[], to: Change[]): { label: string; kept: number } | null {
    const change = from.pop()
    if (!change) return null
    const { change: back, kept } = invert(this.snap.issues, change, this.newId(), this.now())
    this.mergeKey = null
    if (back.steps.length) { to.push(back); this.commit(back, true) } else this.set({})
    return { label: change.label, kept }
  }

  // ---- saving ----

  /** Writes in order, one at a time. On failure everything unsaved waits, so a retry loses nothing. */
  async flush() {
    if (this.writing) return
    this.writing = true
    const mine = ++this.tick
    if (this.snap.saving !== 'saving') this.set({ saving: 'saving' })
    try {
      while (this.unsaved.length) { const c = this.unsaved[0]; await this.store.save(c, this.snap.issues); if (this.unsaved[0] === c) this.unsaved.shift() }
      this.writing = false
      if (mine === this.tick) this.set({ saving: 'saved' })
    } catch {
      this.writing = false
      this.set({ saving: 'failed' })
    }
  }
}
