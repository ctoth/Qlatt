//! Value transport between JSON documents and CEL.
//!
//! Context numbers are binary64 (host contract section 4): every JSON number,
//! including one written as an integer, becomes a CEL double, as it is a
//! JavaScript number in the reference. Only CEL integer literals and integer
//! arithmetic produce CEL ints.

use cel::objects::{Key, Map};
use cel::Value;
use serde_json::{json, Value as Json};
use std::collections::HashMap;
use std::sync::Arc;

pub fn json_to_value(value: &Json) -> Value {
    match value {
        Json::Null => Value::Null,
        Json::Bool(b) => Value::Bool(*b),
        Json::Number(n) => Value::Float(n.as_f64().unwrap_or(f64::NAN)),
        Json::String(s) => Value::String(Arc::new(s.clone())),
        Json::Array(items) => Value::List(Arc::new(items.iter().map(json_to_value).collect())),
        Json::Object(entries) => {
            let map: HashMap<Key, Value> = entries
                .iter()
                .map(|(key, value)| (Key::String(Arc::new(key.clone())), json_to_value(value)))
                .collect();
            Value::Map(Map { map: Arc::new(map) })
        }
    }
}

/// The reference coerces a CEL int result to a host number (`coerceResult` in
/// src/semantics/cel-evaluator.ts); nested values are left as they are.
pub fn coerce_result(value: Value) -> Value {
    match value {
        Value::Int(i) => Value::Float(i as f64),
        other => other,
    }
}

/// Fixture encoding of one binary64. JSON has no non-finite numbers and no
/// negative zero, so those are tagged; every other number is a JSON number.
pub fn encode_f64(x: f64) -> Json {
    if x.is_nan() {
        json!({"$f64": "NaN"})
    } else if x == f64::INFINITY {
        json!({"$f64": "Infinity"})
    } else if x == f64::NEG_INFINITY {
        json!({"$f64": "-Infinity"})
    } else if x == 0.0 && x.is_sign_negative() {
        json!({"$f64": "-0"})
    } else {
        json!(x)
    }
}

pub fn decode_f64(value: &Json) -> Option<f64> {
    if let Some(x) = value.as_f64() {
        return Some(x);
    }
    match value.get("$f64")?.as_str()? {
        "NaN" => Some(f64::NAN),
        "Infinity" => Some(f64::INFINITY),
        "-Infinity" => Some(f64::NEG_INFINITY),
        "-0" => Some(-0.0),
        _ => None,
    }
}

/// Fixture encoding of a CEL value, matching `encodeValue` in
/// scripts/semantics-differential.ts: doubles as [`encode_f64`], CEL ints as
/// `{"$int": "<decimal>"}`, CEL uints as `{"$uint": "<decimal>"}`, map keys in
/// sorted order.
pub fn encode_value(value: &Value) -> Json {
    match value {
        Value::Null => Json::Null,
        Value::Bool(b) => Json::Bool(*b),
        Value::Float(x) => encode_f64(*x),
        Value::Int(i) => json!({"$int": i.to_string()}),
        Value::UInt(u) => json!({"$uint": u.to_string()}),
        Value::String(s) => Json::String(s.as_ref().clone()),
        Value::List(items) => Json::Array(items.iter().map(encode_value).collect()),
        Value::Map(map) => {
            let mut entries: Vec<(String, Json)> = map
                .map
                .iter()
                .map(|(key, value)| (key_string(key), encode_value(value)))
                .collect();
            entries.sort_by(|a, b| a.0.cmp(&b.0));
            Json::Object(entries.into_iter().collect())
        }
        other => json!({"$unsupported": format!("{other:?}")}),
    }
}

fn key_string(key: &Key) -> String {
    match key {
        Key::String(s) => s.as_ref().clone(),
        Key::Int(i) => i.to_string(),
        Key::Uint(u) => u.to_string(),
        Key::Bool(b) => b.to_string(),
    }
}
