import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import type { Change } from './changes'
import { samples } from './seed'
import { browserStore, troubled } from './storage'
import './styles.css'
import { Tracker, type Link } from './tracker'

// Tabs tell each other about changes, so two open tabs never show different things.
function tabs(): Link | undefined {
  if (typeof BroadcastChannel === 'undefined') return undefined
  const channel = new BroadcastChannel('tack')
  return { send: c => channel.postMessage(c), receive: fn => { channel.onmessage = e => fn(e.data as Change) } }
}

const tracker = new Tracker(troubled(browserStore(), new URLSearchParams(location.search)), samples, tabs())
void tracker.load()
addEventListener('beforeunload', e => { if (tracker.get().saving !== 'saved') e.preventDefault() })
createRoot(document.getElementById('root')!).render(<StrictMode><App tracker={tracker} /></StrictMode>)
