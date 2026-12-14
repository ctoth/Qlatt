"""Inventory untracked paths of the main Qlatt checkout: age (newest mtime), size, file count, largest file.
Usage: python root-inventory.py  -> JSON lines on stdout
"""
import json, os, subprocess, time
MAIN = "C:/Users/Q/code/Qlatt"
out = subprocess.run(["git", "-C", MAIN, "status", "--porcelain", "-z", "--untracked-files=normal"], capture_output=True).stdout
now = time.time()
for ent in out.split(b"\0"):
    if not ent.startswith(b"?? "): continue
    rel = ent[3:].decode("utf-8", "surrogateescape")
    full = os.path.join(MAIN, rel)
    files = []
    if os.path.isdir(full):
        for r, d, fs in os.walk(full):
            for f in fs: files.append(os.path.join(r, f))
    else: files = [full]
    sizes = []; newest = 0
    for f in files:
        try:
            st = os.lstat(f); sizes.append((st.st_size, f)); newest = max(newest, st.st_mtime)
        except OSError: pass
    big = max(sizes) if sizes else (0, "")
    print(json.dumps({"rel": rel.encode("unicode_escape").decode() if rel.encode("utf-8","surrogateescape")!=rel.encode("ascii","ignore") else rel,
                      "files": len(sizes), "bytes": sum(s for s, _ in sizes), "age_days": round((now - newest)/86400, 2),
                      "max_file": big[0], "max_name": os.path.relpath(big[1], MAIN) if big[1] else ""}, ensure_ascii=True))
