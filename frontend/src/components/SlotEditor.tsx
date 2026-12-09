import { GripVertical, Minus, Plus, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  copyDrillToTeam,
  createTeamDrill,
  getDrillSuggestions,
  listTeamDrills,
  starDrill,
  unstarDrill,
  setPlanDrills,
  updateDrill,
  type Drill,
  type DrillFields,
  type DrillSuggestions,
  type TeamDrill,
  type Plan,
  type SlotEntry,
} from '../api'
import { useToast } from '../toast'
import { useIsPhone } from '../useIsPhone'
import { drillColor } from '../colors'
import { clock, toMinutes } from '../format'
import { DrillGoal } from './GoalDot'
import type { SaveStatus } from './SaveStatus'
import DrillForm from './DrillForm'
import DrillPicker from './DrillPicker'
import Modal from './Modal'
import StarButton from './StarButton'
import Timeline from './Timeline'

// One row in the editor. `key` tells React (and drag-and-drop) which row is which,
// even when the same drill appears twice. `minutes` is a string while the coach types.
type Row = { key: number; drill: Drill; minutes: string }

const START_MINUTES = '10' // Where a newly added drill starts. The coach changes it right away.
const SAVE_DELAY_MS = 600 // Wait until the coach stops typing for this long, then save.

let nextKey = 1
const toRows = (plan: Plan): Row[] =>
  plan.slots.map((slot) => ({ key: nextKey++, drill: slot.drill, minutes: String(slot.minutes) }))

const isValidMinutes = (minutes: string) => Number.isInteger(Number(minutes)) && Number(minutes) > 0
const toEntries = (rows: Row[]): SlotEntry[] => rows.map((r) => ({ drill_id: r.drill.id, minutes: Number(r.minutes) }))

type Props = {
  plan: Plan
  onSaved: (plan: Plan) => void
  onStatus: (status: SaveStatus) => void // Tells the page header whether the list is saved.
}

