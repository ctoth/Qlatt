"""Record only the merged amplitude/PFE delivery on the residual-policy tracker."""
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).parent

def gh(*args):
    return subprocess.check_output(["gh", *args, "--repo", "ctoth/Qlatt"], text=True, encoding="utf-8").strip()

pr = json.loads(gh("pr", "view", "215", "--json", "state,mergeCommit,headRefOid"))
child = json.loads(gh("issue", "view", "202", "--json", "state"))
assert pr["state"] == "MERGED" and child["state"] == "CLOSED"
assert pr["headRefOid"] == "8e70db504e39feb020109a155c90bf3932c84ba0"
parent = json.loads(gh("issue", "view", "46", "--json", "state,body"))
assert parent["state"] == "OPEN"
body = parent["body"]
prefixes = [
    "- [ ] `src/formant-bank.ts:407-412`:",
    "- [ ] `src/semantics/pfe-codegen.ts`:",
]
changed = 0
lines = []
for line in body.splitlines():
    if any(line.startswith(prefix) for prefix in prefixes):
        line = line.replace("- [ ]", "- [x]", 1) + " Delivered by PR #215."
        changed += 1
    lines.append(line)
if changed == 0 and "Delivered by PR #215." in body:
    print("Parent already records PR #215")
else:
    assert changed == 2, f"Expected exactly two delivered items, found {changed}"
    body = "\n".join(lines) + "\n"
    old = "A sweep of `src/` found a long tail of small hardcoded speech policy that does not justify one issue each. Each item is a literal or a closed vocabulary that belongs in YAML with a citation or an explicit engineering-estimate label. Check items off as they land; split any that grow."
    new = "Track residual hardcoded speech policy from the `src/` sweep. Each speech-policy literal or closed vocabulary belongs in YAML with a citation or an explicit engineering-estimate label; compiler/protocol constraints require an explicit documented disposition. The work is split into bounded children below. Check items off only as implementation or an adopted disposition lands."
    body = body.replace(old, new)
    body += f"\nFirst delivery: PR #215 merged as `{pr['mergeCommit']['oid']}` and closed #202. Only amplitude parameter configuration and PFE coefficient fallbacks are complete; all other checklist items remain open.\n"
    path = ROOT / "notes-issue-46-parent-delivered.md"
    path.write_text(body, encoding="utf-8")
    gh("issue", "edit", "46", "--body-file", str(path))
    print("Updated #46: exactly two delivered items; tracker remains open")
