// Task C3: a verify.N row is a check the player can make. Its label says where: a bookmark, the protection app, a
// colleague on chat, a phone number (desk phone, not the PC) or an internal company tool (the portal).
export type CheckSurface = 'bookmark' | 'security' | 'chat' | 'phone' | 'portal'

export function checkSurface(label: string): CheckSurface {
  if (/\(bookmark\)/i.test(label)) return 'bookmark'
  if (/\bprotection\b/i.test(label)) return 'security'
  if (/^chat with\b|internal chat/i.test(label)) return 'chat'
  if (/\b\d{3}-\d{4}\b|\(you dial\)/i.test(label)) return 'phone'
  return 'portal'
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** The chat contact a chat check talks to. */
export function chatContactOf(label: string): string {
  const withMatch = /^chat with (?:the )?(.+)$/i.exec(label.trim())
  if (withMatch) return cap(withMatch[1])
  return cap(label.replace(/\s*\(internal chat\)\s*$/i, '').replace(/\s+(?:on internal chat|in the staff directory)$/i, '').trim())
}

/** The bookmark title a bookmark check opens ("My account (bookmark)" → "My account"). */
export const bookmarkTitleOf = (label: string) => label.replace(/\s*\(bookmark\)\s*$/i, '').trim()
