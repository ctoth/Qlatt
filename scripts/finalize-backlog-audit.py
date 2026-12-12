"""Apply final source corrections and verify/report the complete grooming batch."""
import json
import pathlib
import subprocess
import runpy

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / 'notes/backlog-audit-2026-09-09'
GROUPS = runpy.run_path(str(ROOT / 'scripts/audit-open-issues.py'))['GROUPS']
ADDITIONS = runpy.run_path(str(ROOT / 'scripts/groom-backlog.py'))['ADDITIONS']
REPO = 'ctoth/Qlatt'

def gh(*args):
    return subprocess.check_output(['gh', *args, '--repo', REPO], cwd=ROOT, text=True, encoding='utf-8')

def write(path, text):
    path.write_text(text, encoding='utf-8', newline='\n')

def correct(number, transform):
    live = json.loads(gh('issue', 'view', str(number), '--json', 'body,state'))
    original = live['body'].replace('\r', '')
    assert live['state'] == 'OPEN'
    revised = transform(original)
    path = OUT / f'issue-{number}-published.md'
    write(path, revised)
    if revised != original:
        check = json.loads(gh('issue', 'view', str(number), '--json', 'body,state'))
        assert check['body'].replace('\r', '') == original and check['state'] == 'OPEN'
        gh('issue', 'edit', str(number), '--body-file', str(path))
    verified = json.loads(gh('issue', 'view', str(number), '--json', 'body,state'))
    assert verified['body'].replace('\r', '') == revised
    print(f'Final correction verified #{number}', flush=True)

def memo(body):
    heading = '### Demand evaluation and value-cache completion'
    if heading in body:
        return body
    return body.rstrip() + '''

### Demand evaluation and value-cache completion
Decision 8 in docs/attribute-model.md also requires demand-driven, memoized attribute values. This is not already delivered by the backend: src/semantics/cel-evaluator.ts caches parsed expressions and topological-evaluator.ts caches evaluation order but executes realization rules for each evaluation. The frontend compiled-callback cache is likewise not a value cache.

This issue owns completion of that adopted evaluator contract as well as accumulation. Before implementation, specify the requested-attribute entry point, versioned ordered-stage identity from #227/#229, cache lifetime, and invalidation for feature, topology, association, temporal and failed-lookup dependencies. Preserve transaction rollback/replay and required diagnostics/decision records when demand changes evaluation order. A cache hit must retain dependency evidence; it must not manufacture a new linguistic decision or omit ancestry. Keep caches isolated between utterances and immutable checked-artifact versions.

Acceptance must demonstrate repeated reads reuse a value, relevant committed writes invalidate it, unrelated writes preserve it where the dependency contract permits, rollback cannot expose speculative values, and provenance-enabled and disabled execution agree numerically. Compare full requested-output traces with the same-stage uncached reference. A generic accumulator alone does not complete decision 8. Coordinate the contract with #241; do not make the independent baseline track-to-audio host #89 wait for this frontend delivery.
'''

def parent(body):
    body = body.replace('#206 was closed by #220; its remaining rounding asymmetry is #225.', '#206 was closed by #220. #225 was closed as not planned after a source/runtime probe showed max/min already share millisecond rounding.')
    note = 'Demand-driven value memoization is part of #230, alongside its generic accumulator; compiled-expression and topological-order caches do not satisfy that requirement.'
    if note not in body:
        body = body.rstrip() + '\n\n' + note + '\n'
    return body

def pos(body):
    body = body.replace('Preserve the single Utterance and the opt-in source-recognition handoff introduced by PR #158.', 'Preserve the single Utterance and canonical source-recognition handoff introduced by PR #158 and subsequently integrated into normal normalization.')
    body = body.replace('Both legacy and opt-in normalization paths must work.', 'Cover the current canonical normalization path and supported programmatic input entry points; do not reintroduce a retired legacy normalization path.')
    body = body.replace('#143 owns normalization expansion and terminal-word-to-Token handoff. Coordinate that interface; the full #38 migration is not a prerequisite.', '#143 and the #38 normalization migration are delivered. Consume the current normalization expansion and terminal-word-to-Token handoff; these are existing interfaces, not future implementation blockers.')
    return body

