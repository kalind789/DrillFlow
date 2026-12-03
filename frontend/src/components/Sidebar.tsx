import { BookOpen, LogOut, Plus } from 'lucide-react'
import { Link, NavLink } from 'react-router'
import { useSession } from '../authContext'
import { teamInitial } from '../format'
import { supabase } from '../supabase'
import { useTeams } from '../teamContext'

// The left navigation: the coach's teams, the drill ideas, and who is logged in.
function Sidebar() {
  const session = useSession()
  const { teams } = useTeams()
  const email = session?.user.email ?? ''
  const name = session?.user.user_metadata?.full_name || email.split('@')[0]

  return (
    <aside className="sidebar">
      <NavLink to="/teams" end className="brand">
        <img src="/favicon.svg" alt="" className="brand-mark" width={24} height={24} />
        <span>DrillFlow</span>
      </NavLink>

      <nav className="side-nav" aria-label="Main">
        <div className="side-section">
          <p className="section-label">Teams</p>
          {/* NavLink adds class="active" when its page is open, so the CSS can highlight it. */}
          {teams?.map((team) => (
            <NavLink key={team.id} to={`/teams/${team.id}`} className="nav-item">
              <span className="team-badge" aria-hidden="true">
                {teamInitial(team.name)}
              </span>
              <span>{team.name}</span>
            </NavLink>
          ))}
          {/* A plain Link: NavLink would count /teams?new as the Teams page and highlight it. */}
          <Link to="/teams?new" className="nav-item quiet">
            <Plus />
            <span>New team</span>
          </Link>
        </div>
        <div className="side-section">
          <p className="section-label">Library</p>
          <NavLink to="/ideas" className="nav-item">
            <BookOpen />
            <span>Drill ideas</span>
          </NavLink>
        </div>
      </nav>

      <div className="side-user">
        <span className="user-name" title={email}>
          {name}
        </span>
        <button className="ghost icon" onClick={() => supabase.auth.signOut()} aria-label="Log out" title="Log out">
          <LogOut />
        </button>
      </div>
    </aside>
  )
}

export default Sidebar
