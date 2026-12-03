import { UserRound } from 'lucide-react'
import type { Drill } from '../api'

// Who made a drill: "DrillFlow" for a built-in idea, otherwise the coach and the team they made it for.
// Shown as a visible chip right under the drill's name.
function DrillOrigin({ drill }: { drill: Pick<Drill, 'team_id' | 'created_by_name' | 'created_by_team_name'> }) {
  const who = drill.team_id === null ? 'DrillFlow' : drill.created_by_name
  if (!who) return null
  return (
    <p className="drill-origin">
      <UserRound />
      <span>
        Made by <strong>{who}</strong>
        {drill.team_id !== null && drill.created_by_team_name && ` · ${drill.created_by_team_name}`}
      </span>
    </p>
  )
}

export default DrillOrigin
