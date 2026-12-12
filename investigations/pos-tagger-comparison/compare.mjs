import {readFileSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import os from 'node:os';
import {coarse, tokenize} from './shared.mjs';
const source = readFileSync(new URL('corpus.json', import.meta.url));
const corpus = JSON.parse(source);
const results = {corpusSha256:createHash('sha256').update(source).digest('hex'),
  node:process.version, platform:process.platform, cpu:os.cpus()[0].model,
  generated:new Date().toISOString(), candidates:{}};
for (const name of ['natural','compromise','wink']) {
  const start = performance.now();
  const module = await import(`./${name}.mjs`);
  const importMs = performance.now() - start;
  const cases = [];
  for (const mode of ['lowercase','original']) for (const [index,entry] of corpus.cases.entries()) {
    const [group,marked,expected,feature] = entry;
    const match = marked.match(/\[([^\]]+)\]/);
    const targetStart = match.index;
    const targetEnd = targetStart + match[1].length;
    let text = marked.replace('[','').replace(']','');
    if (mode === 'lowercase') text = text.toLowerCase();
    const tokens = module.tag(text);
    const actual = tokens.find(t => t.start === targetStart && t.end === targetEnd);
    cases.push({id:index+1, group, mode, text, target:match[1], targetStart, expected,
      feature:feature ?? null, actual:actual ?? null,
      strictCoarseCorrect:!!actual && coarse(actual.pos) === coarse(expected),
      // UD calls negation 'not' PART; Penn/Compromise use adverb/negative.
      // Preserve the original gold and raw strict result; don't count this
      // documented tagset convention as a linguistic error.
      correct:!!actual && (coarse(actual.pos) === coarse(expected) ||
        (match[1].toLowerCase() === 'not' && expected === 'ADV' && actual.pos === 'PART')),
      featureAvailable:feature ? actual?.featureSupport.includes(feature) ?? false : null,
      featureCorrect:feature ? actual?.features.includes(feature) ?? false : null,
      tokens});
  }
  const alignments = corpus.alignment.map(text => {
    const tokens = module.tag(text);
    const canonical = tokenize(text);
    const lexical = canonical.filter(t => /[\p{L}\p{N}]/u.test(t.text));
    return {text, canonical, tokens,
      exactLexicalOwnership: lexical.every(c => tokens.filter(t => t.start === c.start && t.end === c.end).length === 1) &&
        !tokens.some(t => t.implicit || t.start === null),
      unaligned:tokens.filter(t => t.start === null).length};
  });
  const texts = corpus.cases.map(e => e[1].replace('[','').replace(']','').toLowerCase());
  for (const text of texts) module.tag(text); // One warmup pass.
  const samples = [];
  for (let repeat = 0; repeat < 10; repeat++) {
    const begin = performance.now();
    for (const text of texts) module.tag(text);
    samples.push((performance.now()-begin)/texts.length);
  }
  samples.sort((a,b)=>a-b);
  const summary = {};
  for (const mode of ['lowercase','original']) {
    const rows = cases.filter(c=>c.mode===mode);
    summary[mode] = {correct:rows.filter(c=>c.correct).length,total:rows.length,
      featuresCorrect:rows.filter(c=>c.featureCorrect).length,featuresTotal:rows.filter(c=>c.feature).length,
      featuresAvailable:rows.filter(c=>c.featureAvailable).length,
      groups:Object.fromEntries([...new Set(rows.map(c=>c.group))].map(group => {
        const g=rows.filter(c=>c.group===group); return [group,{correct:g.filter(c=>c.correct).length,total:g.length}];
      }))};
  }
  results.candidates[name] = {importMs,medianMsPerSentence:samples[5],samples,summary,
    exactAlignmentCases:alignments.filter(a=>a.exactLexicalOwnership).length,alignments,
    traces:module.trace ? ['They record the record.', 'They glorp every morning.'].map(text=>({text,...module.trace(text)})) : null,
    cases};
  console.log(name, JSON.stringify({importMs,msPerSentence:samples[5],summary,alignment:results.candidates[name].exactAlignmentCases}));
}
writeFileSync(new URL('results.json',import.meta.url),JSON.stringify(results,null,2)+'\n');
