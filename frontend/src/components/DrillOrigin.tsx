import { UserRound } from 'lucide-react'
import type { Drill } from '../api'

// Who made a drill, as a visible chip right under its name:
// - a built-in idea: "DrillFlow"
// - a drill made with its coach recorded: "Maya Torres · U12 Eagles"
// - an older drill, made before coaches were recorded: just its team
function DrillOrigin({ drill }: { drill: Pick<Drill, 'team_id' | 'created_by_name' | 'created_by_team_name'> }) {
  if (drill.team_id === null) return <Chip who="DrillFlow" />
  const { created_by_name: coach, created_by_team_name: team } = drill
  if (!coach && !team) return <Chip who="a coach on this team" />
  return <Chip who={coach || team || ''} team={coach ? team : null} />
}

function Chip({ who, team }: { who: string; team?: string | null }) {
  return (
    <p className="drill-origin">
      <UserRound />
      <span>
        Made by <strong>{who}</strong>
        {team && ` · ${team}`}
      </span>
    </p>
  )
}

export default DrillOrigin
