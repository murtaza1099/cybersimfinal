// Task C1: an objective's cue plays once per play even if briefing, context card and scenario each request it.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const plays: string[] = []
vi.mock('howler', () => ({
  Howl: class {
    private name: string
    private on = false
    constructor(o: { src: string[] }) { this.name = o.src[0].replace(/^.*\/|\.mp3$/g, '') }
    play() { plays.push(this.name); this.on = true }
    playing() { return this.on }
    stop() { this.on = false }
    unload() {}
    volume() { return 1 }
  },
}))

const { useAudioStore } = await import('./audioStore')
const { useGameStore } = await import('./gameStore')

describe('audioStore: objective cues are one-shot per play', () => {
  beforeEach(() => {
    plays.length = 0
    useAudioStore.getState().stopAll()
    useAudioStore.getState().unlock()
    useAudioStore.getState().resetCues()
    plays.length = 0
  })

  it('plays a point\'s cue once however many places request it', () => {
    const a = useAudioStore.getState()
    a.playCue(4, 'sms_notification') // context card opens
    a.playCue(4, 'sms_notification') // proceed
    a.playCue(4, 'sms_notification') // card reopened after abort
    expect(plays.filter((p) => p === 'sms_notification')).toHaveLength(1)
  })

  it('a looping cue (desk phone ring) also starts once per point', () => {
    const a = useAudioStore.getState()
    a.playCue(5, 'phone_ring_landline')
    a.stopLoop('phone_ring_landline') // aborted
    a.playCue(5, 'phone_ring_landline')
    expect(plays.filter((p) => p === 'phone_ring_landline')).toHaveLength(1)
  })

  it('another point or another cue is separate; a new play re-arms', () => {
    const a = useAudioStore.getState()
    a.playCue(4, 'sms_notification')
    a.playCue(6, 'usb_insert')
    a.playCue(6, 'sms_notification')
    expect(plays).toEqual(['sms_notification', 'usb_insert', 'sms_notification'])
    useGameStore.getState().resetGame()
    a.playCue(4, 'sms_notification')
    expect(plays.filter((p) => p === 'sms_notification')).toHaveLength(3)
  })
})
