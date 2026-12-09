import { Plus, Star } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { Drill, DrillSuggestions, TeamDrill } from '../api'
import { sortDrills, type DrillSort } from '../starSort'
import { GOALS, ageLabel, goalLabel, type AgeGroup, type Goal } from '../tags'
import DrillOrigin from './DrillOrigin'
import { GoalDot } from './GoalDot'
import StarButton from './StarButton'
import SearchInput from './SearchInput'

type Props = {
  heading: ReactNode // What's at the top left: a title beside the plan, the minutes planned in the phone window.
  teamName: string
  ageGroup: AgeGroup | null
  teamDrills: TeamDrill[] // The team's own drills, with their stars.
  onToggleStar: (drill: Drill) => void
  suggestions: DrillSuggestions | null
  usedCounts: Map<number, number> // drill id → how many times it's already in this plan.
  onAdd: (drill: Drill) => void
  onAddIdea: (idea: Drill) => void // Copies the idea into the team's drills, then adds it to the plan.
  onCreate: () => void
  canEdit: (drill: Drill) => boolean // Ideas and other teams' drills are read-only.
  onEdit: (drill: Drill) => void
}

type View = 'team' | 'ideas'

// The "Add drills" panel next to a session plan. "Team drills" are what the team has used before and its own
// library; "Drill ideas" are suggestions for the team's age group, which get copied into the team when added.
function DrillPicker({ heading, teamName, ageGroup, teamDrills, onToggleStar, suggestions, usedCounts, onAdd, onAddIdea, onCreate, canEdit, onEdit }: Props) {
  const [view, setView] = useState<View>('team')
  const [search, setSearch] = useState('')
  const [goal, setGoal] = useState<Goal | ''>('') // '' = every goal.
  const [sort, setSort] = useState<DrillSort>('default')
  const stars = new Map(teamDrills.map((drill) => [drill.id, drill])) // Star info by drill id, for any list below.
  const query = search.trim().toLowerCase()
  const matches = (drill: Drill) => drill.name.toLowerCase().includes(query) && (!goal || drill.goals.includes(goal))

  // Each drill shows up once, in the first section it belongs to.
  const seen = new Set<number>()
  function section<T extends Drill>(drills: T[]): T[] {
    const result = sortDrills(
      drills.filter((drill) => !seen.has(drill.id) && matches(drill)),
      sort,
      (drill) => stars.get(drill.id),
    )
    result.forEach((drill) => seen.add(drill.id))
    return result
  }
  const timesUsed = new Map(suggestions?.used_before.map((drill) => [drill.id, drill.times_used]))
  const sections =
    view === 'team'
      ? [
          { title: 'Used before', drills: section(suggestions?.used_before ?? []) },
          { title: `${teamName}'s drills`, drills: section(teamDrills) },
        ]
      : [
          {
            title: ageGroup ? `Suggested for ${ageLabel(ageGroup)}` : 'Suggested',
            drills: section(suggestions?.recommended ?? []),
          },
        ]
  const shown = sections.filter((s) => s.drills.length > 0)

  return (
    <aside className="panel picker">
      <div className="panel-header">
        {heading}
        <button className="secondary small" onClick={onCreate}>
          <Plus /> New drill
        </button>
      </div>
      <div className="segmented wide" role="group" aria-label="Where to pick drills from">
        <button className={view === 'team' ? 'active' : ''} onClick={() => setView('team')}>
          Team drills
        </button>
        <button className={view === 'ideas' ? 'active' : ''} onClick={() => setView('ideas')}>
          Drill ideas
        </button>
      </div>
      <div className="picker-filters">
        <SearchInput value={search} onChange={setSearch} placeholder="Search drills" />
        <select value={goal} onChange={(e) => setGoal(e.target.value as Goal | '')} aria-label="Works on">
          <option value="">All goals</option>
          {GOALS.map((g) => (
            <option key={g.value} value={g.value}>
              {g.label}
            </option>
          ))}
        </select>
        {view === 'team' && (
          <select value={sort} onChange={(e) => setSort(e.target.value as DrillSort)} aria-label="Sort drills">
            <option value="default">Most used first</option>
            <option value="team">Team favorites first</option>
            <option value="mine">My favorites first</option>
          </select>
        )}
      </div>
      <div className="picker-sections">
        {shown.map(({ title, drills }) => (
          <section key={title}>
            <h3 className="section-label picker-section-title">{title}</h3>
            <ul className="picker-list">
              {drills.map((drill) => (
                <li key={drill.id}>
                  <PickerItem
                    drill={drill}
                    star={stars.get(drill.id)}
                    onToggleStar={() => onToggleStar(drill)}
                    inPlan={usedCounts.get(drill.id) ?? 0}
                    timesUsed={timesUsed.get(drill.id)}
                    onEdit={canEdit(drill) ? () => onEdit(drill) : undefined}
                    onAdd={() => (view === 'team' ? onAdd(drill) : onAddIdea(drill))}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {shown.length === 0 && (
        <p className="hint">
          {view === 'team' ? 'No drill matches. ' : 'No ideas match. '}
          {view === 'team' && (
            <button className="link" onClick={onCreate}>
              Create a new one
            </button>
          )}
        </p>
      )}
      <p className="hint">
        Looking for more? Browse all the <Link to="/ideas">drill ideas</Link>.
      </p>
    </aside>
  )
}

type ItemProps = {
  drill: Drill
  star?: TeamDrill // Only the team's own drills have one.
  onToggleStar: () => void
  inPlan: number
  timesUsed?: number
  onAdd: () => void
  onEdit?: () => void
}

function PickerItem({ drill, star, onToggleStar, inPlan, timesUsed, onAdd, onEdit }: ItemProps) {
  const [open, setOpen] = useState(false) // Show the drill's description?
  const note = timesUsed
    ? `Used in ${timesUsed} ${timesUsed === 1 ? 'session' : 'sessions'}`
    : [drill.goals[0] && goalLabel(drill.goals[0]), drill.objective].filter(Boolean).join(' · ')
  return (
    <div className="picker-item">
      <button
        className="picker-item-main"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        title={`${drill.name} details`}
      >
        <GoalDot drill={drill} />
        <span className="picker-text">
          <strong>
            {drill.name}
            {!!star?.starred_by.length && (
              <Star className="star-mark" aria-label={`Starred by ${star.starred_by.join(', ')}`} />
            )}
          </strong>
          {note && <small>{note}</small>}
          <DrillOrigin drill={drill} showEdited={false} />
        </span>
      </button>
      {inPlan > 0 && <span className="in-plan">{inPlan === 1 ? 'In plan' : `${inPlan}× in plan`}</span>}
      {/* Still shown for a drill that's in the plan: the same drill can run twice. */}
      {star && <StarButton drill={star} onToggle={onToggleStar} />}
      <button className="picker-plus-btn" onClick={onAdd} aria-label={`Add ${drill.name}`} title={`Add ${drill.name}`}>
        <Plus />
      </button>
      {open && (
        <>
          <p className="slot-description">{drill.description || 'No description yet.'}</p>
          {onEdit && (
            <button className="link" onClick={onEdit}>
              Edit drill
            </button>
          )}
        </>
      )}
    </div>
  )
}

export default DrillPicker
