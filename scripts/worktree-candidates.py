"""Classify git worktrees of Qlatt as candidates for removal.

Usage: python worktree-candidates.py OPEN_ISSUES_FILE OPEN_PR_HEADS_FILE
Prints JSON lines: path, branch, status, reason, newest_mtime_age_days, dirty_count.
A worktree is a candidate when branch is not an open PR head, no open issue
number appears in its dir name or branch, and no file (excluding node_modules,
target, .git) changed in the last 3 days.
"""
import json, os, re, subprocess, sys, time

NEVER = ["Qlatt", "Qlatt-issue-243", "Qlatt-issue-243-control-dec", "Qlatt-campaign-316",
         "Qlatt-directions", "Qlatt-housekeeping", "Qlatt-issue-85"]
MAIN = "C:/Users/Q/code/Qlatt"
SKIP_DIRS = {"node_modules", "target", ".git"}

def run(*a, cwd=None):
    return subprocess.run(a, cwd=cwd, capture_output=True, text=True, encoding="utf-8", errors="replace").stdout

def newest(path):
    best = 0.0
    for root, dirs, files in os.walk(path):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for f in files:
            try:
                m = os.lstat(os.path.join(root, f)).st_mtime
            except OSError:
                continue
            best = max(best, m)
    return best

def main():
    issues = set(open(sys.argv[1]).read().split())
    heads = set(open(sys.argv[2]).read().split())
    out = run("git", "-C", MAIN, "worktree", "list", "--porcelain")
    wts, cur = [], {}
    for line in out.splitlines():
        if not line.strip():
            if cur: wts.append(cur); cur = {}
            continue
        k, _, v = line.partition(" ")
        cur[k] = v
    if cur: wts.append(cur)
    now = time.time()
    for w in wts:
        path = w["worktree"].replace("\\", "/")
        name = os.path.basename(path)
        branch = w.get("branch", "").replace("refs/heads/", "") or None
        res = {"path": path, "name": name, "branch": branch}
        norm = path.rstrip("/")
        if norm == MAIN or name in NEVER or "/Qlatt-issue-243/" in norm + "/" or "Qlatt-issue-243" == name:
            res["status"] = "never"; print(json.dumps(res)); continue
        nums = set(re.findall(r"(?:issue-?|#)(\d+)", name + " " + (branch or "")))
        open_nums = sorted(nums & issues)
        age = (now - newest(path)) / 86400
        res["age_days"] = round(age, 2)
        reasons = []
        if branch in heads: reasons.append("open PR head")
        if open_nums: reasons.append("open issue " + ",".join(open_nums))
        if age < 3: reasons.append("modified within 3 days")
        res["status"] = "skip" if reasons else "candidate"
        res["reason"] = "; ".join(reasons)
        res["dirty"] = len([l for l in run("git", "-C", path, "status", "--porcelain").splitlines() if l.strip()])
        print(json.dumps(res))

main()
