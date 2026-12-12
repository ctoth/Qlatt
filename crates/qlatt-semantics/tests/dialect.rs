//! Compatibility regressions for Qlatt's CEL semantics dialect.
//!
//! Every expected value here is the TypeScript reference's result
//! (`createConfiguredEvaluator`, src/semantics/evaluator-factory.ts) for the same
//! expression and context; the corpus-wide comparison is tests/differential.rs.

// Literals are the reference's printed results, some of which equal std constants.
#![allow(clippy::approx_constant)]

use qlatt_semantics::{ErrorKind, LoadError, SemanticsDocument, SemanticsEvaluator, Value};
use serde_json::{json, Value as Json};
use std::sync::Arc;

/// The amplitude domain authored in klatt80-baseline, read from the document
/// itself rather than copied here.
fn klatt_domain() -> serde_json::Map<String, Json> {
    let path = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../public/experiments/klatt80-baseline/semantics.yaml"
    );
    let yaml: serde_yaml::Value =
        serde_yaml::from_str(&std::fs::read_to_string(path).expect("klatt80 semantics"))
            .expect("YAML");
    let constants: Json = serde_json::to_value(&yaml["constants"]).expect("JSON");
    [
        "dbFloorDb",
        "dbCeilingDb",
        "dbPerDoubling",
        "ndbCorBinHz",
        "ndbCorMinHz",
        "ndbCorMaxHz",
        "ndbCor",
        "klsynAmpScale",
        "klsynAmpTable",
    ]
    .into_iter()
    .map(|key| (key.to_string(), constants[key].clone()))
    .collect()
}

fn document(realize: Json, extra_constants: Json) -> Json {
    let mut constants = klatt_domain();
    constants.insert("m".into(), json!({"a": 1}));
    if let Json::Object(extra) = extra_constants {
        constants.extend(extra);
    }
    json!({
        "name": "dialect",
        "params": {"x": {"default": 5.5}, "y": {"default": 2.0}},
        "constants": constants,
        "realize": realize,
    })
}

fn evaluator(document: &Json) -> Result<SemanticsEvaluator, LoadError> {
    SemanticsEvaluator::new(&SemanticsDocument::from_json(document, None)?, 44100.0)
}

/// Evaluate one expression as rule `r` with the given frame inputs.
fn eval(expr: &str, frame: &[(&str, f64)]) -> Result<Value, (ErrorKind, String)> {
    let doc = document(json!({ "r": expr }), json!({}));
    let evaluation = evaluator(&doc)
        .expect("document loads")
        .evaluate(frame.iter().copied());
    if let Some(error) = evaluation.errors.first() {
        return Err((error.kind, error.message.clone()));
    }
    Ok(evaluation.values["r"].clone())
}

fn number(expr: &str, frame: &[(&str, f64)]) -> f64 {
    match eval(expr, frame) {
        Ok(Value::Float(x)) => x,
        other => panic!("{expr}: expected a number, got {other:?}"),
    }
}

fn error_kind(expr: &str, frame: &[(&str, f64)]) -> ErrorKind {
    match eval(expr, frame) {
        Err((kind, _)) => kind,
        other => panic!("{expr}: expected an error, got {other:?}"),
    }
}

fn builtin_error(expr: &str, frame: &[(&str, f64)]) -> String {
    match eval(expr, frame) {
        Err((ErrorKind::Builtin, message)) => message,
        other => panic!("{expr}: expected a builtin error, got {other:?}"),
    }
}

fn bits(x: f64) -> u64 {
    x.to_bits()
}

#[test]
fn mixed_operands_in_both_orders_use_binary64() {
    let x = [("x", 5.5)];
    assert_eq!(number("x + 2", &x), 7.5);
    assert_eq!(number("2 + x", &x), 7.5);
    assert_eq!(number("x - 2", &x), 3.5);
    assert_eq!(number("2 - x", &x), -3.5);
    assert_eq!(number("x * 2", &x), 11.0);
    assert_eq!(number("2 * x", &x), 11.0);
    assert_eq!(number("x / 2", &x), 2.75);
    assert_eq!(number("2 / x", &x), 0.36363636363636365);
    assert_eq!(number("x % 2", &x), 1.5);
    assert_eq!(number("2 % x", &x), 2.0);
    assert_eq!(number("2 * 3.0", &[]), 6.0);
}

