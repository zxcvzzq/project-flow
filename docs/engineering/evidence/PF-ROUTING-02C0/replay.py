# Fixture-specific check. Raw findings are adjudicated against the hand notes;
# the calculator checks arithmetic after the fact and reads expected only at the end.
import json
from pathlib import Path
from datetime import datetime, timedelta
from decimal import Decimal as D, localcontext
from fractions import Fraction
from collections import defaultdict

directory = Path("docs/engineering/plans/PF-ROUTING-02C0")
cases = json.loads((directory/"cases.json").read_text())
groups = {g["id"]:g for g in cases["scenarios"]}
got = {}

def ordered(scores, mode="adaptive"):
    if mode == "fixed":
        return [(None, 1 if i == 0 else 0) for i in range(len(scores))]
    with localcontext() as ctx:
        ctx.prec=50
        weights = [D(2) ** (D(score-max(scores))/4) for score in scores]
        ps = [D("0.85")*weight/sum(weights)+D("0.15")/len(scores) for weight in weights]
        assert abs(sum(ps)-1) <= D("1e-48")
        return list(zip(weights,ps))

def output(group, query, samples, mode="adaptive"):
    names = [alias for alias,_ in samples]
    scores = [sum(v[-1] for v in rows.values()) - 2*i for i,(_,rows) in enumerate(samples)]
    probs = ordered(scores, mode)
    got[(group,query)] = (samples, scores, probs)
    print(group,query, "order="+",".join(names), "scores="+str(scores),
          "P="+",".join(str(p) for _,p in probs))
    for alias, rows in samples:
        print(" ", alias, "H="+str(sum(x[-1] for x in rows.values())),
              "samples="+json.dumps(rows,separators=(",",":")))

def vec(d,q=0,r=0):
    pre=d+q+r
    return [d,q,r,pre,min(8,max(-8,pre))]

m1 = {task["taskId"]:task["events"] for task in groups["M1"]["tasks"]}
def outcomes(key, kind):
    return [e["outcome"] for e in m1[key] if e["kind"]==kind]

def one(id, d, q=0, r=0):
    output("M1",id,[("a",{id:vec(d,q,r)})])

ok, accept, bonus = m1["on-time-bonus"]
assert ok["ok"] and accept["outcome"]=="accepted"
assert bonus["preRegistered"] and bonus["comparableScope"] and bonus["allCriteriaMet"] and bonus["allCoverageMet"]
assert not bonus["openKnownDefects"] and Fraction(bonus["baseline"]-bonus["measured"],bonus["baseline"]) == Fraction(1,5)
one("on-time-bonus", 1, 4+2)
assert outcomes("extended-accepted","attempt")==["extensionApproved","extendedOk"]
assert outcomes("extended-accepted","verdict")==["accepted"]
one("extended-accepted", -2,4)
e,=m1["missing-receipt"]
assert e["processExitCode"]==0 and not e["receiptValid"] and not e["delivered"] and not e["ok"]
one("missing-receipt",-5)
e,=m1["missing-commit"]
assert e["processExitCode"]==0 and e["receiptValid"] and e["commitRequired"] and not e["commitValid"] and not e["ok"]
one("missing-commit",-5)
e,=m1["unknown-legacy"]
assert e["processExitCode"]==0 and "receiptValid" not in e and "ok" not in e
one("unknown-legacy",0)
for id in ("bonus-no-measurement","bonus-no-registration"):
    ok, accept, bonus = m1[id]
    assert ok["ok"] and accept["outcome"]=="accepted" and (bonus["measured"] is None or not bonus["preRegistered"])
    one(id,1,4)
roots={e["rootCauseId"] for e in m1["defects-independent"] if e["kind"]=="defect"}
assert roots=={"rx","ry"} and len(outcomes("defects-independent","defect"))==3
one("defects-independent",1,4-6*len(roots))
fail, verdict = m1["d-q-same-root"]
assert fail["delivered"] and not fail["ok"] and fail["rootCauseId"]==verdict["rootCauseId"]
one("d-q-same-root",0,min(-1,-4))
assert outcomes("d-lower","attempt")==["extensionApproved","timeoutReplaced","missingReceipt","executionFailed"]
assert [e["attempt"] for e in m1["d-lower"]]==[1,1,2,3]
one("d-lower", max(-6,min(-2,-6)-5-1))
assert outcomes("d-upper","attempt")==["onTimeOk","onTimeOk"]
assert [e["attempt"] for e in m1["d-upper"]]==[1,2]
one("d-upper",min(1,1+1))
assert outcomes("extension-other-fail","attempt")==["extensionApproved","executionFailed"]
one("extension-other-fail",min(-2,-1))
ok, accept, defect, returned = m1["changed-verdict-same-root"]
assert ok["ok"] and returned["supersedes"]==accept["eventId"] and defect["rootCauseId"]==returned["rootCauseId"]
one("changed-verdict-same-root",1,min(-4,-6))
for id, attributable in (("blocked-attributable",True),("blocked-external",False)):
    ok, blocked = m1[id]
    assert ok["ok"] and blocked["outcome"]=="blocked" and blocked["attributable"]==attributable
    one(id,1,-6*attributable)

