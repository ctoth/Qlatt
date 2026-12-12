## Problem
`docs/attribute-model.md` decision 8 carries where-provenance (Buneman, Khanna & Tan 2001) as a document span through every compile step. No such span exists. `src/yaml-loader.ts` parses with `js-yaml` `load`, which returns plain objects with no positions. `src/declarative-frontend/rule-pack.ts` tracks origin per file only (`MAP_ORIGINS`, `RULE_ORIGINS` hold a file label per rule and per map). A validator error names a key path; a provenance record names a rule id and a file. Neither can say which line a number came from, and after `extends`, `include`, and macro expansion nothing records which file's value won.

## Naming
A document span is `{ role, key path, line, column, end line, end column }` in one loaded YAML document. It is one of four coordinate systems that shared the word "span" until 2026-09-08; `docs/frontend-document-model.md` decision 9 fixes the four names (document span, source span, anchor, interval). #164 and #156 were reworded accordingly.

## Decision
1. Add the `yaml` package (eemeli) and parse with `parseDocument` plus `LineCounter`. `js-yaml` stays until golden output is byte-identical under the new parser for every bundled rulepack, experiment, and policy document, then is removed. Both parsers target YAML 1.2 core; any document whose value differs between them is fixed in the document, not papered over in the loader.
2. Spans live in a side index keyed by document role and key path, not on the parsed objects. Parsed documents stay plain objects, so `graphDigest` and replay digests are untouched.
3. Spans survive composition. After `extends` and `include`, the winning source's span is kept per key path. After macro expansion (`cel-macros.ts`), an expanded expression carries the call-site span with the macro body's span as its parent. `MAP_ORIGINS` and `RULE_ORIGINS` are replaced by the span index; a rule's origin is the span of its declaration.
4. Consumers. Every validator diagnostic carries the span of the offending node and prints it as `<path>:<line>:<col>`. The explain tool prints the span of the rule and of each cited literal that produced a value. Decision records do not gain a field; the explain tool joins decision id to span through the compile-time index, so record shape and digests are unchanged.
5. The checked rulepack of attribute-model decision 9 includes the span index, so a native host reports the same locations.

## Acceptance
- A loader test asserts line and column for a nested mapping key, a block-sequence element, and a flow-sequence element in a fixture document.
- `E_RULE_FIELD_UNKNOWN`, `E_PHONEME_UNKNOWN`, `E_CEL_INVALID`, and `E_POLICY_LITERAL_CRITICAL` messages include `<path>:<line>:<col>`; existing validator tests assert the suffix.
- A child frontend that overrides one policy value through `extends` reports the child's span for that key and the parent's span for an untouched sibling key.
- A rule expression that calls a macro reports the call-site span, with the macro body span reachable as its parent.
- `npm run explain -- "hello world" --why <id>` prints the span of the matched rule and of every cited literal in its value expression.
- `npm run test:golden` byte-identical; replay digests unchanged; `js-yaml` removed from `package.json`.

Related: #91 (stage provenance), #95 (explain tool), #99 (explainability docs). Reference: `docs/attribute-model.md` decision 8, `docs/frontend-document-model.md` decision 9. Effort: M.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

src/yaml-loader.ts currently calls loadYaml(source) without an explicit schema. Pin actual parser versions/options and compare parsed values/types across all documents instead of assuming parser defaults are identical. With yaml.parseDocument, inspect document.errors before toJS; parse recovery must never turn malformed input into valid configuration or optional absence (#251). Cover aliases/merge keys, duplicate keys, multiline scalars and key versus value spans. Spans need stable document/resource identity in addition to role/key path (#248); role alone is not unique across includes. Preserve both macro call-site and definition spans (#227), and document the decision-to-compiled-expression join so explain can find literal origins without relying on ephemeral object identity. See https://eemeli.org/yaml/#documents for parser error behavior.
