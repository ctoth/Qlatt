import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)));
const corpusBytes=readFileSync(new URL('corpus.json',import.meta.url));
const hash=createHash('sha256').update(corpusBytes).digest('hex');
assert.equal(hash,'919518685137266770ae8d681e2e9ecdf1828c81a2f5bd2a49f314d122308ca5');
const corpus=JSON.parse(corpusBytes),results=read('results.json'),browser=read('browser-results.json');
assert.equal(results.corpusSha256,hash);
for(const [name,r] of Object.entries(results.candidates)) {
  assert.equal(r.cases.length,2*corpus.cases.length);
  for(const mode of ['lowercase','original']) {
    const rows=r.cases.filter(c=>c.mode===mode);
    assert.equal(new Set(rows.map(c=>c.id)).size,corpus.cases.length);
    for(const c of rows) {
      assert.ok(c.actual,`${name} ${c.id}: target missing`);
      assert.equal(c.text.slice(c.actual.start,c.actual.end).toLowerCase(),c.target.toLowerCase());
      if(c.featureCorrect) assert.equal(c.featureAvailable,true);
    }
    assert.equal(r.summary[mode].correct,rows.filter(c=>c.correct).length);
  }
  assert.equal(r.alignments.length,corpus.alignment.length);
  assert.equal(browser.candidates[name].parity,true);
  assert.equal(browser.candidates[name].caseCount,corpus.cases.length);
}
assert.deepEqual(read('integration-results.json').observerOutputParity,{unchanged:72,total:72});
console.log('Verified frozen corpus, complete target alignment/accounting, Node/browser parity, and observer parity.');
