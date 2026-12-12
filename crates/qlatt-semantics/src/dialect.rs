//! Qlatt's CEL numeric dialect over cel-rust 0.14.5.
//!
//! Reference: src/semantics/cel-evaluator.ts, which configures cel-js 8.0.0 with
//! mixed `int`/`double` overloads for `+ - * / %` (the integer operand converts
//! to binary64) and `double % double` as the truncating remainder (#47). CEL
//! integer literals keep integer arithmetic: `5 / 2` is `2`, overflow and zero
//! divisors are errors. Context numbers are doubles, so `x / 2` is `2.5`.
//! Contract: docs/host-contract.md section 4; audit:
//! investigations/cel-prototype-rust/report.md (#85).
//!
//! cel-rust resolves arithmetic operators inside its interpreter and never
//! consults registered overloads for them, so each parsed `_+_`, `_-_`, `_*_`,
//! `_/_` and `_%_` call is renamed to a registered `@qlatt_*` helper. The
//! ordering operators `<`, `<=`, `>`, `>=` are renamed too: cel-js binds them to
//! ECMAScript `a < b` (lib/overloads.js), so NaN compares false, an int and a
//! double compare exactly, and strings compare by UTF-16 code units, where
//! cel-rust rejects NaN and compares UTF-8 bytes. Both
//! operands are still resolved left to right before the helper runs, as the
//! operator would resolve them, so evaluation and error order are unchanged.
//! Short-circuit operators and the conditional keep cel-rust's lazy
//! evaluation; only the right operand of `&&`/`||` is wrapped, because cel-js
//! rejects a non-bool right operand even when the left operand failed
//! (lib/operators.js `_logicalOp`), where cel-rust would report the left error.
//! Node ids are kept, so the adapted program still identifies the authored
//! expression's nodes.

use crate::error::{qlatt_error, ErrorKind};
use cel::common::ast::{operators, CallExpr, EntryExpr, Expr, IdedExpr};
use cel::extractors::Arguments;
use cel::{Context, ExecutionError, Value};
use std::cmp::Ordering;
use std::collections::HashSet;
use std::sync::Arc;

const ADD: &str = "@qlatt_add";
const SUBTRACT: &str = "@qlatt_subtract";
const MULTIPLY: &str = "@qlatt_multiply";
const DIVIDE: &str = "@qlatt_divide";
const REMAINDER: &str = "@qlatt_remainder";
const LOGICAL_OPERAND: &str = "@qlatt_logical_operand";
const LESS: &str = "@qlatt_less";
const LESS_EQUALS: &str = "@qlatt_less_equals";
const GREATER: &str = "@qlatt_greater";
const GREATER_EQUALS: &str = "@qlatt_greater_equals";

/// Adapt a parsed expression and collect the names it calls as global
/// functions (an undeclared one is reported as an unmatched overload, as
/// cel-js reports it, not as an unknown variable).
pub(crate) fn lower(expr: IdedExpr) -> (IdedExpr, HashSet<String>) {
    let mut called = HashSet::new();
    let lowered = lower_node(expr, &mut called);
    (lowered, called)
}

