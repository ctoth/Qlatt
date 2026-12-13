// Structural digest of the declarative rule corpus and experiment semantics.
// Read-only: prints a report to stdout. Usage:
//   node scripts/analyze-rule-shapes.mjs [section ...]
// Sections: phases effects where defines idioms skeletons policy shared
//           pipeline semantics (default: all)
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import * as yaml from "js-yaml";

const FRONTENDS_DIR = "public/rules/frontends";
const EXPERIMENTS_DIR = "public/experiments";
const sections = new Set(process.argv.slice(2));
const want = (name) => sections.size === 0 || sections.has(name);

const load = (path) => yaml.load(readFileSync(path, "utf8"));
const lineCount = (path) => readFileSync(path, "utf8").split("\n").length;
const norm = (value) =>
  (typeof value === "string" ? value : JSON.stringify(value)).replace(/\s+/g, " ").trim();
const bump = (map, key, by = 1) => map.set(key, (map.get(key) ?? 0) + by);
const top = (map, n = 25, min = 1) =>
  [...map.entries()]
    .filter(([, c]) => c >= min)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n);
const heading = (text) => console.log(`\n=== ${text} ===`);

// ---------------------------------------------------------------- load rules
const frontends = readdirSync(FRONTENDS_DIR, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

/** @type {{frontend:string, phase:string, name:string, rule:any}[]} */
const rules = [];
const phaseFiles = [];
for (const frontend of frontends) {
  const dir = join(FRONTENDS_DIR, frontend, "phases");
  if (!existsSync(dir)) continue;
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".yaml"))) {
    const path = join(dir, file);
    const doc = load(path) ?? {};
    const phase = file.replace(/\.yaml$/, "");
    const entries = Object.entries(doc.rules ?? {});
    phaseFiles.push({ frontend, phase, lines: lineCount(path), count: entries.length });
    for (const [name, rule] of entries) rules.push({ frontend, phase, name, rule });
  }
}

/** Every string anywhere inside a value (CEL lives in strings). */
function strings(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value))
    value.forEach((v) => {
      strings(v, out);
    });
  else if (value && typeof value === "object")
    Object.values(value).forEach((v) => {
      strings(v, out);
    });
  return out;
}

/** Flatten apply-like effect lists, including contour.apply. */
function effectsOf(rule) {
  const lists = [rule.apply, rule.contour?.apply].filter(Array.isArray);
  return lists.flat();
}

// ------------------------------------------------------------------- phases
if (want("phases")) {
  heading("Phase files: lines, rules, kinds, top-level key shapes");
  for (const file of phaseFiles) {
    const mine = rules.filter((r) => r.frontend === file.frontend && r.phase === file.phase);
    const kinds = new Map();
    mine.forEach((r) => {
      bump(kinds, r.rule.kind ?? "(none)");
    });
    console.log(
      `${file.frontend}/${file.phase}: ${file.lines} lines, ${file.count} rules, ` +
        `${(file.lines / Math.max(1, file.count)).toFixed(1)} lines/rule  ` +
        [...kinds].map(([k, c]) => `${k}=${c}`).join(" "),
    );
  }
  const shapes = new Map();
  rules.forEach((r) => {
    bump(shapes, Object.keys(r.rule).sort().join(","));
  });
  console.log("\nRule key shapes (all frontends):");
  top(shapes, 30).forEach(([k, c]) => {
    console.log(`  ${String(c).padStart(4)}  ${k}`);
  });
  const noCite = rules.filter(
    (r) => !Array.isArray(r.rule.citations) || r.rule.citations.length === 0,
  );
  console.log(`\nRules without citations: ${noCite.length}`);
  noCite.slice(0, 20).forEach((r) => {
    console.log(`  ${r.frontend}/${r.phase}/${r.name}`);
  });
}

