import { describe, expect, it } from 'vitest'
import { between, type Change } from '../src/changes'
import { score, search } from '../src/fuzzy'
import { SHORTCUTS, reader, stroke } from '../src/keys'
import type { Issue } from '../src/model'
import { grouped, matches, parse } from '../src/query'
import { read, write } from '../src/route'
import { many, samples } from '../src/seed'
import type { Store } from '../src/storage'
import { Tracker, type Link } from '../src/tracker'

let time = 0
const memory = (over: Partial<Store> = {}): Store => ({ load: async () => ({ issues: [], log: [], fresh: true }), save: async () => {}, replace: async () => {}, ...over })
async function tracker(store = memory(), link?: Link) {
  time = 1_000_000
  let n = 0
  const t = new Tracker(store, () => samples(), link, () => time, () => `c${++n}`)
  await t.load()
  return t
}
const get = (t: Tracker, id: string) => t.get().issues.get(id)!
const column = (t: Tracker, s: Issue['status']) => grouped(t.get().issues.values(), parse('')).find(g => g.status === s)!.issues.map(i => i.id)

describe('undo', () => {
  it('puts back exactly what was there, for one issue and for many', async () => {
    const t = await tracker(), before = [...t.get().issues.values()].map(i => ({ ...i, updated: 0 }))
    t.update(['TCK-1', 'TCK-2', 'TCK-3'], { status: 'done' }); t.remove(['TCK-4', 'TCK-5']); t.create({ title: 'New' })
    t.undo(); t.undo(); t.undo()
    const after = [...t.get().issues.values()].map(i => ({ ...i, updated: 0 }))
    expect(after.sort((a, b) => a.n - b.n)).toEqual(before.sort((a, b) => a.n - b.n))
    expect(t.get().canUndo).toBe(false)
  })
  it('redo does it again, and a new edit clears redo', async () => {
    const t = await tracker()
    t.update(['TCK-1'], { priority: 1 }); t.undo(); t.redo()
    expect(get(t, 'TCK-1').priority).toBe(1)
    t.undo(); t.update(['TCK-2'], { priority: 4 })
    expect(t.get().canRedo).toBe(false)
  })
  it('never overwrites a newer edit to the same field', async () => {
    let hear: (c: Change) => void = () => {}
    const t = await tracker(memory(), { send() {}, receive: fn => { hear = fn } })
    t.update(['TCK-1'], { status: 'done', priority: 1 })
    hear({ id: 'other', at: time, label: 'x', steps: [{ kind: 'edit', id: 'TCK-1', to: { status: 'review' }, from: { status: 'done' } }] })
    expect(t.undo()!.kept).toBe(1)
    expect(get(t, 'TCK-1').status).toBe('review')
    expect(get(t, 'TCK-1').priority).toBe(samples().find(i => i.id === 'TCK-1')!.priority)
  })
  it('undoes a burst of typing in one go, but not two separate bursts', async () => {
    const t = await tracker(), old = get(t, 'TCK-1').title
    for (const title of ['A', 'Ab', 'Abc']) { t.update(['TCK-1'], { title }, undefined, 'title TCK-1'); time += 200 }
    time += 5000
    t.update(['TCK-1'], { title: 'Abcd' }, undefined, 'title TCK-1')
    t.undo(); expect(get(t, 'TCK-1').title).toBe('Abc')
    t.undo(); expect(get(t, 'TCK-1').title).toBe(old)
  })
  it('does nothing, and says so, when an edit changes nothing', async () => {
    const t = await tracker()
    expect(t.update(['TCK-1'], { status: get(t, 'TCK-1').status })).toBeNull()
    expect(t.get().canUndo).toBe(false)
  })
})

describe('order on the board', () => {
  it('drops a card where it was let go', async () => {
    const t = await tracker(), [a, b, c] = column(t, 'todo')
    t.move(c, 'todo', 0); expect(column(t, 'todo').slice(0, 3)).toEqual([c, a, b])
    t.move(c, 'todo', 1); expect(column(t, 'todo').slice(0, 3)).toEqual([a, c, b])
    t.move(c, 'done', 999); expect(column(t, 'done').at(-1)).toBe(c)
  })
  it('spaces a column out when the gap between two cards is used up, still as one undo', async () => {
    const t = await tracker(), [a, b] = column(t, 'todo')
    let last = b
    for (let k = 0; k < 80; k++) { const id = t.create({ title: `n${k}`, status: 'todo' })!.id; t.move(id, 'todo', column(t, 'todo').filter(x => x !== id).indexOf(a) + 1); last = id }
    const order = column(t, 'todo'), ranks = order.map(id => get(t, id).rank)
    expect(order[order.indexOf(a) + 1]).toBe(last)
    expect(ranks.every((r, i) => i === 0 || r > ranks[i - 1])).toBe(true)
    const before = order; t.move(b, 'todo', 0); t.undo(); expect(column(t, 'todo')).toEqual(before)
  })
  it('says when there is no room left', () => { expect(between(1, 1 + 1e-9)).toBeNull(); expect(between(undefined, undefined)).toBe(0); expect(between(0, 10)).toBe(5) })
})

