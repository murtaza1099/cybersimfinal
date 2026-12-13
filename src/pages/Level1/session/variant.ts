// Task C4: Level 1 v2 stays behind VITE_LEVEL1_V2 until Task E1 passes; anything but "true" keeps v1.
export type Level1Variant = 'v1' | 'v2'
export const level1Variant = (env: Record<string, unknown>): Level1Variant => (env.VITE_LEVEL1_V2 === 'true' ? 'v2' : 'v1')
