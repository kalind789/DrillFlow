import type { Drill } from '../api'
import { useTeams } from '../teamContext'

// Who made a drill: "DrillFlow" for a built-in idea, otherwise the team and the coach who made it.
function DrillOrigin({ drill }: { drill: Pick<Drill, 'team_id' | 'created_by_name'> }) {
  const { teams } = useTeams()
  const team = teams?.find((t) => t.id === drill.team_id)
  const label =
    drill.team_id === null ? 'DrillFlow' : [team?.name, drill.created_by_name].filter(Boolean).join(' · ')
  if (!label) return null
  return <p className="drill-origin">Made by {label}</p>
}

export default DrillOrigin
