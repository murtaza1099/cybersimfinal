// Task A4: org admin form for the training world (docs/WORLD_BIBLE.md): company domain, office, apps,
// key people and reporting lines. Saved values reach players only through server-built packs.
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Loader2, Save } from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import { NeonButton } from '@/components/ui/NeonButton';
import {
  KEY_SLOTS, loadWorld, saveWorld, validateWorld,
  type ChatApp, type EmailSuite, type KeyPerson, type StaffMember, type WorldData,
} from '@/store/dataStore';

const FALLBACK_ZONES = ['Asia/Karachi', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Singapore', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Los_Angeles', 'Australia/Sydney', 'UTC'];
function timeZones(current: string): string[] {
  const all = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? FALLBACK_ZONES;
  return all.includes(current) ? all : [current, ...all];
}

const inputCls = 'w-full bg-elevated border border-border rounded-lg px-3 py-2.5 text-sm text-text-primary outline-none focus:border-cyan';
const labelCls = 'font-display text-sm tracking-wide text-cyan mb-1.5 block';

function FieldError({ message }: { message?: string }) {
  return message ? <span className="mt-1 block text-sm text-red">{message}</span> : null;
}

export function WorldSettingsForm({ orgId }: { orgId: string }) {
  const [loaded, setLoaded] = useState<WorldData | null>(null);
  const [world, setWorld] = useState<WorldData | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoadError(false);
    loadWorld(orgId)
      .then((w) => { if (!cancelled) { setLoaded(w); setWorld(w); } })
      .catch(() => { if (!cancelled) setLoadError(true); });
    return () => { cancelled = true; };
  }, [orgId, reload]);

  const zones = useMemo(() => timeZones(world?.settings.timeZone ?? 'Asia/Karachi'), [world?.settings.timeZone]);

  if (loadError) {
    return (
      <GlassCard className="text-center py-12">
        <AlertTriangle className="w-8 h-8 text-red mx-auto mb-3" />
        <p className="text-text-secondary text-sm mb-4">World settings could not be loaded.</p>
        <NeonButton size="sm" onClick={() => setReload((n) => n + 1)}>Retry</NeonButton>
      </GlassCard>
    );
  }
  if (!world || !loaded) {
    return (
      <div className="flex items-center justify-center py-16 text-text-muted text-sm">
        <Loader2 className="w-5 h-5 animate-spin text-cyan mr-2" /> Loading world settings…
      </div>
    );
  }

  const setSettings = (patch: Partial<WorldData['settings']>) => setWorld({ ...world, settings: { ...world.settings, ...patch } });
  const setPerson = (slot: KeyPerson['slot'], patch: Partial<KeyPerson>) =>
    setWorld({ ...world, people: world.people.map((p) => (p.slot === slot ? { ...p, ...patch } : p)) });
  const setStaff = (id: string, patch: Partial<StaffMember>) =>
    setWorld({ ...world, staff: world.staff.map((s) => (s.id === id ? { ...s, ...patch } : s)) });

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = validateWorld(world);
    setErrors(found);
    if (Object.keys(found).length) {
      toast.error('Please fix the highlighted fields.');
      return;
    }
    setSaving(true);
    try {
      await saveWorld(orgId, world, loaded);
      setLoaded(world);
      toast.success('World settings saved.');
    } catch {
      toast.error('World settings could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={onSave} noValidate className="space-y-6 max-w-[1100px]">
      <div>
        <h1 className="font-display font-bold text-2xl text-text-primary mb-2">World Settings</h1>
        <p className="text-text-secondary text-sm max-w-[720px]">
          Training scenarios use these details so they look like your company. People named here appear in the
          game as the colleagues who email, call or visit. Empty places use built-in example people.
        </p>
      </div>

      <GlassCard>
        <h2 className="font-display text-base text-text-primary mb-4">Company</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block">
            <span className={labelCls}>Company email domain</span>
            <input aria-label="Company email domain" className={inputCls} placeholder="acme.com" value={world.settings.domain}
              onChange={(e) => setSettings({ domain: e.target.value })} />
            <FieldError message={errors.domain} />
          </label>
          <label className="block">
            <span className={labelCls}>Office city</span>
            <input aria-label="Office city" className={inputCls} placeholder="Head office" value={world.settings.officeCity}
              onChange={(e) => setSettings({ officeCity: e.target.value })} />
            <FieldError message={errors.officeCity} />
          </label>
          <label className="block">
            <span className={labelCls}>Time zone</span>
            <select aria-label="Time zone" className={inputCls} value={world.settings.timeZone}
              onChange={(e) => setSettings({ timeZone: e.target.value })}>
              {zones.map((z) => <option key={z} value={z}>{z}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <label className="block">
              <span className={labelCls}>Email suite</span>
              <select aria-label="Email suite" className={inputCls} value={world.settings.emailSuite}
                onChange={(e) => setSettings({ emailSuite: e.target.value as EmailSuite })}>
                <option value="microsoft">Microsoft 365</option>
                <option value="google">Google Workspace</option>
              </select>
            </label>
            <label className="block">
              <span className={labelCls}>Chat app</span>
              <select aria-label="Chat app" className={inputCls} value={world.settings.chatApp}
                onChange={(e) => setSettings({ chatApp: e.target.value as ChatApp })}>
                <option value="Teams">Teams</option>
                <option value="Slack">Slack</option>
                <option value="Google Chat">Google Chat</option>
              </select>
            </label>
          </div>
        </div>
      </GlassCard>

      <GlassCard>
        <h2 className="font-display text-base text-text-primary mb-1">Key people</h2>
        <p className="text-text-muted text-sm mb-4">Desk lines are in-game numbers only (555-0100 to 555-0149).</p>
        <div className="space-y-3">
          {KEY_SLOTS.map(({ slot, label }) => {
            const p = world.people.find((x) => x.slot === slot)!;
            return (
              <div key={slot} className="grid grid-cols-[1fr_1fr_130px] lg:grid-cols-[140px_1fr_1fr_130px] gap-x-3 gap-y-1.5 items-start">
                <span className="col-span-3 lg:col-span-1 text-sm text-text-secondary lg:pt-2.5">{label}</span>
                <div>
                  <input aria-label={`${label} name`} className={inputCls} placeholder="Full name" value={p.displayName}
                    onChange={(e) => setPerson(slot, { displayName: e.target.value })} />
                  <FieldError message={errors[`people.${slot}.displayName`]} />
                </div>
                <div>
                  <input aria-label={`${label} job title`} className={inputCls} placeholder="Job title" value={p.jobTitle}
                    onChange={(e) => setPerson(slot, { jobTitle: e.target.value })} />
                  <FieldError message={errors[`people.${slot}.jobTitle`]} />
                </div>
                <div>
                  <input aria-label={`${label} desk line`} className={inputCls} placeholder="555-01xx" value={p.phone}
                    onChange={(e) => setPerson(slot, { phone: e.target.value })} />
                  <FieldError message={errors[`people.${slot}.phone`]} />
                </div>
              </div>
            );
          })}
        </div>
      </GlassCard>

      <GlassCard>
        <h2 className="font-display text-base text-text-primary mb-1">Reporting lines</h2>
        <p className="text-text-muted text-sm mb-4">Each person&apos;s manager is the one who messages them in the game.</p>
        {world.staff.length === 0 ? (
          <p className="text-text-secondary text-sm">No employees yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-text-muted">
                  <th className="font-normal pb-2 pr-3">Name</th>
                  <th className="font-normal pb-2 pr-3">Job title</th>
                  <th className="font-normal pb-2 pr-3">Department</th>
                  <th className="font-normal pb-2">Manager</th>
                </tr>
              </thead>
              <tbody>
                {world.staff.map((s) => (
                  <tr key={s.id} className="border-t border-border/50 align-top">
                    <td className="py-2 pr-3 pt-4 text-text-primary">{s.name || 'Unnamed'}</td>
                    <td className="py-2 pr-3">
                      <input aria-label={`Job title of ${s.name}`} className={inputCls} value={s.jobTitle}
                        onChange={(e) => setStaff(s.id, { jobTitle: e.target.value })} />
                      <FieldError message={errors[`staff.${s.id}.jobTitle`]} />
                    </td>
                    <td className="py-2 pr-3">
                      <input aria-label={`Department of ${s.name}`} className={inputCls} value={s.department}
                        onChange={(e) => setStaff(s.id, { department: e.target.value })} />
                      <FieldError message={errors[`staff.${s.id}.department`]} />
                    </td>
                    <td className="py-2">
                      <select aria-label={`Manager of ${s.name}`} className={inputCls} value={s.managerId ?? ''}
                        onChange={(e) => setStaff(s.id, { managerId: e.target.value || null })}>
                        <option value="">No manager</option>
                        {world.staff.filter((m) => m.id !== s.id).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                      </select>
                      <FieldError message={errors[`staff.${s.id}.managerId`]} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>

      <div className="flex justify-end">
        <NeonButton type="submit" disabled={saving} aria-label="Save world settings" className="text-sm">
          {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2 inline" /> : <Save className="w-4 h-4 mr-2 inline" />}
          Save world settings
        </NeonButton>
      </div>
    </form>
  );
}
