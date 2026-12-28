// The address says what is on screen, so refresh, back and sharing a link all work:  #/board/TCK-12?q=%23bug
export type View = 'all' | 'open' | 'board'
export interface Route { view: View; issue: string | null; q: string }

export function read(hash: string): Route {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?')
  const [view, issue] = path.split('/')
  return {
    view: view === 'open' || view === 'board' ? view : 'all',
    issue: /^TCK-\d+$/.test(issue ?? '') ? issue : null,
    q: new URLSearchParams(query).get('q') ?? '',
  }
}
export function write(r: Route): string {
  const q = r.q ? `?${new URLSearchParams({ q: r.q })}` : ''
  return `#/${r.view}${r.issue ? `/${r.issue}` : ''}${q}`
}