fn lower_node(mut node: IdedExpr, called: &mut HashSet<String>) -> IdedExpr {
    node.expr = match node.expr {
        Expr::Call(mut call) => {
            call.target = call
                .target
                .map(|target| Box::new(lower_node(*target, called)));
            call.args = call
                .args
                .into_iter()
                .map(|arg| lower_node(arg, called))
                .collect();
            if call.target.is_none() && call.args.len() == 2 {
                let renamed = match call.func_name.as_str() {
                    operators::ADD => Some(ADD),
                    operators::SUBSTRACT => Some(SUBTRACT),
                    operators::MULTIPLY => Some(MULTIPLY),
                    operators::DIVIDE => Some(DIVIDE),
                    operators::MODULO => Some(REMAINDER),
                    operators::LESS => Some(LESS),
                    operators::LESS_EQUALS => Some(LESS_EQUALS),
                    operators::GREATER => Some(GREATER),
                    operators::GREATER_EQUALS => Some(GREATER_EQUALS),
                    _ => None,
                };
                if let Some(renamed) = renamed {
                    call.func_name = renamed.to_string();
                } else if call.func_name == operators::LOGICAL_AND
                    || call.func_name == operators::LOGICAL_OR
                {
                    let right = call.args.pop().expect("two operands");
                    call.args.push(IdedExpr {
                        id: right.id,
                        expr: Expr::Call(CallExpr {
                            func_name: LOGICAL_OPERAND.to_string(),
                            target: None,
                            args: vec![right],
                        }),
                    });
                }
            }
            if call.target.is_none() && is_function_name(&call.func_name) {
                called.insert(call.func_name.clone());
            }
            Expr::Call(call)
        }
        Expr::Comprehension(mut comprehension) => {
            let c = comprehension.as_mut();
            c.iter_range = lower_node(std::mem::take(&mut c.iter_range), called);
            c.accu_init = lower_node(std::mem::take(&mut c.accu_init), called);
            c.loop_cond = lower_node(std::mem::take(&mut c.loop_cond), called);
            c.loop_step = lower_node(std::mem::take(&mut c.loop_step), called);
            c.result = lower_node(std::mem::take(&mut c.result), called);
            Expr::Comprehension(comprehension)
        }
        Expr::List(mut list) => {
            list.elements = list
                .elements
                .into_iter()
                .map(|element| lower_node(element, called))
                .collect();
            Expr::List(list)
        }
        Expr::Map(mut map) => {
            for entry in &mut map.entries {
                lower_entry(&mut entry.expr, called);
            }
            Expr::Map(map)
        }
        Expr::Struct(mut structure) => {
            for entry in &mut structure.entries {
                lower_entry(&mut entry.expr, called);
            }
            Expr::Struct(structure)
        }
        Expr::Select(mut select) => {
            select.operand = Box::new(lower_node(*select.operand, called));
            Expr::Select(select)
        }
        other => other,
    };
    node
}

fn lower_entry(entry: &mut EntryExpr, called: &mut HashSet<String>) {
    match entry {
        EntryExpr::MapEntry(map_entry) => {
            map_entry.key = lower_node(std::mem::take(&mut map_entry.key), called);
            map_entry.value = lower_node(std::mem::take(&mut map_entry.value), called);
        }
        EntryExpr::StructField(field) => {
            field.value = lower_node(std::mem::take(&mut field.value), called);
        }
    }
}

/// Parser-generated operator and macro names start with `_`, `@`, `!` or `-`.
fn is_function_name(name: &str) -> bool {
    name.chars()
        .next()
        .is_some_and(|first| first.is_ascii_alphabetic())
}

/// cel-js runtime type names, used in operator error messages.
pub(crate) fn type_name(value: &Value) -> &'static str {
    match value {
        Value::Int(_) => "int",
        Value::UInt(_) => "uint",
        Value::Float(_) => "double",
        Value::String(_) => "string",
        Value::Bytes(_) => "bytes",
        Value::Bool(_) => "bool",
        Value::List(_) => "list",
        Value::Map(_) => "map",
        Value::Null => "null_type",
        _ => "dyn",
    }
}

fn no_overload(op: &str, a: &Value, b: &Value) -> ExecutionError {
    qlatt_error(
        ErrorKind::NoSuchOverload,
        format!("no such overload: {} {op} {}", type_name(a), type_name(b)),
    )
}

fn overflow(result: i128) -> ExecutionError {
    qlatt_error(
        ErrorKind::IntegerOverflow,
        format!("integer overflow: {result}"),
    )
}

/// Binary64 view of a mixed or double operand pair; `None` unless at least one
/// operand is a double and both are ints or doubles.
fn doubles(a: &Value, b: &Value) -> Option<(f64, f64)> {
    match (a, b) {
        (Value::Float(x), Value::Float(y)) => Some((*x, *y)),
        (Value::Float(x), Value::Int(y)) => Some((*x, *y as f64)),
        (Value::Int(x), Value::Float(y)) => Some((*x as f64, *y)),
        _ => None,
    }
}