// ------------------------------------------------------------------ effects
if (want("effects")) {
  heading("Effects: field x op, value forms, tags");
  const fieldOp = new Map();
  const valueForm = new Map();
  const effectKeys = new Map();
  let total = 0;
  for (const { frontend, rule } of rules) {
    for (const effect of effectsOf(rule)) {
      if (!effect || typeof effect !== "object") continue;
      total++;
      bump(effectKeys, Object.keys(effect).sort().join(","));
      const field = effect.for_each_field ? "(for_each_field)" : (effect.field ?? "(none)");
      bump(fieldOp, `${frontend}: ${field} ${effect.op ?? "-"}`);
      let form;
      if (effect.dispatch) {
        const arms = effect.dispatch;
        const armValues = arms.flatMap((a) =>
          a.foreach ? [a.template?.value] : [a.value ?? a.default],
        );
        const allPolicy = armValues.every(
          (v) => typeof v === "number" || /^params\.policy\.[\w.{}]+$/.test(norm(v ?? "")),
        );
        form = allPolicy ? "dispatch(all arms literal/policy path)" : "dispatch(computed arms)";
      } else if (typeof effect.value === "number" || typeof effect.value === "boolean") {
        form = "literal";
      } else if (/^params\.policy\.[\w.]+$/.test(norm(effect.value ?? ""))) {
        form = "single policy path";
      } else if (/^[\w.]+$/.test(norm(effect.value ?? ""))) {
        form = "single identifier/path";
      } else {
        form = "expression";
      }
      bump(valueForm, `${frontend}: ${form}`);
    }
  }
  console.log(`Total effects: ${total}`);
  console.log("\nEffect key shapes:");
  top(effectKeys, 20).forEach(([k, c]) => {
    console.log(`  ${String(c).padStart(4)}  ${k}`);
  });
  console.log("\nValue forms:");
  top(valueForm, 30).forEach(([k, c]) => {
    console.log(`  ${String(c).padStart(4)}  ${k}`);
  });
  console.log("\nField x op (top 45):");
  top(fieldOp, 45).forEach(([k, c]) => {
    console.log(`  ${String(c).padStart(4)}  ${k}`);
  });
}

// -------------------------------------------------------------------- where
if (want("where")) {
  heading("Selections: relation, repeated where clauses");
  const relation = new Map();
  const where = new Map();
  for (const { frontend, rule } of rules) {
    const select = rule.select ?? rule.match ?? {};
    bump(relation, `${frontend}: ${select.relation ?? "(no select.relation)"}`);
    if (select.where !== undefined) bump(where, `${frontend}: ${norm(select.where)}`);
  }
  top(relation, 30).forEach(([k, c]) => {
    console.log(`  ${String(c).padStart(4)}  ${k}`);
  });
  console.log("\nWhere clauses used by >= 2 rules:");
  top(where, 40, 2).forEach(([k, c]) => {
    console.log(`  ${String(c).padStart(4)}  ${k.slice(0, 200)}`);
  });
}

// ------------------------------------------------------------------ defines
if (want("defines")) {
  heading("Defines: repeated bodies and reused names");
  const body = new Map();
  const nameBodies = new Map();
  let total = 0;
  for (const { frontend, rule } of rules) {
    for (const [name, value] of Object.entries(rule.define ?? {})) {
      total++;
      bump(body, `${frontend}: ${norm(value)}`);
      const key = `${frontend}: ${name}`;
      if (!nameBodies.has(key)) nameBodies.set(key, new Map());
      bump(nameBodies.get(key), norm(value));
    }
  }
  console.log(`Total define entries: ${total}`);
  console.log("\nIdentical define bodies used >= 3 times:");
  top(body, 40, 3).forEach(([k, c]) => {
    console.log(`  ${String(c).padStart(4)}  ${k.slice(0, 220)}`);
  });
  console.log("\nDefine names appearing in >= 4 rules (uses / distinct bodies):");
  [...nameBodies.entries()]
    .map(([k, m]) => [k, [...m.values()].reduce((a, b) => a + b, 0), m.size])
    .filter(([, uses]) => uses >= 4)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 40)
    .forEach(([k, uses, distinct]) => {
      console.log(`  ${String(uses).padStart(4)} / ${distinct}  ${k}`);
    });
}

