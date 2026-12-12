import nlp from 'compromise/two';
import {align} from './shared.mjs';
export function tag(text) {
  const doc = nlp(text);
  doc.compute('penn');
  return align(text, doc.json().flatMap(s => s.terms).map(t => {
    const tags = t.tags;
    const has = s => tags.includes(s);
    const pos = has('QuestionWord') ? 'FUNCTION' : has('Pronoun') ? 'PRON' : has('Determiner') ? 'DET' : has('Conjunction') ? 'CONJ' :
      has('Preposition') ? 'ADP' : has('Auxiliary') || has('Modal') ? 'AUX' : has('Verb') ? 'VERB' :
      has('Adjective') ? 'ADJ' : has('Adverb') || has('Negative') ? 'ADV' : has('Noun') ? 'NOUN' :
      has('Particle') ? 'PART' : 'UNKNOWN';
    return {text:t.text, raw:tags, penn:t.penn, pos,
      implicitValue:t.implicit,
      features:[...tags, ...(pos === 'VERB' && !has('Auxiliary') && !has('Modal') ? ['LexicalVerb'] : []),
        ...(has('Modal') ? ['Auxiliary'] : [])],
      featureSupport:['Auxiliary','LexicalVerb','PresentTense','PastTense','Participle','Infinitive']};
  }));
}
export function trace(text) {
  const lines = [];
  const log = console.log;
  try {
    console.log = (...args) => lines.push(args.map(String).join(' ').replace(/\x1b\[[0-9;]*m/g,''));
    nlp.verbose('tagger');
    tag(text);
  } finally { nlp.verbose(false); console.log = log; }
  return {lines};
}
