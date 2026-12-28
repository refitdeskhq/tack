// Saving on this device, in IndexedDB. The rest of the app only sees load() and save().
import type { Change } from './changes'
import type { Issue } from './model'

export interface Saved { issues: Issue[]; log: Change[]; fresh: boolean }
export interface Store {
  load(): Promise<Saved>
  save(change: Change, now: ReadonlyMap<string, Issue>): Promise<void>
  replace(issues: Issue[]): Promise<void>
}

const done = (tx: IDBTransaction) => new Promise<void>((ok, no) => {
  tx.oncomplete = () => ok()
  tx.onabort = tx.onerror = () => no(tx.error ?? new Error('The browser stopped the save'))
})
const ask = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })

export function browserStore(name = 'tack'): Store {
  let opening: Promise<IDBDatabase> | null = null
  const open = () => (opening ??= new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open(name, 1)
    r.onupgradeneeded = () => {
      r.result.createObjectStore('issues', { keyPath: 'id' })
      r.result.createObjectStore('log', { keyPath: 'id' }).createIndex('at', 'at')
      r.result.createObjectStore('about')
    }
    r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result) }
    r.onerror = () => no(r.error)
    r.onblocked = () => no(new Error('Another tab is holding an older copy open'))
  }).catch(e => { opening = null; throw e }))

  return {
    async load() {
      const db = await open()
      const tx = db.transaction(['issues', 'log', 'about'])
      const [issues, log, used] = await Promise.all([
        ask(tx.objectStore('issues').getAll() as IDBRequest<Issue[]>),
        ask(tx.objectStore('log').index('at').getAll() as IDBRequest<Change[]>),
        ask(tx.objectStore('about').get('used')),
      ])
      return { issues, log: log.slice(-400), fresh: !used }
    },
    // Only the issues a change touched are written, all of them or none.
    async save(change, now) {
      const db = await open()
      const tx = db.transaction(['issues', 'log', 'about'], 'readwrite')
      const ids = new Set(change.steps.map(s => (s.kind === 'edit' ? s.id : s.issue.id)))
      for (const id of ids) {
        const issue = now.get(id)
        if (issue) tx.objectStore('issues').put(issue)
        else tx.objectStore('issues').delete(id)
      }
      tx.objectStore('log').put(change)
      tx.objectStore('about').put(true, 'used')
      await done(tx)
    },
    async replace(issues) {
      const db = await open()
      const tx = db.transaction(['issues', 'log', 'about'], 'readwrite')
      tx.objectStore('issues').clear()
      tx.objectStore('log').clear()
      for (const issue of issues) tx.objectStore('issues').put(issue)
      tx.objectStore('about').put(true, 'used')
      await done(tx)
    },
  }
}

/** Wraps a store so that its bad days can be seen on purpose: ?slow=2000, ?fail=read, ?fail=write. */
export function troubled(store: Store, params: URLSearchParams): Store {
  const slow = Math.min(20_000, Number(params.get('slow')) || 0), fail = params.get('fail')
  if (!slow && !fail) return store
  const wait = () => new Promise(r => setTimeout(r, slow))
  return {
    async load() { await wait(); if (fail === 'read') throw new Error('Reading was made to fail on purpose'); return store.load() },
    async save(c, now) { if (fail === 'write') throw new Error('Saving was made to fail on purpose'); return store.save(c, now) },
    replace: i => store.replace(i),
  }
}