// ------------------------------------------------------------------- idioms
if (want("idioms")) {
  heading("CEL idioms (regex counts over every string in phase rules + pipeline predicates)");
  const idioms = {
    "has(x.f) && x.f == true (longhand optional bool)":
      /has\((\w+(?:\.\w+)*)\)\s*&&\s*\1\s*==\s*true/g,
    "has(x.f) && x.f (truthy guard)": /has\((\w+(?:\.\w+)*)\)\s*&&\s*\1(?!\s*[=!<>.\w])/g,
    "has(x.f) ? x.f : default": /has\((\w+(?:\.\w+)*)\)\s*\?\s*\1\s*:/g,
    "x != null ? ... : false": /\w+\s*!=\s*null\s*\?[^:?]+:\s*false/g,
    "x == null ? true/false : ...": /\w+\s*==\s*null\s*\?\s*(?:true|false)\s*:/g,
    "x != null && ...": /\w+\s*!=\s*null\s*&&/g,
    "isTrue(": /isTrue\(/g,
    "path(..., 'R:SylStructure.parent')": /path\([^)]*SylStructure\.parent[^)]*\)/g,
    "type in [...] literal list": /\.type\s+in\s+\[[^\]]*\]/g,
    "phoneme in [...] literal list": /\.phoneme\s+in\s+\[[^\]]*\]/g,
    "phoneme == 'X' literal": /\.phoneme\s*==\s*['"][^'"]+['"]/g,
    "word == 'x' literal (word-specific rule)": /\.word\)?\s*==\s*['"][^'"]+['"]/g,
    "params.policy.* reference": /params\.policy\.[\w.]+/g,
    "{ predicate: } / predicate name ref": /predicate/g,
    "ahead(/behind(/look_*": /\b(?:ahead|behind|look_ahead\w*|look_back\w*|find_within_word)\(/g,
    "nested ternary chain (>=3 '?')": null,
  };
  for (const frontend of frontends) {
    const texts = rules.filter((r) => r.frontend === frontend).flatMap((r) => strings(r.rule));
    const pipelinePath = join(FRONTENDS_DIR, frontend, "pipeline.yaml");
    const predicates = existsSync(pipelinePath)
      ? Object.values(load(pipelinePath).predicates ?? {})
      : [];
    const all = [...texts, ...predicates.map(norm)];
    console.log(`\n${frontend} (${all.length} strings):`);
    for (const [label, pattern] of Object.entries(idioms)) {
      let count = 0;
      if (pattern) for (const text of all) count += (norm(text).match(pattern) ?? []).length;
      else count = all.filter((t) => (t.match(/\?/g) ?? []).length >= 3).length;
      console.log(`  ${String(count).padStart(5)}  ${label}`);
    }
    const typeLists = new Map();
    for (const text of all)
      for (const m of norm(text).matchAll(/\.type\s+in\s+\[([^\]]*)\]/g))
        bump(
          typeLists,
          m[1]
            .replace(/["'\s]/g, "")
            .split(",")
            .sort()
            .join(","),
        );
    console.log(`  distinct type-in lists: ${typeLists.size}; repeated:`);
    top(typeLists, 12, 2).forEach(([k, c]) => {
      console.log(`    ${String(c).padStart(3)}  [${k}]`);
    });
  }
}

// ---------------------------------------------------------------- skeletons
if (want("skeletons")) {
  heading("Rule skeletons: rules identical after masking literals, policy leaves, tags, citations");
  const mask = (value) => {
    if (typeof value === "number") return "#";
    if (typeof value === "string")
      return norm(value)
        .replace(/params\.policy\.[\w.]+/g, "P")
        .replace(/'[^']*'|"[^"]*"/g, "S")
        .replace(/\b\d+(?:\.\d+)?\b/g, "#");
    if (Array.isArray(value)) return value.map(mask);
    if (value && typeof value === "object") {
      const out = {};
      for (const [k, v] of Object.entries(value)) {
        if (k === "citations") continue;
        out[k] = k === "tag" || k === "field" ? "_" : mask(v);
      }
      return out;
    }
    return value;
  };
  const clusters = new Map();
  for (const r of rules) {
    const key = `${r.frontend}|${JSON.stringify(mask(r.rule))}`;
    if (!clusters.has(key)) clusters.set(key, []);
    clusters.get(key).push(`${r.phase}/${r.name}`);
  }
  const grouped = [...clusters.entries()]
    .filter(([, v]) => v.length >= 2)
    .sort((a, b) => b[1].length - a[1].length);
  const covered = grouped.reduce((a, [, v]) => a + v.length, 0);
  console.log(
    `Clusters of size >= 2: ${grouped.length}, covering ${covered} of ${rules.length} rules`,
  );
  for (const [key, names] of grouped.slice(0, 30)) {
    console.log(
      `\n  [${names.length}] ${key.split("|")[0]}: ${names.slice(0, 8).join(", ")}${names.length > 8 ? ", ..." : ""}`,
    );
    console.log(`      ${key.slice(key.indexOf("|") + 1, key.indexOf("|") + 260)}`);
  }
}

