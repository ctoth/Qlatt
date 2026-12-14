// Selection-probe tokenizer, not a proposed production tokenizer. Preserves
// apostrophes/hyphens inside words and exposes punctuation as separate items.
export function tokenize(text) {
  return [...text.matchAll(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*|[^\s]/gu)]
    .map(m => ({text: m[0], start: m.index, end: m.index + m[0].length}));
}
export function coarse(tag) {
  if (['PRON','DET','ADP','SCONJ','CCONJ','CONJ','PART'].includes(tag)) return 'FUNCTION';
  return tag === 'AUX' ? 'VERB' : tag === 'PROPN' ? 'NOUN' : tag;
}
export function penn(tag) {
  if (/^NN/.test(tag)) return 'NOUN';
  if (/^VB/.test(tag) || tag === 'MD') return 'VERB';
  if (/^JJ/.test(tag)) return 'ADJ';
  if (/^RB/.test(tag) || tag === 'WRB') return 'ADV';
  if (['PRP','PRP$','WP','WP$'].includes(tag)) return 'PRON';
  if (['DT','PDT','WDT'].includes(tag)) return 'DET';
  if (tag === 'IN') return 'ADP'; // Native IN also includes subordinators; retain raw output.
  if (tag === 'CC') return 'CONJ';
  if (['TO','RP','POS'].includes(tag)) return 'PART';
  return tag;
}
// Ordered surface alignment cannot confuse repeated spellings. Unalignable or
// implicit terms stay visible and are never silently counted as aligned.
export function align(text, tokens) {
  let cursor = 0;
  return tokens.map(token => {
    if (!token.text) return {...token, start: null, end: null, implicit: true};
    const start = text.indexOf(token.text, cursor);
    if (start < 0) return {...token, start: null, end: null};
    cursor = start + token.text.length;
    return {...token, start, end: cursor};
  });
}
