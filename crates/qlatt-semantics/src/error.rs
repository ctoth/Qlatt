//! Error kinds shared with the TypeScript reference.
//!
//! cel-js and cel-rust word engine errors differently, so a rule error is
//! compared by kind; the message is compared exactly only for errors Qlatt
//! itself raises (the numeric builtins of src/semantics/register-builtins.ts and
//! src/builtin-functions.ts). `classifyReferenceError` in
//! scripts/semantics-differential.ts is the reference side of this mapping.

use cel::ExecutionError;
use std::collections::HashSet;
use std::fmt;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ErrorKind {
    /// A Qlatt builtin rejected its input; the message is exact.
    Builtin,
    UnknownVariable,
    NoSuchKey,
    DivisionByZero,
    ModuloByZero,
    IntegerOverflow,
    /// An operator, condition or logical operand of an unsupported type.
    NoSuchOverload,
    /// An unknown function, or a known function at an unregistered arity.
    NoMatchingOverload,
    Unclassified,
}

impl ErrorKind {
    pub fn as_str(self) -> &'static str {
        match self {
            ErrorKind::Builtin => "builtin",
            ErrorKind::UnknownVariable => "unknown_variable",
            ErrorKind::NoSuchKey => "no_such_key",
            ErrorKind::DivisionByZero => "division_by_zero",
            ErrorKind::ModuloByZero => "modulo_by_zero",
            ErrorKind::IntegerOverflow => "integer_overflow",
            ErrorKind::NoSuchOverload => "no_such_overload",
            ErrorKind::NoMatchingOverload => "no_matching_overload",
            ErrorKind::Unclassified => "unclassified",
        }
    }
}

impl fmt::Display for ErrorKind {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

/// Prefix of every error message raised by a Qlatt builtin or dialect helper,
/// so classification never depends on cel-rust's own wording.
pub(crate) const QLATT_ERROR_FUNCTION: &str = "@qlatt";

/// Build a Qlatt-raised error of a given kind.
pub(crate) fn qlatt_error(kind: ErrorKind, message: impl Into<String>) -> ExecutionError {
    ExecutionError::function_error(
        &format!("{QLATT_ERROR_FUNCTION}:{}", kind.as_str()),
        message.into(),
    )
}

pub(crate) fn classify(error: &ExecutionError, called: &HashSet<String>) -> (ErrorKind, String) {
    use ExecutionError::*;
    let message = error.to_string();
    let kind = match error {
        FunctionError { function, message } => {
            if let Some(kind) = function
                .strip_prefix(QLATT_ERROR_FUNCTION)
                .and_then(|rest| rest.strip_prefix(':'))
            {
                let kind = match kind {
                    "builtin" => ErrorKind::Builtin,
                    "division_by_zero" => ErrorKind::DivisionByZero,
                    "modulo_by_zero" => ErrorKind::ModuloByZero,
                    "integer_overflow" => ErrorKind::IntegerOverflow,
                    "no_such_overload" => ErrorKind::NoSuchOverload,
                    "no_matching_overload" => ErrorKind::NoMatchingOverload,
                    _ => ErrorKind::Unclassified,
                };
                return (kind, message.clone());
            }
            ErrorKind::Unclassified
        }
        UndeclaredReference(name) => {
            if called.contains(name.as_str()) {
                ErrorKind::NoMatchingOverload
            } else {
                ErrorKind::UnknownVariable
            }
        }
        NoSuchKey(_) | IndexOutOfBounds(_) => ErrorKind::NoSuchKey,
        DivisionByZero(_) => ErrorKind::DivisionByZero,
        RemainderByZero(_) => ErrorKind::ModuloByZero,
        Overflow(..) => ErrorKind::IntegerOverflow,
        NoSuchOverload
        | UnsupportedBinaryOperator(..)
        | ValuesNotComparable(..)
        | UnexpectedType { .. }
        | UnsupportedTargetType { .. }
        | NotSupportedAsMethod { .. }
        | UnsupportedIndex(..)
        | UnsupportedKeyType(_) => ErrorKind::NoSuchOverload,
        InvalidArgumentCount { .. } => ErrorKind::NoMatchingOverload,
        _ => ErrorKind::Unclassified,
    };
    (kind, message)
}
