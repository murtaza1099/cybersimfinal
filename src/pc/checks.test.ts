// Task C3: where a verify.N row can be checked on the PC. Labels are the bank's (see content/build/level1).
import { describe, expect, it } from 'vitest'
import { checkSurface, chatContactOf } from './checks'

describe('checkSurface', () => {
  it.each([
    ['My account (bookmark)', 'bookmark'],
    ['Acme Test protection (tray icon)', 'security'],
    ['Acme Test protection history', 'security'],
    ['Chat with Dana (HR)', 'chat'],
    ['Service desk on internal chat', 'chat'],
    ['Malik in the staff directory (internal chat)', 'chat'],
    ['Service desk, 555-0100', 'phone'],
    ['Security on-call, 555-0111 (you dial)', 'phone'],
    ['Account self-service', 'portal'],
    ['Your calendar and HR\'s', 'portal'],
    ['Hiring system, CAND-4471', 'portal'],
  ])('%s → %s', (label, surface) => expect(checkSurface(label)).toBe(surface))
})

describe('chatContactOf', () => {
  it.each([
    ['Chat with Dana (HR)', 'Dana (HR)'],
    ['Chat with the platform team', 'Platform team'],
    ['Service desk on internal chat', 'Service desk'],
    ['Malik in the staff directory (internal chat)', 'Malik'],
    ['Comms team on internal chat', 'Comms team'],
  ])('%s → %s', (label, name) => expect(chatContactOf(label)).toBe(name))
})
