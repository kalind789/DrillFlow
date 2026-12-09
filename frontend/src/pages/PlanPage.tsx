import { Calendar, ChevronRight, Clock, Eye, FileDown, MapPin, MoreHorizontal, Pencil, Target, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { deletePlan, getPlan, updatePlan, type Plan, type PlanFields } from '../api'
import Modal from '../components/Modal'
import PlanForm from '../components/PlanForm'
import PrintSheet from '../components/PrintSheet'
import SaveStatusText, { type SaveStatus } from '../components/SaveStatus'
import SessionPreview from '../components/SessionPreview'
import SlotEditor from '../components/SlotEditor'
import { useTeams } from '../teamContext'
import { useToast } from '../toast'
import { formatDate, formatEdited, formatMinutes, formatTime, toTimeInput } from '../format'

// The "More actions" icon button and the small menu under it: Export PDF and Delete.
function MoreActions({ onDelete, onExport, canExport }: { onDelete: () => void; onExport: () => void; canExport: boolean }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  return (
    <div className="menu-wrap" ref={ref}>
      <button
        className="secondary icon"
        aria-label="More actions"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <MoreHorizontal />
      </button>
      {open && (
        <div className="menu" role="menu">
          <button
            role="menuitem"
            disabled={!canExport}
            title={canExport ? undefined : 'Wait for the changes to save first'}
            onClick={() => {
              setOpen(false)
              onExport()
            }}
          >
            <FileDown /> Export PDF
          </button>
          <button
            role="menuitem"
            className="danger-text"
            onClick={() => {
              setOpen(false)
              onDelete()
            }}
          >
            <Trash2 /> Delete session
          </button>
        </div>
      )}
    </div>
  )
}

function PlanPage() {
  const { planId } = useParams() // The ":planId" part of the URL /plans/:planId.
  const [plan, setPlan] = useState<Plan | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved')
  const onStatus = useCallback((status: SaveStatus) => setSaveStatus(status), [])
  const navigate = useNavigate()
  const showToast = useToast()
  const { reloadTeams } = useTeams()

  useEffect(() => {
    getPlan(Number(planId))
      .then(setPlan)
      .catch((err: Error) => setError(err.message))
  }, [planId])

  async function handleUpdate(fields: PlanFields) {
    setPlan(await updatePlan(Number(planId), fields))
    setEditing(false)
    void reloadTeams() // The plan may have moved to another team, so session counts change.
    showToast({ message: 'Session details saved' })
  }

  async function handleDelete() {
    if (!plan) return
    try {
      await deletePlan(plan.id)
      void reloadTeams()
      showToast({ message: `Deleted “${plan.title}”` })
      navigate(`/teams/${plan.team.id}`)
    } catch (err) {
      setError((err as Error).message)
      setConfirmingDelete(false)
    }
  }

  // The browser's print dialog has "Save as PDF" (and Share on phones). The page title becomes the file name.
  function exportPdf() {
    if (!plan) return
    const title = document.title
    document.title = `${plan.team.name} - ${plan.title} - ${plan.date}`
    window.print()
    document.title = title
  }

  if (error && !plan) {
    return (
      <div className="empty-page">
        <h2>We couldn't find that session</h2>
        <p className="muted">{error}</p>
        <Link to="/teams" className="button">
          Back to teams
        </Link>
      </div>
    )
  }
  if (!plan) return <div className="loading">Loading session…</div>

  return (
    <>
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/teams">Teams</Link>
        <ChevronRight />
        <Link to={`/teams/${plan.team.id}`}>{plan.team.name}</Link>
        <ChevronRight />
        <span aria-current="page">Session</span>
      </nav>

      <header className="page-head">
        <div className="page-head-text">
          <h1>{plan.title}</h1>
          <div className="meta-line">
            <span className="meta-item">
              <Calendar /> {formatDate(plan.date)}
            </span>
            <span className="meta-item">
              <Clock /> {formatTime(plan.start_time)}–{formatTime(plan.end_time)} · {formatMinutes(plan.duration_minutes)}
            </span>
            {plan.location && (
              <span className="meta-item">
                <MapPin /> {plan.location}
              </span>
            )}
            {plan.focus && (
              <span className="meta-item">
                <Target /> {plan.focus}
              </span>
            )}
            {plan.updated_by_name && plan.updated_at && (
              <span className="meta-item">
                <Pencil /> Edited by {plan.updated_by_name} · {formatEdited(plan.updated_at)}
              </span>
            )}
          </div>
          {plan.notes && <p className="notes">{plan.notes}</p>}
        </div>
        <div className="page-head-actions">
          <SaveStatusText status={saveStatus} />
          <button className="secondary" onClick={() => setEditing(true)}>
            Edit details
          </button>
          <button
            className="secondary"
            onClick={() => setPreviewing(true)}
            disabled={saveStatus !== 'saved'}
            title={saveStatus === 'saved' ? undefined : 'Wait for the changes to save first'}
          >
            <Eye /> Preview
          </button>
          <MoreActions onDelete={() => setConfirmingDelete(true)} onExport={exportPdf} canExport={saveStatus === 'saved'} />
        </div>
      </header>

      {error && <p className="error">{error}</p>}

      <PrintSheet plan={plan} />
      <SlotEditor plan={plan} onSaved={setPlan} onStatus={onStatus} />

      {previewing && <SessionPreview plan={plan} onExport={exportPdf} onClose={() => setPreviewing(false)} />}

      {editing && (
        <Modal title="Edit session details" onClose={() => setEditing(false)}>
          <PlanForm
            initial={{
              team_id: plan.team.id,
              title: plan.title,
              focus: plan.focus,
              location: plan.location,
              notes: plan.notes,
              date: plan.date,
              start_time: toTimeInput(plan.start_time),
              end_time: toTimeInput(plan.end_time),
            }}
            submitLabel="Save changes"
            onSubmit={handleUpdate}
            onCancel={() => setEditing(false)}
          />
        </Modal>
      )}

      {confirmingDelete && (
        <Modal title="Delete this session?" onClose={() => setConfirmingDelete(false)}>
          <p>
            “{plan.title}” will be deleted. Its drills stay in the team's drills, so nothing else is lost.
          </p>
          <div className="row end">
            <button className="secondary" onClick={() => setConfirmingDelete(false)}>
              Keep it
            </button>
            <button className="danger" onClick={handleDelete}>
              Delete session
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}

export default PlanPage
