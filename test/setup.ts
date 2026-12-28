import 'fake-indexeddb/auto'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'
afterEach(() => { cleanup(); location.hash = ''; sessionStorage.clear() })
// jsdom has no layout, so give every scroll box a height to draw rows into.
Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get() { return 900 } })
window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as never
