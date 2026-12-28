import { expect, it } from 'vitest'
import { samples } from '../src/seed'
import { browserStore } from '../src/storage'
import { Tracker } from '../src/tracker'

const settle = () => new Promise(r => setTimeout(r, 60))

it('what you did is there after a reload, history included', async () => {
  const a = new Tracker(browserStore('one'), () => samples()); await a.load()
  a.update(['TCK-3'], { status: 'done' }); const made = a.create({ title: 'Kept' })!; a.remove(['TCK-4']); await settle()
  const b = new Tracker(browserStore('one'), () => { throw new Error('samples must not come back') }); await b.load()
  expect(b.get().issues.get('TCK-3')!.status).toBe('done'); expect(b.get().issues.get(made.id)!.title).toBe('Kept'); expect(b.get().issues.has('TCK-4')).toBe(false)
  expect(b.get().log.map(c => c.label)).toEqual(['Moved TCK-3 to Done', `Created ${made.id}`, 'Deleted TCK-4'])
})
it('an empty list stays empty after a reload', async () => {
  const a = new Tracker(browserStore('two'), () => samples()); await a.load(); await a.startWith([])
  const b = new Tracker(browserStore('two'), () => samples()); await b.load()
  expect(b.get().issues.size).toBe(0)
})
