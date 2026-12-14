//! Native evaluation of Qlatt semantics realization rules (issue #238).
//!
//! Evaluates the `realize` rules of a prepared `semantics.yaml` document the
//! way `src/semantics/topological-evaluator.ts` does with cel-js 8.0.0, without
//! JavaScript at run time. The native host (#89) is the first consumer; graph
//! execution and audio scheduling are not here.
//!
//! - [`SemanticsDocument::from_json`] reads a document already prepared by
//!   `loadExperimentConfig` (inheritance, `realize_each`, `formantBanks` and
//!   `deps` resolved, cel-js type checks passed) plus its optional
//!   `sources.semantics` map for error locations.
//! - [`SemanticsEvaluator::new`] parses every expression, orders the rules as
//!   `toposort@2.0.2` does (edge-less rules first) and loads the amplitude
//!   domain from the document's constants (`docs/host-contract.md` section 4).
//! - [`SemanticsEvaluator::evaluate`] takes one frame of parameter values and
//!   returns every value, the failed rules with an [`ErrorKind`], range
//!   diagnostics and the realization decisions of cited rules.
//!
//! The cel-js dialect (mixed int/double arithmetic, truncating double
//! remainder, ECMAScript comparisons, logical operand checks) is in
//! `dialect.rs`; the Qlatt builtins (Klatt 1980 PARCOE.FOR GETAMP and NDBCOR,
//! klsyn88 parwvt.h, the Klatt 1980 resonator response) in `builtins.rs`.
//! Agreement with the TypeScript reference is tested over every experiment by
//! `tests/differential.rs`; the fixture contract and tolerances are in
//! `tests/fixtures/differential/README.md`.
mod builtins;
mod dialect;
mod document;
mod error;
mod evaluator;
mod order;
mod value;

pub use builtins::AmplitudeDomain;
pub use cel::Value;
pub use document::{LoadError, ParamDefinition, RealizationRule, SemanticsDocument, SourceRef};
pub use error::ErrorKind;
pub use evaluator::{
    CompiledRule, Evaluation, RangeDiagnostic, RealizationRecord, RuleError, SemanticsEvaluator,
};
pub use value::{coerce_result, decode_f64, encode_f64, encode_value, json_to_value};
