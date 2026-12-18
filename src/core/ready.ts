export type ResourceKind = 'port' | 'database' | 'critical-section';
export type Resource = { kind: ResourceKind; label: string };
export type Observation = { observedAt: string | null; basis: string };
export type ReadyTask = {
  id: string;
  candidate: string | null;
  dependencies: string[];
  resources: Resource[] | null;
};
export type Decision = Observation & {
  task: string;
  candidate: string;
  status: 'accepted' | 'pending-review' | 'changes-requested';
};
export type Claim = Observation & { resource: Resource; owner: string };
export type ReadySnapshot = { tasks: ReadyTask[]; decisions: Decision[]; activeClaims: Claim[] | null };
type ReasonCode = 'cycle' | 'missing-dependency' | 'dependency-candidate-unknown'
  | 'decision-missing' | 'stale-decision' | 'conflicting-decisions' | 'pending-review'
  | 'changes-requested' | 'resource-requirements-unknown' | 'active-claims-unknown' | 'resource-conflict';
export type ReadyReason = Observation & {
  code: ReasonCode;
  subject: string;
  candidate?: string;
  resource?: Resource;
};
export type ReadyRow = {
  task: string;
  candidate: string | null;
  status: 'ready' | 'waiting' | 'already-accepted';
  waitSince: string | null;
  reasons: ReadyReason[];
};

const key = (r: Resource) => JSON.stringify([r.kind, r.label]);

function decisionFor(rows: readonly Decision[], task: ReadyTask): ReadyReason | 'accepted' {
  const exact = rows.filter(row => row.candidate === task.candidate);
  if (exact.length === 0) return {
    code: rows.length ? 'stale-decision' : 'decision-missing', subject: task.id,
    ...(task.candidate ? { candidate: task.candidate } : {}), observedAt: null,
    basis: rows.length ? 'Only another candidate has a decision.' : 'No decision for this candidate was supplied.',
  };
  // No ordering of competing statuses is presumed. The caller supplies a current snapshot, not history.
  if (new Set(exact.map(row => row.status)).size !== 1) return {
    code: 'conflicting-decisions', subject: task.id, candidate: exact[0]!.candidate, observedAt: null,
    basis: 'The supplied current decisions disagree for this exact candidate.',
  };
  const record = exact[0]!;
  if (record.status === 'accepted') return 'accepted';
  // Identical duplicate rows are harmless. Competing wait observations cannot establish one specific start.
  const sameEvidence = exact.every(row => row.observedAt === record.observedAt && row.basis === record.basis);
  return {
    code: record.status, subject: task.id, candidate: record.candidate,
    observedAt: sameEvidence ? record.observedAt : null,
    basis: sameEvidence ? record.basis : 'This decision status is agreed, but its observations differ.',
  };
}

function cycleMembers(byId: ReadonlyMap<string, ReadyTask>): Set<string> {
  const cycles = new Set<string>();
  for (const task of byId.values()) {
    const pending = [...task.dependencies];
    const seen = new Set<string>();
    while (pending.length) {
      const id = pending.pop()!;
      if (id === task.id) { cycles.add(id); break; }
      if (seen.has(id)) continue;
      seen.add(id);
      for (const dep of byId.get(id)?.dependencies ?? []) pending.push(dep);
    }
  }
  return cycles;
}

/** Pure advice on supplied facts only. It does not discover facts, authorize or reserve anything. */
export function projectReadiness(snapshot: ReadySnapshot): {
  authority: 'advisory-only'; rows: ReadyRow[];
} {
  const byId = new Map(snapshot.tasks.map(task => [task.id, task]));
  if (byId.size !== snapshot.tasks.length) throw new TypeError('Duplicate task IDs.');
  const decisions = new Map<string, Decision[]>();
  for (const row of snapshot.decisions) {
    const list = decisions.get(row.task) ?? [];
    list.push(row);
    decisions.set(row.task, list);
  }
  const claims = new Map<string, Claim[]>();
  for (const row of snapshot.activeClaims ?? []) {
    const list = claims.get(key(row.resource)) ?? [];
    list.push(row);
    claims.set(key(row.resource), list);
  }
  const cycles = cycleMembers(byId);
  const reason = (code: ReasonCode, subject: string, basis: string): ReadyReason =>
    ({ code, subject, basis, observedAt: null });

  const assess = (task: ReadyTask): ReadyRow => {
    const reasons: ReadyReason[] = [];
    // A structurally invalid ancestor cannot be hidden by an accepted intermediate node.
    const reachable = new Set<string>([task.id]);
    for (const id of reachable) {
      const node = byId.get(id);
      if (!node) reasons.push(reason('missing-dependency', id, 'Dependency is absent from the supplied task snapshot.'));
      else {
        if (cycles.has(id)) reasons.push(reason('cycle', id, 'Task or dependency belongs to a dependency cycle.'));
        for (const dep of node.dependencies) reachable.add(dep);
      }
    }
    for (const id of new Set(task.dependencies)) {
      const dep = byId.get(id);
      if (!dep) continue;
      if (!dep.candidate) {
        reasons.push(reason('dependency-candidate-unknown', id, 'No exact current dependency candidate was supplied.'));
        continue;
      }
      const decision = decisionFor(decisions.get(id) ?? [], dep);
      if (decision !== 'accepted') reasons.push(decision);
    }
    const ownDecision = task.candidate ? decisionFor(decisions.get(task.id) ?? [], task) : null;
    if (ownDecision && ownDecision !== 'accepted') reasons.push(ownDecision);
    // A genuinely accepted task is not a new dispatch suggestion. Still expose graph inconsistencies above.
    if (ownDecision !== 'accepted') {
      if (task.resources === null) {
        reasons.push(reason('resource-requirements-unknown', task.id, 'No declared resource requirements were supplied.'));
      } else if (task.resources.length && snapshot.activeClaims === null) {
        reasons.push(reason('active-claims-unknown', task.id, 'The declared requirements cannot be compared: occupancy was not supplied.'));
      } else {
        for (const resource of new Map(task.resources.map(row => [key(row), row])).values()) {
          for (const claim of claims.get(key(resource)) ?? []) {
            // No execution lease is issued. Even a same-task claim may belong to another attempt.
            reasons.push({ code: 'resource-conflict', subject: claim.owner, resource,
              observedAt: claim.observedAt, basis: claim.basis });
          }
        }
      }
    }
    // A known oldest observation is not the overall wait origin if any active reason has no timestamp.
    const waitSince = reasons.length && reasons.every(row => row.observedAt !== null)
      ? reasons.map(row => row.observedAt!).sort((a, b) => Date.parse(a) - Date.parse(b))[0]! : null;
    return { task: task.id, candidate: task.candidate,
      status: reasons.length ? 'waiting' : ownDecision === 'accepted' ? 'already-accepted' : 'ready',
      waitSince, reasons };
  };
  return { authority: 'advisory-only', rows: snapshot.tasks.map(assess) };
}
