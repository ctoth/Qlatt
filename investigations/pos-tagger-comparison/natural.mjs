// Import runtime classes directly, excluding Natural's unrelated NLP modules.
import BrillPOSTagger from 'natural/lib/natural/brill_pos_tagger/lib/Brill_POS_Tagger.js';
import Lexicon from 'natural/lib/natural/brill_pos_tagger/lib/Lexicon.js';
import RuleSet from 'natural/lib/natural/brill_pos_tagger/lib/RuleSet.js';
import {tokenize, penn} from './shared.mjs';
const lexicon = new Lexicon('EN', 'NN', 'NNP');
const tagger = new BrillPOSTagger(lexicon, new RuleSet('EN'));
export function tag(text) {
  const input = tokenize(text);
  return tagger.tag(input.map(t => t.text)).taggedWords.map((t,i) => ({
    ...input[i], raw: t.tag, pos: penn(t.tag),
    features: [t.tag === 'MD' ? 'Auxiliary' : t.tag === 'VBD' ? 'PastTense' : t.tag === 'VBN' ? 'Participle' :
      ['VBP','VBZ'].includes(t.tag) ? 'PresentTense' : t.tag === 'VB' ? 'Infinitive' : ''],
    featureSupport: ['PresentTense','PastTense','Participle','Infinitive', ...(t.tag === 'MD' ? ['Auxiliary'] : [])],
  }));
}
export function trace(text) {
  const input = tokenize(text).map(t => t.text);
  const sentence = tagger.tagWithLexicon(input);
  const events = input.map((word,index) => ({index, word, candidates: lexicon.tagWord(word),
    initial: sentence.taggedWords[index].tag,
    fallback: !lexicon.lexicon[word] && !lexicon.lexicon[word.toLowerCase()]}));
  // Observe the original rule objects in exactly the production loop order.
  for (let i = 0; i < input.length; i++) for (const rule of tagger.ruleSet.getRules()) {
    const before = sentence.taggedWords[i].tag;
    rule.apply(sentence, i);
    const after = sentence.taggedWords[i].tag;
    if (before !== after) events.push({index:i, rule:rule.key(), before, after});
  }
  return {events, sameOutput: JSON.stringify(sentence) === JSON.stringify(tagger.tag(input))};
}
