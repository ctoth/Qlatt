"""Copy (and later delete originals of) loose untracked root files from the main Qlatt checkout.

Usage:
  python root-move.py copy GROUP      copy GROUP into this worktree, append to manifest
  python root-move.py delete          delete originals that are byte-identical to their committed copy
Groups: notes, docs, scripts, design, notesdir, misc
Never copies: files >10 MB, node_modules, .venv, __pycache__, .git, knowledge/, .config/, pyghidra_mcp_projects/, bash.exe.stackdump
"""
import filecmp, glob, json, os, shutil, sys
MAIN = "C:/Users/Q/code/Qlatt"
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MANIFEST = os.path.join(HERE, "scripts", "root-move-manifest.json")
EXCL = {"node_modules", ".venv", "__pycache__", ".git"}
MANGLED = {
    "C\uf03aUsersQ.claudeplansvalidated-growing-lecun-agent-a0984d6064523d26f.md":
        "agent-notes/claude-plan-validated-growing-lecun-agent-a0984d6064523d26f.md",
    "C\uf03aUsersQcodeQlatt.claudeexploration_notes.md": "agent-notes/claude-exploration-notes.md",
}
GROUPS = {
  "notes": ["agent-notes/issue-73-local-housekeeping-review.md", "agent-notes/issue-73-local-housekeeping.md",
            "agent-notes/issue-campaign.md", "drafts-verse-issues.md", "goal.md", "ordering.md"]
           + [os.path.basename(p) for p in glob.glob(MAIN + "/notes-*")] + list(MANGLED),
  "docs": ["docs/frame-evaluation-reconciliation.md", "docs/frontend-rule-program.md"],
  "scripts": ["scripts/measure", "scripts/oracle"]
           + [os.path.relpath(p, MAIN).replace("\\", "/") for p in glob.glob(MAIN + "/scripts/*") if os.path.isfile(p)],
  "design": ["design/beauty-synthesis/build/01-build-surface.md", "design/beauty-synthesis/build/renders",
             "design/beauty-synthesis/demo/baseline-moon.wav"],
  "notesdir": ["notes/backlog-audit-2026-09-09", "notes/frame-reconciliation", "notes/frontend-rule-review",
               "notes/issue-236-evidence", "notes/rust-cel-issues", "notes/synthesizer-composition"],
  "misc": ["investigations/dectalk-klglott-worklet-voice.md", "investigations/pos-tagger-comparison",
           "projects/soliton-gestures/phase0", "tmp-tilt"],
}
import subprocess
def untracked(rel):
    out = subprocess.run(["git", "-C", MAIN, "ls-files", "--others", "--exclude-standard", "-z", "--", rel],
                         capture_output=True).stdout
    return [p.decode("utf-8", "surrogateescape") for p in out.split(b"\0") if p]

def load():
    return json.load(open(MANIFEST)) if os.path.exists(MANIFEST) else []

def copy(group):
    man = load()
    for rel in GROUPS[group]:
        for f in untracked(rel):
            if set(f.split("/")) & EXCL: continue
            src = os.path.join(MAIN, f)
            if os.path.getsize(src) > 10 * 1024 * 1024: print("SKIP >10MB", f); continue
            dst_rel = MANGLED.get(f) or (("agent-notes/" + f) if ("/" not in f and group == "notes") else f)
            dst = os.path.join(HERE, dst_rel)
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copy2(src, dst)
            man.append({"src": f, "dst": dst_rel})
    json.dump(man, open(MANIFEST, "w"), indent=1, ensure_ascii=True)
    print(group, "total manifest", len(man))

def delete():
    n = 0
    for m in load():
        src, dst = os.path.join(MAIN, m["src"]), os.path.join(HERE, m["dst"])
        if os.path.exists(src) and os.path.exists(dst) and filecmp.cmp(src, dst, shallow=False):
            os.remove(src); n += 1
        elif os.path.exists(src): print("MISMATCH, kept", m["src"])
    for m in load():  # prune emptied dirs
        d = os.path.dirname(os.path.join(MAIN, m["src"]))
        while d != MAIN and os.path.isdir(d) and not os.listdir(d):
            os.rmdir(d); d = os.path.dirname(d)
    print("deleted", n)

if sys.argv[1] == "copy": copy(sys.argv[2])
else: delete()
