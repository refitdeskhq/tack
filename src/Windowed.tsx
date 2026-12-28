// Draws only the rows on screen, whatever the total. Every row has a known height, so nothing has to be measured.
import { useLayoutEffect, useMemo, useRef, useState, type HTMLAttributes, type ReactNode, type RefObject } from 'react'

interface Props extends HTMLAttributes<HTMLDivElement> {
  sizes: number[]
  row: (index: number) => ReactNode
  /** Keep this row in view when it changes. -1 for none. */
  follow: number
  box?: RefObject<HTMLDivElement | null>
}

export function Windowed({ sizes, row, follow, box, ...rest }: Props) {
  const own = useRef<HTMLDivElement>(null), ref = box ?? own
  const [top, setTop] = useState(0), [tall, setTall] = useState(900)
  const starts = useMemo(() => { const out = [0]; for (const s of sizes) out.push(out.at(-1)! + s); return out }, [sizes])
  const total = starts.at(-1)!

  useLayoutEffect(() => {
    const el = ref.current!
    const measure = () => { if (el.clientHeight) setTall(el.clientHeight) }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const eye = new ResizeObserver(measure)
    eye.observe(el)
    return () => eye.disconnect()
  }, [ref])

  useLayoutEffect(() => {
    const el = ref.current!
    if (follow < 0 || !el.clientHeight) return
    const a = starts[follow], b = starts[follow + 1], edge = 36
    if (a - edge < el.scrollTop) el.scrollTop = Math.max(0, a - edge)
    else if (b + edge > el.scrollTop + el.clientHeight) el.scrollTop = b + edge - el.clientHeight
  }, [follow, starts, ref])

  // When a filter makes the list shorter, the old scroll position can lie past the new end until the browser catches up.
  const from = Math.max(0, Math.min(top, total - tall))
  let first = 0, high = sizes.length // binary search for the first row that shows
  while (first < high) { const mid = (first + high) >> 1; if (starts[mid + 1] <= from - 200) first = mid + 1; else high = mid }
  const rows: ReactNode[] = []
  for (let i = first; i < sizes.length && starts[i] < from + tall + 200; i++) rows.push(row(i))

  return (
    <div {...rest} ref={ref} onScroll={e => setTop(e.currentTarget.scrollTop)}>
      <div style={{ height: total, position: 'relative' }}>
        <div style={{ position: 'absolute', insetInline: 0, top: starts[first] ?? 0 }}>{rows}</div>
      </div>
    </div>
  )
}
