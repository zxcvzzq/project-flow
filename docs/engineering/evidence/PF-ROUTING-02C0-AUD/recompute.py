#!/usr/bin/env python3
"""Independent recomputation of PF-ROUTING-02C0/v1 fixture from cases.json ONLY.
Written by auditor before reading expected.json. Stdlib only; deterministic output.
Usage: python3 -I recompute.py <cases.json> <out.json>
"""
import json, sys
from datetime import datetime, timedelta

EPOCH = datetime(1970, 1, 1)
def ms(iso):
    dt = datetime.fromisoformat(iso.replace("Z", "+00:00")).replace(tzinfo=None)
    return (dt - EPOCH) // timedelta(milliseconds=1)

def clamp(x, lo, hi): return max(lo, min(hi, x))

NEUTRAL = {"quota", "auth", "platformFailure", "requirementChange", "externalBlock"}

def attempt_value(evs):
    """Final D contribution of one attempt; terminal state replaces interim."""
    outs = {e["outcome"] for e in evs}
    ext_cause = any(e.get("extensionCause") == "external" for e in evs)
    if "onTimeOk" in outs: return 1
    if "extendedOk" in outs: return 0 if ext_cause else -2
    if "missingReceipt" in outs or "missingCommit" in outs: return -5
    if "legacyExitOnly" in outs: return 0
    fails = []
    if "timeoutReplaced" in outs: fails.append(-6)
    if "executionFailed" in outs or "verificationFailed" in outs: fails.append(-1)
    if fails:
        v = min(fails)
        if "extensionApproved" in outs: v = min(v, -2)  # lower of extension vs failure
        return v
    if "extensionApproved" in outs: return -2
    if outs & NEUTRAL: return 0
    raise ValueError("unknown attempt outcomes: %s" % outs)