fn pair(args: &Arguments) -> (Value, Value) {
    (args.0[0].clone(), args.0[1].clone())
}

fn add(args: Arguments) -> Result<Value, ExecutionError> {
    let (a, b) = pair(&args);
    if let Some((x, y)) = doubles(&a, &b) {
        return Ok(Value::Float(x + y));
    }
    match (&a, &b) {
        (Value::Int(x), Value::Int(y)) => x
            .checked_add(*y)
            .map(Value::Int)
            .ok_or_else(|| overflow(*x as i128 + *y as i128)),
        (Value::UInt(x), Value::UInt(y)) => x
            .checked_add(*y)
            .map(Value::UInt)
            .ok_or_else(|| overflow(*x as i128 + *y as i128)),
        (Value::String(x), Value::String(y)) => Ok(Value::String(Arc::new(format!("{x}{y}")))),
        (Value::List(x), Value::List(y)) => Ok(Value::List(Arc::new(
            x.iter().chain(y.iter()).cloned().collect(),
        ))),
        _ => Err(no_overload("+", &a, &b)),
    }
}

fn subtract(args: Arguments) -> Result<Value, ExecutionError> {
    let (a, b) = pair(&args);
    if let Some((x, y)) = doubles(&a, &b) {
        return Ok(Value::Float(x - y));
    }
    match (&a, &b) {
        (Value::Int(x), Value::Int(y)) => x
            .checked_sub(*y)
            .map(Value::Int)
            .ok_or_else(|| overflow(*x as i128 - *y as i128)),
        (Value::UInt(x), Value::UInt(y)) => x
            .checked_sub(*y)
            .map(Value::UInt)
            .ok_or_else(|| overflow(*x as i128 - *y as i128)),
        _ => Err(no_overload("-", &a, &b)),
    }
}

fn multiply(args: Arguments) -> Result<Value, ExecutionError> {
    let (a, b) = pair(&args);
    if let Some((x, y)) = doubles(&a, &b) {
        return Ok(Value::Float(x * y));
    }
    match (&a, &b) {
        (Value::Int(x), Value::Int(y)) => x
            .checked_mul(*y)
            .map(Value::Int)
            .ok_or_else(|| overflow(*x as i128 * *y as i128)),
        (Value::UInt(x), Value::UInt(y)) => x
            .checked_mul(*y)
            .map(Value::UInt)
            .ok_or_else(|| overflow(*x as i128 * *y as i128)),
        _ => Err(no_overload("*", &a, &b)),
    }
}

fn divide(args: Arguments) -> Result<Value, ExecutionError> {
    let (a, b) = pair(&args);
    if let Some((x, y)) = doubles(&a, &b) {
        return Ok(Value::Float(x / y));
    }
    match (&a, &b) {
        (Value::Int(_), Value::Int(0)) | (Value::UInt(_), Value::UInt(0)) => {
            Err(qlatt_error(ErrorKind::DivisionByZero, "division by zero"))
        }
        // Truncating division, as BigInt division in the reference. The one
        // quotient outside int64, MIN / -1, is not an error there: it becomes
        // the host number 2^63.
        (Value::Int(x), Value::Int(y)) => Ok(match x.checked_div(*y) {
            Some(quotient) => Value::Int(quotient),
            None => Value::Float(-(*x as f64)),
        }),
        (Value::UInt(x), Value::UInt(y)) => Ok(Value::UInt(x / y)),
        _ => Err(no_overload("/", &a, &b)),
    }
}

