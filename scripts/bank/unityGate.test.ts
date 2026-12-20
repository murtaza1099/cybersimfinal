// Task D4 (web): the server composes Level 2 shifts only from scenarios Unity ships (its content gate).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyUnityGate, compareWithUnity, loadUnityGate, type UnityGate } from './unityGate';
import { ROLES } from './validate';

const ROOT = join(__dirname, '../..');
const sc = (id: string, title = id) => ({ id, title, beats: [] });
const pack = (...ids: string[]) => ({ contractVersion: 1, scenarios: ids.map((id) => sc(id)) });

describe('compareWithUnity', () => {
  it('lists the web scenarios Unity left out, per role, sorted', () => {
    const res = compareWithUnity({ hr: pack('hr-c', 'hr-a', 'hr-b') }, { hr: pack('hr-a') });
    expect(res.errors).toEqual([]);
    expect(res.excluded).toEqual({ hr: ['hr-b', 'hr-c'] });
  });

  it('refuses a Unity scenario the web build does not have (Unity synced another bank build)', () => {
    const res = compareWithUnity({ hr: pack('hr-a') }, { hr: pack('hr-a', 'hr-old') });
    expect(res.errors.join('\n')).toMatch(/hr-old/);
  });

  it('lets through Unity-only proposed CAPTCHA records (<role>-captcha-… / <role>-u-captcha-…), never served, listed as notes', () => {
    const res = compareWithUnity(
      { hr: pack('hr-a') },
      { hr: pack('hr-a', 'hr-captcha-team-lunch', 'hr-u-captcha-parcel-tracking') },
    );
    expect(res.errors).toEqual([]);
    expect(res.excluded).toEqual({ hr: [] });
    expect(res.unityOnly).toEqual({ hr: ['hr-captcha-team-lunch', 'hr-u-captcha-parcel-tracking'] });
  });

  it('still refuses a CAPTCHA id the web build has but with different content, and other Unity-only ids', () => {
    const changed = compareWithUnity({ hr: pack('hr-captcha-x') }, { hr: { scenarios: [sc('hr-captcha-x', 'changed')] } });
    expect(changed.errors.join('\n')).toMatch(/hr-captcha-x.*differs/);
    const other = compareWithUnity({ hr: pack('hr-a') }, { hr: pack('hr-a', 'hr-recaptcha', 'it-captcha-x') });
    expect(other.errors.join('\n')).toMatch(/hr-recaptcha/);
    expect(other.errors.join('\n')).toMatch(/it-captcha-x/);
  });

  it('refuses a Unity scenario whose content differs from the web build', () => {
    const res = compareWithUnity({ hr: pack('hr-a') }, { hr: { scenarios: [sc('hr-a', 'changed')] } });
    expect(res.errors.join('\n')).toMatch(/hr-a.*differs/);
  });

  it('refuses a missing Unity role pack', () => {
    const res = compareWithUnity({ hr: pack('hr-a'), it: pack('it-a') }, { hr: pack('hr-a') });
    expect(res.errors.join('\n')).toMatch(/it/);
  });
});

describe('applyUnityGate', () => {
  const gate: UnityGate = { unityCommit: 'abc1234', roles: { hr: { excluded: ['hr-b'] } } };

  it('drops the excluded scenarios and keeps the rest of the pack as is', () => {
    const out = applyUnityGate({ hr: pack('hr-a', 'hr-b') }, gate);
    expect(out.packs.hr.scenarios.map((s) => s.id)).toEqual(['hr-a']);
    expect(out.packs.hr.contractVersion).toBe(1);
    expect(out.errors).toEqual([]);
  });

  it('reports an excluded id the build no longer has (stale gate file)', () => {
    const out = applyUnityGate({ hr: pack('hr-a') }, gate);
    expect(out.errors.join('\n')).toMatch(/hr-b/);
  });

  it('without a gate file nothing is dropped', () => {
    expect(applyUnityGate({ hr: pack('hr-a') }, null).packs.hr.scenarios).toHaveLength(1);
  });
});

describe('content/attack-bank/unity-gate.json and the server copy', () => {
  const gate = loadUnityGate();
  const shared = JSON.parse(readFileSync(join(ROOT, 'supabase/functions/_shared/level2-packs.json'), 'utf8'));

  it('exists, names the Unity commit and every role', () => {
    expect(gate).not.toBeNull();
    expect(gate!.unityCommit).toMatch(/^[0-9a-f]{7,}$/);
    expect(Object.keys(gate!.roles).sort()).toEqual([...ROLES].sort());
  });

  it('_shared/level2-packs.json holds no scenario Unity left out', () => {
    for (const role of ROLES) {
      const ids = new Set(shared.roles[role].scenarios.map((s: { id: string }) => s.id));
      for (const id of gate!.roles[role].excluded) expect(ids.has(id), `${role}: ${id}`).toBe(false);
    }
  });

  it('_shared/level2-packs.json is the role packs on disk minus the excluded scenarios', () => {
    for (const role of ROLES) {
      const disk = JSON.parse(readFileSync(join(ROOT, `content/attack-bank/build/level2/${role}.json`), 'utf8'));
      const out = new Set(gate!.roles[role].excluded);
      expect(shared.roles[role]).toEqual({ ...disk, scenarios: disk.scenarios.filter((s: { id: string }) => !out.has(s.id)) });
    }
  });

  it('every role still has enough to compose shifts (>= 20 attacks, >= 10 legitimate)', () => {
    for (const role of ROLES) {
      const s = shared.roles[role].scenarios as { isAttack: boolean }[];
      const legit = s.filter((x) => !x.isAttack).length;
      expect(s.length - legit, role).toBeGreaterThanOrEqual(20);
      expect(legit, role).toBeGreaterThanOrEqual(10);
    }
  });
});
