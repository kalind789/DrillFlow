import { useEffect, useState } from 'react'
import { Plus, Star, Target } from 'lucide-react'
import { Link } from 'react-router'
import {
  archiveDrill,
  createTeamDrill,
  listTeamDrills,
  starDrill,
  unarchiveDrill,
  unstarDrill,
  updateDrill,
  type DrillFields,
  type Team,
  type TeamDrill,
} from '../api'
import DrillForm from '../components/DrillForm'
import DrillOrigin from '../components/DrillOrigin'
import DrillTags from '../components/DrillTags'
import Modal from '../components/Modal'
import SearchInput from '../components/SearchInput'
import { sortDrills, type DrillSort } from '../starSort'
import { useToast } from '../toast'

// The Drills tab of a team's page: the team's own drill library.
function TeamDrills({ team, onCount }: { team: Team; onCount: (count: number) => void }) {
  const [drills, setDrills] = useState<TeamDrill[] | null>(null) // null = still loading.
  const [search, setSearch] = useState('')
  const [includeArchived, setIncludeArchived] = useState(false)
  const [sort, setSort] = useState<DrillSort>('team') // How the cards are ordered.
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<TeamDrill | null>(null) // The drill open in the edit window.
  const [adding, setAdding] = useState(false)
  // Bumping this number makes the effect below run again, which reloads the list.
  const [reloadCount, setReloadCount] = useState(0)
  const showToast = useToast()

  // Load the drills whenever the search, the toggle, or reloadCount changes.
  useEffect(() => {
    // If the user types fast, an older request can finish after a newer one.
    // `ignore` makes sure only the latest answer is shown.
    let ignore = false
    listTeamDrills(team.id, search, includeArchived)
      .then((result) => {
        if (!ignore) {
          setDrills(result)
          setError(null)
          if (!search && !includeArchived) onCount(result.length) // Keeps the count on the tab right.
        }
      })
      .catch((err: Error) => {
        if (!ignore) setError(err.message)
      })
    return () => {
      ignore = true
    }
  }, [team.id, search, includeArchived, reloadCount, onCount])

  function reload() {
    setReloadCount((count) => count + 1)
  }

  async function handleCreate(fields: DrillFields) {
    const drill = await createTeamDrill(team.id, fields)
    setAdding(false)
    reload()
    showToast({ message: `Added “${drill.name}” to ${team.name}'s drills` })
  }

  async function handleUpdate(fields: DrillFields) {
    if (!editing) return
    await updateDrill(editing.id, fields)
    setEditing(null)
    reload()
    showToast({ message: 'Drill saved. Every session using it is updated.' })
  }

  async function setArchived(drill: TeamDrill, archived: boolean) {
    try {
      await (archived ? archiveDrill(drill.id) : unarchiveDrill(drill.id))
      reload()
      showToast({
        message: archived ? `Archived “${drill.name}”` : `Restored “${drill.name}”`,
        action: { label: 'Undo', run: () => void setArchived(drill, !archived) },
      })
    } catch (err) {
      setError((err as Error).message)
    }
  }

  // Shows the new star at once, then tells the server. If that fails, put the old state back.
  async function toggleStar(drill: TeamDrill) {
    const starred = !drill.starred
    const show = (value: boolean) =>
      setDrills((current) => current && current.map((d) => (d.id === drill.id ? { ...d, starred: value } : d)))
    show(starred)
    try {
      await (starred ? starDrill(team.id, drill.id) : unstarDrill(team.id, drill.id))
      reload() // Starred drills sort first, so ask for the list in its new order.
    } catch (err) {
      show(!starred)
      showToast({ message: (err as Error).message })
    }
  }

  return (
    <>
      <div className="toolbar">
        <SearchInput value={search} onChange={setSearch} placeholder="Search drills" />
        <div className="segmented" role="group" aria-label="Which drills to show">
          <button className={includeArchived ? '' : 'active'} onClick={() => setIncludeArchived(false)}>
            Active
          </button>
          <button className={includeArchived ? 'active' : ''} onClick={() => setIncludeArchived(true)}>
            Include archived
          </button>
        </div>
        <select value={sort} onChange={(e) => setSort(e.target.value as DrillSort)} aria-label="Sort drills">
          <option value="team">Team favorites first</option>
          <option value="mine">My favorites first</option>
          <option value="name">Name (A–Z)</option>
        </select>
        <button onClick={() => setAdding(true)}>
          <Plus /> New drill
        </button>
      </div>

      {error && <p className="error">{error}</p>}
      {!drills && !error && <div className="loading">Loading drills…</div>}

      {drills?.length === 0 &&
        (search ? (
          <div className="empty-page">
            <h2>No drills match “{search}”</h2>
            <button className="secondary" onClick={() => setSearch('')}>
              Clear search
            </button>
          </div>
        ) : (
          <div className="empty-page">
            <h2>No drills of your own yet</h2>
            <p className="muted">
              Add the drills you run most, or start from the <Link to="/ideas">drill ideas</Link>. You can use those
              in any session as they are.
            </p>
            <button onClick={() => setAdding(true)}>New drill</button>
          </div>
        ))}

      <ul className="drill-grid">
        {drills && sortDrills(drills, sort, (drill) => drill).map((drill) => (
          <li key={drill.id} className={drill.archived ? 'drill-card archived' : 'drill-card'}>
            <button className="drill-card-main" onClick={() => setEditing(drill)} title="Edit drill">
              <h3>
                {drill.name}
                {drill.archived && <span className="pill">Archived</span>}
              </h3>
              <DrillOrigin drill={drill} />
              {drill.objective && (
                <p className="goal-line">
                  <Target /> {drill.objective}
                </p>
              )}
              <DrillTags drill={drill} />
              <p className="drill-card-description">{drill.description || 'No description yet.'}</p>
              {drill.starred_by.length > 0 && (
                <p className="starred-by">
                  <Star /> Starred by {drill.starred_by.join(', ')}
                </p>
              )}
            </button>
            <div className="drill-card-actions">
              <button
                className={drill.starred ? 'ghost small star-button starred' : 'ghost small star-button'}
                onClick={() => toggleStar(drill)}
                aria-pressed={drill.starred}
                aria-label={drill.starred ? `Unstar ${drill.name}` : `Star ${drill.name}`}
                title={drill.starred ? 'You starred this. Click to unstar' : 'Star this drill'}
              >
                <Star />
              </button>
              <button className="ghost small" onClick={() => setEditing(drill)}>
                Edit
              </button>
              <button className="ghost small" onClick={() => setArchived(drill, !drill.archived)}>
                {drill.archived ? 'Restore' : 'Archive'}
              </button>
            </div>
          </li>
        ))}
      </ul>

      {adding && (
        <Modal title="New drill" onClose={() => setAdding(false)}>
          <DrillForm submitLabel="Add drill" onSubmit={handleCreate} onCancel={() => setAdding(false)} />
        </Modal>
      )}

      {editing && (
        <Modal title="Edit drill" onClose={() => setEditing(null)}>
          <DrillForm
            initial={{
              name: editing.name,
              objective: editing.objective,
              description: editing.description,
              age_groups: editing.age_groups,
              goals: editing.goals,
            }}
            submitLabel="Save changes"
            onSubmit={handleUpdate}
            onCancel={() => setEditing(null)}
          />
        </Modal>
      )}
    </>
  )
}

export default TeamDrills