#[test]
fn integer_literals_keep_integer_division_but_context_numbers_do_not() {
    // Cross-epic reconciliation fixture pair (#238): 5 / 2 and x / 2 with x = 5.0.
    assert_eq!(number("5 / 2", &[]), 2.0);
    assert_eq!(number("x / 2", &[("x", 5.0)]), 2.5);
    assert_eq!(number("-5 % 3", &[]), -2.0);
    assert_eq!(number("7", &[]), 7.0);
    assert_eq!(error_kind("5 / 0", &[]), ErrorKind::DivisionByZero);
    assert_eq!(error_kind("5 % 0", &[]), ErrorKind::ModuloByZero);
    assert_eq!(
        error_kind("9223372036854775807 + 1", &[]),
        ErrorKind::IntegerOverflow
    );
    assert_eq!(
        error_kind("9223372036854775807 * 2", &[]),
        ErrorKind::IntegerOverflow
    );
}

#[test]
fn double_remainder_truncates_and_double_division_by_zero_is_ieee() {
    assert_eq!(number("x % y", &[("x", 5.5), ("y", 2.0)]), 1.5);
    assert_eq!(number("-5.5 % 2.0", &[]), -1.5);
    assert!(number("x % 0", &[("x", 5.5)]).is_nan());
    assert_eq!(number("x / 0", &[("x", 5.5)]), f64::INFINITY);
    assert_eq!(bits(number("-x", &[("x", 0.0)])), bits(-0.0));
}

#[test]
fn string_concatenation_and_operand_type_errors() {
    assert_eq!(
        eval("'a' + 'b'", &[]),
        Ok(Value::String(Arc::new("ab".to_string())))
    );
    assert_eq!(error_kind("'a' + 1", &[]), ErrorKind::NoSuchOverload);
}

#[test]
fn round_breaks_ties_away_from_zero_without_negative_zero() {
    assert_eq!(number("round(2.5)", &[]), 3.0);
    assert_eq!(number("round(-2.5)", &[]), -3.0);
    assert_eq!(number("round(0.5)", &[]), 1.0);
    assert_eq!(number("round(-0.5)", &[]), -1.0);
    assert_eq!(bits(number("round(-0.4)", &[])), bits(0.0));
    assert_eq!(number("round(x)", &[("x", 0.49999999999999994)]), 0.0);
    assert_eq!(number("floor(-0.5)", &[]), -1.0);
    assert_eq!(bits(number("ceil(-0.5)", &[])), bits(-0.0));
}

#[test]
fn floored_modulo_signs_zero_and_zero_divisor() {
    assert_eq!(number("mod(-1, 12)", &[]), 11.0);
    assert_eq!(number("mod(1, -12)", &[]), -11.0);
    assert_eq!(bits(number("mod(-12, 12)", &[])), bits(0.0));
    assert_eq!(number("mod(1, 1e20)", &[]), 1.0);
    assert_eq!(number("mod(5.5, 2)", &[]), 1.5);
    assert_eq!(builtin_error("mod(1, 0)", &[]), "mod(a, b): zero divisor");
}

#[test]
fn builtins_reject_invalid_inputs_with_the_reference_messages() {
    assert_eq!(
        builtin_error("dbToLinear('a')", &[]),
        "dbToLinear expected finite numeric argument at index 0"
    );
    assert_eq!(
        builtin_error("pow(1)", &[]),
        "pow expected finite numeric argument at index 1"
    );
    assert_eq!(
        builtin_error("sqrt(x)", &[("x", f64::NAN)]),
        "sqrt expected finite numeric argument at index 0"
    );
    assert_eq!(
        builtin_error("min(1, x)", &[("x", f64::INFINITY)]),
        "min expected finite numeric argument at index 1"
    );
    assert_eq!(
        builtin_error("max(x)", &[("x", f64::NAN)]),
        "max expected finite numeric argument at index 0"
    );
    assert_eq!(
        error_kind("pow(1, 2, 3)", &[]),
        ErrorKind::NoMatchingOverload
    );
    assert_eq!(error_kind("nosuch(1)", &[]), ErrorKind::NoMatchingOverload);
    // Variadic registration accepts a second argument the unary function ignores.
    assert_eq!(number("dbToLinear(0, 'ignored')", &[]), 1.0);
}

