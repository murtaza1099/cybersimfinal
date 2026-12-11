// Task C5: what the end screen shows. Same shape as level1-session `finish` (supabase/functions/level1-session/
// handlers.ts FinishResult): the server scores and grades; the browser only displays.
export type Band = 'Beginner' | 'Developing' | 'Proficient' | 'Advanced'

export interface Level1OutcomeRow {
  eventId: string
  kind: 'attack' | 'legit'
  title: string
  correct: boolean
  debrief: string
}

export interface Level1Outcome {
  score: number // 0–1000
  band: Band
  totalSeconds: number
  events: Level1OutcomeRow[]
}
