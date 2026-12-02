import { useEffect, useState } from 'react'
import { copyDrillToTeam, listDrillLibrary, type Drill } from '../api'
import { drillColor } from '../colors'
import DrillOrigin from '../components/DrillOrigin'
import DrillTags from '../components/DrillTags'
import Modal from '../components/Modal'
import { useTeams } from '../teamContext'
import { useToast } from '../toast'
import { AGE_GROUPS, GOALS, type AgeGroup, type Goal } from '../tags'

// The master library: the starter ideas that come with the app, plus every drill coaches have made.
// Nobody edits a drill here. A coach adds one to their team, which makes the team's own copy to edit and
// use in sessions (it keeps the original coach's credit).
function IdeasPage() {
  const [ideas, setIdeas] = useState<Drill[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [age, setAge] = useState<AgeGroup | null>(null) // null = every age group.
  const [goal, setGoal] = useState<Goal | null>(null) // null = every goal.
  const [open, setOpen] = useState<Drill | null>(null)
  const { teams } = useTeams()
  const showToast = useToast()
  const [teamId, setTeamId] = useState<number | null>(null) // Which team to add to, if the coach has several.
  const [adding, setAdding] = useState(false)
  // A drill can go to any of your teams except the one it's already in.
  const targets = (teams ?? []).filter((team) => team.id !== open?.team_id)
  const targetId = targets.find((team) => team.id === teamId)?.id ?? targets[0]?.id ?? null

  async function addToTeam(idea: Drill) {
    if (targetId === null) return
    setAdding(true)
    try {
      const copy = await copyDrillToTeam(targetId, idea.id)
      showToast({ message: `Added “${copy.name}” to your drills` })
      setOpen(null)
    } catch (err) {
      showToast({ message: err instanceof Error ? err.message : 'Could not add the drill' })
    } finally {
      setAdding(false)
    }
  }

  useEffect(() => {
    listDrillLibrary()
      .then(setIdeas)
      .catch((err: Error) => setError(err.message))
  }, [])

  // Only a couple dozen ideas, so the filtering happens right here.
  const shown = (ideas ?? []).filter(
    (idea) => (!age || idea.age_groups.includes(age)) && (!goal || idea.goals.includes(goal)),
  )

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Drill ideas</h1>
          <p className="muted">
            Proven drills for every age, organized the way U.S. Soccer plans practice. Starter drills plus drills shared by other coaches. Add the ones you like to your team, then use them in a session.
          </p>
        </div>
      </div>

      <div className="filters">
        <FilterRow
          label="Age group"
          options={AGE_GROUPS.map((a) => ({ value: a.value, label: `${a.label} · ${a.format}` }))}
          value={age}
          onChange={setAge}
        />
        <FilterRow label="Works on" options={GOALS} value={goal} onChange={setGoal} />
      </div>

      {error && <p className="error">{error}</p>}
      {!ideas && !error && <div className="loading">Loading drill ideas…</div>}
      {ideas && shown.length === 0 && (
        <div className="empty-page">
          <span className="empty-icon">🔍</span>
          <h2>No drill ideas match both filters</h2>
          <button
            className="secondary"
            onClick={() => {
              setAge(null)
              setGoal(null)
            }}
          >
            Show all
          </button>
        </div>
      )}

      <ul className="drill-grid">
        {shown.map((idea) => (
          <li key={idea.id} className="drill-card">
            <button className="drill-card-main" onClick={() => setOpen(idea)} title="Read the full drill">
              <span className="drill-card-stripe" style={{ background: drillColor(idea.id) }} />
              <h3>{idea.name}</h3>
              {idea.objective && <p className="goal-line">🎯 {idea.objective}</p>}
              <DrillTags drill={idea} />
              <DrillOrigin drill={idea} />
            </button>
          </li>
        ))}
      </ul>

      {open && (
        <Modal title={open.name} onClose={() => setOpen(null)}>
          {open.objective && <p className="goal-line">🎯 {open.objective}</p>}
          <DrillTags drill={open} />
          <DrillOrigin drill={open} />
          <p className="idea-description">{open.description}</p>
          {targets.length > 0 ? (
            <div className="add-to-team">
              {targets.length > 1 && (
                <select value={targetId ?? ''} onChange={(e) => setTeamId(Number(e.target.value))} aria-label="Team">
                  {targets.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name}
                    </option>
                  ))}
                </select>
              )}
              <button disabled={adding} onClick={() => addToTeam(open)}>
                {adding ? 'Adding…' : 'Add to my drills'}
              </button>
            </div>
          ) : (
            <p className="hint">{teams?.length ? 'This drill is already in your team.' : 'Create a team first, then you can add drills to it.'}</p>
          )}
          <p className="hint">You get your own copy to edit.</p>
        </Modal>
      )}
    </>
  )
}

type FilterProps<T extends string> = {
  label: string
  options: readonly { value: T; label: string }[]
  value: T | null
  onChange: (value: T | null) => void
}

// "All" plus one chip per option; picking one shows only matching ideas.
function FilterRow<T extends string>({ label, options, value, onChange }: FilterProps<T>) {
  return (
    <div className="filter-row" role="group" aria-label={label}>
      <span className="filter-label">{label}</span>
      <div className="chips">
        <button className="chip" aria-pressed={value === null} onClick={() => onChange(null)}>
          All
        </button>
        {options.map((option) => (
          <button
            key={option.value}
            className="chip"
            aria-pressed={value === option.value}
            onClick={() => onChange(value === option.value ? null : option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export default IdeasPage
