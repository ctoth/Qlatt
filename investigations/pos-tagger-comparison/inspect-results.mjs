import {readFileSync} from 'node:fs';
const results=JSON.parse(readFileSync(new URL('results.json',import.meta.url)));
for (const [name,result] of Object.entries(results.candidates)) {
  console.log(name);
  for (const c of result.cases.filter(c=>c.mode==='lowercase' && (!c.correct || (c.feature && !c.featureCorrect))))
    console.log(JSON.stringify({id:c.id,text:c.text,expected:c.expected,feature:c.feature,raw:c.actual?.raw,pos:c.actual?.pos,features:c.actual?.features}));
  console.log('alignment',JSON.stringify(result.alignments.filter(a=>!a.exactLexicalOwnership).map(a=>({text:a.text,tokens:a.tokens.map(t=>({text:t.text,implicit:t.implicitValue,start:t.start,end:t.end}))}))));
  console.log('traces',JSON.stringify(result.traces));
}