caps={"c":{},"d":{}}
for t in sorted(groups["M1"]["tasks"],key=lambda t:t["originalTaskAt"],reverse=True):
    if t["profile"]!="caps":
        continue
    tag = t["alias"]
    e,v,*r=t["events"]
    assert e["ok"] and e["outcome"]=="onTimeOk"
    if tag=="c":
        assert v["outcome"]=="accepted" and len({f["rootCauseId"] for f in r})==2
        assert [f["outcome"] for f in r]==["blocking","blocking"]
        caps[tag][t["taskId"]]=vec(1,4,2+2)
    else:
        f,=r
        assert v["outcome"]=="changesRequested" and f["outcome"]=="miss"
        assert f["fixedVersionHadIssue"] and f["inPreRegisteredCriteria"] and f["discoverable"]
        caps[tag][t["taskId"]]=vec(1,-4,-6)
output("M1","caps",list(caps.items()))

aliases=cases["subjects"]
assert aliases["a"]==aliases["a-shadow"] and aliases["a"]!=aliases["a-default"]
first,second = groups["M2"]["tasks"]
assert first["alias"]=="a" and second["alias"]=="b"
e,=first["events"]
assert e["ok"] and e["outcome"]=="onTimeOk"
e,v,b=second["events"]
assert e["ok"] and v["outcome"]=="accepted" and b["preRegistered"] and b["measured"]==80 and b["baseline"]==100
exact = [Fraction(85,100)*w/Fraction(3)+Fraction(15,200) for w in (1,2)]
assert exact==[Fraction(43,120),Fraction(77,120)] and sum(exact)==1
print("M2 exact", *(str(x) for x in exact))
for q in groups["M2"]["queries"]:
    assert q["candidates"]==["a","a-shadow","b"]
    output("M2",q["id"],[("a",{first["taskId"]:vec(1)}),
                        ("b",{second["taskId"]:vec(1,4+2)})],q["mode"])

clock=cases["clock"]
parse=datetime.fromisoformat
upper=parse(clock["asOf"])
lower=upper-timedelta(days=30)
assert lower==parse(clock["lowerInclusive"])
main, *other_queries = groups["M3"]["queries"]
task_rows=groups["M3"]["tasks"]
def scope(q,row):
    return all(q[k]==row[k] for k in ("project","role","profile"))

m3dates={row["taskId"]:parse(row["originalTaskAt"]) for row in task_rows}
ms=timedelta(milliseconds=1)
assert [m3dates[t] for t in ("w-upper-after","w-upper","w-recent")] == [upper+ms,upper,upper-ms]
assert [m3dates[t] for t in ("w-lower-plus","w-lower-a","w-lower-before")] == [lower+ms,lower,lower-ms]
hist=defaultdict(list)
for t in task_rows:
    if scope(main,t) and aliases[t["alias"]]==aliases["a"] and lower<=m3dates[t["taskId"]]<=upper and t["taskId"]!=clock["currentTaskId"]:
        hist[t["taskId"]].extend(t["events"])
window=sorted(sorted(hist),key=m3dates.get,reverse=True)
assert len(window)==6 and window[-2:]==["w-lower-a","w-lower-z"]
assert not any(scope(main,t) and aliases[t["alias"]]==aliases["b"] for t in task_rows)
print("M3 window", lower.isoformat(),upper.isoformat(),"eligible="+",".join(window),"sixth="+window[5])
rows={}
for id in window[:5]:
    saved={e["eventId"]:e for e in hist[id]}
    if id=="w-mid":
        assert len(saved)==1 and len(hist[id])==2 and hist[id][0]==hist[id][1]
    outcomes3={e["attempt"]:e["outcome"] for e in saved.values()}
    assert outcomes3==({1:"executionFailed",2:"onTimeOk"} if id=="w-recent" else {1:"onTimeOk"})
    rows[id]=vec(-1+1 if id=="w-recent" else 1)
