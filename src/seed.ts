// Sample issues for a made-up ferry booking app. The same every time, so tests and screenshots are repeatable.
import { LABELS, PEOPLE, STATUSES, type Issue, type LabelId, type PersonId, type PriorityId, type StatusId } from './model'

type Row = [StatusId, PriorityId, PersonId | null, LabelId[], string, string?]
const ROWS: Row[] = [
  ['doing', 1, 'mei', ['bug'], 'Two people can buy the last cabin', 'Seen twice on the Friday night sailing.\n\nBoth payments go through, then one ticket prints without a cabin number. The seat check and the payment are two separate steps. Hold the cabin for ten minutes when payment starts.'],
  ['doing', 2, 'ravi', ['speed'], 'Timetable takes 4 seconds to open on harbour wifi', 'Most of the wait is one picture of the boat. Show the times first.'],
  ['doing', 3, 'asha', ['design'], 'Show which side of the boat the sun is on'],
  ['doing', 2, 'tomas', ['access'], 'Screen readers read the seat map as "button button button"'],
  ['review', 2, 'asha', ['bug'], 'Return trip loses the car when dates change'],
  ['review', 3, 'mei', ['docs'], 'Explain the storm refund in one paragraph'],
  ['review', 4, 'ravi', [], 'Remove the old ticket scanner code'],
  ['todo', 1, 'tomas', ['bug'], 'Boarding pass is blank after midnight', 'The pass checks for "today". A 23:50 sailing arrives tomorrow.'],
  ['todo', 2, 'mei', ['design', 'access'], 'Red and green piers look the same to 1 in 12 men'],
  ['todo', 2, null, ['speed'], 'Search ports as you type, without a request per letter'],
  ['todo', 3, 'ravi', ['bug'], 'Dogs are counted as passengers in the weight total'],
  ['todo', 3, 'asha', [], 'Let a group pay in parts'],
  ['todo', 3, null, ['design'], 'Empty state for people with no trips yet'],
  ['todo', 4, 'tomas', ['docs'], 'Write down how the tide table is imported'],
  ['todo', 0, null, [], 'Ask the crew what they still do on paper'],
  ['inbox', 0, null, ['bug'], 'Ticket email lands in spam for one mail provider'],
  ['inbox', 0, null, [], 'Someone asked for a bicycle ticket without a person'],
  ['inbox', 2, null, ['access'], 'Text is cut off at 200% zoom on the payment page'],
  ['inbox', 0, null, ['design'], 'Can the map show where the boat is right now?'],
  ['inbox', 0, null, ['speed'], 'Phone gets hot with the live map open'],
  ['inbox', 0, null, [], 'Price is shown before the fuel charge, then changes'],
  ['done', 1, 'ravi', ['bug'], 'Clocks went back and one sailing ran twice'],
  ['done', 2, 'mei', ['design'], 'Bigger tap targets for cold hands'],
  ['done', 3, 'asha', ['docs'], 'List every port with its short code'],
  ['done', 2, 'tomas', ['access'], 'Every step of booking works with the keyboard'],
  ['done', 3, 'ravi', ['speed'], 'Keep the last timetable for when there is no signal'],
  ['done', 4, null, [], 'Rename "vessel" to "boat" everywhere'],
]

export function samples(now = Date.UTC(2026, 11, 28, 9)): Issue[] {
  return ROWS.map(([status, priority, assignee, labels, title, body = ''], k) => {
    const n = ((k * 11) % ROWS.length) + 1, created = now - (ROWS.length - n + 1) * 9 * 3600_000
    return { id: `TCK-${n}`, n, title, body, status, priority, assignee, labels, rank: k * 1024, created, updated: created }
  })
}

/** Thousands of issues, to see whether scrolling and filtering stay quick. */
export function many(total = 2000, now = Date.UTC(2026, 11, 28, 9)): Issue[] {
  const what = ['Ticket', 'Timetable', 'Seat map', 'Refund', 'Boarding pass', 'Port page', 'Car deck', 'Crew screen', 'Payment', 'Live map']
  const does = ['is slow on old phones', 'shows the wrong day', 'needs a clearer title', 'forgets the last choice', 'overlaps at 320 pixels', 'fails without a signal', 'should print on one page', 'reads badly aloud']
  let s = 7
  const next = (max: number) => { s = (s * 48271) % 2147483647; return s % max }
  return Array.from({ length: total }, (_, k) => {
    const n = k + 1, created = now - (total - k) * 600_000
    return {
      id: `TCK-${n}`, n, title: `${what[next(what.length)]} ${does[next(does.length)]}`, body: '', status: STATUSES[next(5)].id, priority: next(5) as PriorityId,
      assignee: next(3) ? PEOPLE[next(4)].id : null, labels: next(2) ? [LABELS[next(5)].id] : [], rank: k * 1024, created, updated: created,
    }
  })
}