describe('saving', () => {
  it('keeps everything after a failed save and writes it, in order, on retry', async () => {
    let broken = true
    const wrote: string[] = []
    const t = await tracker(memory({ save: async c => { if (broken) throw new Error('full'); wrote.push(c.label) } }))
    t.update(['TCK-1'], { status: 'done' }); t.update(['TCK-2'], { status: 'done' })
    await new Promise(r => setTimeout(r, 5))
    expect(t.get().saving).toBe('failed'); expect(get(t, 'TCK-1').status).toBe('done')
    broken = false; await t.flush()
    expect(t.get().saving).toBe('saved'); expect(wrote).toEqual(['Moved TCK-1 to Done', 'Moved TCK-2 to Done'])
  })
  it('writes nothing when reading failed', async () => {
    let writes = 0
    const t = await tracker(memory({ load: async () => { throw new Error('no') }, save: async () => { writes++ }, replace: async () => { writes++ } }))
    expect(t.get().phase).toBe('unreadable'); expect(writes).toBe(0)
  })
  it('does not echo a change that came from another tab', async () => {
    let hear: (c: Change) => void = () => {}
    const sent: Change[] = []
    const t = await tracker(memory(), { send: c => sent.push(c), receive: fn => { hear = fn } })
    hear({ id: 'x', at: time, label: 'x', steps: [{ kind: 'edit', id: 'TCK-1', to: { title: 'From the other tab' }, from: {} }] })
    expect(get(t, 'TCK-1').title).toBe('From the other tab'); expect(sent).toEqual([]); expect(t.get().canUndo).toBe(false)
  })
})

it('numbers go on past deleted issues', async () => {
  const t = await tracker(), a = t.create({ title: 'one' })!
  t.remove([a.id])
  expect(t.create({ title: 'two' })!.n).toBe(a.n + 1)
  expect(t.create({ title: '   ' })).toBeNull()
})

describe('filter', () => {
  it('reads people, labels, status, priority and words', () => {
    expect(parse('cabin @mei #bug s:doing p:high')).toEqual({ words: ['cabin'], people: ['mei'], labels: ['bug'], status: ['doing'], priority: [2] })
    expect(parse('status:in-progress @nobody').status).toEqual(['doing']); expect(parse('@nobody').people).toEqual([null])
  })
  it('searches for a filter it does not know as plain text', () => expect(parse('@zzz #9 status:zzz').words).toEqual(['@zzz', '#9', 'status:zzz']))
  it('any of the same kind, all of different kinds', () => {
    const i = samples().find(x => x.assignee === 'mei' && x.labels.includes('design') && x.labels.includes('access'))!
    expect(matches(i, parse('@mei @ravi'))).toBe(true); expect(matches(i, parse('@mei #design #access'))).toBe(true); expect(matches(i, parse('@mei #bug'))).toBe(false)
  })
  it('stays quick with 5,000 issues', () => {
    const list = many(5000), start = performance.now()
    for (const q of ['s', 'se', 'sea', 'seat', 'seat @mei']) grouped(list, parse(q))
    expect((performance.now() - start) / 5).toBeLessThan(60)
  })
})

describe('keys', () => {
  const key = (k: string, o = {}) => stroke({ key: k, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...o })
  it('has no two shortcuts on the same keys', () => expect(new Set(SHORTCUTS.map(s => s.keys)).size).toBe(SHORTCUTS.length))
  it('no single key hides the start of a two-key shortcut', () => {
    const firsts = SHORTCUTS.filter(s => s.keys.includes(' ')).map(s => s.keys.split(' ')[0])
    expect(SHORTCUTS.some(s => firsts.includes(s.keys))).toBe(false)
  })
  it('reads ⌘⇧Z, Ctrl+K and ? on any keyboard', () => {
    expect(key('Z', { metaKey: true, shiftKey: true })).toBe('mod+shift+z'); expect(key('k', { ctrlKey: true })).toBe('mod+k'); expect(key('?', { shiftKey: true })).toBe('?'); expect(key('Shift', { shiftKey: true })).toBe('')
  })
  it('waits one second for the second key', () => {
    let now = 0; const next = reader(() => now)
    expect(next('g')).toBeNull(); now = 500; expect(next('b')).toBe('goBoard')
    next('g'); now = 5000; expect(next('a')).toBe('assignee')
  })
})

it('finds by scattered letters and prefers the start of words', () => {
  expect(score('bp', 'Boarding pass')).toBeGreaterThan(score('bp', 'Submit paper')); expect(score('zz', 'Boarding')).toBe(0)
  const hits = search('boat', samples(), i => i.title).map(i => i.title)
  expect(hits.length).toBeGreaterThan(1); expect(hits.every(t => /boat/i.test(t))).toBe(true)
})
it('the address survives a round trip, and nonsense falls back to the list', () => {
  const r = { view: 'board' as const, issue: 'TCK-12', q: '#bug & "two words"' }
  expect(read(write(r))).toEqual(r); expect(read('#/nope/<script>')).toEqual({ view: 'all', issue: null, q: '' })
})
