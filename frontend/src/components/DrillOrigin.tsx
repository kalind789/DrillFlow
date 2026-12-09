import { Pencil, UserRound } from 'lucide-react'
import type { Drill } from '../api'
import { formatEdited } from '../format'

// Who made a drill, as a visible chip right under its name:
// - a built-in idea: "DrillFlow"
// - a drill made with its coach recorded: "Maya Torres · U12 Eagles"
// - an older drill, made before coaches were recorded: just its team
// Below it, once a coach has edited the drill: "Edited by Maya Torres · Dec 9, 10:40 AM".
type OriginDrill = Pick<Drill, 'team_id' | 'created_by_name' | 'created_by_team_name' | 'updated_by_name' | 'updated_at'>

function DrillOrigin({ drill, showEdited = true }: { drill: OriginDrill; showEdited?: boolean }) {
  const { created_by_name: coach, created_by_team_name: team } = drill
  const edited = showEdited && drill.updated_by_name && drill.updated_at
  return (
    <>
      {drill.team_id === null ? (
        <Chip who="DrillFlow" />
      ) : !coach && !team ? (
        <Chip who="a coach on this team" />
      ) : (
        <Chip who={coach || team || ''} team={coach ? team : null} />
      )}
      {edited && (
        <p className="drill-origin">
          <Pencil />
          <span>
            Edited by <strong>{drill.updated_by_name}</strong> · {formatEdited(drill.updated_at!)}
          </span>
        </p>
      )}
    </>
  )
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
