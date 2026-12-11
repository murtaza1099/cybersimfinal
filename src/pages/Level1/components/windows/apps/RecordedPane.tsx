import { colors, fonts } from '../../../styles/theme'

// Task C5: what a PC app shows after the player's response, whatever it was. No verdict during play; Correct/Wrong
// and the reviews are on the end screen.
export default function RecordedPane({ note = 'Your response has been logged.' }: { note?: string }) {
  return (
    <div data-testid="pc-recorded" style={{ height: '100%', minHeight: 200, background: 'rgba(5,8,16,0.97)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 28, textAlign: 'center' }}>
      <div style={{ fontFamily: fonts.mono, fontSize: 14, color: colors.cyan, letterSpacing: '0.12em', marginBottom: 10 }}>RESPONSE RECORDED</div>
      <div style={{ fontFamily: fonts.body, fontSize: 14, color: '#cbd5e1', lineHeight: 1.7, maxWidth: 430 }}>{note}</div>
    </div>
  )
}
