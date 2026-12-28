import { act, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { App } from '../src/App'
import { many, samples } from '../src/seed'
import type { Store } from '../src/storage'
import { Tracker } from '../src/tracker'

const store = (over: Partial<Store> = {}): Store => ({ load: async () => ({ issues: samples(), log: [], fresh: false }), save: async () => {}, replace: async () => {}, ...over })
async function start(over: Partial<Store> = {}, hash = '') {
  location.hash = hash
  const t = new Tracker(store(over), samples), user = userEvent.setup()
  const view = render(<App tracker={t} />)
  await act(async () => { await t.load() })
  await act(() => new Promise(r => setTimeout(r, 30)))
  return { t, user, view, here: () => document.querySelector('.here[data-issue]')?.getAttribute('data-issue') }
}

describe('with only the keyboard', () => {
  it('moves, selects two issues, sends them to Done and takes it back', async () => {
    const { t, user, here } = await start()
    const first = here()!; await user.keyboard('x j x'.replaceAll(' ', '')); const second = here()!
    expect(second).not.toBe(first); expect(screen.getByRole("toolbar").textContent).toContain("2 selected")
    await user.keyboard('s'); await user.keyboard('done{Enter}')
    expect([first, second].map(i => t.get().issues.get(i)!.status)).toEqual(['done', 'done'])
    expect(screen.getByText("Moved 2 issues to Done")).toBeTruthy()
    await user.keyboard('{Meta>}z{/Meta}')
    expect(t.get().issues.get(first)!.status).not.toBe('done')
  })
  it('makes an issue, and refuses one without a title', async () => {
    const { t, user, here } = await start(), before = t.get().issues.size
    await user.keyboard('c'); await user.keyboard('{Meta>}{Enter}{/Meta}')
    expect(screen.getByRole("alert").textContent).toContain("title"); expect(t.get().issues.size).toBe(before)
    await user.keyboard('The gangway squeaks{Meta>}{Enter}{/Meta}')
    expect(t.get().issues.size).toBe(before + 1); expect(t.get().issues.get(here()!)!.title).toBe('The gangway squeaks')
  })
  it('a half-written issue survives closing the box', async () => {
    const { user } = await start()
    await user.keyboard('c'); await user.keyboard('Half a tho'); await user.keyboard('{Escape}'); expect(screen.queryByRole('dialog')).toBeNull()
    await user.keyboard('c'); expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("Half a tho")
  })
  it('letters typed into a field never fire shortcuts', async () => {
    const { t, user } = await start(); await user.keyboard('{Enter}')
    await act(() => new Promise(r => setTimeout(r, 30)))
    const box = await screen.findByLabelText('Description'); await user.click(box); await user.keyboard('xspcjk?/')
    expect(screen.queryByRole('dialog')).toBeNull(); expect(screen.queryByRole('toolbar')).toBeNull()
    expect([...t.get().issues.values()].some(i => i.body.includes('xspcjk?/'))).toBe(true)
  })
  it('Escape closes a menu even when focus has slipped out of it, and other keys go back into it', async () => {
    const { user } = await start(); await user.keyboard('s'); act(() => document.querySelector<HTMLElement>('.list')!.focus())
    await user.keyboard('x'); expect(document.activeElement?.closest('[role=dialog]')).toBeTruthy(); expect(screen.queryByRole('toolbar')).toBeNull()
    act(() => document.querySelector<HTMLElement>('.list')!.focus()); await user.keyboard('{Escape}'); expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('opens from the find box, steps to the next issue, and Escape goes back', async () => {
    const { user } = await start()
    await user.keyboard('{Meta>}k{/Meta}'); await user.keyboard('last cabin{Enter}')
    await waitFor(() => expect(location.hash).toMatch(/TCK-\d+/)); const at = location.hash
    await act(() => new Promise(r => setTimeout(r, 30)))
    await user.keyboard('j'); await waitFor(() => expect(location.hash).not.toBe(at)); expect(location.hash).toMatch(/TCK-\d+/)
    await user.keyboard('{Escape}'); await waitFor(() => expect(location.hash).toBe('#/all'))
  })
  it('on the board, Shift and an arrow carry a card to the next column', async () => {
    const { t, user, here } = await start({}, '#/board'); const id = here()!, was = t.get().issues.get(id)!.status
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}'); expect(t.get().issues.get(id)!.status).not.toBe(was); expect(here()).toBe(id)
  })
})

describe('hard cases', () => {
  it('labels that only some of the selected issues have are shown as "some", and one press gives them to all', async () => {
    const { t, user } = await start()
    await user.keyboard('xjx'); await user.keyboard('l'); const bug = screen.getByRole('option', { name: /Bug/ }); expect(within(bug).getByText('some')).toBeTruthy()
    await user.click(bug); const ids = [...document.querySelectorAll('.row.picked')].map(e => e.getAttribute('data-issue')!)
    expect(ids.every(i => t.get().issues.get(i)!.labels.includes('bug'))).toBe(true); expect(screen.getByRole('dialog')).toBeTruthy()
  })
  it('on a phone, a long press lifts a card and stops the page from scrolling; a quick swipe does not', async () => {
    await start({}, '#/board'); const card = document.querySelector<HTMLElement>('.card')!, touch = { pointerType: 'touch', clientX: 5, clientY: 5, button: 0 }
    const scrolls = () => { const e = createEvent.touchMove(card); fireEvent(card, e); return !e.defaultPrevented }
    fireEvent.pointerDown(card, touch); fireEvent.pointerMove(card, { ...touch, clientY: 40 }); await act(() => new Promise(r => setTimeout(r, 320)))
    expect(document.querySelector('.ghost')).toBeNull(); expect(scrolls()).toBe(true); fireEvent.pointerUp(card, touch)
    fireEvent.pointerDown(card, touch); await act(() => new Promise(r => setTimeout(r, 320)))
    expect(document.querySelector('.ghost')).toBeTruthy(); expect(scrolls()).toBe(false)
    fireEvent.pointerCancel(card, touch); expect(document.querySelector('.ghost')).toBeNull()
  })
  it('no matches, a missing issue, no issues at all', async () => {
    const a = await start({}, '#/all?q=zebra'); expect(screen.getByText('Nothing matches “zebra”')).toBeTruthy()
    await a.user.click(document.querySelector<HTMLElement>('.blank button')!); expect(screen.queryByText('Nothing matches “zebra”')).toBeNull()
    a.view.unmount()
    const b = await start({}, '#/all/TCK-999'); expect(screen.getByText("TCK-999 isn't here")).toBeTruthy(); b.view.unmount()
    await start({ load: async () => ({ issues: [], log: [], fresh: false }) }); expect(screen.getByText('No issues yet')).toBeTruthy()
  })
  it('warns when saving fails and clears the warning after a good retry', async () => {
    let broken = true; const { user } = await start({ save: async () => { if (broken) throw new Error('full') } })
    await user.keyboard('p'); await user.keyboard('low{Enter}'); expect((await screen.findByRole("alert")).textContent).toContain("being saved")
    broken = false; await user.click(screen.getByText('Try again')); await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })
  it('says so when saved issues cannot be read', async () => { await start({ load: async () => { throw new Error('no') } }); expect(screen.getByText("Your issues couldn't be read")).toBeTruthy() })
  it('draws a screenful, not 2,000 rows', async () => {
    await start({ load: async () => ({ issues: many(2000), log: [], fresh: false }) })
    expect(document.querySelectorAll('.row').length).toBeLessThan(60); expect(screen.getByText('Inbox')).toBeTruthy()
  })
  it('filtering far down a long list shows the matches at once', async () => {
    const { user } = await start({ load: async () => ({ issues: many(2000), log: [], fresh: false }) }), list = document.querySelector<HTMLElement>('.list')!
    act(() => { list.scrollTop = 70_000; list.dispatchEvent(new Event('scroll', { bubbles: true })) }); expect(document.querySelectorAll('.row').length).toBeGreaterThan(5)
    await user.keyboard('/'); await act(() => new Promise(r => setTimeout(r, 30))); await user.keyboard('seat map @mei #bug'); expect(document.querySelectorAll('.row').length).toBeGreaterThan(3)
  })
  it('menus can take focus the moment they open', async () => { // a real browser refuses focus inside visibility: hidden, jsdom doesn't
    const { user } = await start(); await user.keyboard('s'); expect(document.querySelector<HTMLElement>('.picker')!.style.visibility).toBe('')
  })
  it('after a delete the cursor lands on the neighbour', async () => {
    const { user, here } = await start(); await user.keyboard('j'); const gone = here(); await user.keyboard('j'); const next = here(); await user.keyboard('k{Meta>}{Backspace}{/Meta}')
    expect(document.querySelector(`[data-issue="${gone}"]`)).toBeNull(); expect(here()).toBe(next)
  })
})
