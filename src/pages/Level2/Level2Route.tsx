import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, RefreshCw, ShieldAlert } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useEmployee } from '@/hooks/useOrgData';
import { supabase } from '@/lib/supabase';
import { Level2Host, type Level2Phase } from './level2Host';
import { hasLevel2Access } from './level2Access';
import { persistLevel2Result, persistLevel2SessionEnd } from './level2Storage';
import { LEVEL2_BASE_PATH, LEVEL2_FRAME_URL, loadOrgRoster, resolveTrainingRole, type Level2Person, type SessionPackLike, type TrainingRole } from './level2Contract';

export async function loadRoleTemplate(role: TrainingRole): Promise<SessionPackLike> {
  const res = await fetch(`${LEVEL2_BASE_PATH}StreamingAssets/Packs/${role}.json`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`The ${role} training pack could not be loaded (HTTP ${res.status}).`);
  const contentType = res.headers.get('content-type') ?? '';
  if (contentType.includes('text/html')) {
    throw new Error(`The ${role} training pack could not be loaded (HTTP 404).`);
  }
  try {
    return (await res.json()) as SessionPackLike;
  } catch {
    throw new Error(`The ${role} training pack is malformed JSON.`);
  }
}

export default function Level2Route() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const userId = useAuthStore((s) => s.userId);
  const userName = useAuthStore((s) => s.userName);
  const { employee, isError } = useEmployee(userId || '');
  const [orgName, setOrgName] = useState<string | null>(null);
  // undefined = still loading; null = unavailable (Unity then uses its fallbacks).
  const [orgPeople, setOrgPeople] = useState<Level2Person[] | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<Level2Phase>('loading');
  const [message, setMessage] = useState<string>('');
  const frameRef = useRef<HTMLIFrameElement>(null);

  const role = useMemo(() => resolveTrainingRole(employee?.jobRole), [employee?.jobRole]);
  // Primitives only: a background refresh of the employee record must never rebuild the host mid-shift.
  const empName = employee?.name ?? '';
  const empEmail = employee?.email ?? '';

  useEffect(() => {
    if (!employee?.orgId) return;
    let cancelled = false;
    void supabase
      .from('organizations')
      .select('name')
      .eq('id', employee.orgId)
      .maybeSingle()
      .then(({ data }) => { if (!cancelled) setOrgName(data?.name ?? 'Your company'); });
    return () => { cancelled = true; };
  }, [employee?.orgId]);

  useEffect(() => {
    if (!employee?.orgId) return;
    let cancelled = false;
    void loadOrgRoster((name, options) => supabase.functions.invoke(name, options))
      .then((people) => { if (!cancelled) setOrgPeople(people ?? null); });
    return () => { cancelled = true; };
  }, [employee?.orgId]);

  const ready = Boolean(userId && employee && orgName && orgPeople !== undefined);
  const unlocked = hasLevel2Access(employee);

  // The host listener is registered in this effect, which runs before the iframe below is rendered.
  const [hostReady, setHostReady] = useState(false);
  useEffect(() => {
    if (!ready || !unlocked || !userId) return;
    setPhase('loading');
    setMessage('');
    const host = new Level2Host({
      frameWindow: () => frameRef.current?.contentWindow ?? null,
      origin: window.location.origin,
      context: {
        userId,
        displayName: userName || empName || 'Employee',
        email: empEmail,
        orgName: orgName as string,
        role,
        ...(orgPeople ? { orgPeople } : {}),
      },
      loadTemplate: loadRoleTemplate,
      persistResult: (payload, pack) => persistLevel2Result(userId, payload, pack),
      persistSessionEnd: async (payload, pack) => {
        await persistLevel2SessionEnd(userId, payload, pack);
        void queryClient.invalidateQueries({ queryKey: ['level2-completed', userId] });
        void queryClient.invalidateQueries({ queryKey: ['employee', userId] });
      },
      onPhase: (p, m) => {
        setPhase(p);
        setMessage(m ?? '');
        if (p === 'playing') frameRef.current?.focus();
      },
    });
    setHostReady(true);
    if (attempt > 0 && frameRef.current?.contentWindow) {
      frameRef.current.contentWindow.postMessage({ type: 'cybersim:retry', payload: null }, window.location.origin);
    }
    return () => { host.dispose(); };
  }, [ready, unlocked, userId, empName, empEmail, orgName, orgPeople, role, userName, attempt, queryClient]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const focusFrame = useCallback(() => frameRef.current?.focus(), []);

  if (isError) return <Navigate to="/dashboard" replace />;
  if (employee && !unlocked) return <Navigate to="/dashboard" replace />;

  return (
    <div className="fixed inset-0 bg-[#050810]" onMouseDown={focusFrame}>
      {hostReady && (
        <iframe
          ref={frameRef}
          src={LEVEL2_FRAME_URL}
          title="CyberSim Level 2"
          className="absolute inset-0 w-full h-full border-0"
          allow="autoplay; fullscreen; clipboard-write"
          onLoad={focusFrame}
        />
      )}

      <button
        type="button"
        onClick={() => navigate('/dashboard')}
        className="absolute top-3 left-3 z-20 flex items-center gap-1.5 rounded border border-border/60 bg-surface/80 px-2.5 py-1 font-display text-[10px] tracking-[0.2em] text-text-secondary hover:text-cyan hover:border-cyan/40 transition-colors"
      >
        <ArrowLeft className="w-3 h-3" /> DASHBOARD
      </button>

      {(phase === 'loading' || phase === 'handshake') && (
        <div className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 z-10 font-mono text-[10px] text-text-muted" role="status">
          {phase === 'loading' ? 'Starting Level 2…' : 'Preparing your workplace…'}
        </div>
      )}

      {phase === 'error' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#050810]/95" role="alert">
          <div className="glass-card w-[420px] max-w-[90vw] p-6 border-red/30 text-center">
            <ShieldAlert className="w-8 h-8 text-red mx-auto mb-3" />
            <div className="font-display text-sm tracking-[0.2em] text-text-primary mb-2">LEVEL 2 COULD NOT START</div>
            <p className="text-sm text-text-secondary mb-5">{message || 'Something went wrong while preparing your shift.'}</p>
            <div className="flex gap-3 justify-center">
              <button type="button" onClick={retry}
                className="flex items-center gap-1.5 rounded border border-cyan/40 bg-cyan/10 px-4 py-2 font-display text-[11px] tracking-[0.2em] text-cyan hover:bg-cyan/20">
                <RefreshCw className="w-3 h-3" /> RETRY
              </button>
              <button type="button" onClick={() => navigate('/dashboard')}
                className="rounded border border-border/60 px-4 py-2 font-display text-[11px] tracking-[0.2em] text-text-secondary hover:text-text-primary">
                DASHBOARD
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
