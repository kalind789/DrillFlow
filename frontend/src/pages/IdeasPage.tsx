import { ChevronRight, Target } from 'lucide-react'
import { useEffect, useState } from 'react'
import { usePostHog } from '@posthog/react'
import { copyDrillToTeam, listDrillLibrary, type Drill } from '../api'
import DrillOrigin from '../components/DrillOrigin'
import DrillTags from '../components/DrillTags'
import Modal from '../components/Modal'
import SearchInput from '../components/SearchInput'
import { useTeams } from '../teamContext'
import { useToast } from '../toast'
import { AGE_GROUPS, GOALS, ageRange, isForAllAges, setupLine, type AgeGroup, type Goal } from '../tags'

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
  const posthog = usePostHog()
  const [search, setSearch] = useState('')
  const [teamId, setTeamId] = useState<number | null>(null) // Which team to add to, if the coach has several.
  const [adding, setAdding] = useState(false)
  // A drill can go to any of your teams except the one it's already in.
  const targetsFor = (idea: Drill) => (teams ?? []).filter((team) => team.id !== idea.team_id)
  const targets = open ? targetsFor(open) : []
  const targetId = targets.find((team) => team.id === teamId)?.id ?? targets[0]?.id ?? null

  async function addToTeam(idea: Drill, toTeamId: number) {
    setAdding(true)
    try {
      const copy = await copyDrillToTeam(toTeamId, idea.id)
      posthog?.capture('drill_added_to_team', { source: idea.team_id === null ? 'starter_library' : 'shared_library' })
      showToast({ message: `Added “${copy.name}” to your drills` })
      setOpen(null)
    } catch (err) {
      showToast({ message: err instanceof Error ? err.message : 'Could not add the drill' })
    } finally {
      setAdding(false)
    }
  }

  // The card's button: with one team to add to, just do it. Otherwise open the drill so a team can be picked.
  function handleAddClick(idea: Drill) {
    const options = targetsFor(idea)
    if (options.length === 1) void addToTeam(idea, options[0].id)
    else setOpen(idea)
  }

  useEffect(() => {
    listDrillLibrary()
      .then(setIdeas)
      .catch((err: Error) => setError(err.message))
  }, [])

  // Only a couple dozen ideas, so the filtering happens right here.
  const query = search.trim().toLowerCase()
  const shown = (ideas ?? []).filter(
    (idea) =>
      (!age || idea.age_groups.includes(age)) &&
      (!goal || idea.goals.includes(goal)) &&
      idea.name.toLowerCase().includes(query),
  )

  return (
    <>
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <span>Library</span>
        <ChevronRight />
        <span aria-current="page">Drill ideas</span>
      </nav>
      <div className="page-head">
        <div className="page-head-text">
          <h1>Drill ideas</h1>
          <p className="intro">
            Proven drills for every age, organized the way U.S. Soccer plans practice. Starter drills plus drills shared
            by other coaches. Add the ones you like to your team, then use them in a session.
          </p>
        </div>
      </div>

      <div className="filter-bar">
        <div className="filter-row">
          <SearchInput value={search} onChange={setSearch} placeholder="Search drill ideas" />
          <div className="segmented" role="group" aria-label="Age group">
            <button className={age === null ? 'active' : ''} onClick={() => setAge(null)}>
              All ages
            </button>
            {AGE_GROUPS.map((a) => (
              <button
                key={a.value}
                className={age === a.value ? 'active' : ''}
                onClick={() => setAge(age === a.value ? null : a.value)}
                title={a.format}
              >
                {a.label}
              </button>
            ))}
          </div>
        </div>
        <div className="filter-row">
          <div className="chips" role="group" aria-label="Works on">
            <button className="chip" aria-pressed={goal === null} onClick={() => setGoal(null)}>
              All goals
            </button>
            {GOALS.map((g) => (
              <button
                key={g.value}
                className="chip"
                aria-pressed={goal === g.value}
                onClick={() => setGoal(goal === g.value ? null : g.value)}
              >
                {g.label}
              </button>
            ))}
          </div>
          {ideas && (
            <span className="result-count" role="status">
              {shown.length} {shown.length === 1 ? 'drill' : 'drills'}
            </span>
          )}
        </div>
      </div>

      {error && <p className="error">{error}</p>}
      {!ideas && !error && <div className="loading">Loading drill ideas…</div>}
      {ideas && shown.length === 0 && (
        <div className="empty-page">
          <h2>No drill ideas match</h2>
          <p className="muted">Try a different age group or goal, or clear the search.</p>
          <button
            className="secondary"
            onClick={() => {
              setAge(null)
              setGoal(null)
              setSearch('')
            }}
          >
            Show all
          </button>
        </div>
      )}

      <ul className="drill-grid">
        {shown.map((idea) => {
          const setup = setupLine(idea.description)
          return (
            <li key={idea.id} className="drill-card">
              <button className="drill-card-main" onClick={() => setOpen(idea)} title="Read the full drill">
                <h3>{idea.name}</h3>
                <DrillOrigin drill={idea} />
                <DrillTags drill={idea} showAges={false} />
                {idea.objective && <p className="goal-line">{idea.objective}</p>}
                {setup && <p className="setup-line">Setup · {setup}</p>}
              </button>
              <div className="drill-card-footer">
                <span className="age-range">
                  {isForAllAges(idea.age_groups) ? 'All ages · fundamental' : ageRange(idea.age_groups)}
                </span>
                <button className="secondary small" onClick={() => handleAddClick(idea)} disabled={adding}>
                  Add to team
                </button>
              </div>
            </li>
          )
        })}
      </ul>

      {open && (
        <Modal title={open.name} onClose={() => setOpen(null)}>
          {open.objective && (
            <p className="goal-line">
              <Target /> {open.objective}
            </p>
          )}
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
              <button disabled={adding || targetId === null} onClick={() => targetId !== null && addToTeam(open, targetId)}>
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

export default IdeasPage
