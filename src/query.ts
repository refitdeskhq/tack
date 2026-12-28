// The filter box: "crash status:doing @mei #bug p:high". Words that aren't a known filter are searched as text.
import { LABELS, PEOPLE, PRIORITIES, STATUSES, type Issue, type LabelId, type PersonId, type PriorityId, type StatusId } from './model'

export interface Query {
  words: string[]
  status: StatusId[]
  priority: PriorityId[]
  people: (PersonId | null)[]
  labels: LabelId[]
}

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const pick = <T extends { id: unknown; name: string }>(list: readonly T[], typed: string): T | undefined => {
  const t = key(typed)
  return t ? (list.find(x => key(String(x.id)) === t || key(x.name) === t) ?? list.find(x => key(x.name).startsWith(t))) : undefined
}

export function parse(text: string): Query {
  const q: Query = { words: [], status: [], priority: [], people: [], labels: [] }
  for (const part of text.trim().split(/\s+/).filter(Boolean)) {
    const [, name, value] = part.match(/^(status|s|priority|p):(.+)$/i) ?? []
    if (name) {
      const status = name[0].toLowerCase() === 's' ? pick(STATUSES, value) : undefined
      const priority = name[0].toLowerCase() === 'p' ? pick(PRIORITIES, value) : undefined
      if (status) { q.status.push(status.id); continue }
      if (priority) { q.priority.push(priority.id); continue }
    } else if (part[0] === '@') {
      if (key(part) === 'nobody') { q.people.push(null); continue }
      const person = pick(PEOPLE, part)
      if (person) { q.people.push(person.id); continue }
    } else if (part[0] === '#') {
      const label = pick(LABELS, part)
      if (label) { q.labels.push(label.id); continue }
    }
    q.words.push(part.toLowerCase())
  }
  return q
}

/** Same kind of filter: any of them. Different kinds, labels and words: all of them. */
export function matches(issue: Issue, q: Query): boolean {
  if (q.status.length && !q.status.includes(issue.status)) return false
  if (q.priority.length && !q.priority.includes(issue.priority)) return false
  if (q.people.length && !q.people.includes(issue.assignee)) return false
  if (!q.labels.every(l => issue.labels.includes(l))) return false
  if (!q.words.length) return true
  const hay = `${issue.id} ${issue.title} ${issue.body}`.toLowerCase()
  return q.words.every(w => hay.includes(w))
}

export const byRank = (a: Issue, b: Issue) => a.rank - b.rank || a.n - b.n

export function grouped(issues: Iterable<Issue>, q: Query): { status: StatusId; issues: Issue[] }[] {
  const groups = STATUSES.map(s => ({ status: s.id, issues: [] as Issue[] }))
  for (const issue of issues) if (matches(issue, q)) groups.find(g => g.status === issue.status)!.issues.push(issue)
  for (const g of groups) g.issues.sort(byRank)
  return groups
}
