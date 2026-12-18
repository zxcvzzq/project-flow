import { createExactResumeProjection, type ExactResumeEvidence, type ExactResumeRecord } from './role-session.ts';
import { inspectLocalRoleSessionLedger, matchesLocalRoleSessionOwner, openLocalRoleSessionLedger } from './role-session-ledger.ts';

type Request = Extract<ExactResumeEvidence, { kind: 'request-resume' }>;
type Attach = Extract<ExactResumeEvidence, { kind: 'confirm-attach' }>;
type Delivery = Extract<ExactResumeEvidence, { kind: 'verify-delivery' }>;
type Binding = ExactResumeRecord['binding'];
type Route = ExactResumeRecord['route'];
type Task = Pick<Binding, 'taskId' | 'role'>;
type Session = Task & Pick<Binding, 'sessionRef'>;
type First = { sessionRef: string; eventSha256: string };
type Output = { attachEventSha256: string; oid: string; receiptBlob: string; successfulExit: boolean };
type Awaitable<T> = T | Promise<T>;

export interface OfflineSyntheticExecutor {
  startFixture(task: Readonly<Task>): Awaitable<First>;
  resumeFixture(session: Readonly<Session>): Awaitable<Output>;
}
export interface OfflineSyntheticEvidence {
  readStart(first: Readonly<First>): Awaitable<{
    eventSha256: string; binding: Binding; route: Route; checkpointSha256: string; noSideEffects: boolean;
  } | undefined>;
  readResume(session: Readonly<Session>, key: string): Awaitable<Request | undefined>;
  readAttach(output: Readonly<Output>): Awaitable<{ eventSha256: string; attach: Attach } | undefined>;
  readDelivery(output: Readonly<Output>): Awaitable<{
    receiptPath: string; descendantOfFrozenBase: boolean; exactApprovedWrites: boolean; delivery: Delivery;
  } | undefined>;
}
export interface OfflineSyntheticToken { key: string; owner: string }
type Result =
  | { disposition: 'disabled' | 'refused' | 'duplicate' }
  | { disposition: 'manual-review'; key: string }
  | { disposition: 'checkpoint'; token: OfflineSyntheticToken }
  | { disposition: 'fixture-delivery'; key: string; oid: string; receiptBlob: string; resumeCount: 1 };

const MODE = 'synthetic-fixture-only';
const FIXTURE_ID = 'PF-C2-OFFLINE-PORT-01';
const FIXTURE_MODEL = 'pf-only-synthetic-01';
const FIXTURE_RECEIPT = 'fixtures/c2-demo-receipt.md';
const hash = /^[a-f0-9]{64}$/;
const oid = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const bindingFields = ['taskId', 'role', 'executor', 'model', 'cwd', 'sessionRef', 'packageBlob', 'inputSha256'] as const;

function matches(a: Binding, b: Binding): boolean {
  return bindingFields.every(field => a[field] === b[field]);
}
function initialRoute(a: Route, b: Route): boolean {
  return a.provider === b.provider && a.requestedModel === b.requestedModel &&
    a.selectedModel === b.selectedModel && a.profileSha256 === b.profileSha256 &&
    hash.test(b.observationSha256);
}
function onlyFixture(r: ExactResumeRecord): boolean {
  return r.binding.taskId === FIXTURE_ID && r.binding.role === 'builder' &&
    r.binding.executor === 'pf-test-double' && r.binding.model === FIXTURE_MODEL &&
    /^session-fixture-[a-z0-9]+$/.test(r.binding.sessionRef) &&
    r.route.provider === 'pf-test-double' && r.route.requestedModel === FIXTURE_MODEL &&
    r.route.selectedModel === FIXTURE_MODEL && !!createExactResumeProjection(r);
}
function cloned<T>(value: T): T {
  return structuredClone(value);
}

