import type { Plan } from '../api'
import { clock, formatDate, formatMinutes, formatTime, toMinutes } from '../format'
import { ageLabel, goalLabel } from '../tags'

// A plain, black-on-white copy of the session. "Export PDF" prints the page and the print stylesheet
// (index.css) hides everything else, so this is what ends up in the PDF. The preview shows it on screen too.
// `summary` leaves out the notes and each drill's details: just times, names and minutes.
function PrintSheet({ plan, summary = false }: { plan: Plan; summary?: boolean }) {
  const planned = plan.slots.reduce((total, slot) => total + slot.minutes, 0)
  // Each drill starts when the one before it ends.
  const starts = plan.slots.map((_, i) =>
    clock(plan.slots.slice(0, i).reduce((total, slot) => total + slot.minutes, toMinutes(plan.start_time))),
  )

  return (
    <article className="print-sheet">
      <h1>{plan.title}</h1>
      <p>
        {plan.team.name}
        {plan.team.age_group && ` · ${ageLabel(plan.team.age_group)}`}
      </p>
      <p>
        {formatDate(plan.date)} · {formatTime(plan.start_time)}–{formatTime(plan.end_time)} (
        {formatMinutes(plan.duration_minutes)})
        {plan.location && ` · ${plan.location}`}
      </p>
      {plan.focus && (
        <p>
          <strong>Goal:</strong> {plan.focus}
        </p>
      )}
      {!summary && plan.notes && <p className="print-notes">{plan.notes}</p>}

      <h2>Drills</h2>
      {plan.slots.length === 0 && <p>No drills planned yet.</p>}
      <ol>
        {plan.slots.map((slot, i) => (
          <li key={i} className="print-drill">
            <h3>
              {starts[i]} · {slot.drill.name} · {slot.minutes} min
            </h3>
            {!summary && slot.drill.goals.length > 0 && <p>{slot.drill.goals.map(goalLabel).join(', ')}</p>}
            {!summary && slot.drill.objective && (
              <p>
                <strong>Goal:</strong> {slot.drill.objective}
              </p>
            )}
            {!summary && slot.drill.description && <p className="print-notes">{slot.drill.description}</p>}
          </li>
        ))}
      </ol>
      <p>
        <strong>
          {planned} of {plan.duration_minutes} min planned
        </strong>
      </p>
    </article>
  )
}

export default PrintSheet
