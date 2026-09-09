//! Dialect experiment for Qlatt #85, not a production evaluator.
//! Contract: docs/host-contract.md section 4 and the TypeScript reference evaluators.
use cel::parser::Parser;
use cel::{Context, ExecutionError, Program, Value};
use serde_json::{json, Value as Json};
use std::{env, fs};

// JSON integers represent JS numbers in Qlatt contexts, hence CEL doubles.
fn js_numbers(value: &Json) -> Json {
    match value {
        Json::Number(n) => json!(n.as_f64().expect("JSON number")),
        Json::Array(items) => Json::Array(items.iter().map(js_numbers).collect()),
        Json::Object(items) => Json::Object(
            items
                .iter()
                .map(|(k, v)| (k.clone(), js_numbers(v)))
                .collect(),
        ),
        other => other.clone(),
    }
}

fn numeric(value: &Value) -> Result<f64, ExecutionError> {
    let result = match value {
        Value::Int(n) => *n as f64,
        Value::Float(n) => *n,
        other => return Err(ExecutionError::unsupported_target_type(other.clone())),
    };
    if result.is_finite() {
        Ok(result)
    } else {
        Err(ExecutionError::function_error(
            "numeric",
            "expected finite number",
        ))
    }
}

fn mixed_add(a: Value, b: Value) -> Result<Value, ExecutionError> {
    // Preserve CEL integer arithmetic. Only the mixed overload is an extension.
    if let (Value::Int(a), Value::Int(b)) = (&a, &b) {
        return a
            .checked_add(*b)
            .map(Value::Int)
            .ok_or_else(|| ExecutionError::function_error("qlattAdd", "integer overflow"));
    }
    Ok(Value::Float(numeric(&a)? + numeric(&b)?))
}

fn floored_mod(a: Value, b: Value) -> Result<Value, ExecutionError> {
    // docs/host-contract.md section 4; same remainder correction as builtinMod.
    let (a, b) = (numeric(&a)?, numeric(&b)?);
    if b == 0.0 {
        return Err(ExecutionError::function_error("mod", "zero divisor"));
    }
    let remainder = a % b;
    Ok(Value::Float(if remainder == 0.0 {
        0.0
    } else if remainder.signum() == b.signum() {
        remainder
    } else {
        remainder + b
    }))
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let input: Json = serde_json::from_str(&fs::read_to_string(
        env::args().nth(1).ok_or("expected audit input JSON path")?,
    )?)?;
    let compilation: Vec<Json> = input["expressions"]
        .as_array()
        .ok_or("expressions")?
        .iter()
        .map(|entry| {
            let expression = entry["expression"].as_str().unwrap();
            let result = Parser::new().enable_optional_syntax(true).parse(expression);
            json!({"id": entry["id"], "compiled": result.is_ok(),
                "default_compiled": Program::compile(expression).is_ok(),
                "error": result.err().map(|e| e.to_string())})
        })
        .collect();
    let probes: Vec<Json> = input["probes"]
        .as_array()
        .ok_or("probes")?
        .iter()
        .map(|probe| {
            let result = (|| -> Result<Json, String> {
                let mut context = Context::default();
                for (key, value) in probe["context"].as_object().unwrap() {
                    context
                        .add_variable(key, js_numbers(value))
                        .map_err(|e| e.to_string())?;
                }
                // A separate mode proves host registration works without claiming
                // that these Qlatt functions are native CEL builtins.
                if probe["bindings"] == "spike" {
                    context.add_function("qlattAdd", mixed_add);
                    context.add_function("mod", floored_mod);
                    context.add_function("round", |x: f64| -> f64 {
                        let result = x.round();
                        if result == 0.0 {
                            0.0
                        } else {
                            result
                        }
                    });
                }
                let program = Parser::new()
                    .enable_optional_syntax(true)
                    .parse(probe["expression"].as_str().unwrap())
                    .map_err(|e| e.to_string())?;
                context
                    .resolve(&program)
                    .map_err(|e| e.to_string())?
                    .json()
                    .map_err(|e| e.to_string())
            })();
            match result {
                Ok(value) => json!({"id": probe["id"], "value": value}),
                Err(error) => json!({"id": probe["id"], "error": error}),
            }
        })
        .collect();
    println!(
        "{}",
        serde_json::to_string_pretty(
            &json!({"crate": "cel", "version": "0.14.5", "compilation": compilation, "probes": probes})
        )?
    );
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mixed_binding_preserves_integer_results_and_validates_types() {
        assert_eq!(
            mixed_add(Value::Int(1), Value::Int(2)).unwrap(),
            Value::Int(3)
        );
        assert_eq!(
            mixed_add(Value::Float(1.5), Value::Int(2)).unwrap(),
            Value::Float(3.5)
        );
        assert!(mixed_add(Value::Int(i64::MAX), Value::Int(1)).is_err());
        assert!(mixed_add(Value::Null, Value::Int(1)).is_err());
        assert!(mixed_add(Value::Float(f64::INFINITY), Value::Int(1)).is_err());
    }

    #[test]
    fn modulo_sign_zero_and_large_divisor_match_contract() {
        for (a, b, expected) in [(-1.0, 12.0, 11.0), (1.0, -12.0, -11.0), (1.0, 1e20, 1.0)] {
            assert_eq!(
                floored_mod(Value::Float(a), Value::Float(b)).unwrap(),
                Value::Float(expected)
            );
        }
        let Value::Float(zero) = floored_mod(Value::Int(-12), Value::Int(12)).unwrap() else {
            panic!("expected double")
        };
        assert_eq!(zero.to_bits(), 0.0_f64.to_bits());
        assert!(floored_mod(Value::Int(1), Value::Int(0)).is_err());
    }

    #[test]
    fn context_transport_preserves_javascript_number_type_recursively() {
        let mut context = Context::default();
        context
            .add_variable("obj", js_numbers(&json!({"xs": [2]})))
            .unwrap();
        assert_eq!(
            Program::compile("obj.xs[0]")
                .unwrap()
                .execute(&context)
                .unwrap(),
            Value::Float(2.0)
        );
    }

    #[test]
    fn configured_parser_supports_optional_syntax() {
        let expression = "{}.?missing.orValue(0)";
        assert!(Program::compile(expression).is_err());
        let ast = Parser::new()
            .enable_optional_syntax(true)
            .parse(expression)
            .unwrap();
        assert_eq!(Context::default().resolve(&ast).unwrap(), Value::Int(0));
        assert!(Parser::new()
            .enable_optional_syntax(true)
            .parse("has({}.?missing)")
            .is_err());
    }

    #[test]
    fn registered_binding_is_used_by_real_interpreter() {
        let mut context = Context::default();
        context.add_function("qlattAdd", mixed_add);
        assert_eq!(
            Program::compile("qlattAdd(1.5, 2)")
                .unwrap()
                .execute(&context)
                .unwrap(),
            Value::Float(3.5)
        );
        // Control: a registered named function does not change native operators.
        assert!(Program::compile("1.5 + 2")
            .unwrap()
            .execute(&context)
            .is_err());
    }
}
