//! Native evaluation of Qlatt semantics realization rules.
mod builtins;
mod dialect;
mod document;
mod error;
mod evaluator;
mod order;
mod value;

pub use builtins::AmplitudeDomain;
pub use document::{LoadError, ParamDefinition, RealizationRule, SemanticsDocument, SourceRef};
pub use error::ErrorKind;
pub use evaluator::{
    CompiledRule, Evaluation, RangeDiagnostic, RealizationRecord, RuleError, SemanticsEvaluator,
};
pub use value::{coerce_result, decode_f64, encode_f64, encode_value, json_to_value};
pub use cel::Value;