UNCHANGED = {
48: 'Decision pending: retire legacy KlattSynth while preserving useful fixtures, or retain it as a documented reference. No disposition presumed.',
65: 'Corrected canonical normalization integration; Compromise selection remains the existing approved decision. #41 owns candidate preservation.',
74: 'Package umbrella remains applicable. Existing resource/pairing owners #248/#76 and inheritance #251/#252 avoid a second packaging abstraction.',
78: 'Existing URL/file transport contract remains applicable; discovery supplies a base URL, #248 supplies portable identity, #251 resolves inheritance.',
89: 'Baseline native prototype remains independent of frontend migration; #258 now owns remaining model coverage.',
119: 'Accessible harness decomposition remains bounded; controls.js and harness state/runtime supply the existing migration surface.',
124: 'Diagnostics/spectrogram run ownership remains bounded; coordinate lifecycle #122 and current diagnostic subscriptions.',
132: 'CEL exists rewrite remains a local equivalent transformation of DECtalk duration lookahead; preserve predicates, citations and timing.',
134: 'CEL get migration remains bounded by equivalent missing/default semantics and existing burst field templates.',
160: 'Rate-reference normalization remains policy-owned; current rate intentionally has no clamp.',
164: 'Existing lowering transition/time diagnostics scope remains valid; integrate with #243-#247 rather than duplicate Frame provenance.',
165: 'Pre-encoding clipping diagnostics remain distinct from acoustic validity. Existing lint script is untracked locally, not proof of delivery.',
173: 'Contextual accent selection depends on #65 analysis output; POS-to-prosody policy remains frontend-owned.',
174: 'Syntax-based phrasing needs explicit syntactic analysis; POS tags alone do not satisfy it.',
203: 'Existing design audit correctly owns the single-formant-bank classification; no unsupported generalization selected here.',
205: 'Required syllabification tables and fallback removal remain current; downstream #63 requires reliable syllable roles.',
208: 'Inline marker syntax, emphasis and affect precedence remain current policy work in input parsing.',
209: 'LTS character categories and boundary policy remain current declarative migration work; resource acquisition also belongs to #141.',
210: 'Analysis policy remains shared owner for voicing/silence/warning definitions; #60 cannot independently invent acoustic thresholds.',
212: 'Existing design audit owns Direction Track rate composition, not a new global rate clamp.',
213: 'Input citation attribution remains owning-resource work; preserve local-to-global affect ancestry.',
214: 'Current dictionary/clitic/morphology/LTS ordering remains hardcoded; existing policy issue is the correct owner.',
228: 'Event-row Frame plan remains adopted; #243-#247 provide bounded slices. Periodic wording correction is assigned to #243.',
229: 'Decision pending: per-effect rounding makes duration multiplication order-dependent (1*0.5*1.5 gives 2, reversed gives 1). No commutative fold approved.',
238: 'Semantics differential execution remains bounded; JS-number/CEL-integer distinction and prepared resources are explicit prerequisites.',
239: 'Pure string/collection/ECMAScript regex parity remains separate from transaction-aware HRG bindings.',
240: 'Transaction-aware HRG CEL bindings remain prerequisite to checked native graph execution, not native transcription.',
241: 'Checked graph-to-frame/provenance parity remains separate from text construction #250; consumes #230 evaluator contract.',
242: 'Native benchmark remains after validated execution; cannot gate browser Frame migration in a dependency cycle.',
244: 'Finalized clock isolation and parameter copying remain bounded after #243.',
245: 'Transition/control-window precedence remains bounded after Frame foundation; coordinate #231 duration accounting.',
246: 'F0 sampling/controller migration remains bounded; #66 adds supported named model generation separately.',
247: 'Affect projection and lowering deletion remain last Frame migration slice, preserving diagnostics and neutral output.',
250: 'Existing design/handoff issue owns native text-to-typed-graph delivery slices; graph execution alone does not complete native TTS.',
253: 'Existing three-generation component spike remains the bounded proof after resource/validation contracts; no second component system added.',
}