#[test]
fn numeric_builtins_follow_the_reference_definitions() {
    assert_eq!(number("min(x)", &[("x", 3.0)]), 3.0);
    assert_eq!(number("max(1, x)", &[("x", 3.0)]), 3.0);
    assert_eq!(bits(number("min(0.0, -0.0)", &[])), bits(-0.0));
    assert_eq!(bits(number("max(-0.0, 0.0)", &[])), bits(0.0));
    assert_eq!(number("pow(2, 0.5)", &[]), 1.4142135623730951);
    assert_eq!(number("sqrt(16)", &[]), 4.0);
    assert_eq!(number("abs(-2)", &[]), 2.0);
    assert_eq!(number("exp(1)", &[]), 2.718281828459045);
    assert_eq!(number("log(10)", &[]), 2.302585092994046);
}

#[test]
fn amplitude_builtins_read_the_document_domain() {
    assert_eq!(number("dbToLinear(-72)", &[]), 0.0);
    assert_eq!(number("dbToLinear(-71.9)", &[]), 0.0002469774024174614);
    assert_eq!(number("dbToLinear(96)", &[]), 65536.0);
    assert_eq!(number("dbToLinear(200)", &[]), 65536.0);
    assert_eq!(number("dbToLinearKlsyn(-0.5)", &[]), 0.0);
    assert_eq!(number("dbToLinearKlsyn(13)", &[]), 0.006);
    assert_eq!(number("dbToLinearKlsyn(1000)", &[]), 32.767);
    assert_eq!(number("proximity(49.9)", &[]), 0.0);
    assert_eq!(number("proximity(50)", &[]), 10.0);
    assert_eq!(number("proximity(549.9)", &[]), 1.0);
    assert_eq!(number("proximity(550)", &[]), 0.0);
    assert_eq!(
        number("resonatorMagnitudeDb(500, 500, 60, 44100)", &[]),
        64.34847734421497
    );
    assert_eq!(
        number("resonatorMagnitudeDb(1000, 500, 90, 44100)", &[]),
        36.384212417008264
    );
}

#[test]
fn amplitude_domain_must_be_complete_and_consistent() {
    let mut doc = document(json!({"r": "1"}), json!({}));
    doc["constants"]["ndbCor"] = json!([10, 9, 8]);
    let error = evaluator(&doc).err().expect("inconsistent ndbCor rejected");
    assert_eq!(error.code, "E_SEMANTICS_AMPLITUDE_DOMAIN");

    let mut doc = document(json!({"r": "1"}), json!({}));
    doc["constants"]
        .as_object_mut()
        .unwrap()
        .remove("klsynAmpScale");
    let error = evaluator(&doc).err().expect("partial domain rejected");
    assert_eq!(error.code, "E_SEMANTICS_AMPLITUDE_DOMAIN");

    // A document without any domain loads; only the table builtins fail.
    let doc = json!({"name": "bare", "realize": {"a": "round(2.5)", "b": "dbToLinear(0)"}});
    let evaluation = evaluator(&doc).expect("loads").evaluate([]);
    assert_eq!(evaluation.values["a"], Value::Float(3.0));
    assert_eq!(evaluation.errors.len(), 1);
    assert_eq!(evaluation.errors[0].rule, "b");
    assert_eq!(evaluation.errors[0].kind, ErrorKind::Builtin);
    assert!(evaluation.errors[0]
        .message
        .starts_with("E_SEMANTICS_CONSTANT_REQUIRED"));
}

#[test]
fn missing_fields_and_variables() {
    assert_eq!(error_kind("m.missing", &[]), ErrorKind::NoSuchKey);
    assert_eq!(error_kind("undefinedVar", &[]), ErrorKind::UnknownVariable);
    assert_eq!(number("has(m.missing) ? 1 : 2", &[]), 2.0);
    assert_eq!(number("m.?missing.orValue(3)", &[]), 3.0);
    assert_eq!(number("m.a", &[]), 1.0);
}

