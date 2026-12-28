// Letters in order, not necessarily together. Starts of words and runs of letters score higher.
// Letters scattered all over a long title don't count as a match.
export function score(needle: string, hay: string): number {
  const n = needle.toLowerCase().replace(/\s+/g, ''), h = hay.toLowerCase()
  if (!n) return 1
  let total = 0, from = 0, last = -2
  for (const ch of n) {
    const at = h.indexOf(ch, from)
    if (at < 0) return 0
    const startsWord = at === 0 || /[\s\-/]/.test(h[at - 1])
    total += at === last + 1 ? 8 : startsWord ? 6 : 1
    last = at
    from = at + 1
  }
  if (total < n.length * 3) return 0
  return total + 4 * (h.startsWith(needle.toLowerCase()) ? 1 : 0) - h.length / 200
}

/** Best first. Anything much weaker than the best match is left out, so "boat" doesn't bring up half the list. */
export function search<T>(text: string, items: readonly T[], name: (item: T) => string): T[] {
  const found = items.map(item => ({ item, s: score(text, name(item)) })).filter(f => f.s > 0).sort((a, b) => b.s - a.s)
  return found.filter(f => f.s >= found[0].s * 0.8).map(f => f.item)
}
