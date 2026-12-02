import type { Drill } from '../api'

// Who made a drill: "DrillFlow" for a built-in idea, otherwise the coach and the team they made it for.
function DrillOrigin({ drill }: { drill: Pick<Drill, 'team_id' | 'created_by_name' | 'created_by_team_name'> }) {
  const label =
    drill.team_id === null ? 'DrillFlow' : [drill.created_by_name, drill.created_by_team_name].filter(Boolean).join(' · ')
  if (!label) return null
  return <p className="drill-origin">Made by {label}</p>
}

export default DrillOrigin
