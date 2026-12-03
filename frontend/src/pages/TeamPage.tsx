import { ChevronRight, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, useParams } from 'react-router'
import { listTeamDrills } from '../api'
import { ageWithFormat } from '../tags'
import { useTeams } from '../teamContext'
import TeamDrills from './TeamDrills'
import TeamSessions from './TeamSessions'
import TeamStaff from './TeamStaff'

// One team: its sessions, its own drills and its staff, as tabs. The tab comes from the URL:
// /teams/3 shows sessions, /teams/3/drills drills, /teams/3/staff the staff.
function TeamPage({ tab }: { tab: 'sessions' | 'drills' | 'staff' }) {
  const { teamId } = useParams()
  const { teams, error } = useTeams()
  const team = teams?.find((t) => t.id === Number(teamId))
  // How many active drills the team has, for the tab. The Drills tab keeps it up to date.
  const [drillCount, setDrillCount] = useState<number | null>(null)
  const id = team?.id

  useEffect(() => {
    if (id === undefined) return
    let ignore = false
    listTeamDrills(id)
      .then((drills) => {
        if (!ignore) setDrillCount(drills.length)
      })
      .catch(() => {}) // The count is a nicety. The Drills tab shows any real error.
    return () => {
      ignore = true
    }
  }, [id])

  if (error) return <p className="error">{error}</p>
  if (!teams) return <div className="loading">Loading team…</div>
  if (!team) {
    return (
      <div className="empty-page">
        <h2>We couldn't find that team</h2>
        <p className="muted">It may have been deleted, or you may no longer be on its staff.</p>
        <Link to="/teams" className="button">
          Back to teams
        </Link>
      </div>
    )
  }

  return (
    <>
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/teams">Teams</Link>
        <ChevronRight />
        <span aria-current="page">{team.name}</span>
      </nav>
      <div className="page-head">
        <div className="page-head-text">
          <h1>{team.name}</h1>
          <p className="muted">
            {team.age_group ? ageWithFormat(team.age_group) : 'No age group yet'} ·{' '}
            {team.members.map((m) => m.name || m.email).join(', ')}
          </p>
        </div>
        <div className="page-head-actions">
          {team.my_role === 'head_coach' && (
            <Link to={`/teams/${team.id}/staff`} className="button secondary">
              Invite coach
            </Link>
          )}
          <Link to={`/teams/${team.id}?new`} className="button">
            <Plus /> New session
          </Link>
        </div>
      </div>
      <nav className="tabs" aria-label={`${team.name} sections`}>
        {/* `end`: only "active" on exactly /teams/3, not on /teams/3/drills. */}
        <NavLink to={`/teams/${team.id}`} end>
          Sessions <span className="count">{team.plan_count}</span>
        </NavLink>
        <NavLink to={`/teams/${team.id}/drills`}>
          Drills {drillCount !== null && <span className="count">{drillCount}</span>}
        </NavLink>
        <NavLink to={`/teams/${team.id}/staff`}>
          Staff <span className="count">{team.members.length}</span>
        </NavLink>
      </nav>
      {/* key: a different team gets a fresh tab, with nothing left over from the last one. */}
      {tab === 'sessions' && <TeamSessions key={team.id} team={team} />}
      {tab === 'drills' && <TeamDrills key={team.id} team={team} onCount={setDrillCount} />}
      {tab === 'staff' && <TeamStaff key={team.id} team={team} />}
    </>
  )
}

export default TeamPage