def main():
    correct(230, memo)
    correct(226, parent)
    correct(65, pos)
    ledger = json.loads((OUT / 'publication.json').read_text(encoding='utf-8'))
    ledger['updated'] = sorted(set(ledger['updated']) | {65})
    write(OUT / 'publication.json', json.dumps(ledger, indent=2) + '\n')
    after = json.loads(gh('issue', 'list', '--state', 'all', '--limit', '500', '--json', 'number,title,body,state,url,updatedAt'))
    write(OUT / 'issues-after.json', json.dumps(after, indent=2) + '\n')
    live = {i['number']: i for i in after}
    for number in ledger['updated']:
        expected = (OUT / f'issue-{number}-published.md').read_text(encoding='utf-8')
        assert live[number]['body'].replace('\r', '') == expected, number
    assert live[225]['state'] == 'CLOSED'
    assert all(live[n]['state'] == 'OPEN' for n in [257, 258])
    before = json.loads((OUT / 'issues-before.json').read_text(encoding='utf-8'))
    originals = {i['number']: i for i in before if i['state'] == 'OPEN'}
    lines = ['# Qlatt backlog source audit — 2026-09-09', '',
        'Audited master/local HEAD: `ad9c73d5968e3491e98e9cccf7979703900e2e4e`.', '',
        f'Reviewed all {len(originals)} originally open issues. Updated {len(ledger["updated"])} existing bodies, closed #225 as not planned, opened #257 and #258. Final remote bodies verified against saved published copies.', '',
        '## Readiness and limits', '',
        'This is source-backed grooming, not an implementation certification. Scientific model changes retain explicit source/calibration prerequisites; this pass inspected repository paper notes, not every primary-paper passage. Implementation gates must run in each candidate checkout. No production code or tracked documentation was changed by this audit.', '',
        '- #48 and #229 await user decisions requested during grooming; their bodies were left unchanged.',
        '- #230 explicitly owns demand evaluation, value-cache invalidation and cache-hit provenance required by the adopted attribute model.',
        '- #236 has PR #255; #243 has PR #256; #99 has PR #104. Continue those deliveries rather than duplicate them.',
        '- Native baseline #89 consumes tracks independently of frontend migration; #258 covers the remaining shipped models. #250 owns native text construction.',
        '- Resource placement uses standard URLs and adapters under #78/#248, shared inheritance #251 and validation #252. ESM module resolution alone does not supply native resource preparation.',
        '- #257 supplies the missing shared-renderer forwarding of already-supported speaker and Direction Track options.', '',
        '## Runtime evidence', '',
        '`scripts/probe-backlog-scalars.ts` ran against unchanged current source: max yields ms=11/non-ms=10.6; min yields ms=10/non-ms=10.4. Both already round millisecond fields. Ordered multiplication yields 2 versus 1 in the reversed case, disproving an automatic equivalence to a commutative product fold.', '',
        '## Per-issue disposition', '']
    for group, numbers in GROUPS.items():
        lines.extend([f'### {group}', ''])
        for n in numbers:
            assert n in originals
            status = 'Updated' if n in ledger['updated'] else 'Retained after review'
            detail = UNCHANGED.get(n, ADDITIONS.get(n, ''))
            if n == 46:
                detail = 'Marked delivered scalar-policy child #206 complete with PR #220; remaining policy children retain ownership.'
            if n == 225:
                status, detail = 'Closed: not planned', 'Common post-operation rounding already handles min/max; source and runtime probe contradict the reported defect.'
            assert detail, n
            detail = detail.replace('@render_options@', '#257').replace('@native_matrix@', '#258')
            lines.extend([f'**[#{n}]({originals[n]["url"]}) — {status}: {originals[n]["title"]}**', '', detail, ''])
    lines.extend(['## New work', '', '- [#257](https://github.com/ctoth/Qlatt/issues/257): supported frontend option forwarding through shared rendering backends.', '- [#258](https://github.com/ctoth/Qlatt/issues/258): native track-to-audio conformance beyond the baseline.', '',
        '## Evidence files', '', 'Before/after snapshots, per-issue published bodies, the publication ledger, and #225 closure evidence are alongside this report. `scripts/audit-open-issues.py`, `scripts/groom-backlog.py`, `scripts/close-disproved-scalar-issue.py`, and `scripts/finalize-backlog-audit.py` make the inspection and publication checks reviewable. Unrelated dirty/untracked workspace content was preserved.', ''])
    write(OUT / 'report.md', '\n'.join(lines))
    print(f'Verified {len(ledger["updated"])} updated issues; report covers {len(originals)} original issues; {sum(i["state"] == "OPEN" for i in after)} now open.', flush=True)

if __name__ == '__main__':
    main()
