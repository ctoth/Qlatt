import nlp from 'compromise/two';
import wink from 'wink-nlp';
import model from 'wink-eng-lite-web-model';
const w = wink(model, ['sbd', 'pos']);
for (const text of ["They record the record.", "She's read it.", "I have finished my work.", "I have a bicycle.", "I know that she left."]) {
  const doc = nlp(text);
  doc.compute('penn');
  console.log(JSON.stringify({text, compromise: doc.json(), internal: doc.docs}, (k,v) => v instanceof Set ? [...v] : v));
  const wd = w.readDoc(text);
  console.log(JSON.stringify({wink: wd.tokens().out(w.its.detail)}));
}
