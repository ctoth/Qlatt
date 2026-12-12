//! Qlatt's CEL numeric dialect over cel-rust (stub: no adaptation yet).
use cel::{Context, IdedExpr};
use std::collections::HashSet;

pub(crate) fn lower(expr: IdedExpr) -> (IdedExpr, HashSet<String>) {
    (expr, HashSet::new())
}

pub(crate) fn register(_context: &mut Context<'static>) {}
