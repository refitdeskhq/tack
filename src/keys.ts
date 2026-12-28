// One table of shortcuts. The keyboard handler, the help sheet and the command menu all read it, so they can't disagree.
export interface Shortcut { id: string; keys: string; label: string; group: 'Move' | 'Change' | 'Go' | 'App' }

export const SHORTCUTS: Shortcut[] = [
  { id: 'down', keys: 'j', label: 'Next issue', group: 'Move' },
  { id: 'up', keys: 'k', label: 'Previous issue', group: 'Move' },
  { id: 'open', keys: 'enter', label: 'Open issue', group: 'Move' },
  { id: 'back', keys: 'escape', label: 'Close, clear selection, clear filter', group: 'Move' },
  { id: 'select', keys: 'x', label: 'Select', group: 'Move' },
  { id: 'selectDown', keys: 'shift+arrowdown', label: 'Select down (list)', group: 'Move' },
  { id: 'selectUp', keys: 'shift+arrowup', label: 'Select up (list)', group: 'Move' },
  { id: 'selectAll', keys: 'mod+a', label: 'Select everything shown', group: 'Move' },
  { id: 'create', keys: 'c', label: 'New issue', group: 'Change' },
  { id: 'status', keys: 's', label: 'Status', group: 'Change' },
  { id: 'priority', keys: 'p', label: 'Priority', group: 'Change' },
  { id: 'assignee', keys: 'a', label: 'Person', group: 'Change' },
  { id: 'labels', keys: 'l', label: 'Labels', group: 'Change' },
  { id: 'moveLeft', keys: 'shift+arrowleft', label: 'Move card left (board)', group: 'Change' },
  { id: 'moveRight', keys: 'shift+arrowright', label: 'Move card right (board)', group: 'Change' },
  { id: 'remove', keys: 'mod+backspace', label: 'Delete', group: 'Change' },
  { id: 'undo', keys: 'mod+z', label: 'Undo', group: 'Change' },
  { id: 'redo', keys: 'mod+shift+z', label: 'Redo', group: 'Change' },
  { id: 'goAll', keys: 'g a', label: 'All issues', group: 'Go' },
  { id: 'goMine', keys: 'g m', label: 'Open work', group: 'Go' },
  { id: 'goBoard', keys: 'g b', label: 'Board', group: 'Go' },
  { id: 'palette', keys: 'mod+k', label: 'Find anything', group: 'App' },
  { id: 'filter', keys: '/', label: 'Filter', group: 'App' },
  { id: 'theme', keys: 'mod+shift+l', label: 'Light or dark', group: 'App' },
  { id: 'help', keys: '?', label: 'Shortcuts', group: 'App' },
]
const ALSO: Record<string, string> = { arrowdown: 'j', arrowup: 'k', 'mod+y': 'mod+shift+z', 'mod+delete': 'mod+backspace' }

export function stroke(e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey'>): string {
  const key = e.key.toLowerCase()
  if (['shift', 'meta', 'control', 'alt'].includes(key)) return ''
  const mod = e.metaKey || e.ctrlKey
  // Shift is only spelled out when it isn't already part of the character, as it is in "?".
  const shift = e.shiftKey && (key.length > 1 || mod || /[a-z]/.test(key))
  return (mod ? 'mod+' : '') + (e.altKey ? 'alt+' : '') + (shift ? 'shift+' : '') + (key === ' ' ? 'space' : key)
}

/** Remembers the first key of "g b" for a second, then forgets it. */
export function reader(clock: () => number = Date.now) {
  const firsts = new Set(SHORTCUTS.filter(s => s.keys.includes(' ')).map(s => s.keys.split(' ')[0]))
  let held = '', since = 0
  return (typed: string): string | null => {
    if (!typed) return null
    const s = ALSO[typed] ?? typed, waiting = held && clock() - since < 1000 ? held : ''
    held = ''
    if (waiting) return SHORTCUTS.find(x => x.keys === `${waiting} ${s}`)?.id ?? null
    if (firsts.has(s)) { held = s; since = clock(); return null }
    return SHORTCUTS.find(x => x.keys === s)?.id ?? null
  }
}

const mac = typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent)
const PRETTY: Record<string, string> = {
  mod: mac ? '⌘' : 'Ctrl', shift: mac ? '⇧' : 'Shift', enter: '↵', escape: 'Esc', backspace: '⌫',
  arrowup: '↑', arrowdown: '↓', arrowleft: '←', arrowright: '→',
}
export const pretty = (keys: string): string[] => keys.split(/[ +]/).map(k => PRETTY[k] ?? k.toUpperCase())
export const keysFor = (id: string) => pretty(SHORTCUTS.find(s => s.id === id)?.keys ?? '')
