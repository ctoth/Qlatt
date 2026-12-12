// Interface feasibility only: observe public method hooks without claiming
// complete production provenance. fastTag and direct mutations bypass setTag.
import nlp from 'compromise/two';
import {readFileSync,writeFileSync} from 'node:fs';
import {tokenize} from './shared.mjs';
const corpus=JSON.parse(readFileSync(new URL('corpus.json',import.meta.url)));
const texts=corpus.cases.map(c=>c[1].replace('[','').replace(']','').toLowerCase());
const snapshot=doc=>doc.json().map(s=>s.terms.map(t=>({text:t.text,implicit:t.implicit,tags:t.tags})));
const baseline=texts.map(text=>snapshot(nlp(text)));
let events=[];
nlp.plugin({mutate(world) {
  const original=world.methods.one.setTag;
  world.methods.one.setTag=function(terms,tag,world,isSafe,reason) {
    const before=terms.map(t=>[...t.tags]);
    const result=original(terms,tag,world,isSafe,reason);
    terms.forEach((t,i)=>events.push({text:t.text,owner:t.owner ?? null,id:t.id,
      reason:reason ?? null,requested:tag,before:before[i],after:[...t.tags]}));
    return result;
  };
}});
let unchanged=0;
for (const [i,text] of texts.entries()) {
  if(JSON.stringify(snapshot(nlp(text)))===JSON.stringify(baseline[i])) unchanged++;
}
const probes=[];
for(const text of corpus.alignment) {
  const canonical=tokenize(text);
  events=[];
  const terms=canonical.map((t,i)=>({text:t.text,normal:t.text.toLowerCase(),pre:'',post:' ',tags:[],owner:`token_${i}`,id:`token_${i}`}));
  const doc=nlp([{terms}]);
  probes.push({text,canonical,output:doc.json(),events});
}
const report={observerOutputParity:{unchanged,total:texts.length},
  note:'setTag hook misses fastTag initial assignments and direct mutations; this is not complete provenance. JSON input avoids string retokenization but contraction processing can create new terms without owner.',probes};
writeFileSync(new URL('integration-results.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({parity:report.observerOutputParity,probes:probes.map(p=>({text:p.text,
  tokens:p.output.flatMap(s=>s.terms).map(t=>({text:t.text,implicit:t.implicit,owner:t.owner})),events:p.events.length}))}));
