import { Calendar, ChevronRight, Clock, MapPin, Target } from 'lucide-react'
import { useEffect, useState } from 'react'
import { usePostHog } from '@posthog/react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { createPlan, getPlan, listPlans, type Plan, type PlanFields, type PlanSummary, type Team } from '../api'
import { GoalDot } from '../components/GoalDot'
import Modal from '../components/Modal'
import PlanForm from '../components/PlanForm'
import Timeline from '../components/Timeline'
import { drillColor } from '../colors'
import { formatDay, formatTime } from '../format'
import { GOALS, goalLabel, type Goal } from '../tags'
import { useTeams } from '../teamContext'

function todayString(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

// The Sessions tab of a team's page.
function TeamSessions({ team }: { team: Team }) {
  const { reloadTeams } = useTeams()
  const [plans, setPlans] = useState<PlanSummary[] | null>(null) // null = still loading.
  const [error, setError] = useState<string | null>(null)
  // "New session" in the page header is a link to ?new, so it works from any tab.
  const [params, setParams] = useSearchParams()
  const adding = params.has('new')
  const setAdding = (open: boolean) => setParams(open ? { new: '' } : {}, { replace: true })
  const navigate = useNavigate()
  const posthog = usePostHog()
  const teamId = team.id

  // Load the team's plans, again if the page switches to another team.
  useEffect(() => {
    let ignore = false // Switching teams quickly: only show the latest team's plans.
    listPlans(teamId)
      .then((result) => {
        if (!ignore) {
          setPlans(result)
          setError(null)
        }
      })
      .catch((err: Error) => {
        if (!ignore) setError(err.message)
      })
    return () => {
      ignore = true
    }
  }, [teamId])

  async function handleCreate(fields: PlanFields) {
    const plan = await createPlan(fields)
    posthog?.capture('session_created', {
      has_focus: Boolean(fields.focus),
      has_location: Boolean(fields.location),
      duration_minutes: plan.duration_minutes,
    })
    void reloadTeams() // Session counts changed.
    navigate(`/teams/${teamId}/sessions/${plan.id}`) // Go straight to the new plan to add drills.
  }

  // Dates are "YYYY-MM-DD" text, which sorts and compares correctly as plain strings.
  const today = todayString()
  const byStart = (a: PlanSummary, b: PlanSummary) => `${a.date} ${a.start_time}`.localeCompare(`${b.date} ${b.start_time}`)
  const upcoming = (plans?.filter((plan) => plan.date >= today) ?? []).sort(byStart)
  const past = (plans?.filter((plan) => plan.date < today) ?? []).sort(byStart).reverse() // Most recent first.

  return (
    <>
      {error && <p className="error">{error}</p>}
      {!plans && !error && <div className="loading">Loading sessions…</div>}

      {plans?.length === 0 && (
        <div className="empty-page">
          <h2>Plan {team.name}'s first practice</h2>
          <p className="muted">Pick a date and time, then add your own drills or drill ideas.</p>
          <button onClick={() => setAdding(true)}>New session</button>
        </div>
      )}

      {upcoming.length > 0 && <NextPractice key={upcoming[0].id} summary={upcoming[0]} />}
      {upcoming.length > 0 && <PlanGroup title="Upcoming" plans={upcoming} />}
      {past.length > 0 && <PlanGroup title="Past" plans={past} />}

      {adding && (
        <Modal title="New session" onClose={() => setAdding(false)}>
          <PlanForm
            teamId={teamId}
            submitLabel="Create and add drills"
            onSubmit={handleCreate}
            onCancel={() => setAdding(false)}
          />
        </Modal>
      )}
    </>
  )
}

// The nearest upcoming session, with a bar showing how its drills split the time.
function NextPractice({ summary }: { summary: PlanSummary }) {
  const [plan, setPlan] = useState<Plan | null>(null)

  useEffect(() => {
    let ignore = false
    getPlan(summary.id)
      .then((result) => {
        if (!ignore) setPlan(result)
      })
      .catch(() => {}) // The panel still works without the bar.
    return () => {
      ignore = true
    }
  }, [summary.id])

  // Minutes per goal, for the legend. A drill counts toward its first goal.
  const perGoal = new Map<Goal | null, number>()
  for (const slot of plan?.slots ?? []) {
    const goal = slot.drill.goals[0] ?? null
    perGoal.set(goal, (perGoal.get(goal) ?? 0) + slot.minutes)
  }
  const legend = [...GOALS.map((g) => g.value), null].filter((goal) => perGoal.has(goal))

  return (
    <section className="next-panel" aria-label="Next practice">
      <div className="next-label">
        <h2>Next practice</h2>
      </div>
      <div className="next-body">
        <div className="next-head">
          <h3>{summary.title}</h3>
          <Link to={`/teams/${summary.team.id}/sessions/${summary.id}`} className="button secondary small">
            Open plan
          </Link>
        </div>
        <div className="meta-line">
          <span className="meta-item">
            <Calendar /> {formatDay(summary.date)}
          </span>
          <span className="meta-item">
            <Clock /> {formatTime(summary.start_time)}–{formatTime(summary.end_time)}
          </span>
          {summary.location && (
            <span className="meta-item">
              <MapPin /> {summary.location}
            </span>
          )}
          {summary.focus && (
            <span className="meta-item">
              <Target /> {summary.focus}
            </span>
          )}
        </div>
        {plan && plan.slots.length > 0 ? (
          <>
            <Timeline
              size="small"
              sessionMinutes={summary.duration_minutes}
              segments={plan.slots.map((slot, i) => ({
                key: i,
                color: drillColor(slot.drill),
                name: slot.drill.name,
                minutes: slot.minutes,
              }))}
            />
            <ul className="legend" aria-label="Minutes by goal">
              {legend.map((goal) => (
                <li key={goal ?? 'none'}>
                  {goal ? <GoalDot goal={goal} /> : <GoalDot drill={{ goals: [] }} />}
                  {goal ? goalLabel(goal) : 'No goal'} · {perGoal.get(goal)} min
                </li>
              ))}
            </ul>
          </>
        ) : (
          plan && <p className="warning-text">Not planned yet</p>
        )}
      </div>
    </section>
  )
}

function PlanGroup({ title, plans }: { title: string; plans: PlanSummary[] }) {
  const navigate = useNavigate()
  return (
    <section className="group">
      <h2 className="section-label group-title">
        {title} <span className="count">{plans.length}</span>
      </h2>
      <div className="table-panel">
        <table className={title === 'Past' ? 'plan-table past' : 'plan-table'}>
          <thead>
            <tr>
              <th>Date</th>
              <th>Session</th>
              <th>Location</th>
              <th>Planned</th>
              <th>Drills</th>
              <th className="col-end">
                <span className="visually-hidden">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {plans.map((plan) => {
              const url = `/teams/${plan.team.id}/sessions/${plan.id}`
              return (
                // The whole row is clickable. The title is a real link, for keyboards and screen readers.
                <tr
                  key={plan.id}
                  onClick={(e) => {
                    if (!(e.target as HTMLElement).closest('a')) navigate(url)
                  }}
                >
                  <td>
                    <span className="cell-title">{formatDay(plan.date)}</span>
                    <span className="cell-sub">
                      {formatTime(plan.start_time)}–{formatTime(plan.end_time)}
                    </span>
                  </td>
                  <td>
                    <Link to={url} className="cell-title">
                      {plan.title}
                    </Link>
                    {plan.focus && <span className="cell-sub">{plan.focus}</span>}
                  </td>
                  <td>{plan.location || <span className="muted">—</span>}</td>
                  <td>
                    <Planned plan={plan} />
                  </td>
                  <td>{plan.drill_count}</td>
                  <td className="col-end">
                    <ChevronRight />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function Planned({ plan }: { plan: PlanSummary }) {
  if (plan.planned_minutes === 0) return <span className="warning-text">Not planned yet</span>
  const percent = Math.min(plan.planned_minutes / plan.duration_minutes, 1) * 100
  const over = plan.planned_minutes > plan.duration_minutes
  return (
    <span className="progress-cell">
      <span className="progress" aria-hidden="true">
        <span className={over ? 'progress-fill over' : 'progress-fill'} style={{ width: `${percent}%` }} />
      </span>
      <span className={over ? 'warning-text' : undefined}>
        {plan.planned_minutes} of {plan.duration_minutes} min
      </span>
    </span>
  )
}

export default TeamSessions
