import {
  PACK_ACK_TIMEOUT_MS,
  buildSessionPack,
  evaluatePackAck,
  resultBelongsTo,
  sessionEndBelongsTo,
  validateRoleTemplate,
  type PackAck,
  type PackContext,
  type ScenarioResultPayload,
  type SessionEndPayload,
  type SessionPackLike,
  type TrainingRole,
} from './level2Contract';

export type Level2Phase = 'loading' | 'handshake' | 'playing' | 'error';

export interface Level2HostDeps {
  /** The iframe's contentWindow; read lazily because it only exists after mount. */
  frameWindow: () => Window | null;
  /** Origin of the page that hosts the iframe (Level 2 is served from the same origin). */
  origin: string;
  context: Omit<PackContext, 'sessionId'>;
  /** Static role pack (rollback mode, VITE_LEVEL2_SERVER_SHIFTS=false); filled in the browser. */
  loadTemplate?: (role: TrainingRole) => Promise<SessionPackLike>;
  /** Today's server-composed shift (Task D3), posted as the server built it. Wins over loadTemplate. */
  loadPack?: () => Promise<SessionPackLike>;
  /** Must resolve only after the row is durable (insert or already stored). Rejection means "do not acknowledge". */
  persistResult: (payload: ScenarioResultPayload, pack: SessionPackLike) => Promise<void>;
  persistSessionEnd: (payload: SessionEndPayload, pack: SessionPackLike) => Promise<void>;
  onPhase: (phase: Level2Phase, message?: string) => void;
  newSessionId?: () => string;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
}

/**
 * Owns the whole host conversation with the Level 2 iframe. Create it BEFORE the iframe is
 * mounted so the first cybersim:ready cannot be missed, and call dispose() on unmount.
 */
export class Level2Host {
  private pack: SessionPackLike | null = null;
  private sessionId: string;
  private timer: unknown = null;
  private disposed = false;
  private handshakeOk = false;
  /** Packs being fetched (a Retry inside Unity can start a second one). */
  private loading = 0;
  private readonly listener = (e: MessageEvent) => void this.onMessage(e);

  constructor(private readonly deps: Level2HostDeps, private readonly target: Window = window) {
    this.sessionId = (deps.newSessionId ?? defaultSessionId)();
    this.target.addEventListener('message', this.listener);
  }

  dispose(): void {
    this.disposed = true;
    this.target.removeEventListener('message', this.listener);
    this.clearAckTimer();
  }

  private post(type: string, payload: unknown): void {
    const win = this.deps.frameWindow();
    if (!win) return;
    win.postMessage({ type, payload }, this.deps.origin);
  }

  private clearAckTimer(): void {
    if (this.timer !== null) (this.deps.clearTimer ?? ((id) => clearTimeout(id as number)))(this.timer);
    this.timer = null;
  }

  private fail(message: string): void {
    this.clearAckTimer();
    this.pack = null;
    this.deps.onPhase('error', message);
  }

  async onMessage(e: MessageEvent): Promise<void> {
    if (this.disposed) return;
    // Only the Level 2 frame on our own origin may talk to us.
    if (e.origin !== this.deps.origin || e.source !== this.deps.frameWindow()) return;
    const data = e.data as { type?: unknown; payload?: unknown } | null;
    if (!data || typeof data.type !== 'string' || !data.type.startsWith('cybersim:')) return;
    switch (data.type) {
      case 'cybersim:ready': return this.onReady();
      case 'cybersim:pack-ack': return this.onPackAck(data.payload as PackAck);
      case 'cybersim:result': return this.onResult(data.payload as ScenarioResultPayload);
      case 'cybersim:session-end': return this.onSessionEnd(data.payload as SessionEndPayload);
      case 'cybersim:error': {
        const p = data.payload as { code?: string; detail?: string } | null;
        // Unity stops waiting after 8 s but still takes a late pack: no error while the shift is being fetched.
        if (this.loading > 0 && p?.code === 'no-pack-timeout') return;
        // Unity reports its own pack wait timeout here and shows its own Retry; surface it too.
        if (!this.handshakeOk) this.fail(p?.detail || p?.code || 'Level 2 reported an error.');
        return;
      }
      default: return; // unknown or reserved (pause/resume): ignored on purpose
    }
  }

  private async onReady(): Promise<void> {
    this.handshakeOk = false;
    this.clearAckTimer();
    this.deps.onPhase('handshake');
    try {
      this.loading++;
      const pack = await this.preparePack().finally(() => { this.loading--; });
      if (this.disposed) return;
      this.pack = pack;
      this.post('cybersim:pack', pack);
      this.timer = (this.deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms)))(
        () => this.fail('Level 2 did not confirm the training pack in time.'),
        PACK_ACK_TIMEOUT_MS,
      );
    } catch (err) {
      this.fail(err instanceof Error ? err.message : 'The training pack could not be prepared.');
    }
  }

  private async preparePack(): Promise<SessionPackLike> {
    if (this.deps.loadPack) {
      // The server's shift id is the session id: a Retry inside Unity gets the same shift again.
      const pack = await this.deps.loadPack();
      const problem = validateRoleTemplate(pack, this.deps.context.role);
      if (problem) throw new Error(problem);
      if (JSON.stringify(pack).includes('{{')) throw new Error('The shift pack has unfilled placeholders.');
      this.sessionId = String(pack.sessionId);
      return pack;
    }
    if (!this.deps.loadTemplate) throw new Error('No training pack source is configured.');
    const template = await this.deps.loadTemplate(this.deps.context.role);
    // A Retry inside Unity makes it send ready again; every attempt gets a fresh session id.
    this.sessionId = (this.deps.newSessionId ?? defaultSessionId)();
    return buildSessionPack(template, { ...this.deps.context, sessionId: this.sessionId });
  }

  private onPackAck(ack: PackAck): void {
    if (!this.pack) return;
    if (ack?.sessionId !== this.pack.sessionId) return; // stale ack from an older attempt
    this.clearAckTimer();
    const verdict = evaluatePackAck(ack, this.pack);
    if (!verdict.ok) return this.fail(verdict.message ?? 'Level 2 rejected the training pack.');
    this.handshakeOk = true;
    this.deps.onPhase('playing');
  }

  private async onResult(payload: ScenarioResultPayload): Promise<void> {
    if (!this.pack || !resultBelongsTo(payload, this.pack, this.deps.context.role)) return;
    try {
      await this.deps.persistResult(payload, this.pack);
    } catch {
      return; // never acknowledge a failed write; Unity keeps it in its outbox and retries
    }
    this.post('cybersim:result-ack', { clientAttemptId: payload.clientAttemptId, saveKey: this.pack.saveKey });
  }

  private async onSessionEnd(payload: SessionEndPayload): Promise<void> {
    if (!this.pack || !sessionEndBelongsTo(payload, this.pack)) return;
    try {
      await this.deps.persistSessionEnd(payload, this.pack);
    } catch {
      return;
    }
    this.post('cybersim:session-end-ack', { sessionEndId: payload.sessionEndId, saveKey: this.pack.saveKey });
  }
}

function defaultSessionId(): string {
  const c = globalThis.crypto;
  const id = c && 'randomUUID' in c ? c.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `l2-${id}`;
}
