"""Remove one worktree only if `git status --porcelain --untracked-files=all` is empty.
Usage: python remove-worktree.py WORKTREE_PATH   (never uses --force)
"""
import subprocess, sys
p = sys.argv[1]
st = subprocess.run(["git", "-C", p, "status", "--porcelain", "--untracked-files=all"], capture_output=True, text=True, encoding="utf-8", errors="replace").stdout.strip()
if st:
    print("DIRTY, not removed:", p); sys.exit(2)
r = subprocess.run(["git", "-C", "C:/Users/Q/code/Qlatt", "worktree", "remove", p], capture_output=True, text=True, encoding="utf-8", errors="replace")
print(("removed " if r.returncode == 0 else "FAILED ") + p, r.stderr.strip()[:300])
