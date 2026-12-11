// Task C3: the "External sender" banner follows the sender's domain, for attacks and legitimate mail alike.
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import OutlookApp from './OutlookApp'
import { useGameStore } from '../../../stores/gameStore'
import { usePcStore } from '../../../stores/pcStore'
import { FIXTURE_WORLD, useWorldStore } from '@/world/useWorld'

const banner = () => screen.queryByText(/External sender: this message originated outside/)
const open = (subject: RegExp) => fireEvent.click(screen.getAllByText(subject)[0])

describe('OutlookApp external-sender banner', () => {
  beforeEach(() => {
    useGameStore.getState().resetGame()
    usePcStore.getState().resetSession()
    usePcStore.setState({ sessionActive: true, startedAt: Date.now() })
    useWorldStore.setState({ world: FIXTURE_WORLD })
  })

  it('shows on a legitimate mail from outside the org domain', () => {
    render(<OutlookApp />)
    open(/Remittance advice/)
    expect(banner()).toBeInTheDocument()
  })

  it('shows on attacks from outside, never on mail from the org domain', () => {
    render(<OutlookApp />)
    open(/Confidential transfer request/)
    expect(banner()).toBeInTheDocument()
    open(/1:1 agenda/)
    expect(banner()).toBeNull()
    open(/Password policy update/)
    expect(banner()).toBeNull()
  })
})
