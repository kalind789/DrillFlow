import { drillColor, goalColor } from '../colors'
import { goalLabel, type Goal } from '../tags'

// An 8x8 colored square. Pass a drill to use the color of its first goal, or one goal.
export function GoalDot({ drill, goal }: { drill?: { goals: Goal[] }; goal?: Goal }) {
  const color = drill ? drillColor(drill) : goalColor(goal)
  return <span className="goal-dot" style={{ background: color }} aria-hidden="true" />
}

// The square plus the label of the drill's first goal.
export function DrillGoal({ drill }: { drill: { goals: Goal[] } }) {
  const first = drill.goals[0]
  return (
    <span className="goal-label">
      <GoalDot drill={drill} />
      {first ? goalLabel(first) : 'No goal'}
    </span>
  )
}
