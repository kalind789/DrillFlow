// Sorting drills by their stars, in the browser. The server already sends a team's drills with any-star first;
// this lets a coach pick another order. JavaScript's sort is stable, so drills that tie keep their order.
import type { TeamDrill } from './api'

// 'default' = keep the order the list came in. 'team' = any coach's star first. 'mine' = only my stars first.
export type DrillSort = 'default' | 'team' | 'mine' | 'name'

type Starrable = { name: string }

export function sortDrills<T extends Starrable>(
  drills: T[],
  sort: DrillSort,
  starOf: (drill: T) => TeamDrill | undefined,
): T[] {
  if (sort === 'default') return drills
  const byName = [...drills].sort((a, b) => a.name.localeCompare(b.name))
  if (sort === 'name') return byName
  const hasStar = (drill: T) => {
    const star = starOf(drill)
    return sort === 'mine' ? !!star?.starred : !!star && (star.starred || star.starred_by.length > 0)
  }
  return byName.sort((a, b) => Number(hasStar(b)) - Number(hasStar(a)))
}
