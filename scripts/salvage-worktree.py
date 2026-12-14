"""Commit all uncommitted work in one worktree, then print the result as JSON.

Usage: python salvage-worktree.py WORKTREE_PATH
Detached HEAD: first `git switch -c salvage/<dir name>`.
Message: "Preserve uncommitted work from worktree <dir name> before removal".
Refuses (exit 2) if any untracked/changed file is over 10 MB.
"""
import json, os, subprocess, sys

def git(path, *a):
    r = subprocess.run(["git", "-C", path, *a], capture_output=True, text=True, encoding="utf-8", errors="replace")
    return r.returncode, r.stdout.strip(), r.stderr.strip()

path = sys.argv[1]
name = os.path.basename(path.rstrip("/\\"))
_, st, _ = git(path, "status", "--porcelain", "--untracked-files=all")
lines = [l for l in st.splitlines() if l.strip()]
res = {"name": name, "files": len(lines)}
if not lines:
    print(json.dumps(res)); sys.exit(0)
big = []
for l in lines:
    p = os.path.join(path, l[3:].strip().strip('"'))
    if os.path.isfile(p) and os.path.getsize(p) > 10 * 1024 * 1024:
        big.append(p)
if big:
    res["error"] = "file over 10MB"; res["big"] = big; print(json.dumps(res)); sys.exit(2)
_, br, _ = git(path, "symbolic-ref", "--short", "-q", "HEAD")
if not br:
    rc, _, err = git(path, "switch", "-c", "salvage/" + name)
    if rc: res["error"] = err; print(json.dumps(res)); sys.exit(1)
    res["branch"] = "salvage/" + name
else:
    res["branch"] = br
rc, _, err = git(path, "add", "-A")
if rc: res["error"] = err; print(json.dumps(res)); sys.exit(1)
rc, out, err = git(path, "commit", "-m", f"Preserve uncommitted work from worktree {name} before removal")
res["committed"] = rc == 0
if rc: res["error"] = err or out
print(json.dumps(res))
