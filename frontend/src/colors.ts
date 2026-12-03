import type { Goal } from './tags'

// A drill's color comes from its first goal tag, so the same goal looks the same on every page.
export const GOAL_COLORS: Record<Goal, string> = {
  'warm-up': '#6B7480',
  possession: '#1F6B46',
  attacking: '#2F5D9E',
  finishing: '#9A4F1F',
  defending: '#5B4B8A',
  transition: '#2E6B75',
}

const NO_GOAL_COLOR = '#8B919A' // A drill with no goal tag yet.

export const goalColor = (goal: Goal | undefined): string => (goal ? GOAL_COLORS[goal] : NO_GOAL_COLOR)

export const drillColor = (drill: { goals: Goal[] }): string => goalColor(drill.goals[0])
