# Native binding contract

This is the registration checklist for #85. The generated report lists every
rule-catalog name and accepted arity, including currently unused names; the
construct matrix lists every call actually found, including raw YAML macros.
Definitions below are normative for matching this checkout, with the linked
production sources resolving edge cases. They are **requirements**, not a claim
that the spike implements all these functions.

## Value and execution boundary

Context numbers are binary64, including values that serialize as JSON integers.
CEL integer literals retain integer arithmetic; the reference coerces integer
results to host numbers (recursively in graph evaluation). Mixed `int`/`double`
`+ - * / %` convert the integer operand to binary64. Double `%` is truncating
remainder. Do not globally change integer literals to doubles: `5 / 2` is `2`.
String/list `+` remains concatenation. Missing fields throw unless protected by
`has`, short circuiting, optional access, or a name-based accessor. Null is
distinct from absent. The production evaluators enable optional types and
heterogeneous aggregate literals.

References: [semantics evaluator](../../src/semantics/cel-evaluator.ts),
[rule evaluator](../../src/declarative-frontend/cel-expressions.ts), and
[host contract](../../docs/host-contract.md#4-semantics-evaluation).
The spike transports JSON values only; it does not test proxy-backed HRG identity,
non-finite result transport, or every CEL error precedence case.

## Numeric functions

The semantics binding validates every supplied argument as a finite number after
converting CEL integers. Wrong types/non-finite inputs are errors. Its rest-arg
registration exposes arities 1 and 2; `pow` requires both inputs, while unary
implementations use the first. `resonatorMagnitudeDb` has arity 4, `floor`, `ceil`,
`round` arity 1, and `mod` arity 2. Preserve this reference boundary, including
the distinction from the graph bindings below.

| Name | Definition |
| --- | --- |
| `dbToLinear(db)` | Zero at/below the document's `dbFloorDb`; otherwise `2 ** (min(db, dbCeilingDb) / dbPerDoubling)`. |
| `dbToLinearKlsyn(db)` | Zero for negative db; clamp `floor(db)` to the amplitude table bounds, then multiply the indexed value by `klsynAmpScale`. |
| `proximity(delta)` | Zero outside `[ndbCorMinHz, ndbCorMaxHz)`; otherwise `ndbCor[floor((delta-ndbCorMinHz)/ndbCorBinHz)]`. |
| `resonatorMagnitudeDb(evalFreq, poleFreq, poleBW, sampleRate)` | Let `r=exp(-pi*poleBW/sampleRate)`, `t=2*pi*poleFreq/sampleRate`, `w=2*pi*evalFreq/sampleRate`. Set `d1=(cos(w)-r*cos(t))²+(sin(w)-r*sin(t))²`, `d2=(cos(w)-r*cos(t))²+(sin(w)+r*sin(t))²`; return `10*log10(1/(d1*d2))`. |
| `min`, `max` | Semantics and graph take the minimum/maximum of validated numeric arguments. The graph accepts one list or 1–4 positional arguments, converts CEL integers to JS numbers and requires every value to be a finite number. Empty input yields positive/negative infinity respectively. The graph result-normalization layer rejects non-finite results. |
| `pow(x,y)` | `x ** y`. |
| `sqrt(x)`, `exp(x)`, `abs(x)`, `log(x)` | Square root, natural exponential, absolute value, natural logarithm, respectively; use binary64/ECMAScript Math domain behavior. Graph wrappers first use ECMAScript Number conversion; semantics wrappers require finite numeric inputs. |
| `floor(x)`, `ceil(x)` | Greatest integer ≤ x / least integer ≥ x. Require finite numeric inputs in both catalogs. |
| `round(x)` | Nearest integer, halves away from zero; normalize zero to positive zero. Require finite numeric input. |
| `mod(a,b)` | Require finite numeric inputs, reject zero divisor; compute truncating remainder, add divisor only for a nonzero remainder with different sign, normalize zero to positive zero. |

Load amplitude tables/domains from the owning semantics document; `ndbScale` is
data, not a function. Validate table length against the declared domain.
Formula sources and implementations:
[builtin-functions.ts](../../src/builtin-functions.ts) (Klatt 1980, klsyn88,
Lin 1995), [registration](../../src/semantics/register-builtins.ts).
Do not copy an assumed generic dB conversion into a native host.

## String, collection, and presence functions

Source: [cel-expressions.ts](../../src/declarative-frontend/cel-expressions.ts).
String conversion means ECMAScript `String`; `lower` means ECMAScript lowercase,
not ASCII-only folding. See host contract section 4 for substring coercion.

| Name | Definition |
| --- | --- |
| `isTrue(obj,field)` | True only for a non-null object whose string-named property is exactly boolean true; otherwise false. |
| `lower(x)` | Lowercase the string conversion of x. |
| `get(obj,field,fallback)` | Return own, non-null, non-undefined property named by String(field); otherwise fallback. Preserve false, zero and empty string. |
| `split(s,separator)` | ECMAScript literal split; retain empty parts. Empty separator splits UTF-16 code units. |
| `substring(s,start[,end])` | ECMAScript substring: finite numeric indices truncated and clamped to UTF-16 length; end defaults to length; swap reversed endpoints; exclude end. |
| `concat(a,b[,c[,d]])` | All-list inputs concatenate one level; otherwise concatenate string conversions without a separator. |
| `matches(s,pattern)` | ECMAScript RegExp(pattern), no flags; search anywhere. Invalid regex is an error. This global function differs from Rust's receiver-style regex builtin. |
| `regexReplace(s,pattern,replacement,flags)` | ECMAScript String.replace(RegExp(pattern,flags), replacement), including capture substitutions, first/global replacement, and invalid-regex errors. |
| `regexSplit(s,pattern)` | ECMAScript String.split(RegExp(pattern)), including captured delimiters. |
| `literalPattern(values)` | Require a nonempty list of nonempty strings. Escape each regex metacharacter, join alternatives with `\|`; reject invalid inputs. |
| `contains(container,candidate)` | For string containers, substring search for String(candidate); for arrays, JS includes(candidate); otherwise false. Object identity must be preserved. |
| `merge(a,b)` | Shallow merge of plain objects; ignore non-objects, right properties win. |
| `has(field)` | CEL presence macro; distinguish absent from present-null. It must avoid evaluating a missing field as an ordinary eager function argument. |
| `size(x)` | List/map element count; reference CEL string size counts Unicode code points. Rust 0.14.5's tested string size counts UTF-8 bytes, requiring a compatibility binding. |
| `double(x)`, `string(x)` | CEL conversion, not the ECMAScript coercion used inside custom string functions. Conversion errors propagate. |
| `xs.map(x,expr)` / `xs.map(x,predicate,expr)` | CEL lexical binding; transform each element, optionally filtering before transformation. Nested scopes must not capture each other's x. |
| `xs.filter(x,predicate)` | Preserve matching elements in source order. |
| `xs.all(x,predicate)`, `xs.exists(x,predicate)`, `xs.exists_one(x,predicate)` | Every / any / exactly one element satisfies the predicate, with CEL comprehension semantics. |
| `xs.join([separator])` | Join string elements, default separator empty; reject non-string elements. |
| `s.startsWith(prefix)`, `s.endsWith(suffix)` | Literal prefix/suffix comparison. |

Native regex registration alone does not establish ECMAScript parity. Fixtures
include lookahead, replacement captures, captured split delimiters, literal
escaping, and a supplementary Unicode character. See also the existing
[normalization host operations](../../docs/host-contract.md#text-normalization-actions-and-cel-operations).

## HRG context functions

Source of truth: [buildEvaluationContext](../../src/declarative-frontend/hrg/rule-engine.ts).
These require a selected relation, active item selection, transaction, inventory,
parameters, and provenance collector. Use stable item IDs with shared identity;
return item views, not detached copies. All feature reads and relation/association
navigation must register the same versioned transaction dependencies as the
reference. Missing navigation targets return null unless specified otherwise.

| Name | Normative behavior |
| --- | --- |
| `ahead(source[,n])`, `behind(source[,n])` | Resolve source in active selection; return item at offset ±trunc(n), default 1; out-of-range/unresolved source returns null. Preserve the reference numeric coercion in the behind wrapper. |
| `total(relation)` | Count active items in the named relation; unknown string relation throws `E_RELATION_UNKNOWN`; non-string returns 0. |
| `target(phoneme)` | Materialize from selected frontend inventory, flatten params into the returned frozen target. Missing inventory throws `E_HRG_INVENTORY_REQUIRED`; preserve inventory fallback diagnostics and dependency. |
| `foldSource(text,start,replacements,unlisted,punctuation)` | Visit source code points in order. Apply NFKD to each, remove combining marks (Unicode M), lowercase and substitute an own entry from the letter map if present. Concatenate the results. Emit one `NORMALIZATION_UNSUPPORTED_CHARACTER` warning with the original character and UTF-16 offset from start if any result character matches the unlisted pattern outside the declared punctuation. Invalid arguments or non-string replacements throw `E_NORMALIZATION_FOLD`. |
| `vocabulary(table,key)` | Require string names and a present string-valued entry in params.maps. Missing/invalid lookup emits and throws `E_VOCABULARY_LOOKUP`; successful lookup emits normalization_vocabulary_lookup with resource origin, citations and parents. |
| `assoc(source,name)` | Active association targets in stored order, omitting inactive target items; invalid source/name returns empty list. Depend on examined association writes. |
| `midpoint(source)` | `at_ratio(source,0.5)`. |
| `at_ratio(source,ratio)` | Return `{leftMarkId,rightMarkId,ratio}` from source temporal anchor; finite numeric ratio required; unresolved source/anchor yields null. Do not clamp the ratio. |
| `at_sync(markId)` | String ID yields `{leftMarkId:markId,rightMarkId:markId,ratio:0}`, otherwise null. |
| `at_offset(markId,ms)` | Same as at_sync plus finite Number(ms) offsetMs, otherwise null. |
| `prev_point(relation)` | Last active item of named relation, or null; read its temporal-anchor dependency. |
| `look_back_where(source,maxSteps,expr)` | Scan backward, excluding source, at most trunc(Number(maxSteps)) items. Evaluate CEL condition with current=candidate plus source, candidate, signed scan_offset. First match wins; invalid/nonpositive bound returns null. |
| `look_ahead_where(source,maxSteps,expr)` | `look_back_where` scanning forward; signed scan_offset is positive. |
| `look_back_pred(source,maxSteps,name)`, `look_ahead_pred(source,maxSteps,name)` | Same bounded scan backward/forward using a named predicate; non-string name returns null. |
| `count_back_pred(source,maxSteps,stop,count)`, `count_ahead_pred(source,maxSteps,stop,count)` | Scan backward/forward from source (excluded) at most trunc(Number(maxSteps)) items, binding current=candidate plus source, candidate and signed scan_offset. Stop before counting at the first item matching predicate `stop`; count items matching predicate `count`. Unresolved source, nonfinite bound or non-string predicate names return 0. |
| `params_of(item)` | The rule parameters as the item's parameter scope gives them ([parameter-scope.ts](../../src/declarative-frontend/hrg/parameter-scope.ts)), reading its scope feature through the transaction. |
| `number_phonemes(digits,form)` | Phonemic text for a whole number in one of `NUMBER_PHONEMIC_FORMS`, from the selected LTS table's number phone lists ([number-phonemic-text.ts](../../src/g2p/number-phonemic-text.ts)). Non-string inputs, unknown form, missing LTS context or an unreadable number emit and throw `E_NUMBER_PHONEMES`; success emits `normalization_number_composed` provenance. |
| `find_within_word(source,condition[,direction])` | Scan excluding source while SylStructure word identity matches. Default ahead; behind reverses; both scans ahead first then behind. Return first condition match. |
| `path(source,path)` | Navigate from the selected relation's node (fallback first node) using [hrg/path.ts](../../src/declarative-frontend/hrg/path.ts). Preserve R:relation switches, parent/daughter/sibling links, feature reads, and navigation dependencies. Missing target yields null; terminal missing feature can be undefined. |
| `span_ms(left,right)` | Inclusive finite-duration sum between selection indices, swapping reversed endpoints; unresolved endpoint returns 0. |
| `trajectory_control_windows(trajectory,durationMs)` | Pure projection per [trajectory-control-windows.ts](../../src/declarative-frontend/trajectory-control-windows.ts): parse finite trajectory points, scale times to duration, form midpoint-valued piecewise windows, union boundaries rounded to 0.001 ms and merge equal adjacent fields. Invalid/no points or nonpositive duration returns empty list. That implementation is the normative algorithm, including untimed tails and boundary clamping. |
| `word_count()` | Active Word relation count. |
| `phone_count()` | Active Segment count excluding selected inventory silence symbol. |
| `clause_phone_count()` | Count non-silence selected items in the maximal run around current bounded by silence. |
| `count_word_vowels()` | Count inventory nucleus types among current word's SylStructure segments; absent word gives 0. |
| `cluster_position_in_word()` | Number of preceding consecutive non-nucleus segments in the structural word; current nucleus, missing source or missing word gives 0. |
| `word_run_has_primary_stress()` | Any stress==1 in the maximal contiguous selected run sharing current.word and bounded by silence; adjacent equal spellings intentionally share a run. |
| `word_has_metrical_stress()` | Any structural word segment whose latest stress write has tag metrical_stress; register read dependencies. |
| `is_first_primary_stress_in_word_run()` | Current stress==1 and no earlier stress==1 in the contiguous word run; false for silence/missing source. |
| `is_last_in_word_run()` | Current non-silence exists and next selected item is absent, silence, or has a different word string. |
| `phrase_terminal_punctuation()` | First nonempty punctuationSymbol on a silence item at/after current; empty string if none. |
| `syllable_index()` | Zero-based structural syllable index within word, null if ancestry absent. |
| `syllable_role()` | onset/nucleus/coda relative to the first inventory nucleus in the structural syllable, or null if unresolved. |
| `syllable_position_in_word()` | only/initial/final/medial according to structural syllable index, or null if unresolved. |

## Authored functions and host operations

Noncatalog calls in the report (`tn_*`, `dectalk_same_word`,
`has_voiced_formants`) are authored nonrecursive macros. Their normative bodies
and source locations are retained in input.json. Expand them with the existing
[macro contract](../../src/declarative-frontend/cel-macros.ts) after resolving
includes/inheritance and before validating CEL. They are not Rust function
registrations. Preserve expanded citations on the consuming rule.

`expand_text`, regex recognition, source-span propagation, ordered phases,
restart policy, atomic HRG writes and pronunciation are host operations, not CEL
builtins. The native evaluator does not own them. #142/#143 operations are covered
by the host-contract normalization section and the expression/regex fixtures;
their complete HRG execution is outside this evaluator spike.
