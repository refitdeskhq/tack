// What an issue is, and the fixed lists it draws from.

export const STATUSES = [
  { id: 'inbox', name: 'Inbox' },
  { id: 'todo', name: 'To do' },
  { id: 'doing', name: 'In progress' },
  { id: 'review', name: 'In review' },
  { id: 'done', name: 'Done' },
] as const
export type StatusId = (typeof STATUSES)[number]['id']

export const PRIORITIES = [
  { id: 0, name: 'No priority' },
  { id: 1, name: 'Urgent' },
  { id: 2, name: 'High' },
  { id: 3, name: 'Medium' },
  { id: 4, name: 'Low' },
] as const
export type PriorityId = (typeof PRIORITIES)[number]['id']

export const PEOPLE = [
  { id: 'asha', name: 'Asha', hue: 28 },
  { id: 'ravi', name: 'Ravi', hue: 205 },
  { id: 'mei', name: 'Mei', hue: 330 },
  { id: 'tomas', name: 'Tomas', hue: 150 },
] as const
export type PersonId = (typeof PEOPLE)[number]['id']

export const LABELS = [
  { id: 'bug', name: 'Bug', hue: 8 },
  { id: 'design', name: 'Design', hue: 285 },
  { id: 'speed', name: 'Speed', hue: 45 },
  { id: 'access', name: 'Accessibility', hue: 190 },
  { id: 'docs', name: 'Docs', hue: 100 },
] as const
export type LabelId = (typeof LABELS)[number]['id']

export interface Issue {
  id: string // TCK-12
  n: number
  title: string
  body: string
  status: StatusId
  priority: PriorityId
  assignee: PersonId | null
  labels: LabelId[]
  rank: number // order inside a status, smaller is higher
  created: number
  updated: number
}
export type Field = 'title' | 'body' | 'status' | 'priority' | 'assignee' | 'labels' | 'rank'
export type Patch = Partial<Pick<Issue, Field>>

export const statusName = (id: StatusId) => STATUSES.find(s => s.id === id)!.name
export const priorityName = (id: PriorityId) => PRIORITIES[id].name
export const personName = (id: PersonId | null) => PEOPLE.find(p => p.id === id)?.name ?? 'Nobody'
export const labelName = (id: LabelId) => LABELS.find(l => l.id === id)!.name

export const same = (a: unknown, b: unknown): boolean =>
  a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => x === b[i]))