def score_task(task, evs, known_ms):
    """evs: visible, deduped, correction-resolved events of one sample."""
    notes = []
    attempts = {}
    for e in evs:
        if e["kind"] == "attempt":
            attempts.setdefault(e["attempt"], []).append(e)
    d_parts = []          # (value, rootCauseId or None)
    has_run_fact = bool(attempts)
    for a in sorted(attempts):
        v = attempt_value(attempts[a])
        roots = {e.get("rootCauseId") for e in attempts[a] if e.get("rootCauseId")}
        d_parts.append((v, roots))
    # feedback facts (lead-confirmed only; pending/subject produce no score)
    def valid(e): return e.get("by") == "lead" and e.get("state") == "confirmed"
    verdicts = [e for e in evs if e["kind"] == "verdict" and valid(e)]
    defects  = [e for e in evs if e["kind"] == "defect" and valid(e) and e["outcome"] == "substantive"]
    bonuses  = [e for e in evs if e["kind"] == "bonus" and valid(e) and e["outcome"] == "aboveExpectation"]
    findings = [e for e in evs if e["kind"] == "finding" and valid(e)]
    # Q: latest effective verdict (supersedes already applied upstream)
    verdict = verdicts[-1] if verdicts else None
    q_verdict = 0
    if verdict:
        o = verdict["outcome"]
        if o == "accepted": q_verdict = 4
        elif o == "changesRequested": q_verdict = -4
        elif o == "blocked": q_verdict = -6 if verdict.get("attributable") else 0
    defect_roots = {}
    for e in defects: defect_roots.setdefault(e["rootCauseId"], e)
    q_defects = -6 * len(defect_roots)
    # same-root fold: changesRequested verdict vs defect of same root -> keep heavier (-6)
    if verdict is not None and verdict["outcome"] == "changesRequested" \
       and verdict.get("rootCauseId") in defect_roots:
        notes.append("Q verdict folded into same-root defect (heavier kept)")
        q_verdict = 0
    # same-root fold across D/Q: verification failure vs quality return -> drop lighter D part
    if verdict is not None and verdict["outcome"] == "changesRequested" and verdict.get("rootCauseId"):
        vr = verdict["rootCauseId"]
        kept = []
        for v, roots in d_parts:
            if vr in roots and v == -1:
                notes.append("D verificationFailed(-1) dropped: same root as Q return(-4)")
                continue
            kept.append((v, roots))
        d_parts = kept
    # bonus: requires effective ACCEPTED, delivered attempt, full pre-registration + measurement
    q_bonus = 0
    for e in bonuses:
        ok = (verdict is not None and verdict["outcome"] == "accepted"
              and e.get("preRegistered") is True and e.get("comparableScope") is True
              and isinstance(e.get("baseline"), (int, float)) and isinstance(e.get("measured"), (int, float))
              and e.get("allCriteriaMet") is True and e.get("allCoverageMet") is True
              and e.get("openKnownDefects") == 0)
        if ok:
            thr = e.get("threshold", 0.2)
            saving = (e["baseline"] - e["measured"]) / e["baseline"]
            ok = saving >= thr
            if ok:
                delivered = any(x.get("delivered") is True for evs2 in attempts.values() for x in evs2)
                ok = delivered
        if ok:
            q_bonus = 2
        else:
            notes.append("bonus rejected: %s" % e["eventId"])
    D = clamp(sum(v for v, _ in d_parts), -6, 1)
    Q = q_verdict + q_defects + q_bonus
    # R: dedup by rootCause (scope = sample key), positives capped +4 then negatives
    fmap = {}
    for e in findings: fmap.setdefault(e["rootCauseId"], e)
    pos = neg = 0
    for r, e in fmap.items():
        o = e["outcome"]
        if o == "blocking": pos += 2
        elif o == "nonBlocking": pos += 1
        elif o == "falsePositive": neg -= 1
        elif o == "miss":
            if e.get("fixedVersionHadIssue") and e.get("inPreRegisteredCriteria") and e.get("discoverable"):
                neg -= 6
            else:
                notes.append("miss not attributable: %s" % e["eventId"])
        elif o == "laterRequirement": pass
        else: raise ValueError("unknown finding outcome " + o)
    R = min(pos, 4) + neg
    raw = D + Q + R
    T = clamp(raw, -8, 8)
    return {"D": D, "Q": Q, "R": R, "raw": raw, "T": T, "hasRunFact": has_run_fact, "notes": notes}

def resolve_events(rows, known_ms, current_task):
    """Merge rows of one sample; visibility, eventId dedup, supersedes resolution."""
    seen = {}
    conflicts = []
    for row in rows:
        default_at = ms(row["originalTaskAt"])
        for e in row["events"]:
            at = ms(e["recordedAt"]) if "recordedAt" in e else default_at
            if at > known_ms: continue
            eid = e["eventId"]
            if eid in seen:
                if json.dumps(seen[eid][0], sort_keys=True) != json.dumps(e, sort_keys=True):
                    conflicts.append(eid)
                continue  # duplicate delivery counts once
            seen[eid] = (e, at)
    # apply supersedes in (recordedAt, eventId) order; only lead-confirmed, existing target, no cycles
    invalid = []
    for eid, (e, at) in sorted(seen.items(), key=lambda kv: (kv[1][1], kv[0])):
        tgt = e.get("supersedes")
        if not tgt: continue
        authorized = e.get("by") == "lead" and e.get("state") == "confirmed"
        if not authorized or tgt not in seen:
            invalid.append(eid); continue
        # cycle check
        chain, cur = set(), tgt
        while cur in seen and seen[cur][0].get("supersedes"):
            if cur in chain: invalid.append(eid); break
            chain.add(cur); cur = seen[cur][0]["supersedes"]
        else:
            if e["kind"] == "revoke":
                del seen[tgt]
            else:
                seen[tgt] = (e, at)  # correction re-projects as new fact
            # the correction event itself is represented via its target slot
    # remove correction carriers that were applied (they live in target slot now)
    applied = {e.get("supersedes") for _, (e, _) in seen.items() if e.get("supersedes")}
    out = []
    for eid, (e, at) in seen.items():
        if e.get("supersedes") and eid not in {x for x in seen}: pass
        out.append(e)
    # dedup carriers: an applied correction appears in target slot under its own eventId;
    # ensure original carrier entry not double counted
    finals = {}
    for eid, (e, at) in seen.items():
        finals[e["eventId"]] = e
    return list(finals.values()), conflicts, invalid