#[test]
fn dead_branches_and_logical_operands() {
    assert_eq!(number("true ? 1 : undefinedVar", &[]), 1.0);
    assert_eq!(eval("false && undefinedVar", &[]), Ok(Value::Bool(false)));
    assert_eq!(eval("true || undefinedVar", &[]), Ok(Value::Bool(true)));
    // cel-js absorbs a left error when the right operand decides the result.
    assert_eq!(eval("undefinedVar || true", &[]), Ok(Value::Bool(true)));
    assert_eq!(eval("undefinedVar && false", &[]), Ok(Value::Bool(false)));
    assert_eq!(
        error_kind("undefinedVar || false", &[]),
        ErrorKind::UnknownVariable
    );
    assert_eq!(
        error_kind("undefinedVar && true", &[]),
        ErrorKind::UnknownVariable
    );
    assert_eq!(
        error_kind("x || undefinedVar", &[]),
        ErrorKind::UnknownVariable
    );
    // A non-bool operand: absorbed on the left, rejected on the right.
    assert_eq!(eval("x || true", &[("x", 5.5)]), Ok(Value::Bool(true)));
    assert_eq!(
        error_kind("true && x", &[("x", 5.5)]),
        ErrorKind::NoSuchOverload
    );
    assert_eq!(
        error_kind("false || x", &[("x", 5.5)]),
        ErrorKind::NoSuchOverload
    );
    assert_eq!(
        error_kind("x ? 1 : 2", &[("x", 1.0)]),
        ErrorKind::NoSuchOverload
    );
    // A failed left operand with a non-bool right operand reports the right
    // operand's type (cel-js lib/operators.js `_logicalOp`), not the left error.
    assert_eq!(
        error_kind("undefinedVar || x", &[("x", 5.5)]),
        ErrorKind::NoSuchOverload
    );
    assert_eq!(
        error_kind("undefinedVar && x", &[("x", 5.5)]),
        ErrorKind::NoSuchOverload
    );
    assert_eq!(
        error_kind("m.missing || x", &[("x", 5.5)]),
        ErrorKind::NoSuchOverload
    );
}

#[test]
fn mixed_comparisons() {
    let x = [("x", 5.0)];
    assert_eq!(eval("x < 6", &x), Ok(Value::Bool(true)));
    assert_eq!(eval("6 < x", &x), Ok(Value::Bool(false)));
    assert_eq!(eval("x == 5", &x), Ok(Value::Bool(true)));
    assert_eq!(eval("5 == x", &x), Ok(Value::Bool(true)));
    assert_eq!(eval("x == 'a'", &x), Ok(Value::Bool(false)));
}

#[test]
fn ordering_comparisons_follow_ecmascript_relational_semantics() {
    // cel-js binds `<` etc. to JavaScript `a < b` (lib/overloads.js): NaN
    // compares false, int/double compares exactly, strings by UTF-16 units.
    let nan = [("x", f64::NAN)];
    assert_eq!(eval("x < 6", &nan), Ok(Value::Bool(false)));
    assert_eq!(eval("6 >= x", &nan), Ok(Value::Bool(false)));
    assert_eq!(eval("x > 0.5 && true", &nan), Ok(Value::Bool(false)));
    assert_eq!(eval("x != x", &nan), Ok(Value::Bool(true)));
    assert_eq!(
        eval("9007199254740993 > x", &[("x", 9007199254740992.0)]),
        Ok(Value::Bool(true))
    );
    assert_eq!(eval("x <= 3", &[("x", 3.0)]), Ok(Value::Bool(true)));
    assert_eq!(eval("'a' < 'b'", &[]), Ok(Value::Bool(true)));
    assert_eq!(eval("'\u{1F600}' < '\u{FFFF}'", &[]), Ok(Value::Bool(true)));
    assert_eq!(eval("true > false", &[]), Ok(Value::Bool(true)));
    assert_eq!(
        error_kind("x < 'a'", &[("x", 1.0)]),
        ErrorKind::NoSuchOverload
    );
}

