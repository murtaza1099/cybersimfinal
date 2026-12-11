// Task C3 (backlog): the scene's HDR is served from public/, never fetched from raw.githack.com at run time.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]))

describe('Level 1 scene assets', () => {
  it('ships the environment HDR in public/', () => {
    expect(existsSync('public/hdri/lebombo_1k.hdr')).toBe(true)
    expect(statSync('public/hdri/lebombo_1k.hdr').size).toBeGreaterThan(100_000)
  })
  it('no Level 1 source loads a drei preset or a remote asset host', () => {
    for (const f of files('src/pages/Level1').filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.'))) {
      const src = readFileSync(f, 'utf8')
      expect(src, f).not.toMatch(/<Environment[^>]*\bpreset=/)
      expect(src, f).not.toMatch(/githack|githubusercontent/)
    }
    expect(readFileSync('src/pages/Level1/App.tsx', 'utf8')).toMatch(/<Environment[^>]*files="\/hdri\/lebombo_1k\.hdr"/)
  })
})
