"""Append the Part A worktree table to the housekeeping note from the classification JSONL.
Usage: python write-worktree-table.py CANDS_JSONL NOTE_MD SALVAGED(comma names:count) BLOCKED(comma names)
"""
import json, sys
cands, note, salv, blocked = sys.argv[1:5]
salv = dict(x.split(":") for x in salv.split(",") if x)
blocked = set(blocked.split(","))
rows = ["", "## Part A table", "", "| path | branch | files committed | outcome |", "|---|---|---|---|"]
for l in open(cands):
    d = json.loads(l)
    n = d["name"]
    if d["status"] == "never": out = "skipped: protected list"
    elif d["status"] == "skip": out = "skipped: " + d["reason"]
    elif n in blocked: out = "skipped: pre-commit hook (lint-staged biome) rejected salvage commit; hook not bypassed"
    else: out = "removed"
    rows.append(f"| {d['path']} | {d['branch'] or '(detached)'} | {salv.get(n, 0)} | {out} |")
open(note, "a", encoding="utf-8").write("\n".join(rows) + "\n")