def main():
    cases = json.load(open(sys.argv[1]))
    clock = cases["clock"]
    asof = ms(clock["asOf"]); lower = asof - 30 * 86400000
    current = clock["currentTaskId"]
    subjects = cases["subjects"]
    def triple(alias):
        s = subjects[alias]
        return (s["agent"], s["modelName"], s["effort"])
    out = {"policyVersion": cases["policyVersion"], "asOf": clock["asOf"],
           "windowLower": clock["lowerInclusive"], "scenarios": []}
    nq = nrows = 0
    for sc in cases["scenarios"]:
        scen = {"id": sc["id"], "queries": []}
        for q in sc["queries"]:
            known = ms(q.get("knownAt", clock["asOf"]))
            # dedup candidates by triple, keep first alias
            cands, seen_t = [], set()
            for al in q["candidates"]:
                t = triple(al)
                if t in seen_t: continue
                seen_t.add(t); cands.append((al, t))
            qout = {"id": q["id"], "mode": q["mode"], "knownAt": q.get("knownAt", clock["asOf"]),
                    "candidates": []}
            for al, t in cands:
                # gather task rows matching project/role/profile and triple
                tasks = {}
                for row in sc["tasks"]:
                    if row["project"] != q["project"] or row["role"] != q["role"] or row["profile"] != q["profile"]:
                        continue
                    if triple(row["alias"]) != t: continue
                    tasks.setdefault(row["taskId"], []).append(row)
                samples = []
                for tid, rows in tasks.items():
                    if tid == current: continue
                    at = ms(rows[0]["originalTaskAt"])
                    if not (lower <= at <= asof): continue
                    evs, conflicts, invalid = resolve_events(rows, known, current)
                    s = score_task(tid, evs, known)
                    if not s["hasRunFact"]: continue
                    samples.append({"taskId": tid, "originalTaskAt": rows[0]["originalTaskAt"],
                                    "atMs": at, "vector": [s["D"], s["Q"], s["R"], s["raw"], s["T"]],
                                    "notes": s["notes"], "eventIdConflicts": conflicts,
                                    "invalidCorrections": invalid})
                samples.sort(key=lambda s: (-s["atMs"], s["taskId"]))
                selected = samples[:5]
                dropped = [{"taskId": s["taskId"], "reason": "beyond 5 most recent distinct tasks"} for s in samples[5:]]
                H = clamp(sum(s["vector"][4] for s in selected), -40, 40)
                qout["candidates"].append({"alias": al, "triple": list(t), "H": H,
                                           "selected": selected, "dropped": dropped})
                nrows += 1
            # scores & probabilities
            Hs = [c["H"] for c in qout["candidates"]]
            bs = [-2 * i for i in range(len(Hs))]
            ss = [b + h for b, h in zip(bs, Hs)]
            mx = max(ss)
            ws = [2 ** ((s - mx) / 4) for s in ss]
            sw = sum(ws); N = len(ws)
            if q["mode"] == "fixed":
                ps = [1.0] + [0.0] * (N - 1)
            else:
                ps = [0.85 * w / sw + 0.15 / N for w in ws]
            for c, b, s, w, p in zip(qout["candidates"], bs, ss, ws, ps):
                c.update({"b": b, "s": s, "w": w, "P": p})
            scen["queries"].append(qout)
            nq += 1
        out["scenarios"].append(scen)
    out["counts"] = {"queries": nq, "candidateRows": nrows}
    with open(sys.argv[2], "w") as f:
        json.dump(out, f, ensure_ascii=False, indent=2, sort_keys=True)
        f.write("\n")
    print("queries=%d candidateRows=%d" % (nq, nrows))

if __name__ == "__main__":
    main()
