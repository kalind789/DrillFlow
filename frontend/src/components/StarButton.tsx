import { Star } from 'lucide-react'
import type { TeamDrill } from '../api'

// The star you click to favorite a drill: filled when you've starred it. Used in the drill picker and the
// session's drill rows (the Drills tab has its own, in the card's footer).
function StarButton({ drill, onToggle }: { drill: TeamDrill; onToggle: () => void }) {
  return (
    <button
      className={drill.starred ? 'ghost small star-button inline starred' : 'ghost small star-button inline'}
      onClick={onToggle}
      aria-pressed={drill.starred}
      aria-label={drill.starred ? `Unstar ${drill.name}` : `Star ${drill.name}`}
      title={drill.starred ? 'You starred this. Click to unstar' : 'Star this drill'}
    >
      <Star />
    </button>
  )
}

export default StarButton
