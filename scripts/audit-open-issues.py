"""Snapshot the GitHub backlog and group it for a source-backed grooming audit.

Read-only on GitHub. Outputs evidence under notes/backlog-audit-2026-09-09.
"""
import json
import pathlib
import re
import subprocess

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / 'notes' / 'backlog-audit-2026-09-09'
GROUPS = {
    '01-models': [41, 48, 60, 62, 63, 66, 68, 69, 71, 72, 73],
    '02-packages-native': [74, 76, 78, 79, 81, 82, 83, 85, 86, 89, 238, 239, 240, 241, 242, 248, 250, 251, 252, 253, 254],
    '03-explain-gui': [90, 91, 92, 94, 95, 96, 97, 99, 118, 119, 120, 121, 122, 123, 124, 164, 165],
    '04-language': [65, 132, 134, 141, 153, 154, 155, 156, 157, 160, 167, 168, 169, 170, 171, 172, 173, 174],
    '05-policy': [46, 203, 204, 205, 207, 208, 209, 210, 211, 212, 213, 214, 225],
    '06-attributes': [224, 226, 227, 228, 229, 230, 231, 236, 237, 243, 244, 245, 246, 247, 249],
}

def run(*args):
    return subprocess.check_output(args, cwd=ROOT, text=True, encoding='utf-8')

def main():
    OUT.mkdir(parents=True, exist_ok=True)
    issues = json.loads(run('gh', 'issue', 'list', '--repo', 'ctoth/Qlatt', '--state', 'all', '--limit', '500', '--json', 'number,title,body,state,url,updatedAt'))
    prs = json.loads(run('gh', 'pr', 'list', '--repo', 'ctoth/Qlatt', '--state', 'all', '--limit', '300', '--json', 'number,title,state,mergedAt,url,closingIssuesReferences'))
    (OUT / 'issues-before.json').write_text(json.dumps(issues, indent=2), encoding='utf-8', newline='\n')
    (OUT / 'prs.json').write_text(json.dumps(prs, indent=2), encoding='utf-8', newline='\n')
    lookup = {i['number']: i for i in issues}
    covered = set()
    for group, numbers in GROUPS.items():
        content = []
        for number in numbers:
            issue = lookup.get(number)
            if not issue or issue['state'] != 'OPEN':
                continue
            covered.add(number)
            body = issue['body'].replace('\r', '')
            content.append(f'\n# {number}: {issue["title"]}\n\n{body}\n')
        (OUT / f'{group}.md').write_text('\n'.join(content), encoding='utf-8', newline='\n')
    lines = ['# Backlog source audit inventory', '', f'Checkout: {run("git", "rev-parse", "HEAD").strip()}', '']
    for i in sorted(issues, key=lambda i: i['number']):
        if i['state'] != 'OPEN':
            continue
        refs = set(int(n) for n in re.findall(r'(?<![\w/])#(\d+)', i['body']))
        closed = [f'#{n}' for n in sorted(refs) if n in lookup and lookup[n]['state'] == 'CLOSED']
        paths = re.findall(r'`((?:src|scripts|test|docs|public|crates)/[^`\n]+)`', i['body'])
        missing = []
        for p in paths:
            p = re.sub(r':\d.*$', '', p)
            if not any(c in p for c in '*{} <>|') and not (ROOT / p).exists():
                missing.append(p)
        lines.append(f'- #{i["number"]} {i["title"]}; closed references: {", ".join(closed) or "none"}; absent cited paths (triage only): {", ".join(missing) or "none"}')
    extras = [i['number'] for i in issues if i['state'] == 'OPEN' and i['number'] not in covered]
    lines.extend(['', f'Open issues: {len(covered) + len(extras)}; ungrouped: {extras}'])
    (OUT / 'inventory.md').write_text('\n'.join(lines) + '\n', encoding='utf-8', newline='\n')
    print('\n'.join(lines))

if __name__ == '__main__':
    main()
