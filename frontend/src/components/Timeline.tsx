import { clock, formatMinutes, toMinutes } from '../format'

type Segment = { key: number | string; color: string; name: string; minutes: number }

type Props = {
  segments: Segment[]
  sessionMinutes: number
  size?: 'small' | 'large'
  startTime?: string // "18:00:00". With it, the large bar gets a time tick every 15 minutes.
}

// A bar showing how the practice is split up: one block per drill, in its goal's color, sized by its minutes.
function Timeline({ segments, sessionMinutes, size = 'large', startTime }: Props) {
  const planned = segments.reduce((total, s) => total + s.minutes, 0)
  // If the drills go over the session length, the bar stretches to fit them and marks where the session ends.
  const scale = Math.max(planned, sessionMinutes, 1)
  const freePercent = (Math.max(sessionMinutes - planned, 0) / scale) * 100
  const endPercent = (sessionMinutes / scale) * 100

  // Tick labels: every 15 minutes from the start, and the end time if it falls between two ticks.
  const ticks: number[] = []
  if (startTime && size === 'large') {
    for (let m = 0; m <= sessionMinutes; m += 15) ticks.push(m)
    if (sessionMinutes % 15 >= 5) ticks.push(sessionMinutes)
  }

  return (
    <div>
      <div
        className={size === 'small' ? 'timeline small' : 'timeline'}
        role="img"
        aria-label={`${formatMinutes(planned)} planned of ${formatMinutes(sessionMinutes)}`}
      >
        {segments.map((segment) => (
          <div
            key={segment.key}
            className="timeline-segment"
            style={{ width: `${(segment.minutes / scale) * 100}%`, background: segment.color }}
            title={`${segment.name} · ${formatMinutes(segment.minutes)}`}
          >
            {size === 'large' && segment.minutes / scale > 0.05 && <span>{segment.minutes}</span>}
          </div>
        ))}
        {freePercent > 0 && <div className="timeline-free" style={{ width: `${freePercent}%` }} />}
        {planned > sessionMinutes && <div className="timeline-end" style={{ left: `${endPercent}%` }} />}
      </div>
      {startTime && ticks.length > 0 && (
        <div className="ticks" aria-hidden="true">
          {ticks.map((m, i) => (
            <span
              key={m}
              className={i === 0 ? 'tick first' : m === sessionMinutes ? 'tick last' : 'tick'}
              style={{ left: `${(m / scale) * 100}%` }}
            >
              {clock(toMinutes(startTime) + m)}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

export default Timeline
