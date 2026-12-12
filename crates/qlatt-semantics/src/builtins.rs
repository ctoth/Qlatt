//! Numeric builtins (stub: none registered yet).
use crate::document::LoadError;
use cel::Context;
use serde_json::Value as Json;
use std::sync::Arc;

pub struct AmplitudeDomain;

impl AmplitudeDomain {
    pub(crate) fn from_constants(
        _constants: &serde_json::Map<String, Json>,
    ) -> Result<Option<Self>, LoadError> {
        Ok(None)
    }
}

pub(crate) fn register(_context: &mut Context<'static>, _domain: Option<Arc<AmplitudeDomain>>) {}
