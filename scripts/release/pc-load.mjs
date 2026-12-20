// Real CPU load and free memory (Windows' LoadPercentage counter reads 0 on this PC). Used by wait-and-release.ps1.
//   node scripts/release/pc-load.mjs wait <maxCpu%> <minutes>   exit 0 after 20 s below maxCpu, exit 1 if never
//   node scripts/release/pc-load.mjs log <file.csv>             appends time,cpu%,freeMB every 10 s until killed
import os from 'node:os'
import { appendFileSync } from 'node:fs'
const [mode, a, b] = process.argv.slice(2)
const times = () => os.cpus().reduce((s, c) => [s[0] + c.times.idle, s[1] + Object.values(c.times).reduce((x, y) => x + y, 0)], [0, 0])
const sample = async (ms) => {
  const x = times(); await new Promise((r) => setTimeout(r, ms)); const y = times()
  return Math.round(100 * (1 - (y[0] - x[0]) / (y[1] - x[1])))
}
const now = () => new Date().toTimeString().slice(0, 8)
if (mode === 'log') for (;;) { const c = await sample(10_000); appendFileSync(a, `${now()},${c},${Math.round(os.freemem() / 1048576)}\n`) }
else if (mode === 'wait') {
  const end = Date.now() + Number(b) * 60_000
  for (let quiet = 0; quiet < 4;) {
    const c = await sample(5000)
    if (c < Number(a)) quiet++; else { quiet = 0; console.log(`[${now()}] PC busy (${c}% CPU), waiting before the Level 2 run`) }
    if (Date.now() > end) process.exit(1)
  }
} else { console.error('usage: pc-load.mjs wait|log'); process.exit(2) }
