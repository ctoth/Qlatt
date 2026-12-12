//! Rule evaluation order.
//!
//! Reproduces the reference order exactly: `buildEvaluationOrder` in
//! src/semantics/topological-evaluator.ts over the `toposort` 2.0.2 package
//! (node_modules/toposort/index.js). The exact order matters, not only a valid
//! one: a rule that reads a name which is both an input parameter and a
//! realized rule, without declaring it in `deps`, sees whichever value the
//! order has produced (prepare-experiment-config.ts: "a name can refer to an
//! input before a same-name realization replaces it").

use crate::document::RealizationRule;
use indexmap::{IndexMap, IndexSet};

/// The reference's cycle message, `cycle: Cyclic dependency, node was:"X"`.
pub(crate) fn evaluation_order(
    realize: &IndexMap<String, RealizationRule>,
) -> Result<Vec<String>, String> {
    // buildEdges: [dependency, dependent] pairs in rule then dep order.
    let edges: Vec<(&str, &str)> = realize
        .iter()
        .flat_map(|(name, rule)| {
            rule.deps
                .iter()
                .map(move |dep| (dep.as_str(), name.as_str()))
        })
        .collect();

    // uniqueNodes, makeOutgoingEdges, makeNodesHash.
    let mut nodes: IndexSet<&str> = IndexSet::new();
    let mut outgoing: IndexMap<&str, IndexSet<&str>> = IndexMap::new();
    for &(from, to) in &edges {
        nodes.insert(from);
        nodes.insert(to);
        outgoing.entry(from).or_default();
        outgoing.entry(to).or_default();
        outgoing.get_mut(from).expect("inserted").insert(to);
    }

    struct Sort<'a> {
        nodes: &'a IndexSet<&'a str>,
        outgoing: &'a IndexMap<&'a str, IndexSet<&'a str>>,
        sorted: Vec<Option<&'a str>>,
        cursor: usize,
        visited: Vec<bool>,
        predecessors: IndexSet<&'a str>,
    }

    impl<'a> Sort<'a> {
        fn visit(&mut self, node: &'a str, index: usize) -> Result<(), String> {
            if self.predecessors.contains(node) {
                let shown = serde_json::to_string(node).unwrap_or_default();
                return Err(format!("cycle: Cyclic dependency, node was:{shown}"));
            }
            if self.visited[index] {
                return Ok(());
            }
            self.visited[index] = true;
            let children: Vec<&'a str> = self
                .outgoing
                .get(node)
                .map(|set| set.iter().copied().collect())
                .unwrap_or_default();
            if !children.is_empty() {
                self.predecessors.insert(node);
                for child in children.into_iter().rev() {
                    let child_index = self.nodes.get_index_of(child).expect("edge node");
                    self.visit(child, child_index)?;
                }
                self.predecessors.shift_remove(node);
            }
            self.cursor -= 1;
            self.sorted[self.cursor] = Some(node);
            Ok(())
        }
    }

    let mut sort = Sort {
        nodes: &nodes,
        outgoing: &outgoing,
        sorted: vec![None; nodes.len()],
        cursor: nodes.len(),
        visited: vec![false; nodes.len()],
        predecessors: IndexSet::new(),
    };
    for index in (0..nodes.len()).rev() {
        if !sort.visited[index] {
            sort.visit(nodes[index], index)?;
        }
    }
    let mut sorted: Vec<&str> = sort.sorted.into_iter().flatten().collect();

    // Rules without edges are unshifted, so they precede the sorted rules in
    // reverse authored order; dependencies that are not rules are dropped.
    let sorted_set: IndexSet<&str> = sorted.iter().copied().collect();
    for name in realize.keys() {
        if !sorted_set.contains(name.as_str()) {
            sorted.insert(0, name.as_str());
        }
    }
    Ok(sorted
        .into_iter()
        .filter(|name| realize.contains_key(*name))
        .map(str::to_string)
        .collect())
}
