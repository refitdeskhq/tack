# Tack

A keyboard-first issue tracker that keeps everything on your device. A study build by Refit Desk for the [Clone Hackathon](https://hax.baby/clone), Round 1.

It studies how a fast issue tracker behaves. It isn't a copy of one: the name, look and data are its own, and it isn't connected with any other product.

**Try it:** https://refitdeskhq.github.io/tack/. Press `?` for the shortcuts and for buttons that show the hard cases: 2,000 issues, no issues, a slow start, failed reading, failed saving.

## Run it

Needs Node 22 or newer.

```bash
npm install
npm run dev
```

`npm test` runs the tests. `npm run build` checks the types and writes a static site to `dist/`.

## How it works

Every edit is a **Change**: a few small steps, each holding what was there before.

| File | Job |
|---|---|
| `src/changes.ts` | Apply a change, undo it without touching newer edits, find a rank between two cards |
| `src/tracker.ts` | The only place that holds issues. Undo, redo, saving in order, retry after a failure |
| `src/storage.ts` | IndexedDB, plus a wrapper that fails on purpose (`?fail=write`, `?fail=read`, `?slow=2000`) |
| `src/keys.ts` | One table of shortcuts, read by the key handler, the help sheet and the command menu |
| `src/query.ts`, `src/fuzzy.ts` | The filter box and the find box |
| `src/route.ts` | The address holds the view, the open issue and the filter |
| `src/Windowed.tsx` | Draws only the rows on screen |
| `src/Views.tsx`, `src/Detail.tsx`, `src/Picker.tsx`, `src/Dialogs.tsx` | The screens |
| `src/App.tsx` | Cursor, selection, and what each command does |

React is the only library in the page. The icons are drawn by hand.

## Limits

- One device. Tabs in the same browser stay in step, but there is no server and no sign-in.
- The history keeps the last 400 changes.
- Dragging cards with a finger starts with a long press.

## AI use

Claude (Anthropic), through Claude Code, wrote most of the code and tests under the direction of the person behind Refit Desk, who answers for it. No template, component library or scraped file was used.

MIT licence.