output("M3","main",[("a",rows),("b",{})])
for q in other_queries:
    alias,=q["candidates"]
    t,=[t for t in task_rows if scope(q,t) and aliases[t["alias"]]==aliases[alias] and lower<=m3dates[t["taskId"]]<=upper and t["taskId"]!="current"]
    assert t["taskId"]=="isolated-"+q["id"] and t["events"][0]["ok"]
    output("M3",q["id"],[(alias,{t["taskId"]:vec(1)})])

p,stale,neutral,ext,a=groups["M4"]["tasks"]
assert (p["taskId"],a["taskId"])==("attrib-main","attrib-main") and p["role"]=="builder" and a["role"]=="auditor"
assert p["events"][2]["rootCauseId"]==a["events"][7]["rootCauseId"]=="product-root"
assert p["events"][3]["by"]=="subject"
assert [e["outcome"] for e in neutral["events"]]==["quota","auth","platformFailure","requirementChange","externalBlock"]
assert ext["events"][1]["extensionCause"]=="external"
assert parse(stale["originalTaskAt"])<lower<parse(stale["events"][2]["recordedAt"])
assert stale["events"][2]["supersedes"]==stale["events"][1]["eventId"]
findings={e["eventId"].split("/")[-1]:e for e in a["events"]}
assert findings["block-1"]["rootCauseId"]==findings["block-1-redelivery"]["rootCauseId"]
assert [findings[k]["outcome"] for k in ("block-1","block-2","minor","false-root","product-root","later")]==["blocking","blocking","nonBlocking","falsePositive","miss","laterRequirement"]
assert all(findings["product-root"][k] for k in ("fixedVersionHadIssue","inPreRegisteredCriteria","discoverable"))
assert findings["disputed"]["state"]=="pending"
assert findings["self-finding"]["by"]==findings["self-replace"]["by"]=="subject"
assert findings["self-replace"]["supersedes"]==findings["false-root"]["eventId"]
assert findings["revoke-false"]["kind"]=="revoke" and findings["revoke-false"]["supersedes"]==findings["false-root"]["eventId"]
assert findings["correct-miss"]["supersedes"]==findings["product-root"]["eventId"] and not findings["correct-miss"]["inPreRegisteredCriteria"]
def visible(e,q):
    return parse(e["recordedAt"])<=parse(q.get("knownAt",clock["asOf"]))

print("M4 positive roots +2,+2,+1 -> +4; old-task original date",stale["originalTaskAt"],
      "correction",stale["events"][2]["recordedAt"],"outside")
for q in groups["M4"]["queries"]:
    if q["role"]=="builder":
        qdelta=-6 if visible(p["events"][2],q) else 0
        assert visible(ext["events"][0],q)
        ddelta=2 if visible(ext["events"][1],q) else 0
        output("M4",q["id"],[("a",{"attrib-main":vec(1,4+qdelta),"external-extension":vec(-2+ddelta),"neutral":vec(0)}),("b",{})])
    else:
        negative=(-1 if not visible(findings["revoke-false"],q) else 0)+(-6 if not visible(findings["correct-miss"],q) else 0)
        output("M4",q["id"],[("c",{"attrib-main":vec(1,4,min(4,2+2+1)+negative)}),("d",{})])

expected=json.loads((directory/"expected.json").read_text())
assert (cases["schemaVersion"], cases["policyVersion"])==(expected["schemaVersion"],expected["policyVersion"])
count=0
for e in expected["scenarios"]:
    for q in e["queries"]:
        samples,scores,probs=got[(e["id"],q["id"])]
        assert [r["alias"] for r in q["candidates"]]==[alias for alias,_ in samples]
        for i,(r,(alias,sample),score,(w,p)) in enumerate(zip(q["candidates"],samples,scores,probs)):
            assert list(r["samples"].items())==list(sample.items())
            assert r["baseScore"]==-2*i and r["historyAdjustment"]==sum(v[-1] for v in sample.values())
            assert r["score"]==score and abs(r["probability"]-float(p)) < 1e-15
            assert (r["relativeWeight"] is None if w is None else abs(r["relativeWeight"]-float(w)) < 1e-15)
            assert r["displayPercent"]==f"{p:.2%}"
            count+=1
print(f"matched {len(got)} queries and {count} candidate rows; probability absolute tolerance 1e-15")
