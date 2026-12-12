//! A prepared semantics document: the JSON form of the `SemanticsDocument` that
//! `prepareExperimentConfig` (src/experiments/prepare-experiment-config.ts)
//! returns, after inheritance, `realize_each` and `formantBanks` expansion and
//! dependency inference. Native hosts consume this prepared meaning; they do
//! not resolve inheritance or expand macros (#89, #248).

use crate::value::json_to_value;
use cel::Value;
use indexmap::IndexMap;
use serde_json::Value as Json;
use std::fmt;

/// Where a document member was authored, as the TypeScript preparation
/// records it (`ConfigSource`).
#[derive(Clone, Debug, PartialEq)]
pub struct SourceRef {
    pub resource: String,
    pub line: Option<u64>,
    pub column: Option<u64>,
}

impl fmt::Display for SourceRef {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.resource)?;
        if let (Some(line), Some(column)) = (self.line, self.column) {
            write!(f, ":{line}:{column}")?;
        }
        Ok(())
    }
}

/// A `params` entry (src/semantics/types.ts `ParamDefinition`).
#[derive(Clone, Debug)]
pub struct ParamDefinition {
    pub default: Option<Value>,
    pub range: Option<(f64, f64)>,
    pub diagnose_range: bool,
}

/// A `realize` entry; a bare string is `{ expr }`.
#[derive(Clone, Debug)]
pub struct RealizationRule {
    pub expr: String,
    pub deps: Vec<String>,
    pub citations: Vec<String>,
    pub ramp: bool,
    pub step: bool,
    pub source: Option<SourceRef>,
}

#[derive(Clone, Debug)]
pub struct SemanticsDocument {
    pub name: String,
    pub params: IndexMap<String, ParamDefinition>,
    /// Constants as CEL values (JSON numbers are binary64, like JavaScript numbers).
    pub constants: IndexMap<String, Value>,
    /// The raw constants, for reading the amplitude domain.
    pub(crate) constants_json: serde_json::Map<String, Json>,
    pub realize: IndexMap<String, RealizationRule>,
}

/// A document the native evaluator cannot execute.
#[derive(Clone, Debug, PartialEq)]
pub struct LoadError {
    /// Stable code, e.g. `E_SEMANTICS_EXPRESSION`.
    pub code: &'static str,
    /// JSON-pointer-style member path, e.g. `/realize/F1/expr`.
    pub path: String,
    pub message: String,
    pub source: Option<SourceRef>,
}

impl fmt::Display for LoadError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}: ", self.code)?;
        if let Some(source) = &self.source {
            write!(f, "{source} ")?;
        }
        write!(f, "{}: {}", self.path, self.message)
    }
}

impl std::error::Error for LoadError {}

fn shape(path: impl Into<String>, message: impl Into<String>) -> LoadError {
    LoadError {
        code: "E_SEMANTICS_SHAPE",
        path: path.into(),
        message: message.into(),
        source: None,
    }
}

/// Escape one member name as a JSON-pointer segment, as `sourcePath` does.
pub(crate) fn pointer(parts: &[&str]) -> String {
    parts
        .iter()
        .map(|part| format!("/{}", part.replace('~', "~0").replace('/', "~1")))
        .collect()
}

fn source_ref(value: &Json) -> Option<SourceRef> {
    let object = value.as_object()?;
    Some(SourceRef {
        resource: object.get("resource")?.as_str()?.to_string(),
        line: object.get("line").and_then(Json::as_u64),
        column: object.get("column").and_then(Json::as_u64),
    })
}

/// The owner of a member path: the longest recorded prefix, as
/// `prepareExperimentConfig`'s `owner` lookup resolves it.
pub(crate) fn owner(
    sources: Option<&serde_json::Map<String, Json>>,
    path: &str,
) -> Option<SourceRef> {
    let sources = sources?;
    let mut prefix = path;
    loop {
        if let Some(found) = sources.get(prefix).and_then(source_ref) {
            return Some(found);
        }
        if prefix.is_empty() {
            return None;
        }
        prefix = &prefix[..prefix.rfind('/').unwrap_or(0)];
    }
}

