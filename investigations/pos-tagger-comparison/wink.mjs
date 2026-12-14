import wink from 'wink-nlp';
import model from 'wink-eng-lite-web-model';
import {align} from './shared.mjs';
const nlp = wink(model, ['sbd','pos']);
export function tag(text) {
  const tokens = [];
  nlp.readDoc(text).tokens().each(t => {
    const pos = t.out(nlp.its.pos);
    tokens.push({text:t.out(nlp.its.value), raw:pos, pos,
      features:pos === 'AUX' ? ['Auxiliary'] : pos === 'VERB' ? ['LexicalVerb'] : [],
      featureSupport:['Auxiliary','LexicalVerb']});
  });
  return align(text, tokens);
}
