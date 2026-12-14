//! Per-frame realization (docs/host-contract.md section 4, steps 1-4), matching
//! `createKlattScheduleCompiler`'s context building (src/klatt-interpreter.ts
//! `buildStaticContext`/`buildFrameContext`) and
//! `createTopologicalEvaluator(...).evaluate` (src/semantics/topological-evaluator.ts).

use crate::builtins::{self, AmplitudeDomain};
use crate::dialect;
use crate::document::{LoadError, SemanticsDocument, SourceRef};
use crate::error::{classify, ErrorKind};
use crate::order::evaluation_order;
use crate::value::coerce_result;
use cel::parser::Parser;
use cel::{Context, IdedExpr, Value};
use indexmap::IndexMap;
use std::collections::HashSet;
use std::sync::Arc;

/// One realize rule compiled for native evaluation. The original expression
/// text and its source location are kept with the adapted program.
#[derive(Debug)]
pub struct CompiledRule {
    pub name: String,
    /// The authored CEL text, unchanged.
    pub expr: String,
    pub citations: Vec<String>,
    pub source: Option<SourceRef>,
    program: IdedExpr,
    called_functions: HashSet<String>,
}

/// A rule that failed in one frame. The reference keeps the rule's prior value
/// (frame input or default) and records `{ name, error }`.
#[derive(Clone, Debug, PartialEq)]
pub struct RuleError {
    pub rule: String,
    pub kind: ErrorKind,
    pub message: String,
    pub expr: String,
    pub source: Option<SourceRef>,
}

/// `W_SEMANTICS_PARAM_RANGE`: an input outside a range declared with
/// `diagnoseRange: true`. The value is observed, never rewritten.
#[derive(Clone, Debug, PartialEq)]
pub struct RangeDiagnostic {
    pub code: &'static str,
    pub message: String,
    pub name: String,
    pub value: f64,
    pub range: (f64, f64),
}

/// A `realization_evaluated` decision: emitted for each successfully evaluated
/// rule that carries citations (topological-evaluator.ts).
#[derive(Clone, Debug, PartialEq)]
pub struct RealizationRecord {
    pub subject: String,
    pub rule: String,
    pub expr: String,
    pub value: Value,
    pub citations: Vec<String>,
}

#[derive(Clone, Debug)]
pub struct Evaluation {
    /// The reference's `result.values`: defaults, the static context, frame
    /// inputs and realized values, in JavaScript insertion order.
    pub values: IndexMap<String, Value>,
    pub errors: Vec<RuleError>,
    pub diagnostics: Vec<RangeDiagnostic>,
    pub provenance: Vec<RealizationRecord>,
}

pub struct SemanticsEvaluator {
    document_name: String,
    rules: Vec<CompiledRule>,
    root: Context<'static>,
    constant_names: HashSet<String>,
    base_values: IndexMap<String, Value>,
    range_checks: Vec<(String, (f64, f64))>,
}