fn remainder(args: Arguments) -> Result<Value, ExecutionError> {
    let (a, b) = pair(&args);
    // Truncating binary64 remainder: Rust's `%` on f64 is fmod, the operation
    // ECMAScript `%` specifies for Numbers.
    if let Some((x, y)) = doubles(&a, &b) {
        return Ok(Value::Float(x % y));
    }
    match (&a, &b) {
        (Value::Int(_), Value::Int(0)) | (Value::UInt(_), Value::UInt(0)) => {
            Err(qlatt_error(ErrorKind::ModuloByZero, "modulo by zero"))
        }
        (Value::Int(x), Value::Int(y)) => Ok(Value::Int(x.wrapping_rem(*y))),
        (Value::UInt(x), Value::UInt(y)) => Ok(Value::UInt(x % y)),
        _ => Err(no_overload("%", &a, &b)),
    }
}

fn logical_operand(args: Arguments) -> Result<Value, ExecutionError> {
    match &args.0[0] {
        Value::Bool(b) => Ok(Value::Bool(*b)),
        other => Err(qlatt_error(
            ErrorKind::NoSuchOverload,
            format!(
                "Logical operator requires bool operands, got '{}'",
                type_name(other)
            ),
        )),
    }
}

/// ECMAScript relational comparison of two CEL values; `Ok(None)` when the
/// operands are unordered (a NaN is involved), which every operator reads as
/// false.
fn compare(op: &str, a: &Value, b: &Value) -> Result<Option<Ordering>, ExecutionError> {
    Ok(match (a, b) {
        (Value::Float(x), Value::Float(y)) => x.partial_cmp(y),
        (Value::Int(x), Value::Int(y)) => Some(x.cmp(y)),
        (Value::UInt(x), Value::UInt(y)) => Some(x.cmp(y)),
        (Value::Int(x), Value::UInt(y)) => Some((*x as i128).cmp(&(*y as i128))),
        (Value::UInt(x), Value::Int(y)) => Some((*x as i128).cmp(&(*y as i128))),
        (Value::Int(x), Value::Float(y)) => integer_double(*x as i128, *y),
        (Value::UInt(x), Value::Float(y)) => integer_double(*x as i128, *y),
        (Value::Float(x), Value::Int(y)) => integer_double(*y as i128, *x).map(Ordering::reverse),
        (Value::Float(x), Value::UInt(y)) => integer_double(*y as i128, *x).map(Ordering::reverse),
        (Value::String(x), Value::String(y)) => Some(x.encode_utf16().cmp(y.encode_utf16())),
        (Value::Bool(x), Value::Bool(y)) => Some(x.cmp(y)),
        _ => return Err(no_overload(op, a, b)),
    })
}

/// Exact order of an integer and a double (ECMAScript BigInt/Number
/// comparison), without rounding the integer to binary64.
fn integer_double(integer: i128, double: f64) -> Option<Ordering> {
    if double.is_nan() {
        return None;
    }
    // Every int64/uint64 lies strictly inside +-2^127.
    if double >= 2f64.powi(127) {
        return Some(Ordering::Less);
    }
    if double < -(2f64.powi(127)) {
        return Some(Ordering::Greater);
    }
    let whole = double.trunc();
    Some(match integer.cmp(&(whole as i128)) {
        Ordering::Equal => 0.0.partial_cmp(&(double - whole)).expect("finite"),
        unequal => unequal,
    })
}

fn relational(
    op: &'static str,
    holds: fn(Ordering) -> bool,
) -> impl Fn(Arguments) -> Result<Value, ExecutionError> {
    move |args: Arguments| {
        let (a, b) = pair(&args);
        Ok(Value::Bool(compare(op, &a, &b)?.is_some_and(holds)))
    }
}

pub(crate) fn register(context: &mut Context<'static>) {
    context.add_function(LESS, relational("<", |o| o == Ordering::Less));
    context.add_function(LESS_EQUALS, relational("<=", |o| o != Ordering::Greater));
    context.add_function(GREATER, relational(">", |o| o == Ordering::Greater));
    context.add_function(GREATER_EQUALS, relational(">=", |o| o != Ordering::Less));
    context.add_function(ADD, add);
    context.add_function(SUBTRACT, subtract);
    context.add_function(MULTIPLY, multiply);
    context.add_function(DIVIDE, divide);
    context.add_function(REMAINDER, remainder);
    context.add_function(LOGICAL_OPERAND, logical_operand);
}
