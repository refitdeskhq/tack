// Every edit is a Change: a few small steps, each holding what was there before.
// That one idea gives undo, redo, the activity list, saving and syncing between tabs.
import { same, type Field, type Issue, type Patch } from './model'

export type Step =
  | { kind: 'add'; issue: Issue }
  | { kind: 'remove'; issue: Issue }
  | { kind: 'edit'; id: string; to: Patch; from: Patch }

export interface Change {
  id: string
  at: number
  label: string // "Moved 3 issues to Done"
  steps: Step[]
}

export type Issues = ReadonlyMap<string, Issue>

export function edit(issue: Issue, to: Patch): Step | null {
  const changed: Patch = {}, from: Patch = {}
  for (const key of Object.keys(to) as Field[]) {
    if (same(issue[key], to[key])) continue
    Object.assign(changed, { [key]: to[key] })
    Object.assign(from, { [key]: issue[key] })
  }
  return Object.keys(changed).length ? { kind: 'edit', id: issue.id, to: changed, from } : null
}

/** Returns a new map. Steps for issues that no longer exist are skipped, never invented. */
export function apply(issues: Issues, change: Change): Map<string, Issue> {
  const next = new Map(issues)
  for (const step of change.steps) {
    if (step.kind === 'add') next.set(step.issue.id, step.issue)
    else if (step.kind === 'remove') next.delete(step.issue.id)
    else {
      const issue = next.get(step.id)
      if (issue) next.set(step.id, { ...issue, ...step.to, updated: change.at })
    }
  }
  return next
}

/**
 * The change that undoes `change` in the present, not in the past.
 * A field somebody has edited since (another tab, say) is left alone and counted in `kept`.
 */
export function invert(issues: Issues, change: Change, id: string, at: number): { change: Change; kept: number } {
  const steps: Step[] = []
  let kept = 0
  for (const step of [...change.steps].reverse()) {
    if (step.kind === 'add') {
      const now = issues.get(step.issue.id)
      if (now) steps.push({ kind: 'remove', issue: now })
    } else if (step.kind === 'remove') {
      if (!issues.has(step.issue.id)) steps.push({ kind: 'add', issue: step.issue })
    } else {
      const now = issues.get(step.id)
      if (!now) { kept++; continue }
      const back: Patch = {}
      for (const key of Object.keys(step.to) as Field[]) {
        if (same(now[key], step.to[key])) Object.assign(back, { [key]: step.from[key] })
        else kept++
      }
      const s = edit(now, back)
      if (s) steps.push(s)
    }
  }
  return { change: { id, at, label: change.label, steps }, kept }
}

/** A rank between two neighbours. Null means the gap is used up and the column needs spacing out. */
export function between(above: number | undefined, below: number | undefined): number | null {
  if (above === undefined && below === undefined) return 0
  if (above === undefined) return below! - 1024
  if (below === undefined) return above + 1024
  const mid = (above + below) / 2
  return mid > above && mid < below && below - above > 1e-6 ? mid : null
}