impl SemanticsEvaluator {
    /// Compile every rule, order them, and build the static context once:
    /// constants, parameter defaults and `sampleRate`.
    pub fn new(document: &SemanticsDocument, sample_rate: f64) -> Result<Self, LoadError> {
        let domain = AmplitudeDomain::from_constants(&document.constants_json)?.map(Arc::new);

        // Like prepareExperimentConfig: every expression in authored order
        // first (E_SEMANTICS_EXPRESSION), then the dependency order
        // (E_SEMANTICS_DEPENDENCY).
        let mut compiled: IndexMap<&str, CompiledRule> = IndexMap::new();
        for (name, rule) in &document.realize {
            let parsed = Parser::new()
                .enable_optional_syntax(true)
                .parse(&rule.expr)
                .map_err(|error| LoadError {
                    code: "E_SEMANTICS_EXPRESSION",
                    path: crate::document::pointer(&["realize", name, "expr"]),
                    message: error.to_string(),
                    source: rule.source.clone(),
                })?;
            let (program, called_functions) = dialect::lower(parsed);
            compiled.insert(
                name,
                CompiledRule {
                    name: name.clone(),
                    expr: rule.expr.clone(),
                    citations: rule.citations.clone(),
                    source: rule.source.clone(),
                    program,
                    called_functions,
                },
            );
        }

        let order = evaluation_order(&document.realize).map_err(|message| LoadError {
            code: "E_SEMANTICS_DEPENDENCY",
            path: "/realize".to_string(),
            message,
            source: None,
        })?;
        let rules: Vec<CompiledRule> = order
            .iter()
            .map(|name| compiled.shift_remove(name.as_str()).expect("ordered rule"))
            .collect();

        // The reference's values start as the parameter defaults, then take the
        // static frame context: constants, defaults again, then sampleRate.
        let mut base_values: IndexMap<String, Value> = IndexMap::new();
        for (name, definition) in &document.params {
            if let Some(default) = &definition.default {
                base_values.insert(name.clone(), default.clone());
            }
        }
        for (name, value) in &document.constants {
            base_values.insert(name.clone(), value.clone());
        }
        for (name, definition) in &document.params {
            if let Some(default) = &definition.default {
                base_values.insert(name.clone(), default.clone());
            }
        }
        base_values.insert("sampleRate".to_string(), Value::Float(sample_rate));

        // CEL sees `{ ...values, ...constants }`: a constant shadows a value of
        // the same name, so constants are bound last in the root scope and
        // frame inputs or realized values never rebind them.
        let mut root = Context::default();
        builtins::register(&mut root, domain);
        dialect::register(&mut root);
        for (name, value) in &base_values {
            root.add_variable_from_value(name.clone(), value.clone());
        }
        for (name, value) in &document.constants {
            root.add_variable_from_value(name.clone(), value.clone());
        }

        let range_checks = document
            .params
            .iter()
            .filter_map(
                |(name, definition)| match (definition.diagnose_range, definition.range) {
                    (true, Some(range)) => Some((name.clone(), range)),
                    _ => None,
                },
            )
            .collect();

        Ok(SemanticsEvaluator {
            document_name: document.name.clone(),
            rules,
            root,
            constant_names: document.constants.keys().cloned().collect(),
            base_values,
            range_checks,
        })
    }

    pub fn document_name(&self) -> &str {
        &self.document_name
    }

    /// Rule names in evaluation order (`getEvaluationOrder`).
    pub fn evaluation_order(&self) -> impl Iterator<Item = &str> {
        self.rules.iter().map(|rule| rule.name.as_str())
    }

    pub fn rules(&self) -> &[CompiledRule] {
        &self.rules
    }

    /// Realize one frame. `frame` holds the frame's parameter values; they
    /// win over defaults (host contract step 2). Names without a realize rule
    /// pass through in `values` (step 4).
    pub fn evaluate<'f>(&self, frame: impl IntoIterator<Item = (&'f str, f64)>) -> Evaluation {
        let mut values = self.base_values.clone();
        let mut scope = self.root.new_inner_scope();
        for (name, value) in frame {
            values.insert(name.to_string(), Value::Float(value));
            if !self.constant_names.contains(name) {
                scope.add_variable_from_value(name.to_string(), Value::Float(value));
            }
        }

        let mut diagnostics = Vec::new();
        for (name, range) in &self.range_checks {
            if let Some(Value::Float(value)) = values.get(name) {
                let value = *value;
                if !value.is_finite() || value < range.0 || value > range.1 {
                    diagnostics.push(RangeDiagnostic {
                        code: "W_SEMANTICS_PARAM_RANGE",
                        message: format!("Parameter {name} is outside its declared range"),
                        name: name.clone(),
                        value,
                        range: *range,
                    });
                }
            }
        }

        let mut errors = Vec::new();
        let mut provenance = Vec::new();
        for rule in &self.rules {
            match scope.resolve(&rule.program) {
                Ok(value) => {
                    let value = coerce_result(value);
                    values.insert(rule.name.clone(), value.clone());
                    if !rule.citations.is_empty() {
                        provenance.push(RealizationRecord {
                            subject: format!("realize:{}", rule.name),
                            rule: rule.name.clone(),
                            expr: rule.expr.clone(),
                            value: value.clone(),
                            citations: rule.citations.clone(),
                        });
                    }
                    if !self.constant_names.contains(&rule.name) {
                        scope.add_variable_from_value(rule.name.clone(), value);
                    }
                }
                Err(error) => {
                    let (kind, message) = classify(&error, &rule.called_functions);
                    errors.push(RuleError {
                        rule: rule.name.clone(),
                        kind,
                        message,
                        expr: rule.expr.clone(),
                        source: rule.source.clone(),
                    });
                }
            }
        }

        Evaluation {
            values,
            errors,
            diagnostics,
            provenance,
        }
    }
}
