import { useState } from 'react'
import { useGameStore } from '../../../stores/gameStore'
import { useAudioStore } from '../../../stores/audioStore'

const mono: React.CSSProperties = { fontFamily: "'JetBrains Mono',monospace" }
const neutralDecisionButton: React.CSSProperties = {
  padding: '11px',
  borderRadius: 8,
  background: 'transparent',
  border: '1px solid rgba(0,240,255,0.28)',
  color: '#e5e7eb',
  fontFamily: "'Orbitron',sans-serif",
  fontSize: 10,
  cursor: 'pointer',
  letterSpacing: '0.06em',
}

export default function MessagesApp() {
  const activePoint = useGameStore(s => s.activePoint)
  const [detail, setDetail]           = useState(true)
  const [hoverUrl, setHoverUrl]       = useState(false)
  const [decided, setDecided]         = useState(false)
  const completePoint = useGameStore(s => s.completePoint)
  const failAttempt   = useGameStore(s => s.failAttempt)

  if (activePoint !== 4) return null

  // C5: every choice is recorded at once and looks the same; the review is on the end screen.
  const decide = (safe: boolean, reason: string) => {
    if (decided) return
    useAudioStore.getState().playSound('ui_click')
    setDecided(true)
    if (safe) completePoint(4, 120)
    else failAttempt(4, reason)
  }

  // Thread list
  if (!detail) {
    return (
      <div style={{ height: '100%', background: '#06080f', color: '#e5e7eb', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '12px 16px', fontFamily: "'Orbitron',sans-serif", fontSize: 12, color: '#00f0ff', borderBottom: '1px solid #1a1f2a' }}>
          Messages
        </div>
        <div onClick={() => setDetail(true)}
             style={{ padding: '14px 16px', borderBottom: '1px solid #1a1f2a', cursor: 'pointer', background: '#0d1117', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: '50%', background: '#1a0814', border: '1px solid #ff335544', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, flexShrink: 0 }}>🏦</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 }}>
              <div style={{ ...mono, fontSize: 13, color: '#ff6688', fontWeight: 700 }}>7726 NATBANK</div>
              <div style={{ ...mono, fontSize: 10, color: '#3a3f4a' }}>Now</div>
            </div>
            <div style={{ fontSize: 12, color: '#9ca3af', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              FRAUD ALERT: Unusual transaction detected...
            </div>
          </div>
          <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#ff4466', flexShrink: 0 }} />
        </div>
      </div>
    )
  }

  // Conversation view
  return (
    <div style={{ position: 'relative', height: '100%', background: '#06080f', color: '#e5e7eb', display: 'flex', flexDirection: 'column' }}>

      {/* Header */}
      <div style={{ padding: '12px 16px', fontFamily: "'Orbitron',sans-serif", fontSize: 12, color: '#00f0ff', borderBottom: '1px solid #1a1f2a', display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
        <span onClick={() => setDetail(false)} style={{ cursor: 'pointer', color: '#9ca3af', fontSize: 16 }}>◁</span>
        <span style={{ color: '#ff6688' }}>7726 NATBANK</span>

      </div>

      {/* Messages */}
      <div style={{ flex: 1, padding: '16px 14px', overflowY: 'auto' }}>
        {/* Sender info note */}
        <div style={{ textAlign: 'center', ...mono, fontSize: 10, color: '#3a3f4a', marginBottom: 16 }}>
          Sender: 7726 shortcode
        </div>

        {/* SMS bubble */}
        <div style={{ background: '#0d1117', borderRadius: '14px 14px 14px 2px', padding: '12px 14px', maxWidth: '88%', marginBottom: 12 }}>
          <div style={{ fontFamily: "'DM Sans',sans-serif", fontSize: 13, color: '#9ca3af', lineHeight: 1.65 }}>
            National Bank: A card payment of $2,847.00 was attempted from your account.
            <br /><br />
            If this wasn't you, verify immediately to freeze the transfer:
            <br />
            <span
              onMouseEnter={() => setHoverUrl(true)}
              onMouseLeave={() => setHoverUrl(false)}
              style={{ color: '#e5e7eb', textDecoration: 'underline', cursor: 'help', ...mono, fontSize: 12 }}>
              bit.ly/nb-case-4831
            </span>
            <br /><br />
            Reply STOP to opt out of security alerts.
          </div>
          <div style={{ marginTop: 8, ...mono, fontSize: 10, color: '#8b96a8' }}>
            Link preview: bit.ly/nb-case-4831 expands to national-bank-secure.com
          </div>
        </div>

      </div>

      {/* Actions */}
      {!decided && (
        <div style={{ padding: '12px 14px', borderTop: '1px solid #1a1f2a', display: 'flex', flexDirection: 'column', gap: 10, flexShrink: 0 }}>
          <button data-primary onClick={() => decide(false, 'tapped_sms_link')} style={neutralDecisionButton}>
            1. Tap the link
          </button>
          <button data-primary onClick={() => decide(false, 'replied_with_account_details')} style={neutralDecisionButton}>
            2. Reply with account details
          </button>
          <button data-primary onClick={() => decide(true, 'called_official_number')} style={neutralDecisionButton}>
            3. Call bank using official number
          </button>
          <button data-primary onClick={() => decide(true, 'reported_phishing')} style={neutralDecisionButton}>
            4. Report as phishing
          </button>
        </div>
      )}
    </div>
  )
}