// Deliberately does not accept command/argv, executable paths, model profiles
// or a switch to real mode. Callers can inject only a fixture contract; this
// module never provisions a ledger or mounts an executor into any CLI.
export function createOfflineResumeFixture(options: {
  mode?: 'synthetic-fixture-only';
  directory: string;
  executor: OfflineSyntheticExecutor;
  evidence: OfflineSyntheticEvidence;
}) {
  const { mode, directory, executor, evidence } = options;
  return {
    async startFixture(input: ExactResumeRecord): Promise<Result> {
      if (mode !== MODE) return { disposition: 'disabled' };
      const record = cloned(input);
      if (!onlyFixture(record)) return { disposition: 'refused' };
      const store = openLocalRoleSessionLedger(directory);
      try {
        const claim = store.claim(record);
        if (!claim.claimed) return { disposition: 'duplicate' };
        const { key } = claim.state;
        const refuseStarted = (): Result => {
          store.append(key, claim.owner, { kind: 'mark-uncertain' });
          return { disposition: 'manual-review', key };
        };
        try {
          const { taskId, role, sessionRef } = record.binding;
          const first = cloned(await executor.startFixture(Object.freeze({ taskId, role })));
          if (first.sessionRef !== sessionRef || !hash.test(first.eventSha256)) return refuseStarted();
          const read = cloned(await evidence.readStart(Object.freeze(first)));
          if (!read || read.eventSha256 !== first.eventSha256 || !matches(record.binding, read.binding) ||
              !initialRoute(record.route, read.route) || read.noSideEffects !== true) return refuseStarted();
          const saved = store.append(key, claim.owner, {
            kind: 'safe-stop', noSideEffects: true, evidenceSha256: read.checkpointSha256,
          });
          if (!saved.accepted || !saved.changed) return refuseStarted();
          return { disposition: 'checkpoint', token: { key, owner: claim.owner } };
        } catch {
          // A fixture callback/storage may have acted before its error. Never
          // return a second start token, even when persisting "uncertain" fails.
          try { return refuseStarted(); } catch { return { disposition: 'manual-review', key }; }
        }
      } finally { store.close(); }
    },

    async resumeFixture(tokenInput: OfflineSyntheticToken): Promise<Result> {
      if (mode !== MODE) return { disposition: 'disabled' };
      const token = cloned(tokenInput);
      if (!hash.test(token.key) || !hash.test(token.owner) ||
          !matchesLocalRoleSessionOwner(directory, token.key, token.owner)) return { disposition: 'refused' };
      const source = inspectLocalRoleSessionLedger(directory, token.key)?.state;
      if (!source || !onlyFixture(source.record)) return { disposition: 'refused' };
      if (source.phase.phase === 'delivered') return { disposition: 'duplicate' };
      if (source.phase.phase !== 'safe-interruption') return { disposition: 'manual-review', key: token.key };
      const { taskId, role, sessionRef } = source.record.binding;
      const session = Object.freeze({ taskId, role, sessionRef });
      let pre: Request | undefined;
      try { pre = cloned(await evidence.readResume(session, token.key)); }
      catch { return { disposition: 'refused' }; }
      if (!pre || pre.kind !== 'request-resume' || !matches(source.record.binding, pre.request) ||
          !initialRoute(source.record.route, pre.route) ||
          pre.route.observationSha256 === source.record.route.observationSha256) return { disposition: 'refused' };
      const store = openLocalRoleSessionLedger(directory);
      try {
        // Native "lease" is synthetic evidence, separate from the durable
        // owner. Reserve once before invoking the callback; the ledger
        // serializes races and denies unrelated tokens or already moved phases.
        const requested = store.append(token.key, token.owner, pre);
        if (!requested.accepted || !requested.changed) return { disposition: 'refused' };
        const mark = (): Result => {
          try { store.append(token.key, token.owner, { kind: 'mark-uncertain' }); } catch { /* freeze existing journal */ }
          return { disposition: 'manual-review', key: token.key };
        };
        try {
          const out = cloned(await executor.resumeFixture(session));
          if (!hash.test(out.attachEventSha256)) return mark();
          const read = cloned(await evidence.readAttach(Object.freeze(out)));
          if (!read || read.eventSha256 !== out.attachEventSha256 ||
              read.attach.kind !== 'confirm-attach' || read.attach.evidenceSha256 !== out.attachEventSha256 ||
              read.attach.route.observationSha256 === pre.route.observationSha256 ||
              read.attach.route.observationSha256 === source.record.route.observationSha256) return mark();
          const attached = store.append(token.key, token.owner, read.attach);
          if (!attached.accepted || !attached.changed) return mark();
          if (out.successfulExit !== true || !oid.test(out.oid) || !oid.test(out.receiptBlob)) return mark();
          const checked = cloned(await evidence.readDelivery(Object.freeze(out)));
          if (!checked || checked.receiptPath !== FIXTURE_RECEIPT || checked.descendantOfFrozenBase !== true ||
              checked.exactApprovedWrites !== true || checked.delivery.kind !== 'verify-delivery' ||
              checked.delivery.proof.oid !== out.oid || checked.delivery.proof.receiptBlob !== out.receiptBlob) return mark();
          const saved = store.append(token.key, token.owner, checked.delivery);
          if (!saved.accepted || !saved.changed || saved.state.phase.phase !== 'delivered' ||
              saved.state.resumeCount !== 1) return mark();
          return { disposition: 'fixture-delivery', key: token.key, oid: saved.state.phase.oid,
            receiptBlob: saved.state.phase.receiptBlob, resumeCount: 1 };
        } catch { return mark(); }
      } finally { store.close(); }
    },
  };
}
