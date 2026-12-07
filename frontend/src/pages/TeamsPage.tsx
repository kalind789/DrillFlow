import { useState } from 'react'
import { usePostHog } from '@posthog/react'
import { Plus, Users } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router'
import { createTeam, deleteTeam, updateTeam, type Team, type TeamFields } from '../api'
import Modal from '../components/Modal'
import TeamForm from '../components/TeamForm'
import { teamInitial } from '../format'
import { ageWithFormat } from '../tags'
import { useTeams } from '../teamContext'
import { useToast } from '../toast'

// Which pop-up is open, and for which team.
type Dialog =
  | { kind: 'create' }
  | { kind: 'edit'; team: Team }
  | { kind: 'delete'; team: Team }

function TeamsPage() {
  const { teams, reloadTeams, error } = useTeams()
  // The sidebar's "New team" link is /teams?new, which opens the create window.
  const [params, setParams] = useSearchParams()
  const [dialog, setDialog] = useState<Dialog | null>(() => (params.has('new') ? { kind: 'create' } : null))
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const navigate = useNavigate()
  const showToast = useToast()
  const posthog = usePostHog()

  const wantsNew = params.has('new')
  const [seenNew, setSeenNew] = useState(wantsNew)
  if (wantsNew !== seenNew) {
    // The sidebar link was clicked while this page was already open.
    setSeenNew(wantsNew)
    if (wantsNew) setDialog({ kind: 'create' })
  }

  function closeDialog() {
    setDialog(null)
    if (params.has('new')) setParams({}, { replace: true })
  }

  async function handleCreate(fields: TeamFields) {
    const team = await createTeam(fields)
    posthog?.capture('team_created', { age_group: fields.age_group })
    await reloadTeams()
    closeDialog()
    showToast({ message: `Created ${team.name}` })
    navigate(`/teams/${team.id}`)
  }

  async function handleEdit(team: Team, fields: TeamFields) {
    await updateTeam(team.id, fields)
    posthog?.capture('team_updated', { age_group: fields.age_group })
    await reloadTeams()
    setDialog(null)
    showToast({ message: 'Team saved' })
  }

  async function handleDelete(team: Team) {
    try {
      await deleteTeam(team.id)
      posthog?.capture('team_deleted', { session_count: team.plan_count })
      await reloadTeams()
      setDialog(null)
      showToast({ message: `Deleted ${team.name}` })
    } catch (err) {
      setDeleteError((err as Error).message)
    }
  }

  return (
    <>
      <div className="page-head">
        <div className="page-head-text">
          <h1>Teams</h1>
          <p className="intro">Each team has its own sessions. For a new year, just make a new team.</p>
        </div>
        <button onClick={() => setDialog({ kind: 'create' })}>
          <Plus /> New team
        </button>
      </div>

      {error && <p className="error">{error}</p>}
      {!teams && !error && <div className="loading">Loading teams…</div>}

      {teams?.length === 0 && (
        <div className="empty-page">
          <h2>Create your first team</h2>
          <p className="muted">Session plans belong to a team, like “U12 Eagles 2027”.</p>
          <button onClick={() => setDialog({ kind: 'create' })}>New team</button>
        </div>
      )}

      {teams && teams.length > 0 && (
        <ul className="team-grid">
          {teams.map((team) => (
            <li key={team.id} className="team-card">
              <button className="team-card-main" onClick={() => navigate(`/teams/${team.id}`)}>
                <span className="team-badge large" aria-hidden="true">
                  {teamInitial(team.name)}
                </span>
                <span className="team-card-text">
                  <strong>{team.name}</strong>
                  <small>
                    {team.age_group ? ageWithFormat(team.age_group) : 'No age group yet'} · {team.plan_count}{' '}
                    {team.plan_count === 1 ? 'session' : 'sessions'}
                  </small>
                  <small className="staff-line">
                    <Users /> {team.members.map((m) => m.name || m.email).join(', ')}
                  </small>
                </span>
              </button>
              {/* Only the head coach can change or delete the team. */}
              {team.my_role === 'head_coach' ? (
                <div className="drill-card-actions">
                  <button className="ghost small" onClick={() => setDialog({ kind: 'edit', team })}>
                    Edit
                  </button>
                  <button
                    className="ghost small danger-text"
                    onClick={() => {
                      setDeleteError(null)
                      setDialog({ kind: 'delete', team })
                    }}
                  >
                    Delete
                  </button>
                </div>
              ) : (
                <p className="card-footnote">You're a coach on this team</p>
              )}
            </li>
          ))}
        </ul>
      )}

      {dialog?.kind === 'create' && (
        <Modal title="New team" onClose={closeDialog}>
          <TeamForm submitLabel="Create team" onSubmit={handleCreate} onCancel={closeDialog} />
        </Modal>
      )}

      {dialog?.kind === 'edit' && (
        <Modal title="Edit team" onClose={() => setDialog(null)}>
          <TeamForm
            initial={{ name: dialog.team.name, age_group: dialog.team.age_group ?? '' }}
            submitLabel="Save changes"
            onSubmit={(fields) => handleEdit(dialog.team, fields)}
            onCancel={() => setDialog(null)}
          />
        </Modal>
      )}

      {dialog?.kind === 'delete' && (
        <Modal title="Delete this team?" onClose={() => setDialog(null)}>
          {dialog.team.plan_count > 0 ? (
            <p>
              {dialog.team.name} still has {dialog.team.plan_count} session
              {dialog.team.plan_count === 1 ? '' : 's'}. Delete them or move them to another team first.
            </p>
          ) : (
            <p>
              {dialog.team.name} has no sessions. Its own drills are deleted with it; drill ideas aren't affected.
            </p>
          )}
          {deleteError && <p className="error">{deleteError}</p>}
          <div className="row end">
            <button className="secondary" onClick={() => setDialog(null)}>
              Keep it
            </button>
            <button className="danger" onClick={() => handleDelete(dialog.team)} disabled={dialog.team.plan_count > 0}>
              Delete team
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}

export default TeamsPage