fn finite_pair(value: &Json) -> Option<(f64, f64)> {
    let items = value.as_array()?;
    if items.len() != 2 {
        return None;
    }
    Some((items[0].as_f64()?, items[1].as_f64()?))
}

fn strings(value: Option<&Json>, path: &str) -> Result<Vec<String>, LoadError> {
    match value {
        None | Some(Json::Null) => Ok(Vec::new()),
        Some(Json::Array(items)) => items
            .iter()
            .map(|item| {
                item.as_str()
                    .map(str::to_string)
                    .ok_or_else(|| shape(path, "must be a list of strings"))
            })
            .collect(),
        Some(_) => Err(shape(path, "must be a list of strings")),
    }
}

impl SemanticsDocument {
    /// Parse a prepared document. `sources` is the prepared config's
    /// `sources.semantics` map (member path to `ConfigSource`), if available.
    pub fn from_json(document: &Json, sources: Option<&Json>) -> Result<Self, LoadError> {
        let object = document
            .as_object()
            .ok_or_else(|| shape("", "semantics document must be a mapping"))?;
        let sources = sources.and_then(Json::as_object);
        let name = object
            .get("name")
            .and_then(Json::as_str)
            .unwrap_or_default()
            .to_string();

        let mut params = IndexMap::new();
        if let Some(entries) = object.get("params") {
            let entries = entries
                .as_object()
                .ok_or_else(|| shape("/params", "must be a mapping"))?;
            for (key, definition) in entries {
                let path = pointer(&["params", key]);
                let definition = definition
                    .as_object()
                    .ok_or_else(|| shape(path.clone(), "must be a mapping"))?;
                params.insert(
                    key.clone(),
                    ParamDefinition {
                        default: definition.get("default").map(json_to_value),
                        range: definition.get("range").and_then(finite_pair),
                        diagnose_range: definition.get("diagnoseRange") == Some(&Json::Bool(true)),
                    },
                );
            }
        }

        let constants_json = match object.get("constants") {
            None | Some(Json::Null) => serde_json::Map::new(),
            Some(Json::Object(entries)) => entries.clone(),
            Some(_) => return Err(shape("/constants", "must be a mapping")),
        };
        let constants = constants_json
            .iter()
            .map(|(key, value)| (key.clone(), json_to_value(value)))
            .collect();

        let mut realize = IndexMap::new();
        if let Some(entries) = object.get("realize") {
            let entries = entries
                .as_object()
                .ok_or_else(|| shape("/realize", "must be a mapping"))?;
            for (key, rule) in entries {
                let path = pointer(&["realize", key]);
                let source = owner(sources, &path);
                let with_source = |mut error: LoadError| {
                    error.source = source.clone();
                    error
                };
                let rule = match rule {
                    Json::String(expr) => RealizationRule {
                        expr: expr.clone(),
                        deps: Vec::new(),
                        citations: Vec::new(),
                        ramp: false,
                        step: false,
                        source: source.clone(),
                    },
                    Json::Object(fields) => RealizationRule {
                        expr: fields
                            .get("expr")
                            .and_then(Json::as_str)
                            .ok_or_else(|| {
                                with_source(shape(format!("{path}/expr"), "must be a string"))
                            })?
                            .to_string(),
                        deps: strings(fields.get("deps"), &format!("{path}/deps"))
                            .map_err(with_source)?,
                        citations: strings(fields.get("citations"), &format!("{path}/citations"))
                            .map_err(with_source)?,
                        ramp: fields.get("ramp") == Some(&Json::Bool(true)),
                        step: fields.get("step") == Some(&Json::Bool(true)),
                        source: source.clone(),
                    },
                    _ => {
                        return Err(with_source(shape(
                            path,
                            "must be a CEL string or a mapping with a string expr",
                        )))
                    }
                };
                realize.insert(key.clone(), rule);
            }
        }

        Ok(SemanticsDocument {
            name,
            params,
            constants,
            constants_json,
            realize,
        })
    }
}