function SlotEditor({ plan, onSaved, onStatus }: Props) {
  const showToast = useToast()
  const [rows, setRows] = useState(() => toRows(plan))
  const [teamDrills, setTeamDrills] = useState<TeamDrill[]>([])
  const [suggestions, setSuggestions] = useState<DrillSuggestions | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<Drill | null>(null) // The drill open in the edit window.
  const [createdMinutes, setCreatedMinutes] = useState('')
  const [focusKey, setFocusKey] = useState<number | null>(null) // The row whose minutes box gets focus.
  const isPhone = useIsPhone()
  const [picking, setPicking] = useState(false) // Phones: is the "Add drills" window open?

  const teamId = plan.team.id
  useEffect(() => {
    // Two requests at once. Archived drills are left out: the backend won't let them be newly added.
    Promise.all([listTeamDrills(teamId), getDrillSuggestions(teamId)])
      .then(([own, suggested]) => {
        setTeamDrills(own)
        setSuggestions(suggested)
      })
      .catch((err: Error) => setError(err.message))
  }, [teamId])

  // --- Autosave ---
  // Everything about saving is worked out from two facts: what the rows say now,
  // and what the server last confirmed (savedSignature). Rows are compared as JSON text.
  const allValid = rows.every((row) => isValidMinutes(row.minutes))
  const signature = JSON.stringify(toEntries(rows))
  const [savedSignature, setSavedSignature] = useState(signature)
  const [saveError, setSaveError] = useState<string | null>(null)
  const status: SaveStatus = !allValid
    ? 'invalid'
    : signature === savedSignature
      ? 'saved'
      : saveError
        ? 'error'
        : 'saving'

  useEffect(() => {
    onStatus(status)
  }, [status, onStatus])

  // Changes waiting for the timer. If the coach leaves the page first, they're saved on the way out.
  const pendingRef = useRef<SlotEntry[] | null>(null)
  const saveCount = useRef(0) // Only the newest save's answer counts, if two overlap.
  const onSavedRef = useRef(onSaved)
  useEffect(() => {
    onSavedRef.current = onSaved
  })

  useEffect(() => {
    if (!allValid || signature === savedSignature) {
      pendingRef.current = null
      return
    }
    const entries: SlotEntry[] = JSON.parse(signature)
    pendingRef.current = entries
    const timer = window.setTimeout(async () => {
      pendingRef.current = null
      const thisSave = ++saveCount.current
      try {
        const saved = await setPlanDrills(plan.id, entries)
        if (thisSave === saveCount.current) {
          setSavedSignature(JSON.stringify(entries))
          setSaveError(null)
          onSavedRef.current(saved)
        }
      } catch (err) {
        if (thisSave === saveCount.current) setSaveError((err as Error).message)
      }
    }, SAVE_DELAY_MS)
    return () => window.clearTimeout(timer) // A newer change restarts the wait.
  }, [signature, savedSignature, allValid, plan.id])

  useEffect(() => {
    // Leaving the page (unmount): don't lose changes that were still waiting for the timer.
    return () => {
      if (pendingRef.current) void setPlanDrills(plan.id, pendingRef.current)
    }
  }, [plan.id])

  // --- Editing ---
  function setMinutes(key: number, minutes: string) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, minutes } : row)))
  }

  function remove(key: number) {
    setRows((current) => current.filter((row) => row.key !== key))
  }

  function add(drill: Drill, minutes = START_MINUTES) {
    const key = nextKey++
    setRows((current) => [...current, { key, drill, minutes }])
    // On a phone, focusing the new row would open the keyboard and pull the coach away from the drill list.
    if (!isPhone) setFocusKey(key)
  }

  // A drill idea can't go straight into a plan: it's copied into the team's drills first.
  async function addIdea(idea: Drill) {
    try {
      const copy = await copyDrillToTeam(teamId, idea.id)
      setTeamDrills((current) => [...current, { ...copy, starred: false, starred_by: [] }].sort((a, b) => a.name.localeCompare(b.name)))
      setSuggestions((current) =>
        current && { ...current, recommended: current.recommended.filter((drill) => drill.id !== idea.id) },
      )
      add(copy)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  async function createAndAdd(fields: DrillFields) {
    // Saved to the team's drills right away. If it fails, DrillForm shows why.
    const drill = await createTeamDrill(teamId, fields)
    setTeamDrills((current) => [...current, { ...drill, starred: false, starred_by: [] }].sort((a, b) => a.name.localeCompare(b.name)))
    add(drill, createdMinutes)
    setCreating(false)
    setCreatedMinutes('')
  }

  // Saves an edited drill, then swaps the new version in everywhere this page shows it.
  async function saveEdit(fields: DrillFields) {
    if (!editing) return
    const saved = await updateDrill(editing.id, fields)
    const swap = <T extends Drill>(drill: T): T => (drill.id === saved.id ? { ...drill, ...saved } : drill)
    setRows((current) => current.map((row) => ({ ...row, drill: swap(row.drill) })))
    setTeamDrills((current) => current.map(swap).sort((a, b) => a.name.localeCompare(b.name)))
    setSuggestions((current) => current && { ...current, used_before: current.used_before.map(swap) })
    onSaved({ ...plan, slots: plan.slots.map((slot) => ({ ...slot, drill: swap(slot.drill) })) }) // Keeps the page's copy (and its PDF) current.
    setEditing(null)
    showToast({ message: 'Drill saved. Every session using it is updated.' })
  }

  // Stars: the team's drills carry them, so a plan row finds its star by drill id (no star for ideas or
  // other teams' drills). Shows the change at once, then tells the server; if that fails, put it back.
  const starOf = (drillId: number) => teamDrills.find((drill) => drill.id === drillId)
  async function toggleStar(drill: Drill) {
    const current = starOf(drill.id)
    if (!current) return
    const starred = !current.starred
    const show = (value: boolean) =>
      setTeamDrills((all) => all.map((d) => (d.id === drill.id ? { ...d, starred: value } : d)))
    show(starred)
    try {
      await (starred ? starDrill(teamId, drill.id) : unstarDrill(teamId, drill.id))
      setTeamDrills(await listTeamDrills(teamId)) // Refreshes who has starred it.
    } catch (err) {
      show(!starred)
      showToast({ message: (err as Error).message })
    }
  }

  // Only the team's own drills can be edited (ideas and other teams' drills are read-only).
  const canEdit = (drill: Drill) => drill.team_id === teamId

  // --- Drag and drop ---
  const sensors = useSensors(
    // Only start dragging after the pointer moves 4px, so a plain click on the handle isn't a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    // Keyboard: focus the handle, press Space, move with the arrow keys, press Space again.
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return
    setRows((current) => {
      const from = current.findIndex((row) => row.key === active.id)
      const to = current.findIndex((row) => row.key === over.id)
      return arrayMove(current, from, to)
    })
  }

  const plannedMinutes = rows.reduce((total, row) => total + (Number(row.minutes) || 0), 0)
  const leftOver = plan.duration_minutes - plannedMinutes
  const startMinutes = toMinutes(plan.start_time)
  const endMinutes = toMinutes(plan.end_time)
  // Each row starts when the one before it ends.
  const starts = rows.map((_, i) =>
    rows.slice(0, i).reduce((total, row) => total + (Number(row.minutes) || 0), startMinutes),
  )
  const timeSummary = (
    <p className={leftOver < 0 ? 'time-summary over' : 'time-summary'}>
      <strong>{plannedMinutes}</strong> of {plan.duration_minutes} min planned
      {leftOver > 0 && ` · ${leftOver} min free`}
      {leftOver < 0 && ` · ${-leftOver} min over`}
    </p>
  )
  const usedCounts = useMemo(() => {
    const counts = new Map<number, number>()
    for (const row of rows) counts.set(row.drill.id, (counts.get(row.drill.id) ?? 0) + 1)
    return counts
  }, [rows])

  // Beside the plan on a computer; in its own full-screen window on a phone.
  const picker = (heading: ReactNode) => (
    <DrillPicker
      heading={heading}
      teamName={plan.team.name}
      ageGroup={plan.team.age_group}
      teamDrills={teamDrills}
      onToggleStar={toggleStar}
      suggestions={suggestions}
      usedCounts={usedCounts}
      onAdd={(drill) => add(drill)}
      onAddIdea={addIdea}
      onCreate={() => setCreating(true)}
      canEdit={canEdit}
      onEdit={setEditing}
    />
  )

  return (
    <div className="editor">
      <section className="panel session">
        <div className="panel-header">
          <h2>Session plan</h2>
          {timeSummary}
        </div>

        <Timeline
          startTime={plan.start_time}
          segments={rows.map((row) => ({
            key: row.key,
            color: drillColor(row.drill),
            name: row.drill.name,
            minutes: Number(row.minutes) || 0,
          }))}
          sessionMinutes={plan.duration_minutes}
        />

        {rows.length === 0 ? (
          <div className="empty-flow">
            <h3>No drills yet</h3>
            <p className="muted">Add drills to build the session.</p>
            <button className="secondary" onClick={() => setCreating(true)}>
              New drill
            </button>
          </div>
        ) : (
          <>
            <div className="slots-head section-label" aria-hidden="true">
              <span />
              <span>Start time</span>
              <span>Drill</span>
              <span>Goal</span>
              <span>Minutes</span>
              <span />
            </div>
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={rows.map((row) => row.key)} strategy={verticalListSortingStrategy}>
                <ol className="slots">
                  {rows.map((row, index) => (
                    <SlotRow
                      key={row.key}
                      row={row}
                      star={starOf(row.drill.id)}
                      onToggleStar={() => toggleStar(row.drill)}
                      start={clock(starts[index])}
                      autoFocus={row.key === focusKey}
                      onMinutes={(minutes) => setMinutes(row.key, minutes)}
                      onRemove={() => remove(row.key)}
                      onEdit={canEdit(row.drill) ? () => setEditing(row.drill) : undefined}
                    />
                  ))}
                </ol>
              </SortableContext>
            </DndContext>
            <div className="slot-end">
              <span className="slot-time">{clock(startMinutes + plannedMinutes)}</span>
              <p className={leftOver < 0 ? 'warning-text' : undefined}>
                End of drills ·{' '}
                {leftOver < 0
                  ? `Runs ${-leftOver} min past ${clock(endMinutes)}`
                  : leftOver === 0
                    ? `Ends right at ${clock(endMinutes)}`
                    : `${leftOver} min left before ${clock(endMinutes)}`}
              </p>
            </div>
          </>
        )}
        {(error || saveError) && <p className="error">{error || saveError}</p>}
      </section>

      {!isPhone && !picking && picker(<h2>Add drills</h2>)}
      {isPhone && (
        <button className="add-drills-button" onClick={() => setPicking(true)}>
          <Plus /> Add drills
        </button>
      )}
      {/* Not tied to isPhone: turning the phone sideways must not remount this window, or it would
          reopen on top of a "New drill" window and hide what the coach typed. */}
      {picking && (
        <Modal title="Add drills" className="sheet" onClose={() => setPicking(false)}>
          {picker(timeSummary)}
          <div className="sheet-footer">
            {/* The page behind is covered, so a failed add or save has to show here too. */}
            {(error || saveError) && <p className="error">{error || saveError}</p>}
            {!allValid && <p className="warning-text">Not saving: a drill in the plan has no minutes.</p>}
            <button onClick={() => setPicking(false)}>Done</button>
          </div>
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
            onSubmit={saveEdit}
            onCancel={() => setEditing(null)}
          />
        </Modal>
      )}

      {creating && (
        <Modal title="New drill" onClose={() => setCreating(false)}>
          <p className="muted">It's saved to {plan.team.name}'s drills too, so you can reuse it in other sessions.</p>
          <DrillForm submitLabel="Create and add to session" onSubmit={createAndAdd} onCancel={() => setCreating(false)}>
            <label>
              Minutes in this session
              <input
                type="number"
                min={1}
                value={createdMinutes}
                onChange={(e) => setCreatedMinutes(e.target.value)}
                placeholder="15"
                required
              />
            </label>
          </DrillForm>
        </Modal>
      )}
    </div>
  )
}

type SlotRowProps = {
  row: Row
  star?: TeamDrill // Missing for drills that aren't in this team's library.
  onToggleStar: () => void
  start: string
  autoFocus: boolean
  onMinutes: (minutes: string) => void
  onRemove: () => void
  onEdit?: () => void // Missing for drills this team can't edit.
}

function SlotRow({ row, star, onToggleStar, start, autoFocus, onMinutes, onRemove, onEdit }: SlotRowProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: row.key,
  })
  const [open, setOpen] = useState(false) // Show the drill's description?
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (autoFocus) {
      inputRef.current?.focus()
      inputRef.current?.select() // So typing a number replaces the starting value.
      inputRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }
  }, [autoFocus])

  // −/+ jump to the next multiple of 5 (12 → 15 → 20), and never below 1.
  const current = Number(row.minutes) || 0
  const down = Math.max(1, Math.ceil(current / 5) * 5 - 5)
  const up = Math.floor(current / 5) * 5 + 5
  const valid = isValidMinutes(row.minutes)

  return (
    <li
      ref={setNodeRef}
      className={isDragging ? 'slot dragging' : 'slot'}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <button
        ref={setActivatorNodeRef}
        className="drag-handle"
        aria-label={`Drag to reorder ${row.drill.name}`}
        {...attributes}
        {...listeners}
      >
        <GripVertical />
      </button>
      <span className="slot-time">{start}</span>
      <div className="slot-drill">
        <div className="slot-name-row">
          <button className="slot-name" onClick={() => setOpen(!open)} aria-expanded={open}>
            {row.drill.name}
            {row.drill.archived && <span className="pill">Archived</span>}
          </button>
          {star && <StarButton drill={star} onToggle={onToggleStar} />}
        </div>
        {!open && (row.drill.description || row.drill.objective) && (
          <p className="slot-desc">{row.drill.description || row.drill.objective}</p>
        )}
        {open && (
          <>
            <p className="slot-description">{row.drill.description || 'No description yet.'}</p>
            {onEdit && (
              <button className="link" onClick={onEdit}>
                Edit drill
              </button>
            )}
          </>
        )}
      </div>
      <span className="slot-goal">
        <DrillGoal drill={row.drill} />
      </span>
      <div className={valid ? 'stepper' : 'stepper invalid'}>
        <button onClick={() => onMinutes(String(down))} aria-label="Less time" disabled={current <= 1}>
          <Minus />
        </button>
        <input
          ref={inputRef}
          type="number"
          min={1}
          value={row.minutes}
          onChange={(e) => onMinutes(e.target.value)}
          aria-label={`Minutes for ${row.drill.name}`}
        />
        <span className="stepper-unit">min</span>
        <button onClick={() => onMinutes(String(up))} aria-label="More time">
          <Plus />
        </button>
      </div>
      <button className="ghost icon remove" onClick={onRemove} aria-label={`Remove ${row.drill.name}`}>
        <X />
      </button>
    </li>
  )
}

export default SlotEditor
