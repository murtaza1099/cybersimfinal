import { create } from 'zustand'
import * as THREE from 'three'
import type { RefObject } from 'react'
import type { CameraControls } from '@react-three/drei'
import { CAM_POSITIONS } from '../config/cameraPositions'
import type { CamKey } from '../config/cameraPositions'
import { CAMERA_LIMITS } from '@/config/loadSceneConfig'

/** L1-UX: the lowest the free camera may go (metres), so it never looks out from floor level. */
const FLOOR_EYE = 0.8
/** L1-UX: in the office view the camera may tilt down to just under level, never look up from below its target
 *  (camera-controls' boundary does not reliably stop a downward swing; this does). */
const MAX_POLAR_FREE = Math.PI / 2 - 0.06
/** Room margin: the designed start camera is 0.16 m inside the model's bounds, so a wider margin would move it. */
const WALL_MARGIN = 0.15

interface CameraState {
  controlsRef: RefObject<CameraControls> | null
  initialPos: THREE.Vector3
  initialTarget: THREE.Vector3
  setControlsRef: (ref: RefObject<CameraControls>) => void
  setInitialPose: (pos: THREE.Vector3, target: THREE.Vector3) => void
  /** Dolly to a place; resolves when the camera has arrived (or after maxMs, whichever is first). */
  focusOn: (camKey: string, maxMs?: number) => Promise<void>
  restoreInitial: () => void
  /** L1-UX: the office model's bounds (world space). The camera is kept inside them, so it never goes through a wall. */
  roomBox: THREE.Box3 | null
  setRoomBox: (box: THREE.Box3) => void
  /** Keep the camera (and what it looks at) inside the room, `margin` metres from the walls, floor and ceiling. */
  enclose: (margin?: number) => void
  /** Whether the office view keeps the camera in the room (set by enclose; lifted while a device is in focus). */
  enclosed: boolean
}

export const useCameraStore = create<CameraState>()((set, get) => ({
  controlsRef: null,
  initialPos:    CAM_POSITIONS.initial.pos.clone(),
  initialTarget: CAM_POSITIONS.initial.target.clone(),

  setControlsRef(ref) { set({ controlsRef: ref }) },

  setInitialPose(pos, target) {
    set({ initialPos: pos, initialTarget: target })
  },

  focusOn(camKey, maxMs = 1400) {
    const ref = get().controlsRef?.current
    if (!ref) return Promise.resolve()
    const cam = CAM_POSITIONS[camKey as CamKey]
    if (!cam) return Promise.resolve()

    // Disable orbit while dollying. Some device views sit outside the room box (above the desk phone, at the door):
    // the room limit is lifted while a device is in focus and put back once the camera is home (restoreInitial).
    ref.enabled = false
    if (get().enclosed) ref.setBoundary()
    const moved = ref.setLookAt(
      cam.pos.x,    cam.pos.y,    cam.pos.z,
      cam.target.x, cam.target.y, cam.target.z,
      true
    )
    // Re-enable tight orbit after dolly completes (~1.3s)
    setTimeout(() => {
      const r = get().controlsRef?.current
      if (!r) return
      r.enabled = true
      r.minDistance = 0.8
      r.maxDistance = 3.0
      r.minAzimuthAngle = -Math.PI * 0.25
      r.maxAzimuthAngle =  Math.PI * 0.25
    }, 1400)
    return Promise.race([Promise.resolve(moved).then(() => undefined), new Promise<void>((res) => setTimeout(res, maxMs))])
  },

  roomBox: null,
  setRoomBox(box) { set({ roomBox: box.clone() }) },
  enclosed: false,
  enclose(margin = WALL_MARGIN) {
    const ref = get().controlsRef?.current
    const box = get().roomBox
    if (!ref || !box || box.isEmpty()) return
    const inner = box.clone().expandByScalar(-margin)
    inner.min.y = Math.max(inner.min.y, FLOOR_EYE) // never down at floor level
    if (inner.isEmpty()) return
    ref.boundaryEnclosesCamera = true
    ref.setBoundary(inner)
    ref.maxPolarAngle = Math.min(CAMERA_LIMITS.maxPolarAngle, MAX_POLAR_FREE)
    set({ enclosed: true })
  },

  restoreInitial() {
    const { controlsRef, initialPos, initialTarget } = get()
    const ref = controlsRef?.current
    if (!ref) return
    // Restore free-roam limits before animating back
    ref.enabled = true
    ref.minDistance = CAMERA_LIMITS.minDistance
    ref.maxDistance = CAMERA_LIMITS.maxDistance
    ref.minPolarAngle = CAMERA_LIMITS.minPolarAngle
    ref.maxPolarAngle = CAMERA_LIMITS.maxPolarAngle
    ref.minAzimuthAngle = CAMERA_LIMITS.minAzimuthAngle
    ref.maxAzimuthAngle = CAMERA_LIMITS.maxAzimuthAngle
    const home = ref.setLookAt(
      initialPos.x, initialPos.y, initialPos.z,
      initialTarget.x, initialTarget.y, initialTarget.z,
      true
    )
    if (get().enclosed) void Promise.resolve(home).then(() => { if (get().enclosed && ref.enabled) get().enclose() })
  },
}))
