// Explicit publication step, not part of comparison/evaluation commands.
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
function gh(args) {
  const r=spawnSync('gh',args,{encoding:'utf8'});
  if(r.status!==0) throw Error(r.stderr || r.error?.message || 'gh failed');
  return r.stdout;
}
let body=JSON.parse(gh(['issue','view','65','--repo','ctoth/Qlatt','--json','body'])).body;
const original=body;
const marker='## Selected tagger (comparison completed 2026-09-08)';
if(body.includes(marker)) throw Error('Selection already published; inspect live issue before another edit.');
const selection=`${marker}

Use **Compromise 14.16.0, the \`compromise/two\` build**, through a pinned, instrumented adapter over canonical Tokens. Reuse its existing tagger rather than first building a homegrown tagger or porting the whole library to CEL. Qlatt-specific tag projection, contextual corrections, homograph selection and prosodic classification remain cited YAML/CEL. This explicitly refines the earlier requirement that all POS inference itself execute inside our rule engine.

Comparison used a corpus frozen before candidate execution: 72 marked-occurrence diagnostic cases and 16 alignment probes, no tagging-rule/lexicon tuning. Lowercase broad-class results: Compromise **67/72**, winkNLP 2.4.0 + wink-eng-lite-web-model 1.8.1 **63/72**, Natural 8.1.1 Brill **49/72**. The 32-case homograph subset was 27, 28 and 15 respectively; Compromise does not win every subset. Requested tense/auxiliary features were supplied correctly in 10/14, 5/14 and 4/14 probes respectively; absent feature support counts as unsatisfied. These are selection diagnostics, not general POS or pronunciation accuracy and not the held-out release set. Function subclasses merge for broad scoring; UD PART versus Penn/adverb for negation is harmonized, with raw outputs retained.

All three built for browsers without Node polyfills and matched Node outputs on 72/72 cases. Compromise's measured bundle was **123,983 bytes gzip (121 KiB)**, versus wink's 1,028,143 and Natural's 676,818. Local warm Chrome sentence times were approximately 0.231ms, 0.019ms and 0.011ms; Compromise is slower but small and sufficiently fast in this short-sentence probe. Environment: Node 22.18.0, Chrome 152.0.7977.66, Windows/Ryzen 9 5950X. No cross-device performance claim.

Compromise supports pre-tokenized JSON and retained supplied owner IDs for ordinary/repeated words, but contraction expansion creates replacement terms without those IDs. An observer on its public setTag method preserved outputs on 72/72 cases, but misses fastTag and direct tag-set mutations. **The chosen implementation therefore requires ownership propagation and complete structured instrumentation, not a console-log parser or a final-tag-only wrapper.** Cover lexical initialization, contextual refinement, implicit expansion, removals/conflicts, and fallback; expose actual source rule/table entries and context parents. Preserve the upstream algorithm's order and isolate the adapter from frontend policy. A maintained patch/pinned source dependency may be necessary; a new general plugin registry is not.

Known misses retained: noun/verb bow, adjectival minute and present, noun can/will, past/participial read, and lexical can after modal can. The library expands she's read as she is read in the probe. Never equate the presence of a tag with resolution of a homograph. Its fixed heuristic confidence values are not calibrated probabilities, and default-noun outcomes must become explicit unresolved/fallback evidence. Same-POS lead/bow still need pronunciation-specific context.

Source audit found MIT in Compromise and wink package LICENSE files. Natural declares MIT at package level but its Brill_POS_Tagger.js, Lexicon.js and RuleSet.js contain GPL notices; do not assume the manifest resolves that discrepancy. This is an observed distribution concern, not a claim about the Brill algorithm.

Comparison scripts, local lockfile, frozen corpus, raw results, browser results, interface probe and detailed rationale were prepared in \`investigations/pos-tagger-comparison/\` (local artifacts; not yet committed). Corpus SHA-256: \`919518685137266770ae8d681e2e9ecdf1828c81a2f5bd2a49f314d122308ca5\`. Production integration remains to be implemented. This corpus is now development/regression material; author a separate held-out release set.

`;
const old='- Declare POS/context phases, tag vocabulary, lexical candidates, grammatical features, and contextual rules in included frontend-owned YAML/CEL. Use existing loader, CEL/macros, HRG transactions, and rule scheduling; no second interpreter or runtime plugin registry.';
const replacement='- Declare POS/context phase selection, output tag vocabulary/projection, grammatical features, lexical overrides, and Qlatt-specific contextual rules in included frontend-owned YAML/CEL. Use the selected pinned Compromise /two implementation for upstream tagging through the instrumented adapter described above; preserve its algorithm order rather than duplicate its inference in CEL. Use existing loader, CEL/macros, HRG transactions, and scheduling for Qlatt rules; add no general runtime plugin registry.';
if(!body.includes(old) || !body.includes('## Sources and model limits')) throw Error('Issue changed; expected grooming text missing.');
body=body.replace(old,replacement).replace('## Sources and model limits',selection+'## Sources and model limits');
body=body.replace('1. Lexical analysis representation, schema, candidate/context rules, and canonical identity handoff.',
  '1. Pinned Compromise /two adapter, complete tag-decision instrumentation, lexical analysis schema, and canonical identity handoff including contractions.');
const path=fileURLToPath(new URL('issue-65-updated.md',import.meta.url));
writeFileSync(new URL('issue-65-before-selection.md',import.meta.url),original);
writeFileSync(path,body);
gh(['issue','edit','65','--repo','ctoth/Qlatt','--body-file',path]);
const confirmed=JSON.parse(gh(['issue','view','65','--repo','ctoth/Qlatt','--json','body'])).body;
if(confirmed.replaceAll('\r\n','\n')!==readFileSync(path,'utf8').replaceAll('\r\n','\n')) throw Error('Published body differs');
console.log('Updated and verified https://github.com/ctoth/Qlatt/issues/65');
