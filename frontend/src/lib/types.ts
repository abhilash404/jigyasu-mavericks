import type { PointsConfig, Rules } from '@/engine'

export interface Player {
  id: string
  name: string
  nickname?: string | null
  role: string
  batHand: 'R' | 'L'
  bowlStyle: string
  photoUrl?: string | null
  active: boolean
}

export interface User {
  id: number
  username: string
  name: string
  role: 'admin' | 'scorer'
  active: boolean
}

export interface TeamSummary {
  name: string
  runs?: number
  wickets?: number
  balls?: number
  batted?: boolean
}

export interface MatchSummary {
  teams: { A: TeamSummary; B: TeamSummary }
  result?: string | null
  status?: string
  pom?: string | null
  fav?: string | null
  overs?: number
  battingSide?: 'A' | 'B' | null
}

export interface MatchBrief {
  id: string
  date: string
  status: string
  title?: string | null
  result?: string | null
  summary: MatchSummary
  rev: number
  seasonId?: number | null
  updatedAt?: string | null
}

export interface AppSettings {
  points: PointsConfig
  rules: Rules
  thresholds: { minBallsFaced: number; minBallsBowled: number }
}

export const ROLES: Record<string, string> = {
  batter: 'Batter',
  bowler: 'Bowler',
  allrounder: 'All-rounder',
  keeper: 'Wicket-keeper',
}

export const BOWL_STYLES = ['Medium pace', 'Fast', 'Off spin', 'Leg spin', 'Left-arm spin', 'Left-arm pace', 'Does not bowl']
