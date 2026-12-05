import { useEffect, useState } from 'react'
import { BookOpen, LogOut, Menu, Plus } from 'lucide-react'
import { Link, NavLink } from 'react-router'
import { useSession } from '../authContext'
import { teamInitial } from '../format'
import { supabase } from '../supabase'
import { useTeams } from '../teamContext'

// The left navigation: the coach's teams, the drill ideas, and who is logged in.
function Sidebar() {
  const session = useSession()
  const [open, setOpen] = useState(false)
  const { teams } = useTeams()
  const email = session?.user.email ?? ''
  const name = session?.user.user_metadata?.full_name || email.split('@')[0]

  // Phones: the sidebar is a drawer. Escape closes it.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <>
    <header className="topbar">
      <button className="ghost icon" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open}>
        <Menu />
      </button>
      <NavLink to="/teams" end className="brand">
        <img src="/favicon.svg" alt="" className="brand-mark" width={24} height={24} />
        <span>DrillFlow</span>
      </NavLink>
    </header>
    <div className={open ? 'drawer-backdrop open' : 'drawer-backdrop'} onClick={() => setOpen(false)} />
    <aside className={open ? 'sidebar open' : 'sidebar'}>
      <NavLink to="/teams" end className="brand">
        <img src="/favicon.svg" alt="" className="brand-mark" width={24} height={24} />
        <span>DrillFlow</span>
      </NavLink>

      {/* Any link click inside closes the drawer (on desktop this does nothing). */}
      <nav className="side-nav" aria-label="Main" onClick={() => setOpen(false)}>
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
    </>
  )
}

export default Sidebar
