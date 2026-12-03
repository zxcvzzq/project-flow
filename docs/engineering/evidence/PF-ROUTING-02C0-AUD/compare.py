#!/usr/bin/env python3
"""Compare auditor independent recompute-run1.json against expected.json field by field."""
import json, sys
mine = json.load(open("docs/engineering/evidence/PF-ROUTING-02C0-AUD/recompute-run1.json"))
exp = json.load(open("docs/engineering/plans/PF-ROUTING-02C0/expected.json"))
errs, checks = [], 0
def eq(path, a, b, tol=None):
    global checks
    checks += 1
    if isinstance(a, float) and isinstance(b, (int, float)) and tol is not None:
        ok = abs(a - b) <= tol
    else:
        ok = a == b
    if not ok: errs.append(f"{path}: mine={a!r} expected={b!r}")
assert mine["policyVersion"] == exp["policyVersion"]
assert exp["sampleFields"] == ["D","Q","R","raw","T"]
for sm, se in zip(mine["scenarios"], exp["scenarios"]):
    eq(f'{se["id"]}.queryCount', len(sm["queries"]), len(se["queries"]))
    for qm, qe in zip(sm["queries"], se["queries"]):
        p = f'{sm["id"]}/{qe["id"]}'
        eq(p+".id", qm["id"], qe["id"])
        eq(p+".candCount", len(qm["candidates"]), len(qe["candidates"]))
        for cm, ce in zip(qm["candidates"], qe["candidates"]):
            cp = f'{p}/{ce["alias"]}'
            eq(cp+".alias", cm["alias"], ce["alias"])
            mys = {s["taskId"]: s["vector"] for s in cm["selected"]}
            eq(cp+".samples", mys, ce["samples"])
            eq(cp+".historyAdjustment", cm["H"], ce["historyAdjustment"])
            eq(cp+".baseScore", cm["b"], ce["baseScore"])
            eq(cp+".score", cm["s"], ce["score"])
            if qm["mode"] == "fixed":
                eq(cp+".relativeWeight", None, ce["relativeWeight"])
            else:
                eq(cp+".relativeWeight", cm["w"], ce["relativeWeight"], tol=0)
            eq(cp+".probability", cm["P"], ce["probability"], tol=0)
            eq(cp+".displayPercent", f'{cm["P"]*100:.2f}%', ce["displayPercent"])
        if "exactProbabilities" in qe:
            from fractions import Fraction
            fr = [str(Fraction(x).limit_denominator(1000)) for x in [c["P"] for c in qm["candidates"]]]
            # exact rational check: 0.85*w/sum + 0.15/N with w=[0.5,1] -> 43/120,77/120
            exact = [Fraction(85,100)*Fraction(1,2)/Fraction(3,2)+Fraction(15,100)/2,
                     Fraction(85,100)*Fraction(1,1)/Fraction(3,2)+Fraction(15,100)/2]
            eq(p+".exactProbabilities", [str(x) for x in exact], qe["exactProbabilities"])
            eq(p+".exactSum", str(sum(exact)), "1")
            for c, f in zip(qm["candidates"], exact):
                eq(p+f"/{c['alias']}.float==exact", abs(c["P"]-float(f)) < 1e-15, True)
        if "excluded" in qe:
            # my dropped list + window/identity exclusions reconstructed from cases
            cases = json.load(open("docs/engineering/plans/PF-ROUTING-02C0/cases.json"))
            sc = next(s for s in cases["scenarios"] if s["id"] == sm["id"])
            q = next(x for x in sc["queries"] if x["id"] == qe["id"])
            from datetime import datetime, timedelta
            EPOCH = datetime(1970,1,1)
            def ms(iso):
                dt = datetime.fromisoformat(iso.replace("Z","+00:00")).replace(tzinfo=None)
                return (dt-EPOCH)//timedelta(milliseconds=1)
            asof = ms(cases["clock"]["asOf"]); lower = asof-30*86400000
            subs = cases["subjects"]
            def tri(al): s=subs[al]; return (s["agent"],s["modelName"],s["effort"])
            cand_tris = {tri(a) for a in q["candidates"]}
            excluded = {}
            seen_ids = set()
            for row in sc["tasks"]:
                tid = row["taskId"]
                if tid in seen_ids: continue
                seen_ids.add(tid)
                at = ms(row["originalTaskAt"])
                if tid == cases["clock"]["currentTaskId"]: excluded[tid]="current_task"; continue
                if row["project"]!=q["project"]: excluded[tid]="different_project"; continue
                if row["role"]!=q["role"]: excluded[tid]="different_role"; continue
                if row["profile"]!=q["profile"]: excluded[tid]="different_profile"; continue
                if tri(row["alias"]) not in cand_tris: excluded[tid]="different_effort"; continue
                if at>asof: excluded[tid]="after_asOf"; continue
                if at<lower: excluded[tid]="before_inclusive_lower_bound"; continue
            for c in qm["candidates"]:
                for d in c["dropped"]: excluded[d["taskId"]]="sixth_same_time_taskId_after_w-lower-a"
            eq(p+".excludedKeys", sorted(excluded), sorted(qe["excluded"]))
        if "eligibleTaskOrder" in qe:
            order = [s["taskId"] for s in qm["candidates"][0]["selected"]] + [d["taskId"] for d in qm["candidates"][0]["dropped"]]
            eq(p+".eligibleTaskOrder", order, qe["eligibleTaskOrder"])
        if "primary" in qe:
            eq(p+".primary", qm["candidates"][0]["alias"], qe["primary"])
            eq(p+".fallbackOrder", [c["alias"] for c in qm["candidates"][1:]], qe["fallbackOrder"])
            eq(p+".fixedP", [c["P"] for c in qm["candidates"]], [1.0]+[0.0]*(len(qm["candidates"])-1))
        if "rComponents" in qe:
            rc = qe["rComponents"]
            pos = sum(rc["uniquePositiveByRoot"].values())
            eq(p+".positiveRaw", pos, rc["positiveRaw"])
            eq(p+".positiveCapped", min(pos,4), rc["positiveCapped"])
            R = min(pos,4)+sum(rc["negativeByRoot"].values())
            eq(p+".R==vector", qm["candidates"][0]["selected"][0]["vector"][2], R)
        if "dComponents" in qe:
            dc = qe["dComponents"]
            v = qm["candidates"][0]["selected"]
            ext = next(s for s in v if s["taskId"]=="external-extension")
            eq(p+".externalExtD", ext["vector"][0], dc["extensionProvisional"]+dc.get("externalOffset",0))
print(f"checks={checks} errors={len(errs)}")
for e in errs: print("MISMATCH:", e)
sys.exit(1 if errs else 0)
