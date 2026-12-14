"""Close #225 only after preserving and checking the audited original body."""
import json
import pathlib
import subprocess

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / 'notes' / 'backlog-audit-2026-09-09'
def gh(*args):
    return subprocess.check_output(['gh', *args, '--repo', 'ctoth/Qlatt'], cwd=ROOT, text=True, encoding='utf-8')

before = next(i for i in json.loads((OUT / 'issues-before.json').read_text(encoding='utf-8')) if i['number'] == 225)
current = json.loads(gh('issue', 'view', '225', '--json', 'body,state'))
assert current['state'] == 'OPEN'
assert current['body'].replace('\r', '').rstrip() == before['body'].replace('\r', '').rstrip()
body = before['body'].replace('\r', '').rstrip() + '''

## Source audit disposition (2026-09-09)

The reported behavior is not reproducible at master ad9c73d5968e3491e98e9cccf7979703900e2e4e. After the switch, the common numeric scalar block always executes `resolved = roundValue(numericResolved)` before updateNestedValue. Therefore max/min on a declared millisecond scalar already round, including when no floor/cap changes the value. Inspecting the switch alone missed that common block.

Runtime probe against the unchanged production engine:
- max(5, 10.6), unit ms -> 11; unit dB -> 10.6.
- min(20, 10.4), unit ms -> 10; unit dB -> 10.4.

Evidence: [common scalar resolution](https://github.com/ctoth/Qlatt/blob/ad9c73d5968e3491e98e9cccf7979703900e2e4e/src/declarative-frontend/hrg/rule-engine.ts#L1055), with the existing fixture construction in test/hrg-scalar-policy.test.ts. The reusable audit probe is retained locally in scripts/probe-backlog-scalars.ts; no production code was changed.

Close as not planned because there is no remaining rounding repair here. #229 must preserve existing per-effect rounding during any fold/composition refactor, including max/min and non-ms controls; a separate probe shows multiplication order is observable under rounding. This closure does not resolve #229's design.
'''
path = OUT / 'issue-225-disposition.md'
path.write_text(body, encoding='utf-8', newline='\n')
gh('issue', 'edit', '225', '--body-file', str(path))
gh('issue', 'close', '225', '--reason', 'not planned')
actual = json.loads(gh('issue', 'view', '225', '--json', 'body,state,stateReason'))
assert actual['state'] == 'CLOSED' and actual['stateReason'] == 'NOT_PLANNED'
assert actual['body'].replace('\r', '').rstrip() == body.rstrip()
(OUT / 'issue-225-closed.json').write_text(json.dumps(actual, indent=2), encoding='utf-8', newline='\n')
print('Closed and verified #225 as not planned: reported bug disproved on unchanged master.')