#[test]
fn dependency_cycles_are_rejected_with_the_reference_message() {
    let doc = document(
        json!({"a": {"expr": "b", "deps": ["b"]}, "b": {"expr": "a", "deps": ["a"]}}),
        json!({}),
    );
    let error = evaluator(&doc).err().expect("cycle rejected");
    assert_eq!(error.code, "E_SEMANTICS_DEPENDENCY");
    assert_eq!(error.message, r#"cycle: Cyclic dependency, node was:"a""#);

    let doc = document(json!({"s": {"expr": "s", "deps": ["s"]}}), json!({}));
    let error = evaluator(&doc).err().expect("self cycle rejected");
    assert_eq!(error.message, r#"cycle: Cyclic dependency, node was:"s""#);
}

#[test]
fn evaluation_order_matches_the_reference_sort() {
    let order = |realize: Json| -> Vec<String> {
        evaluator(&document(realize, json!({})))
            .expect("loads")
            .evaluation_order()
            .map(str::to_string)
            .collect()
    };
    assert_eq!(
        order(json!({
            "a": "1", "b": {"expr": "c", "deps": ["c"]}, "c": "1", "d": "1",
            "e": {"expr": "b + x", "deps": ["b", "x"]}
        })),
        ["d", "a", "c", "b", "e"]
    );
    assert_eq!(
        order(json!({
            "z": {"expr": "y + w", "deps": ["y", "w"]}, "y": "1",
            "w": {"expr": "y", "deps": ["y"]}, "q": "2"
        })),
        ["q", "y", "w", "z"]
    );
}

#[test]
fn constants_shadow_inputs_and_failed_rules_keep_their_prior_value() {
    // Reference: values {x: 3, k: 4, a: 13}, errors [{name: x, ...}].
    let doc = json!({
        "name": "doc",
        "params": {"x": {"default": 1}, "k": {"default": 2}},
        "constants": {"k": 10},
        "realize": {"a": {"expr": "k + x", "citations": ["c"]}, "x": {"expr": "nosuch"}}
    });
    let evaluation = evaluator(&doc)
        .expect("loads")
        .evaluate([("x", 3.0), ("k", 4.0)]);
    assert_eq!(evaluation.values["a"], Value::Float(13.0));
    assert_eq!(evaluation.values["k"], Value::Float(4.0));
    assert_eq!(evaluation.values["x"], Value::Float(3.0));
    assert_eq!(evaluation.errors.len(), 1);
    assert_eq!(evaluation.errors[0].rule, "x");
    assert_eq!(evaluation.errors[0].kind, ErrorKind::UnknownVariable);
    assert_eq!(evaluation.provenance.len(), 1);
    assert_eq!(evaluation.provenance[0].subject, "realize:a");
    assert_eq!(evaluation.provenance[0].citations, ["c"]);
}

#[test]
fn realized_values_feed_later_rules_and_inputs_pass_through() {
    let doc = json!({
        "name": "doc",
        "params": {"F0": {"default": 100}, "AV": {"default": 0}},
        "realize": {
            "double": {"expr": "F0 * 2", "deps": []},
            "quad": {"expr": "double * 2", "deps": ["double"]}
        }
    });
    let evaluation = evaluator(&doc).expect("loads").evaluate([("F0", 110.0)]);
    assert_eq!(evaluation.values["quad"], Value::Float(440.0));
    assert_eq!(evaluation.values["AV"], Value::Float(0.0));
    assert_eq!(evaluation.values["sampleRate"], Value::Float(44100.0));
}

#[test]
fn declared_ranges_are_diagnosed_not_clamped() {
    let doc = json!({
        "name": "doc",
        "params": {"AV": {"default": 0, "range": [0, 80], "diagnoseRange": true}},
        "realize": {"out": "AV"}
    });
    let evaluation = evaluator(&doc).expect("loads").evaluate([("AV", 90.0)]);
    assert_eq!(evaluation.values["out"], Value::Float(90.0));
    assert_eq!(evaluation.diagnostics.len(), 1);
    assert_eq!(evaluation.diagnostics[0].code, "W_SEMANTICS_PARAM_RANGE");
    assert_eq!(evaluation.diagnostics[0].name, "AV");
    assert!(
        evaluator(&doc)
            .unwrap()
            .evaluate([("AV", f64::NAN)])
            .diagnostics
            .len()
            == 1
    );
}

#[test]
fn unparseable_expressions_are_rejected_at_load_with_their_source() {
    let doc = document(json!({"bad": "1 +"}), json!({}));
    let error = evaluator(&doc).err().expect("parse error rejected");
    assert_eq!(error.code, "E_SEMANTICS_EXPRESSION");
    assert_eq!(error.path, "/realize/bad/expr");
}
