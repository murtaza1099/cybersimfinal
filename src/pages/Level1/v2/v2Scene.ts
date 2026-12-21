// Task C4: what the v2 overlay tells the 3D scene (it lives inside the R3F Canvas): which hotspots show, which one is
// current, what a click does, and whether a device is open (camera controls off, like v1's focus modes).
import { create } from 'zustand'

/** label: the place's name, shown on hover. arrival: changes when a new item arrives there (the marker pulses again). */
export interface V2Pin { pointId: number; state: 'current' | 'available'; label?: string; arrival?: string }
interface V2SceneState {
  pins: V2Pin[]
  deviceOpen: boolean
  onPin: (pointId: number) => void
  set: (p: Partial<Omit<V2SceneState, 'set'>>) => void
}
export const useV2Scene = create<V2SceneState>()((set) => ({
  pins: [], deviceOpen: false, onPin: () => {},
  set: (p) => set(p),
}))