// ------------------------------------------------------------------- policy
if (want("policy")) {
  heading("Policy trees: leaf counts and how many rules read each leaf");
  for (const frontend of frontends) {
    const path = join(FRONTENDS_DIR, frontend, "frontend.yaml");
    if (!existsSync(path)) continue;
    const policy = load(path).parameters?.policy ?? {};
    const leaves = [];
    const walk = (node, prefix) => {
      if (node && typeof node === "object" && !Array.isArray(node)) {
        if ("value" in node && "citations" in node) return leaves.push(prefix);
        for (const [k, v] of Object.entries(node)) walk(v, prefix ? `${prefix}.${k}` : k);
      } else leaves.push(prefix);
    };
    walk(policy, "");
    const text = rules
      .filter((r) => r.frontend === frontend)
      .flatMap((r) => strings(r.rule))
      .join("\n");
    const perGroup = new Map();
    const readsPerGroup = new Map();
    let single = 0;
    let unread = 0;
    for (const leaf of leaves) {
      const group = leaf.split(".")[0];
      bump(perGroup, group);
      const reads = text.split(`params.policy.${leaf}`).length - 1;
      if (reads === 1) single++;
      if (reads === 0) unread++;
      bump(readsPerGroup, group, reads);
    }
    console.log(
      `\n${frontend}: ${leaves.length} policy leaves; read exactly once by phase rules: ${single}; never read verbatim by this frontend's own phase rules: ${unread}`,
    );
    for (const [group, count] of perGroup)
      console.log(`  ${group}: ${count} leaves, ${readsPerGroup.get(group)} verbatim reads`);
  }
}

// ------------------------------------------------------------------- shared
if (want("shared")) {
  heading("Cross-frontend overlap");
  const byFrontend = (frontend) =>
    new Map(rules.filter((r) => r.frontend === frontend).map((r) => [r.name, r]));
  for (let i = 0; i < frontends.length; i++)
    for (let j = i + 1; j < frontends.length; j++) {
      const a = byFrontend(frontends[i]);
      const b = byFrontend(frontends[j]);
      const sharedNames = [...a.keys()].filter((n) => b.has(n));
      const identical = sharedNames.filter(
        (n) => JSON.stringify(a.get(n).rule) === JSON.stringify(b.get(n).rule),
      );
      console.log(
        `${frontends[i]} vs ${frontends[j]}: ${sharedNames.length} shared rule names, ${identical.length} identical bodies`,
      );
      sharedNames
        .filter((n) => !identical.includes(n))
        .slice(0, 30)
        .forEach((n) => {
          console.log(`    differs: ${n}`);
        });
    }
}

// ----------------------------------------------------------------- pipeline
if (want("pipeline")) {
  heading("pipeline.yaml sections per frontend, and overlap with qlatt-english");
  const docs = Object.fromEntries(
    frontends
      .map((f) => [f, join(FRONTENDS_DIR, f, "pipeline.yaml")])
      .filter(([, p]) => existsSync(p))
      .map(([f, p]) => [f, load(p)]),
  );
  const base = docs["qlatt-english"] ?? {};
  for (const [frontend, doc] of Object.entries(docs)) {
    console.log(`\n${frontend}:`);
    for (const [section, value] of Object.entries(doc)) {
      if (!value || typeof value !== "object") continue;
      const keys = Array.isArray(value)
        ? value.map((v, i) => v?.name ?? v?.id ?? String(i))
        : Object.keys(value);
      let overlap = "";
      if (
        frontend !== "qlatt-english" &&
        base[section] &&
        !Array.isArray(value) &&
        !Array.isArray(base[section])
      ) {
        const same = keys.filter(
          (k) => JSON.stringify(value[k]) === JSON.stringify(base[section][k]),
        ).length;
        const sameName = keys.filter((k) => k in base[section]).length;
        overlap = `  (vs qlatt-english: ${sameName} same name, ${same} identical)`;
      }
      console.log(`  ${section}: ${keys.length} entries${overlap}`);
    }
    const order = (doc.phases ?? []).map?.(
      (p) => `${p.name ?? p.id ?? "?"}(${(p.rules ?? []).length})`,
    );
    if (order) console.log(`  phase order: ${order.join(" > ")}`);
  }
}

// ---------------------------------------------------------------- semantics
if (want("semantics")) {
  heading("Experiment semantics: params/constants/realize counts, overlap, realize skeletons");
  const docs = {};
  for (const entry of readdirSync(EXPERIMENTS_DIR, { withFileTypes: true })) {
    const path = join(EXPERIMENTS_DIR, entry.name, "semantics.yaml");
    if (entry.isDirectory() && existsSync(path))
      docs[entry.name] = { doc: load(path) ?? {}, lines: lineCount(path) };
  }
  const exprOf = (rule) => norm(typeof rule === "object" && rule ? (rule.expr ?? rule) : rule);
  for (const [name, { doc, lines }] of Object.entries(docs)) {
    console.log(
      `${name}: ${lines} lines; params=${Object.keys(doc.params ?? {}).length} ` +
        `constants=${Object.keys(doc.constants ?? {}).length} realize=${Object.keys(doc.realize ?? {}).length} ` +
        `extends=${doc.extends ?? "-"}`,
    );
  }
  const names = Object.keys(docs);
  console.log("\nPairwise overlap (same key / identical value):");
  for (let i = 0; i < names.length; i++)
    for (let j = i + 1; j < names.length; j++) {
      const a = docs[names[i]].doc;
      const b = docs[names[j]].doc;
      const parts = ["params", "constants", "realize"].map((section) => {
        const ak = Object.keys(a[section] ?? {});
        const sameName = ak.filter((k) => k in (b[section] ?? {}));
        const same = sameName.filter(
          (k) => JSON.stringify(a[section][k]) === JSON.stringify(b[section][k]),
        );
        return `${section} ${sameName.length}/${same.length}`;
      });
      if (parts.some((p) => !/ 0\/0$/.test(p)))
        console.log(`  ${names[i]} vs ${names[j]}: ${parts.join(", ")}`);
    }
  for (const [name, { doc }] of Object.entries(docs)) {
    const skeletons = new Map();
    for (const [key, rule] of Object.entries(doc.realize ?? {})) {
      const skeleton = exprOf(rule)
        .replace(/\b\d+(?:\.\d+)?\b/g, "#")
        .replace(/\b[A-Z][A-Za-z]*\d+\b/g, "Xn")
        .replace(/\b(?:[AFB]\d|A[VFHBN]S?|B\w?[NPZ]|F\w?[NPZ])\b/g, "X");
      if (!skeletons.has(skeleton)) skeletons.set(skeleton, []);
      skeletons.get(skeleton).push(key);
    }
    const repeated = [...skeletons.entries()]
      .filter(([, keys]) => keys.length >= 3)
      .sort((a, b) => b[1].length - a[1].length);
    if (repeated.length === 0) continue;
    console.log(`\n${name}: realize skeletons shared by >= 3 outputs`);
    for (const [skeleton, keys] of repeated.slice(0, 15))
      console.log(
        `  [${keys.length}] ${skeleton.slice(0, 150)}\n       ${keys.slice(0, 12).join(", ")}${keys.length > 12 ? ", ..." : ""}`,
      );
  }
}
