import {
  type CmuDictionary,
  loadCmuDictionaryFromPathSync,
  preloadCmuDictionaryFromPath,
} from "../cmu-dictionary-loader";
import {
  getVoiceRegistry,
  type VoiceDocument,
  type VoiceRegistry,
  voiceNameInRegistry,
  voiceRuleRegistry,
  withVoiceRulePolicy,
} from "../dectalk-voice";
import type { FrontendManifestEntry } from "../experiments/frontend-pairing";
import { parseLtsRulesData } from "../g2p/lts-engine";
import type { MorphologyContext, MorphologyData } from "../g2p/morphology";
import { parseStressPolicy, type StressContext } from "../g2p/stress-policy";
import type { PhonotacticsData } from "../g2p/syllabify";
import { isLtsTableDocument } from "../g2p/table-lts-pronounce";
import { parsePronunciationLayers } from "../g2p/types";
import {
  type AffectLibrary,
  parseAffectPresets,
  validateAffectPresetChannels,
} from "../input/affect-presets";
import { parseInlineMarkers } from "../input/inline";
import { type RdPolicy, readRdPolicy } from "../input/rd-policy";
import { parseVoiceQualityChannels, type VoiceQualityChannel } from "../input/vq-channels";
import {
  findPackageEntry,
  loadBundledPackages,
  type PackageDiscovery,
  preloadBundledPackages,
} from "../package-discovery";
import { parseSourceContourDocument, type SourceContourSpec } from "../source-contour";
import { parseSpeakerProfileDocument, type SpeakerProfileSpec } from "../speaker-profile";
import { parseTextParserConfig, type TextParserConfig } from "../text-parser/frontend";
import type { TextParserTable } from "../text-parser/interpreter";
import {
  cloneValue,
  isPlainObject,
  isYamlNotFoundError,
  loadYamlDocument,
  loadYamlDocumentSync,
  loadYamlSource,
  loadYamlSourceSync,
  parseYamlString,
  resolveIncludePath,
  type YamlNodeSpans,
  yamlDocumentSpans,
} from "../yaml-loader";
import type { CelExpressionPlan } from "./cel-compiler";
import type { CelMacroDefinition } from "./cel-macros";
import { FRAME_COPY_RULE } from "./hrg/frame";
import { buildFrameExpressionPlan } from "./hrg/frame-program";
import {
  type FrontendResources,
  type InventorySpec,
  inventoryPhonologyPath,
  inventoryPhonologyReference,
  parseInventorySpec,
} from "./inventory";
import {
  DSL_ROOT_KEYS,
  ForeachExpansionError,
  type NormalizedDslSpec,
  normalizeResourceAliases,
  parseDslSpec,
} from "./parser";
import { parseRecognitionConfig } from "./recognition-config";
import {
  assertValidSpec,
  type DiagnosticDocumentSpans,
  type DocumentSpanOrigin,
  type RelationFeatureSchemas,
  type ValidationDiagnostic,
  validatedHrgSchema,
  validatedRelationFeatureSchemas,
} from "./validation";

type PlainObject = Record<string, unknown>;

/** Rule name -> resource path of the file whose `rules:` block declares it (#219). */
type RuleOrigins = Readonly<Record<string, string>>;
const PARAMETER_ORIGINS = new WeakMap<object, readonly YamlNodeSpans[]>();
const RULE_DOCUMENT_SPANS = new WeakMap<object, readonly DiagnosticDocumentSpans[]>();
const FUNCTION_BODY_SPANS = new WeakMap<object, readonly YamlNodeSpans[]>();
const NO_PARAMETER_ORIGINS: readonly YamlNodeSpans[] = Object.freeze([]);

function sourceLookupPath(entry: DiagnosticDocumentSpans): readonly (string | number)[] {
  return entry.compiledPath ?? entry.value.path;
}

/**
 * Winning authored root-parameter locations, with original document paths.
 * Generated accent/voice values and other compiled surfaces are not covered.
 * The immutable entries are serializable; object identity only locates the index.
 */
export function rulepackParameterOrigins(spec: CompiledRulepack): readonly YamlNodeSpans[] {
  return PARAMETER_ORIGINS.get(spec) ?? NO_PARAMETER_ORIGINS;
}

/** Authored diagnostic spans, compiled rule paths, and macro body parents. */
export function rulepackRuleDocumentSpans(
  spec: CompiledRulepack,
): readonly DiagnosticDocumentSpans[] {
  return RULE_DOCUMENT_SPANS.get(spec) ?? NO_PARAMETER_ORIGINS;
}

/** Follow deepMergeChildWins: arrays/scalars replace, objects retain untouched siblings. */
function mergeParameterOrigins(
  base: PlainObject,
  child: PlainObject,
  origins = PARAMETER_ORIGINS,
): readonly YamlNodeSpans[] {
  function replaced(path: readonly (string | number)[]): boolean {
    let baseValue: unknown = base;
    let childValue: unknown = child;
    for (const key of path) {
      if (!isPlainObject(baseValue) || !isPlainObject(childValue)) return true;
      if (!Object.hasOwn(childValue, key)) return false;
      baseValue = baseValue[key];
      childValue = childValue[key];
    }
    return true;
  }
  return Object.freeze([
    ...(origins.get(base) ?? NO_PARAMETER_ORIGINS).filter(
      (entry) => !replaced(sourceLookupPath(entry)),
    ),
    ...(origins.get(child) ?? NO_PARAMETER_ORIGINS),
  ]);
}

/** Loader-derived rule origins: which rulepack file declared each rule. */
export function rulepackRuleOrigins(spec: CompiledRulepack): RuleOrigins {
  return Object.freeze(
    Object.fromEntries(
      rulepackRuleDocumentSpans(spec).flatMap((entry) => {
        const path = sourceLookupPath(entry);
        return path.length === 2 && path[0] === "rules" && typeof path[1] === "string"
          ? [[path[1], entry.value.resource]]
          : [];
      }),
    ),
  );
}

/** Loader-derived resource identity, never authored vocabulary evidence. */
export function rulepackMapOrigins(
  spec: CompiledRulepack,
): Readonly<Record<string, Readonly<Record<string, string>>>> {
  const tables = new Map<string, Map<string, string>>();
  for (const entry of rulepackRuleDocumentSpans(spec)) {
    const path = sourceLookupPath(entry);
    if (path[0] !== "maps" || typeof path[1] !== "string") continue;
    if (path.length !== 2 && path.length !== 3) continue;
    const table = tables.get(path[1]) ?? new Map<string, string>();
    tables.set(path[1], table);
    if (path.length === 3 && typeof path[2] === "string") {
      table.set(path[2], entry.value.resource);
    }
  }
  return Object.freeze(
    Object.fromEntries(
      [...tables].map(([name, entries]) => [name, Object.freeze(Object.fromEntries(entries))]),
    ),
  );
}

/** Parse authored YAML and normalize resource aliases before document composition. */
function parseRulepackDocument(source: string, label: string): PlainObject {
  const resource = label.replace(/^(included|base) rulepack /, "");
  const authored = parseYamlString(source, label, {
    resource,
    role: "rulepack",
  });
  if (!isPlainObject(authored)) {
    throw new Error(`E_RULEPACK_DOCUMENT: ${label} must be a YAML object document`);
  }
  const aliases: ValidationDiagnostic[] = [];
  const document = normalizeResourceAliases(authored, aliases);
  // Bind each declaration before merging: inherited resources keep their owner.
  // Includes deliberately remain relative for child-first shadow/fallback.
  if (isPlainObject(document.resources)) {
    document.resources = Object.fromEntries(
      Object.entries(document.resources).map(([role, value]) => [
        role,
        resolveResourceReference(resource, value),
      ]),
    );
  }
  if (Object.hasOwn(document, "accent_policy_path")) {
    document.accent_policy_path = resolveResourceReference(resource, document.accent_policy_path);
  }
  for (const [section, keys] of [
    ["speakers", ["dir", "definition_path"]],
    ["text_parser", ["table_path"]],
  ] as const) {
    const value = document[section];
    if (!isPlainObject(value)) continue;
    document[section] = { ...value };
    for (const key of keys) {
      if (Object.hasOwn(value, key)) {
        (document[section] as PlainObject)[key] = resolveResourceReference(resource, value[key]);
      }
    }
  }
  const authoredSpans = yamlDocumentSpans(authored);
  const defineAliases = authoredSpans.flatMap((alias) => {
    const path = alias.value.path;
    const target = alias.aliasTarget?.path;
    if (path.length !== 3 || path[0] !== "rules" || path[2] !== "define" || !target) return [];
    return authoredSpans.flatMap((entry) => {
      const childPath = entry.value.path;
      if (
        childPath.length !== target.length + 1 ||
        typeof childPath[target.length] !== "string" ||
        !target.every((part, index) => part === childPath[index])
      ) {
        return [];
      }
      return [
        Object.freeze({
          ...entry,
          compiledPath: Object.freeze([...path, childPath[target.length]]),
        }),
      ];
    });
  });
  RULEPACK_DIAGNOSTICS.set(document, aliases);
  PARAMETER_ORIGINS.set(
    document,
    Object.freeze(
      yamlDocumentSpans(authored).filter((entry) => entry.value.path[0] === "parameters"),
    ),
  );
  RULE_DOCUMENT_SPANS.set(
    document,
    Object.freeze([
      ...authoredSpans.filter(
        (entry) =>
          entry.value.path[0] === "predicates" ||
          entry.value.path[0] === "patterns" ||
          entry.value.path[0] === "relations" ||
          entry.value.path[0] === "schema" ||
          entry.value.path[0] === "maps" ||
          entry.value.path[0] === "string_sets" ||
          entry.value.path[0] === "tags" ||
          entry.value.path[0] === "frame_programs" ||
          (entry.value.path[0] === "phases" &&
            typeof entry.value.path[1] === "number" &&
            entry.value.path.length <= 3) ||
          (entry.value.path[0] === "rules" &&
            (entry.value.path.every((part) => typeof part === "string") ||
              (entry.value.path[2] === "apply" && typeof entry.value.path[3] === "number") ||
              entry.value.path[2] === "set" ||
              entry.value.path[2] === "insert_points" ||
              entry.value.path[2] === "constraint" ||
              (entry.value.path[2] === "select" && entry.value.path[3] === "where"))),
      ),
      ...defineAliases,
    ]),
  );
  FUNCTION_BODY_SPANS.set(
    document,
    Object.freeze(
      yamlDocumentSpans(authored).filter(
        ({ value: { path } }) => path.length === 3 && path[0] === "functions" && path[2] === "body",
      ),
    ),
  );
  return document;
}

function freezeRecursively<T>(value: T): T {
  if (value === null || typeof value !== "object" || Object.isFrozen(value)) return value;
  for (const nested of Object.values(value)) freezeRecursively(nested);
  return Object.freeze(value);
}

const MERGED_CHILD_ROOT_KEYS = new Set([
  "functions",
  "rules",
  "predicates",
  "patterns",
  "relations",
  "string_sets",
  "maps",
  "tags",
  "frame_programs",
  "syllabification",
  "text_recognition",
  "phases",
  "topology",
]);

const ALLOWED_UNMERGED_CHILD_ROOT_KEYS = new Set(["version", "include"]);

function hasNonEmptyValue(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.some((entry) => hasNonEmptyValue(entry));
  if (typeof value === "object") {
    return Object.values(value as PlainObject).some((entry) => hasNonEmptyValue(entry));
  }
  return true;
}

export const DEFAULT_FRONTEND_ID = "qlatt-english";

// ---------------------------------------------------------------------------
// Include resolution: load child specs and merge them into the root spec
// ---------------------------------------------------------------------------

/**
 * Merge a child spec into the root spec, mutating root in-place.
 *
 * Merge semantics:
 * - rules, predicates, patterns, relations, tags: merge by key, error on duplicate
 * - phases: concat (root first, then child)
 * - topology: concat + dedup each sub-key (hierarchy, parallel, point)
 * - All other fields (version, parameters, output, etc.): root wins, child ignored
 */
function mergeChildIntoRoot(root: PlainObject, child: PlainObject, childPath: string): PlainObject {
  const merged = cloneValue(root);
  if (!isPlainObject(merged)) {
    throw new Error("E_RULEPACK_COMPILE: normalized root must remain an object");
  }
  RULEPACK_DIAGNOSTICS.set(merged, [
    ...(RULEPACK_DIAGNOSTICS.get(root) ?? []),
    ...(RULEPACK_DIAGNOSTICS.get(child) ?? []),
  ]);
  // Includes do not merge parameters; the cloned root retains their authored locations.
  PARAMETER_ORIGINS.set(merged, PARAMETER_ORIGINS.get(root) ?? NO_PARAMETER_ORIGINS);
  FUNCTION_BODY_SPANS.set(
    merged,
    Object.freeze([
      ...(FUNCTION_BODY_SPANS.get(root) ?? []),
      ...(FUNCTION_BODY_SPANS.get(child) ?? []),
    ]),
  );
  RULE_DOCUMENT_SPANS.set(
    merged,
    Object.freeze([
      ...(RULE_DOCUMENT_SPANS.get(root) ?? []),
      ...(RULE_DOCUMENT_SPANS.get(child) ?? []).filter((entry) => entry.value.path[0] !== "phases"),
    ]),
  );
  INHERITABLE_SHADOWED_RULES.set(merged, {
    ...INHERITABLE_SHADOWED_RULES.get(root),
    ...INHERITABLE_SHADOWED_RULES.get(child),
  });
  // Merge keyed dictionaries (error on duplicate).
  // Chunk 3: `string_sets` and `maps` are pipeline-level reusable literal-data
  // blocks; merge them the same way as predicates so a child include can
  // declare them.
  for (const key of [
    "functions",
    "rules",
    "predicates",
    "patterns",
    "relations",
    "string_sets",
    "maps",
    "tags",
    "frame_programs",
  ] as const) {
    const childDict = (child[key] ?? {}) as Record<string, unknown>;
    for (const [k, v] of Object.entries(childDict)) {
      if (!merged[key]) merged[key] = {};
      const rootDict = merged[key] as Record<string, unknown>;
      if (rootDict[k] !== undefined) {
        throw new Error(`Duplicate ${key} "${k}" in included file ${childPath}`);
      }
      rootDict[k] = v;
    }
  }

  // Syllabification: a single whole-object block (not a keyed dictionary).  A
  // child include may supply it; error if both root and child declare one.
  if (child.syllabification !== undefined && hasNonEmptyValue(child.syllabification)) {
    if (merged.syllabification !== undefined && hasNonEmptyValue(merged.syllabification)) {
      throw new Error(`Duplicate syllabification block in included file ${childPath}`);
    }
    merged.syllabification = child.syllabification;
  }

  // Phases: concat (root first, then child in include order)
  if (child.text_recognition !== undefined) {
    if (merged.text_recognition !== undefined) {
      throw new Error(`Duplicate text_recognition block in included file ${childPath}`);
    }
    merged.text_recognition = child.text_recognition;
  }

  const childPhases = child.phases as unknown[];
  if (Array.isArray(childPhases) && childPhases.length > 0) {
    const phaseOffset = Array.isArray(merged.phases) ? merged.phases.length : 0;
    const phaseSpans = (RULE_DOCUMENT_SPANS.get(child) ?? []).flatMap((entry) => {
      const path = entry.compiledPath ?? entry.value.path;
      if (path[0] !== "phases" || typeof path[1] !== "number") return [];
      return [
        Object.freeze({
          ...entry,
          compiledPath: Object.freeze(["phases", path[1] + phaseOffset, ...path.slice(2)]),
        }),
      ];
    });
    RULE_DOCUMENT_SPANS.set(
      merged,
      Object.freeze([...(RULE_DOCUMENT_SPANS.get(merged) ?? []), ...phaseSpans]),
    );
    merged.phases = [...(Array.isArray(merged.phases) ? merged.phases : []), ...childPhases];
  }

  // Topology: concat + dedup each sub-key
  const childTopology = child.topology as PlainObject | undefined;
  if (childTopology && typeof childTopology === "object") {
    if (!merged.topology) merged.topology = {};
    const rootTopology = merged.topology as PlainObject;
    for (const sub of ["hierarchy", "parallel", "point"] as const) {
      const childArr = (childTopology as Record<string, unknown>)[sub];
      if (Array.isArray(childArr) && childArr.length > 0) {
        rootTopology[sub] = [
          ...new Set([
            ...(Array.isArray(rootTopology[sub]) ? (rootTopology[sub] as string[]) : []),
            ...(childArr as string[]),
          ]),
        ];
      }
    }
  }

  for (const [key, value] of Object.entries(child)) {
    if (MERGED_CHILD_ROOT_KEYS.has(key)) continue;
    if (ALLOWED_UNMERGED_CHILD_ROOT_KEYS.has(key)) continue;
    if (!DSL_ROOT_KEYS.has(key)) continue;
    if (!hasNonEmptyValue(value)) continue;
    throw new Error(
      `E_UNMERGED_CHILD_ROOT_KEY: included file ${childPath} declares non-empty root key "${key}", but mergeChildIntoRoot does not merge that key`,
    );
  }

  return merged;
}

// ---------------------------------------------------------------------------
// Cross-frontend inheritance: `extends: <baseFrontendId>`
// ---------------------------------------------------------------------------
//
// A frontend rulepack may declare `extends: qlatt-english` to inherit the base
// frontend's root document (version, parameters/policy tree, output, speaker/
// source paths, transcription, …). The child's own root keys override the base
// via deep merge (child wins at every leaf; arrays and scalars replace, nested
// objects merge). This lets a near-clone frontend (e.g. qlatt-beauty) be
// expressed as "base + delta" instead of a full copy.
//
// Included files are resolved with a base-directory FALLBACK: a relative
// include that is absent under the child frontend's directory is resolved
// against the base frontend's directory instead. This is how the child inherits
// the base's byte-identical phase files without keeping local copies — beauty's
// own files (which exist under its directory) override "by path", and any file
// it does not provide falls through to the base.
//
// Only the child's root document is merged (NOT the base's resolved includes),
// so the base contributes root-level data (parameters, output, …) while rules/
// phases come from the child's own (fallback-resolved) include list.
//
// A child file that SHADOWS a base include (same relative path as an entry of
// the base's own `include:` list, e.g. both frontends' pipeline.yaml) inherits
// that base file's INHERITED_SHADOWED_FILE_KEYS dictionaries key-wise: an entry
// the child declares replaces the base's entry of that name whole, and every
// other base entry is inherited. It also inherits the base file's rules that
// the child frontend runs but does not define (see INHERITED_SHADOWED_FILE_KEYS).
// Everything else in a shadowing file (phases, include, string_sets, …) is
// still the child's alone, and the base file's own nested includes are not
// followed.

/** Directory portion of a "/"-separated resource path. */
function dirOfPath(path: string): string {
  return path.substring(0, path.lastIndexOf("/"));
}

/**
 * Keyed sections a child file inherits from the base include it shadows.
 * `string_sets` is not among them: inheriting it would hand an extending
 * frontend every base set, and a child has no way to decline one.
 *
 * `rules` is inherited by a narrower test, for the same reason: a shadowing
 * file inherits a rule of the base file only when no file of the child
 * frontend defines a rule of that name AND one of the child frontend's phases
 * names it. A base rule the child does not run stays out of its compiled
 * rulepack, so leaving a rule out of every phase is how a child declines it;
 * a rule the child defines anywhere replaces the base's whole. The phase lists
 * are only complete once every include is resolved, so the base file's rules
 * are carried as candidates (INHERITABLE_SHADOWED_RULES) and
 * inheritPhasedShadowedRules settles them then. An inherited rule's origin is
 * the base file its body was read from.
 */
const INHERITED_SHADOWED_FILE_KEYS = ["predicates", "maps", "tags", "relations"] as const;

/** A base file's rule that a shadowing child file left undefined. */
type InheritableRule = Readonly<{ rule: unknown; spans: readonly YamlNodeSpans[] }>;
/** Rule name -> the shadowed base file's rule, until the phases settle it. */
const INHERITABLE_SHADOWED_RULES = new WeakMap<object, Readonly<Record<string, InheritableRule>>>();

/**
 * Add to a fully include-resolved document each candidate rule of a shadowed
 * base file that the document does not define and one of its phases names.
 */
function inheritPhasedShadowedRules(resolved: PlainObject): void {
  const candidates = INHERITABLE_SHADOWED_RULES.get(resolved);
  if (!candidates) return;
  const phased = new Set<unknown>();
  for (const phase of Array.isArray(resolved.phases) ? resolved.phases : []) {
    if (!isPlainObject(phase) || !Array.isArray(phase.rules)) continue;
    for (const name of phase.rules) phased.add(name);
  }
  const defined = isPlainObject(resolved.rules) ? resolved.rules : {};
  const inherited = Object.entries(candidates).filter(
    ([name]) => !Object.hasOwn(defined, name) && phased.has(name),
  );
  if (inherited.length === 0) return;
  RULE_DOCUMENT_SPANS.set(
    resolved,
    Object.freeze([
      ...(RULE_DOCUMENT_SPANS.get(resolved) ?? []),
      ...inherited.flatMap(([, candidate]) => candidate.spans),
    ]),
  );
  resolved.rules = {
    ...defined,
    ...Object.fromEntries(inherited.map(([name, candidate]) => [name, candidate.rule])),
  };
}

/**
 * Lay a child file's INHERITED_SHADOWED_FILE_KEYS over the base file it
 * shadows: per section, base entries first, child entries replacing by name.
 * The base file's rules become candidates for inheritPhasedShadowedRules.
 */
function inheritShadowedFileSections(baseFile: PlainObject, childFile: PlainObject): PlainObject {
  const merged: PlainObject = { ...childFile };
  RULEPACK_DIAGNOSTICS.set(merged, RULEPACK_DIAGNOSTICS.get(childFile) ?? []);
  for (const key of INHERITED_SHADOWED_FILE_KEYS) {
    const baseDict = baseFile[key];
    if (!isPlainObject(baseDict)) continue;
    const childDict = childFile[key];
    merged[key] = {
      ...(cloneValue(baseDict) as PlainObject),
      ...(isPlainObject(childDict) ? childDict : {}),
    };
  }
  RULE_DOCUMENT_SPANS.set(
    merged,
    Object.freeze([
      ...(RULE_DOCUMENT_SPANS.get(childFile) ?? []),
      ...(RULE_DOCUMENT_SPANS.get(baseFile) ?? []).filter((entry) => {
        const path = sourceLookupPath(entry);
        if (
          typeof path[0] !== "string" ||
          !INHERITED_SHADOWED_FILE_KEYS.some((key) => key === path[0]) ||
          typeof path[1] !== "string"
        ) {
          return false;
        }
        const childEntries = childFile[path[0]];
        return !isPlainObject(childEntries) || !Object.hasOwn(childEntries, path[1]);
      }),
    ]),
  );
  FUNCTION_BODY_SPANS.set(merged, FUNCTION_BODY_SPANS.get(childFile) ?? NO_PARAMETER_ORIGINS);
  INHERITABLE_SHADOWED_RULES.set(
    merged,
    Object.fromEntries(
      Object.entries(isPlainObject(baseFile.rules) ? baseFile.rules : {}).map(([name, rule]) => [
        name,
        {
          rule: cloneValue(rule),
          spans: (RULE_DOCUMENT_SPANS.get(baseFile) ?? []).filter(
            (entry) =>
              sourceLookupPath(entry)[0] === "rules" && sourceLookupPath(entry)[1] === name,
          ),
        },
      ]),
    ),
  );
  return merged;
}

/**
 * Deep-merge two plain objects, child winning at every leaf.
 * - Two plain objects → merge keys recursively.
 * - Anything else (arrays, scalars, type mismatch) → child value replaces base.
 */
function deepMergeChildWins(base: unknown, child: unknown): unknown {
  if (isPlainObject(base) && isPlainObject(child)) {
    const out: PlainObject = {};
    for (const key of Object.keys(base)) out[key] = cloneValue(base[key]);
    for (const [key, value] of Object.entries(child)) {
      out[key] = key in out ? deepMergeChildWins(out[key], value) : cloneValue(value);
    }
    return out;
  }
  return cloneValue(child);
}

/** Base-directory fallback for include resolution under `extends`. */
type IncludeFallback = {
  readonly fromDir: string;
  readonly toDir: string;
  /** Absolute paths of the base root document's own `include:` entries. */
  readonly baseIncludes: ReadonlySet<string>;
};

function includeFallbackFor(
  rootPath: string,
  basePath: string,
  baseDoc: PlainObject,
): IncludeFallback {
  const baseIncludes = Array.isArray(baseDoc.include) ? (baseDoc.include as string[]) : [];
  return {
    fromDir: dirOfPath(rootPath),
    toDir: dirOfPath(basePath),
    baseIncludes: new Set(baseIncludes.map((relPath) => resolveIncludePath(basePath, relPath))),
  };
}

/**
 * Rewrite a child-directory absolute include path to its base-directory
 * equivalent, when the child does not provide the file. Returns null when no
 * fallback applies.
 */
function fallbackIncludePath(
  absPath: string,
  fallback: IncludeFallback | undefined,
): string | null {
  if (!fallback) return null;
  const prefix = fallback.fromDir + "/";
  if (!absPath.startsWith(prefix)) return null;
  return fallback.toDir + "/" + absPath.slice(prefix.length);
}

/**
 * The base include a child-directory file shadows, or null when the base's
 * `include:` list has no file at the same relative path.
 */
function shadowedBaseIncludePath(
  absPath: string,
  fallback: IncludeFallback | undefined,
): string | null {
  const basePath = fallbackIncludePath(absPath, fallback);
  return basePath !== null && fallback?.baseIncludes.has(basePath) ? basePath : null;
}

/**
 * Synchronously resolve includes for a parsed spec.
 * Recursively loads, parses, and merges child specs.
 * Detects circular includes via a set of already-seen paths.
 * When `fallback` is set (child `extends` a base frontend), a relative include
 * absent under the child directory is loaded from the base directory instead.
 */
function resolveIncludesSync(
  spec: PlainObject,
  parentPath: string,
  seen?: Set<string>,
  fallback?: IncludeFallback,
): PlainObject {
  const seenPaths = seen ?? new Set([parentPath]);
  const includes = spec.include as string[] | undefined;
  if (!includes || includes.length === 0) return spec;

  let resolved = spec;

  for (const relPath of includes) {
    let absPath = resolveIncludePath(parentPath, relPath);
    let source: string;
    let shadowedPath: string | null = null;
    try {
      source = loadYamlSourceSync(absPath);
      shadowedPath = shadowedBaseIncludePath(absPath, fallback);
    } catch (error) {
      // Only a file the child directory does not have is read from the base;
      // one that is there but could not be loaded is an error.
      const altPath = fallbackIncludePath(absPath, fallback);
      if (altPath === null || !isYamlNotFoundError(error)) throw error;
      source = loadYamlSourceSync(altPath);
      absPath = altPath;
    }
    if (seenPaths.has(absPath)) {
      throw new Error(`Circular include detected: ${absPath} (from ${parentPath})`);
    }
    seenPaths.add(absPath);

    let childDocument = parseRulepackDocument(source, `included rulepack ${absPath}`);
    if (shadowedPath !== null) {
      childDocument = inheritShadowedFileSections(
        parseRulepackDocument(loadYamlSourceSync(shadowedPath), `base rulepack ${shadowedPath}`),
        childDocument,
      );
    }
    const resolvedChild = resolveIncludesSync(childDocument, absPath, seenPaths, fallback);
    resolved = mergeChildIntoRoot(resolved, resolvedChild, absPath);
  }

  return resolved;
}

/**
 * Synchronously resolve a root document's `extends` clause, returning the merged
 * root and the include fallback (child dir → base dir) to use when resolving the
 * merged root's includes. When no `extends` is present, the document and an
 * undefined fallback are returned unchanged.
 */
function resolveExtendsSync(
  rootDoc: PlainObject,
  rootPath: string,
): { doc: PlainObject; fallback: IncludeFallback | undefined } {
  const baseId = rootDoc.extends;
  if (typeof baseId !== "string" || baseId.length === 0) {
    return { doc: rootDoc, fallback: undefined };
  }
  const basePath = resolveBundledRulepackPath(baseId);
  const baseSource = loadYamlSourceSync(basePath);
  const baseDoc = parseRulepackDocument(baseSource, `base rulepack ${basePath}`);
  const merged = deepMergeChildWins(baseDoc, rootDoc) as PlainObject;
  RULEPACK_DIAGNOSTICS.set(merged, [
    ...(RULEPACK_DIAGNOSTICS.get(baseDoc) ?? []),
    ...(RULEPACK_DIAGNOSTICS.get(rootDoc) ?? []),
  ]);
  PARAMETER_ORIGINS.set(merged, mergeParameterOrigins(baseDoc, rootDoc));
  RULE_DOCUMENT_SPANS.set(merged, mergeParameterOrigins(baseDoc, rootDoc, RULE_DOCUMENT_SPANS));
  FUNCTION_BODY_SPANS.set(merged, mergeParameterOrigins(baseDoc, rootDoc, FUNCTION_BODY_SPANS));
  delete merged.extends;
  return {
    doc: merged,
    fallback: includeFallbackFor(rootPath, basePath, baseDoc),
  };
}

/** Async counterpart to {@link resolveExtendsSync}. */
async function resolveExtendsAsync(
  rootDoc: PlainObject,
  rootPath: string,
): Promise<{ doc: PlainObject; fallback: IncludeFallback | undefined }> {
  const baseId = rootDoc.extends;
  if (typeof baseId !== "string" || baseId.length === 0) {
    return { doc: rootDoc, fallback: undefined };
  }
  const basePath = await preloadBundledRulepackPath(baseId);
  const baseSource = await loadYamlSource(basePath);
  const baseDoc = parseRulepackDocument(baseSource, `base rulepack ${basePath}`);
  const merged = deepMergeChildWins(baseDoc, rootDoc) as PlainObject;
  RULEPACK_DIAGNOSTICS.set(merged, [
    ...(RULEPACK_DIAGNOSTICS.get(baseDoc) ?? []),
    ...(RULEPACK_DIAGNOSTICS.get(rootDoc) ?? []),
  ]);
  PARAMETER_ORIGINS.set(merged, mergeParameterOrigins(baseDoc, rootDoc));
  RULE_DOCUMENT_SPANS.set(merged, mergeParameterOrigins(baseDoc, rootDoc, RULE_DOCUMENT_SPANS));
  FUNCTION_BODY_SPANS.set(merged, mergeParameterOrigins(baseDoc, rootDoc, FUNCTION_BODY_SPANS));
  delete merged.extends;
  return {
    doc: merged,
    fallback: includeFallbackFor(rootPath, basePath, baseDoc),
  };
}

/**
 * Asynchronously resolve includes for a parsed spec.
 * Same as resolveIncludesSync but uses async loadYamlSource.
 */
async function resolveIncludesAsync(
  spec: PlainObject,
  parentPath: string,
  seen?: Set<string>,
  fallback?: IncludeFallback,
): Promise<PlainObject> {
  const seenPaths = seen ?? new Set([parentPath]);
  const includes = spec.include as string[] | undefined;
  if (!includes || includes.length === 0) return spec;

  let resolved = spec;

  for (const relPath of includes) {
    let absPath = resolveIncludePath(parentPath, relPath);
    let source: string;
    let shadowedPath: string | null = null;
    try {
      source = await loadYamlSource(absPath);
      shadowedPath = shadowedBaseIncludePath(absPath, fallback);
    } catch (error) {
      // See resolveIncludesSync: fall back only when the file is absent.
      const altPath = fallbackIncludePath(absPath, fallback);
      if (altPath === null || !isYamlNotFoundError(error)) throw error;
      source = await loadYamlSource(altPath);
      absPath = altPath;
    }
    if (seenPaths.has(absPath)) {
      throw new Error(`Circular include detected: ${absPath} (from ${parentPath})`);
    }
    seenPaths.add(absPath);

    let childDocument = parseRulepackDocument(source, `included rulepack ${absPath}`);
    if (shadowedPath !== null) {
      childDocument = inheritShadowedFileSections(
        parseRulepackDocument(await loadYamlSource(shadowedPath), `base rulepack ${shadowedPath}`),
        childDocument,
      );
    }
    const resolvedChild = await resolveIncludesAsync(childDocument, absPath, seenPaths, fallback);
    resolved = mergeChildIntoRoot(resolved, resolvedChild, absPath);
  }

  return resolved;
}

export type CompiledRulepack = Readonly<NormalizedDslSpec>;

export function rulepackRelationFeatureSchemas(spec: CompiledRulepack): RelationFeatureSchemas {
  return validatedRelationFeatureSchemas(spec);
}

/** Checked static Item/relation declarations; runtime enrichment remains explicit. */
export function rulepackHrgSchema(spec: CompiledRulepack) {
  const schema = validatedHrgSchema(spec);
  if (!schema) throw new Error("E_FRONTEND_CONFIG: schema is required for TTS construction");
  return schema;
}

const BUNDLED_RULEPACK_CACHE = new Map<string, CompiledRulepack>();
const RULEPACK_DIAGNOSTICS = new WeakMap<object, readonly ValidationDiagnostic[]>();
const VALIDATED_RULEPACKS = new WeakSet<object>();
const FRAME_EXPRESSION_PLANS = new WeakMap<object, CelExpressionPlan>();

/**
 * Which frame expressions of a compiled rulepack run as compiled closures and
 * which are interpreted (cel-compiler.ts): decided once, when the rulepack is
 * compiled. Its `diagnostics` hold one info entry with the counts.
 */
export function frameExpressionPlan(spec: CompiledRulepack): CelExpressionPlan | undefined {
  return FRAME_EXPRESSION_PLANS.get(spec);
}

/** Successful compiler validation, including its original inventory/schema context. */
export function assertCompiledRulepack(spec: CompiledRulepack): void {
  if (!VALIDATED_RULEPACKS.has(spec))
    throw new Error("E_RULEPACK_UNCHECKED: compile the rulepack before requesting attributes");
}

function validationInventoryPhonemes(inventory: InventorySpec | null): string[] | undefined {
  if (!inventory) return undefined;
  const symbols = new Set(Object.keys(inventory.normalization_aliases ?? {}));
  for (const phoneme of Object.keys(inventory.phoneme_targets)) {
    symbols.add(phoneme);
    for (const marker of Object.values(inventory.stress_markers)) {
      if (phoneme.endsWith(marker)) symbols.add(phoneme.slice(0, -marker.length));
    }
  }
  return [...symbols];
}

function recordDiagnostics(spec: CompiledRulepack, diagnostics: ValidationDiagnostic[]): void {
  VALIDATED_RULEPACKS.add(spec);
  FRAME_EXPRESSION_PLANS.set(spec, buildFrameExpressionPlan(spec));
  RULEPACK_DIAGNOSTICS.set(
    spec,
    Object.freeze(diagnostics.map((diagnostic) => Object.freeze({ ...diagnostic }))),
  );
}

export function getRulepackValidationDiagnostics(
  spec: CompiledRulepack,
): readonly ValidationDiagnostic[] {
  return RULEPACK_DIAGNOSTICS.get(spec) ?? Object.freeze([]);
}

function parseComposedRulepack(
  merged: PlainObject,
  voices: ReadonlyMap<string, VoiceDocument>,
): NormalizedDslSpec {
  const calls = new Map<string, readonly CelMacroDefinition[]>();
  const paths: {
    compiled: readonly (string | number)[];
    authored: readonly (string | number)[];
  }[] = [];
  let spec: NormalizedDslSpec;
  try {
    spec = parseDslSpec(
      withVoiceRulePolicy(merged, voices),
      (path, macros) => {
        calls.set(path, macros);
      },
      (compiled, authored) => {
        paths.push({ compiled, authored });
      },
    );
  } catch (error) {
    if (!(error instanceof ForeachExpansionError)) throw error;
    const matches = (RULE_DOCUMENT_SPANS.get(merged) ?? []).filter((entry) => {
      const path = sourceLookupPath(entry);
      return (
        path.length === error.path.length && path.every((part, index) => part === error.path[index])
      );
    });
    const span = matches.length === 1 ? matches[0][error.position] : undefined;
    if (!span) throw error;
    throw new Error(`${error.message} [${span.resource}:${span.line}:${span.column}]`, {
      cause: error,
    });
  }
  const bodies = FUNCTION_BODY_SPANS.get(merged) ?? [];
  const originsOf = (macros: readonly CelMacroDefinition[]): readonly DocumentSpanOrigin[] =>
    Object.freeze(
      macros.flatMap((macro) => {
        const matches = bodies.filter((entry) => entry.value.path[1] === macro.name);
        if (matches.length !== 1) return [];
        return [
          Object.freeze({
            documentSpan: matches[0].value,
            parents: originsOf(macro.dependencies),
          }),
        ];
      }),
    );
  const spans = RULE_DOCUMENT_SPANS.get(merged) ?? [];
  const pathOf = (entry: DiagnosticDocumentSpans) =>
    sourceLookupPath(entry)
      .map((part, index) =>
        typeof part === "number" ? `[${part}]` : `${index > 0 ? "." : ""}${part}`,
      )
      .join("");
  const authoredSpans = spans.map((entry) => {
    const path = pathOf(entry);
    const macros = calls.get(path);
    if (
      !macros ||
      sourceLookupPath(entry).some((part) => typeof part === "string" && /[.[\]]/.test(part)) ||
      spans.filter((candidate) => pathOf(candidate) === path).length !== 1
    ) {
      return entry;
    }
    const parents = originsOf(macros);
    return parents.length ? Object.freeze({ ...entry, parents }) : entry;
  });
  const sources = new Map<string, DiagnosticDocumentSpans[]>();
  for (const entry of authoredSpans) {
    const key = JSON.stringify(sourceLookupPath(entry));
    sources.set(key, [...(sources.get(key) ?? []), entry]);
  }
  const compiledSpans = authoredSpans.filter(
    (entry) =>
      entry.value.path[0] === "predicates" ||
      entry.value.path[0] === "patterns" ||
      entry.value.path[0] === "relations" ||
      entry.value.path[0] === "maps" ||
      entry.value.path[0] === "string_sets" ||
      entry.value.path[0] === "tags" ||
      entry.value.path[0] === "frame_programs" ||
      entry.value.path[0] === "phases" ||
      entry.value.path.every((part) => typeof part === "string"),
  );
  for (const { compiled, authored } of paths) {
    const matches = sources.get(JSON.stringify(authored)) ?? [];
    if (matches.length !== 1) continue;
    compiledSpans.push(
      Object.freeze({ ...matches[0], compiledPath: Object.freeze([...compiled]) }),
    );
  }
  // Order diagnostics use a normalized phase name instead of its array index.
  // Preserve the authored path and do not attribute a duplicate name to one entry.
  const phaseNames = spec.phases.map((phase) => phase.name);
  const phaseOrderSpans = compiledSpans.flatMap((entry) => {
    const path = entry.compiledPath ?? entry.value.path;
    if (path[0] !== "phases" || typeof path[1] !== "number" || path[2] !== "after") {
      return [];
    }
    const name = phaseNames[path[1]];
    if (!name || phaseNames.filter((candidate) => candidate === name).length !== 1) return [];
    return [Object.freeze({ ...entry, compiledPath: Object.freeze(["phases", name, "after"]) })];
  });
  RULE_DOCUMENT_SPANS.set(spec, Object.freeze([...compiledSpans, ...phaseOrderSpans]));
  return spec;
}

export function compileRuleEngineSpec(source: unknown): CompiledRulepack {
  const parameterSchemaDeclared = isPlainObject(source) && Object.hasOwn(source, "parameters");
  const aliases: ValidationDiagnostic[] = [];
  const voiced = withVoiceRulePolicy(source, loadVoiceRuleDocuments(source));
  const authored = typeof voiced === "string" ? parseYamlString(voiced, "dsl spec") : voiced;
  const document = isPlainObject(authored) ? normalizeResourceAliases(authored, aliases) : authored;
  const spec = parseDslSpec(document);
  const inventory =
    typeof spec.resources.inventory === "string"
      ? loadInventorySpecFromPath(spec.resources.inventory)
      : null;
  const diagnostics = assertValidSpec(spec, {
    inventoryPhonemes: validationInventoryPhonemes(inventory),
    parameterSchemaDeclared,
    documentSpans: yamlDocumentSpans(authored).filter((entry) => entry.value.path[0] === "schema"),
  });
  recordDiagnostics(spec, [...aliases, ...diagnostics]);
  freezeRecursively(spec);
  return spec;
}

/** String-ID view of the selected package endpoints for existing callers. */
type BundledFrontendManifest = { frontends: (FrontendManifestEntry & { entryPoint: string })[] };

function frontendCatalogue(discovery: PackageDiscovery): BundledFrontendManifest {
  return {
    frontends: discovery.frontends.map((entry) => {
      findPackageEntry(discovery.frontends, entry.id, "frontend");
      const backend = findPackageEntry(discovery.backends, entry.defaultBackend, "backend");
      findPackageEntry(discovery.backends, backend.id, "backend");
      const supportedExperiments = discovery.packages
        .flatMap((pkg) => pkg.supportedPairs)
        .filter(
          (pair) =>
            pair.frontend.package === entry.endpoint.package && pair.frontend.id === entry.id,
        )
        .map((pair) => {
          const supported = findPackageEntry(discovery.backends, pair.backend, "backend");
          findPackageEntry(discovery.backends, supported.id, "backend");
          return supported.id;
        });
      return {
        id: entry.id,
        name: entry.name,
        description: entry.description,
        entryPoint: entry.source,
        defaultExperiment: backend.id,
        supportedExperiments,
      };
    }),
  };
}

export function loadBundledFrontendManifest(): BundledFrontendManifest {
  return frontendCatalogue(loadBundledPackages());
}

export async function preloadBundledFrontendManifest(): Promise<BundledFrontendManifest> {
  return frontendCatalogue(await preloadBundledPackages());
}

function cataloguePaths(manifest: BundledFrontendManifest): Map<string, string> {
  const paths = new Map<string, string>();
  for (const entry of manifest.frontends) {
    paths.set(entry.id, entry.entryPoint);
  }
  return paths;
}

function catalogueRulepackPath(paths: ReadonlyMap<string, string>, frontendId: string): string {
  const specPath = paths.get(frontendId);
  if (specPath !== undefined) return specPath;
  const known = [...paths.keys()].sort();
  throw new Error(
    `E_FRONTEND_ID_UNKNOWN: '${frontendId}' is not a bundled frontend` +
      (known.length > 0 ? ` (known: ${known.join(", ")})` : ""),
  );
}

export function listBundledFrontendIds(): string[] {
  return [...cataloguePaths(loadBundledFrontendManifest()).keys()].sort();
}

export function resolveBundledRulepackPath(frontendId: string = DEFAULT_FRONTEND_ID): string {
  return catalogueRulepackPath(cataloguePaths(loadBundledFrontendManifest()), frontendId);
}

/** Discover without blocking and retain source for subsequent synchronous TTS. */
export async function preloadBundledRulepackPath(
  frontendId: string = DEFAULT_FRONTEND_ID,
): Promise<string> {
  return catalogueRulepackPath(cataloguePaths(await preloadBundledFrontendManifest()), frontendId);
}

export function listBundledRulepackPaths(): string[] {
  const known = new Set<string>([
    ...BUNDLED_RULEPACK_CACHE.keys(),
    ...cataloguePaths(loadBundledFrontendManifest()).values(),
  ]);
  return [...known].sort();
}

/**
 * The error for a rule pack that could not be loaded: "path unknown" when the
 * file does not exist, and the loader's own error for anything else.
 */
function rulepackPathUnknown(specPath: string, cause: unknown): unknown {
  if (!isYamlNotFoundError(cause)) return cause;
  const known = listBundledRulepackPaths();
  return new Error(
    `E_RULESET_PATH_UNKNOWN: '${specPath}' could not be loaded` +
      (known.length > 0 ? ` (known: ${known.join(", ")})` : ""),
    { cause },
  );
}

export function loadRulepackSpecFromPath(specPath: string): CompiledRulepack {
  const cached = BUNDLED_RULEPACK_CACHE.get(specPath);
  if (cached) return cached;

  let source = "";
  try {
    source = loadYamlSourceSync(specPath);
  } catch (cause) {
    throw rulepackPathUnknown(specPath, cause);
  }

  // Resolve `extends` (cross-frontend inheritance) first, then resolve includes
  // on the raw parsed YAML, then normalize the merged tree exactly once.
  // Previously the root was normalized twice: once before include resolution and
  // again on the merged result. Normalizing only the final merged tree parses
  // each spec (root and every child) exactly one time.
  const { doc: rootDoc, fallback } = resolveExtendsSync(
    parseRulepackDocument(source, specPath),
    specPath,
  );
  const merged = resolveIncludesSync(rootDoc, specPath, undefined, fallback);
  inheritPhasedShadowedRules(merged);
  if (typeof merged.accent_policy_path === "string") {
    attachAccentPolicy(
      merged,
      loadYamlSourceSync(merged.accent_policy_path),
      merged.accent_policy_path,
    );
  }
  const spec = parseComposedRulepack(merged, loadVoiceRuleDocuments(merged));
  PARAMETER_ORIGINS.set(spec, PARAMETER_ORIGINS.get(merged) ?? NO_PARAMETER_ORIGINS);
  const inventory =
    typeof spec.resources.inventory === "string"
      ? loadInventorySpecFromPath(spec.resources.inventory)
      : null;
  const diagnostics = assertValidSpec(spec, {
    inventoryPhonemes: validationInventoryPhonemes(inventory),
    documentSpans: [...rulepackParameterOrigins(spec), ...rulepackRuleDocumentSpans(spec)],
    requireLoweringSpec: true,
    requireTagVocabulary: true,
    requireSyllabification: true,
  });
  recordDiagnostics(spec, [...(RULEPACK_DIAGNOSTICS.get(merged) ?? []), ...diagnostics]);
  freezeRecursively(spec);
  BUNDLED_RULEPACK_CACHE.set(specPath, spec);
  return spec;
}

/** Load the cited accent policy into the static CEL parameter schema. */
function attachAccentPolicy(spec: PlainObject, source: string, path: string): void {
  const policy = parseRulepackDocument(source, path);
  const assignment = policy.accent_assignment;
  if (
    !isPlainObject(assignment) ||
    typeof assignment.metrical_stress_overrides_word_class !== "boolean"
  ) {
    throw new Error(
      `E_ACCENT_POLICY: ${path} requires boolean metrical_stress_overrides_word_class`,
    );
  }
  const parameters = isPlainObject(spec.parameters) ? spec.parameters : {};
  const existing = isPlainObject(parameters.policy) ? parameters.policy : {};
  // This whole subtree is synthesized below; no prior root declaration still owns it.
  PARAMETER_ORIGINS.set(
    spec,
    Object.freeze(
      (PARAMETER_ORIGINS.get(spec) ?? NO_PARAMETER_ORIGINS).filter(
        ({ value: { path } }) =>
          !(path[0] === "parameters" && path[1] === "policy" && path[2] === "accent_assignment"),
      ),
    ),
  );
  spec.parameters = {
    ...parameters,
    policy: {
      ...existing,
      accent_assignment: {
        metrical_stress_overrides_word_class: {
          value: assignment.metrical_stress_overrides_word_class,
          citations: [
            ...(Array.isArray(policy.citations) ? policy.citations : []),
            "Engineering choice: authored metrical stress overrides word class (Qlatt #152)",
          ],
        },
      },
    },
  };
}

export async function preloadRulepackSpecFromPath(specPath: string): Promise<CompiledRulepack> {
  const cached = BUNDLED_RULEPACK_CACHE.get(specPath);
  if (cached) return cached;

  let source = "";
  try {
    source = await loadYamlSource(specPath);
  } catch (cause) {
    throw rulepackPathUnknown(specPath, cause);
  }

  // See loadRulepackSpecFromPath: resolve `extends` then includes on the raw
  // YAML, then normalize the merged tree exactly once.
  const { doc: rootDoc, fallback } = await resolveExtendsAsync(
    parseRulepackDocument(source, specPath),
    specPath,
  );
  const merged = await resolveIncludesAsync(rootDoc, specPath, undefined, fallback);
  inheritPhasedShadowedRules(merged);
  if (typeof merged.accent_policy_path === "string") {
    attachAccentPolicy(
      merged,
      await loadYamlSource(merged.accent_policy_path),
      merged.accent_policy_path,
    );
  }
  const spec = parseComposedRulepack(merged, await preloadVoiceRuleDocuments(merged));
  PARAMETER_ORIGINS.set(spec, PARAMETER_ORIGINS.get(merged) ?? NO_PARAMETER_ORIGINS);
  const inventory =
    typeof spec.resources.inventory === "string"
      ? await preloadInventorySpecFromPath(spec.resources.inventory)
      : null;
  const diagnostics = assertValidSpec(spec, {
    inventoryPhonemes: validationInventoryPhonemes(inventory),
    documentSpans: [...rulepackParameterOrigins(spec), ...rulepackRuleDocumentSpans(spec)],
    requireLoweringSpec: true,
    requireTagVocabulary: true,
    requireSyllabification: true,
  });
  recordDiagnostics(spec, [...(RULEPACK_DIAGNOSTICS.get(merged) ?? []), ...diagnostics]);
  freezeRecursively(spec);
  BUNDLED_RULEPACK_CACHE.set(specPath, spec);
  return spec;
}

export function loadBundledRulepackSpec(
  frontendId: string = DEFAULT_FRONTEND_ID,
): CompiledRulepack {
  return loadRulepackSpecFromPath(resolveBundledRulepackPath(frontendId));
}

export type UnphasedRule = Readonly<{
  /** Rule name. */
  rule: string;
  /** Resource path of the file that declares it, or "unknown" for ad hoc specs. */
  origin: string;
  /** Frontends whose compiled spec contains the rule. None of them phases it. */
  definedIn: readonly string[];
}>;

/**
 * Rules that no frontend runs (#219). A rule is unphased when every compiled
 * spec that contains it lists it in no phase. A rule declared by a base
 * frontend and phased only by an extending frontend is not unphased, because
 * the extending frontend's compiled spec contains and phases it. Explicit host
 * requests consume define-only rules, but never excuse unexecuted effects.
 */
export function unphasedRules(
  specs: ReadonlyMap<string, CompiledRulepack>,
  hostRequestedRules: readonly string[] = [],
): UnphasedRule[] {
  const definedIn = new Map<string, string[]>();
  const phased = new Set<string>();
  const origins = new Map<string, string>();
  for (const [frontendId, spec] of specs) {
    const rules = isPlainObject(spec.rules) ? spec.rules : {};
    const ruleOrigins = rulepackRuleOrigins(spec);
    for (const name of Object.keys(rules)) {
      // Match only the normalized pure-definition shape. Unknown fields and
      // every nonempty effect surface still require phase membership.
      if (
        hostRequestedRules.includes(name) &&
        Object.entries(rules[name]).every(([key, value]) => {
          if (["select", "define", "citations"].includes(key)) return true;
          if (["apply", "insert_points", "associate", "disassociate"].includes(key)) {
            return Array.isArray(value) && value.length === 0;
          }
          if (["suppress", "delete"].includes(key)) return value === false;
          return (
            [
              "kind",
              "op",
              "match",
              "constraint",
              "contour",
              "scan",
              "splice",
              "insert_point",
              "insert_f0_layer",
            ].includes(key) && value == null
          );
        })
      ) {
        continue;
      }
      const list = definedIn.get(name) ?? [];
      list.push(frontendId);
      definedIn.set(name, list);
      if (!origins.has(name) && typeof ruleOrigins[name] === "string") {
        origins.set(name, ruleOrigins[name]);
      }
    }
    const phases = Array.isArray(spec.phases) ? spec.phases : [];
    for (const phase of phases) {
      if (!isPlainObject(phase) || !Array.isArray(phase.rules)) continue;
      for (const name of phase.rules) if (typeof name === "string") phased.add(name);
    }
  }
  return [...definedIn]
    .filter(([name]) => !phased.has(name))
    .map(([rule, frontends]) => ({
      rule,
      origin: origins.get(rule) ?? "unknown",
      definedIn: Object.freeze(frontends.slice()),
    }))
    .sort((a, b) => a.rule.localeCompare(b.rule));
}

/** `unphasedRules` over every bundled frontend. */
export function findUnphasedBundledRules(): UnphasedRule[] {
  return unphasedRules(
    new Map(listBundledFrontendIds().map((id) => [id, loadBundledRulepackSpec(id)])),
    [FRAME_COPY_RULE],
  );
}

/** Throw `E_RULE_UNPHASED` naming every rule that no bundled frontend runs. */
export function assertBundledRulesPhased(): void {
  const dead = findUnphasedBundledRules();
  if (dead.length === 0) return;
  const detail = dead
    .map(
      (entry) =>
        `${entry.rule} (declared in ${entry.origin}; compiled into ${entry.definedIn.join(", ")})`,
    )
    .join("; ");
  throw new Error(`E_RULE_UNPHASED: rules listed in no phase of any bundled frontend: ${detail}`);
}

export async function preloadBundledRulepackSpec(
  frontendId: string = DEFAULT_FRONTEND_ID,
): Promise<CompiledRulepack> {
  return preloadRulepackSpecFromPath(await preloadBundledRulepackPath(frontendId));
}

const BUNDLED_INVENTORY_CACHE = new Map<string, InventorySpec>();
const FRONTEND_ASSET_CACHE = new Map<string, unknown>();

export function listBundledInventoryPaths(): string[] {
  return [...BUNDLED_INVENTORY_CACHE.keys()].sort();
}

function phonologyUnreadable(path: string, cause: unknown): Error {
  return new Error(`E_INVENTORY_PHONOLOGY_PATH: '${path}' could not be loaded`, { cause });
}

/** Leave malformed declarations intact for the existing owner's validation. */
function resolveResourceReference(parentPath: string, reference: unknown): unknown {
  return typeof reference === "string" && reference.trim()
    ? resolveIncludePath(parentPath, reference)
    : reference;
}

/** Preserve the loader error unless the inventory file does not exist. */
function inventoryPathUnknown(specPath: string, cause: unknown): unknown {
  if (!isYamlNotFoundError(cause)) return cause;
  const known = listBundledInventoryPaths();
  return new Error(
    `E_INVENTORY_PATH_UNKNOWN: '${specPath}' could not be loaded` +
      (known.length > 0 ? ` (known: ${known.join(", ")})` : ""),
    { cause },
  );
}

export function loadInventorySpecFromPath(specPath: string): InventorySpec {
  const cached = BUNDLED_INVENTORY_CACHE.get(specPath);
  if (cached) return cached;

  let source = "";
  try {
    source = loadYamlSourceSync(specPath);
  } catch (cause) {
    throw inventoryPathUnknown(specPath, cause);
  }

  const reference = inventoryPhonologyReference(source);
  const phonologyPath =
    reference === undefined ? undefined : resolveIncludePath(specPath, reference);
  let phonologySource: string | undefined;
  if (phonologyPath !== undefined) {
    try {
      phonologySource = loadYamlSourceSync(phonologyPath);
    } catch (cause) {
      throw phonologyUnreadable(phonologyPath, cause);
    }
  }
  const spec = parseInventorySpec(source, phonologySource);
  BUNDLED_INVENTORY_CACHE.set(specPath, freezeRecursively(spec));
  return spec;
}

export async function preloadInventorySpecFromPath(specPath: string): Promise<InventorySpec> {
  const cached = BUNDLED_INVENTORY_CACHE.get(specPath);
  if (cached) return cached;

  let source = "";
  try {
    source = await loadYamlSource(specPath);
  } catch (cause) {
    throw inventoryPathUnknown(specPath, cause);
  }

  // The phonology document is fetched here, so that nothing is read
  // synchronously on this path.
  const reference = inventoryPhonologyReference(source);
  const phonologyPath =
    reference === undefined ? undefined : resolveIncludePath(specPath, reference);
  let phonologySource: string | undefined;
  if (phonologyPath !== undefined) {
    try {
      phonologySource = await loadYamlSource(phonologyPath);
    } catch (cause) {
      throw phonologyUnreadable(phonologyPath, cause);
    }
  }
  const spec = parseInventorySpec(source, phonologySource);
  BUNDLED_INVENTORY_CACHE.set(specPath, freezeRecursively(spec));
  return spec;
}

// ---------------------------------------------------------------------------
// FrontendResources loader
// ---------------------------------------------------------------------------

function voiceDocumentPath(directory: string, name: string): string {
  if (/^(https?:\/\/|file:)/i.test(directory)) {
    const base = new URL(directory);
    if (!base.pathname.endsWith("/")) base.pathname += "/";
    return new URL(`${name}.yaml`, base).href;
  }
  return `${directory}/${name}.yaml`;
}

/** Acquire the actual requested voice, including names in an open registry. */
export function loadFrontendVoiceDocument(
  registry: VoiceRegistry,
  voiceName: string,
): VoiceDocument {
  const name = voiceNameInRegistry(registry, voiceName);
  const path = voiceDocumentPath(registry.dir, name);
  if (!FRONTEND_ASSET_CACHE.has(path)) {
    FRONTEND_ASSET_CACHE.set(path, freezeRecursively(loadYamlDocumentSync(path)));
  }
  return { path, document: FRONTEND_ASSET_CACHE.get(path) };
}

/** Prepare a selected voice without making a synchronous request. */
export async function preloadFrontendVoiceDocument(
  registry: VoiceRegistry,
  voiceName: string,
): Promise<VoiceDocument> {
  const name = voiceNameInRegistry(registry, voiceName);
  const path = voiceDocumentPath(registry.dir, name);
  if (!FRONTEND_ASSET_CACHE.has(path)) {
    FRONTEND_ASSET_CACHE.set(path, freezeRecursively(await loadYamlDocument(path)));
  }
  return { path, document: FRONTEND_ASSET_CACHE.get(path) };
}

/** Raw programmatic specs need only their declared voice rule documents here. */
export function loadVoiceRuleDocuments(source: unknown): ReadonlyMap<string, VoiceDocument> {
  const registry = voiceRuleRegistry(source);
  const documents = new Map<string, VoiceDocument>();
  if (!registry) return documents;
  for (const name of new Set([registry.default, ...registry.voices])) {
    const path = voiceDocumentPath(registry.dir, name);
    if (!FRONTEND_ASSET_CACHE.has(path)) {
      FRONTEND_ASSET_CACHE.set(path, freezeRecursively(loadYamlDocumentSync(path)));
    }
    documents.set(name, { path, document: FRONTEND_ASSET_CACHE.get(path) });
  }
  return documents;
}

/** Async compilation acquires the same documents through the same owner cache. */
export async function preloadVoiceRuleDocuments(
  source: unknown,
): Promise<ReadonlyMap<string, VoiceDocument>> {
  const registry = voiceRuleRegistry(source);
  const documents = new Map<string, VoiceDocument>();
  if (!registry) return documents;
  for (const name of new Set([registry.default, ...registry.voices])) {
    const path = voiceDocumentPath(registry.dir, name);
    if (!FRONTEND_ASSET_CACHE.has(path)) {
      FRONTEND_ASSET_CACHE.set(path, freezeRecursively(await loadYamlDocument(path)));
    }
    documents.set(name, { path, document: FRONTEND_ASSET_CACHE.get(path) });
  }
  return documents;
}

/** Acquire the contour asynchronously for browser vocabulary checks. */
export async function preloadFrontendSourceContour(
  spec: unknown,
): Promise<FrontendResources["sourceContour"]> {
  if (!isPlainObject(spec)) {
    throw new Error("E_FRONTEND_SPEC: frontend spec must be an object");
  }
  const path = isPlainObject(spec.resources) ? spec.resources.source_contour : undefined;
  if (path == null) return undefined;
  if (typeof path !== "string" || !path.trim()) {
    throw new Error("E_FRONTEND_CONFIG: source_contour is required");
  }
  try {
    if (!FRONTEND_ASSET_CACHE.has(path)) {
      FRONTEND_ASSET_CACHE.set(
        path,
        freezeRecursively(parseSourceContourDocument(await loadYamlDocument(path))),
      );
    }
  } catch (cause) {
    throw new Error(`E_FRONTEND_CONFIG: source_contour could not load '${path}'`, { cause });
  }
  return { path, spec: FRONTEND_ASSET_CACHE.get(path) as SourceContourSpec };
}

/**
 * Load inventory and resource paths from a parsed frontend.yaml spec.
 * Every resource path originates in the spec — no hardcoded defaults.
 */
export function loadFrontendResources(spec: unknown): FrontendResources {
  if (!isPlainObject(spec)) {
    throw new Error("E_FRONTEND_SPEC: frontend spec must be an object");
  }
  const declaredResources = isPlainObject(spec.resources) ? spec.resources : {};
  const inventoryPath = declaredResources.inventory;
  if (typeof inventoryPath !== "string" || inventoryPath.length === 0) {
    throw new Error("E_FRONTEND_SPEC: resources.inventory is required");
  }
  const requireAsset = (
    value: unknown,
    name: string,
    load: (path: string) => unknown = loadYamlDocumentSync,
  ): string => {
    if (typeof value !== "string" || !value.trim()) {
      throw new Error(`E_FRONTEND_CONFIG: ${name} is required`);
    }
    try {
      if (!FRONTEND_ASSET_CACHE.has(value)) {
        FRONTEND_ASSET_CACHE.set(value, freezeRecursively(load(value)));
      }
    } catch (cause) {
      if (cause instanceof Error && cause.message.startsWith("E_FRONTEND_CONFIG:")) throw cause;
      throw new Error(`E_FRONTEND_CONFIG: ${name} could not load '${value}'`, { cause });
    }
    return value;
  };
  // Pronunciation and number normalization consume this same parsed document.
  const ltsPath = requireAsset(declaredResources.lts, "lts", (path) => {
    const document: unknown = path.endsWith(".json")
      ? JSON.parse(loadYamlSourceSync(path))
      : loadYamlDocumentSync<unknown>(path);
    if (document === null || document === undefined) {
      throw new Error(`E_YAML_SCHEMA: '${path}' resolved to empty document`);
    }
    return path.endsWith(".json") && isLtsTableDocument(document)
      ? document
      : parseLtsRulesData(document);
  });
  const tablePronouncer =
    ltsPath.endsWith(".json") && isLtsTableDocument(FRONTEND_ASSET_CACHE.get(ltsPath));
  let morphology: MorphologyContext | undefined;
  if (!tablePronouncer || declaredResources.morphology != null) {
    const path = requireAsset(declaredResources.morphology, "morphology");
    const data = FRONTEND_ASSET_CACHE.get(path);
    const phonotacticsPath = requireAsset(
      resolveResourceReference(path, isPlainObject(data) ? data.phonotactics_path : undefined),
      "morphology.phonotactics_path",
    );
    morphology = {
      path,
      data: data as MorphologyData,
      phonotactics: FRONTEND_ASSET_CACHE.get(phonotacticsPath) as PhonotacticsData,
    };
  }
  let stress: StressContext | undefined;
  if (!tablePronouncer || declaredResources.stress_policy != null) {
    const path = requireAsset(declaredResources.stress_policy, "stress_policy", (path) => {
      const raw = loadYamlDocumentSync(path);
      const phonotacticsPath = requireAsset(
        resolveResourceReference(path, isPlainObject(raw) ? raw.phonotactics_path : undefined),
        "stress_policy.phonotactics_path",
      );
      const phonotactics = FRONTEND_ASSET_CACHE.get(phonotacticsPath) as PhonotacticsData;
      try {
        const policy = { ...parseStressPolicy(raw, phonotactics), phonotacticsPath };
        return { path, policy, phonotactics };
      } catch (cause) {
        throw new Error(`E_STRESS_POLICY: ${path}: ${String(cause)}`, { cause });
      }
    });
    stress = FRONTEND_ASSET_CACHE.get(path) as StressContext;
  }
  validateFrontendRuntimeConfig(spec);
  const inventory = loadInventorySpecFromPath(inventoryPath);
  const speakerProfilePath =
    declaredResources.speaker_profile == null
      ? undefined
      : requireAsset(declaredResources.speaker_profile, "speaker_profile", (path) =>
          parseSpeakerProfileDocument(loadYamlDocumentSync(path)),
        );
  const sourceContourPath =
    declaredResources.source_contour == null
      ? undefined
      : requireAsset(declaredResources.source_contour, "source_contour", (path) =>
          parseSourceContourDocument(loadYamlDocumentSync(path)),
        );
  const textParserConfig = parseTextParserConfig(spec);
  const speakers = isPlainObject(spec.speakers) ? spec.speakers : {};
  const speakerDefinitionPath =
    speakers.definition_path == null
      ? undefined
      : requireAsset(speakers.definition_path, "speakers.definition_path");
  if (textParserConfig) requireAsset(textParserConfig.tablePath, "text_parser.table_path");
  const lexiconReference = declaredResources.lexicon;
  const lexiconPath =
    lexiconReference == null
      ? undefined
      : requireAsset(lexiconReference, "lexicon", loadCmuDictionaryFromPathSync);
  const affectPresetsPath =
    declaredResources.affect_presets == null
      ? undefined
      : requireAsset(declaredResources.affect_presets, "affect_presets", (path) =>
          parseAffectPresets(loadYamlDocumentSync(path)),
        );
  const vqChannelsPath =
    declaredResources.vq_channels == null
      ? undefined
      : requireAsset(declaredResources.vq_channels, "vq_channels", (path) => {
          const document = loadYamlDocumentSync(path);
          return {
            channels: parseVoiceQualityChannels(document),
            rdPolicy: readRdPolicy(document),
          };
        });
  return assembleFrontendResources(spec, inventory, {
    inventoryPath,
    ltsPath,
    morphology,
    stress,
    speakerProfilePath,
    sourceContourPath,
    speakerDefinitionPath,
    textParserConfig,
    lexiconPath,
    affectPresetsPath,
    vqChannelsPath,
  });
}

/** Acquire the complete declared runtime resources using only async loaders. */
export async function preloadFrontendResources(spec: unknown): Promise<FrontendResources> {
  if (!isPlainObject(spec)) {
    throw new Error("E_FRONTEND_SPEC: frontend spec must be an object");
  }
  const declaredResources = isPlainObject(spec.resources) ? spec.resources : {};
  const inventoryPath = declaredResources.inventory;
  if (typeof inventoryPath !== "string" || inventoryPath.length === 0) {
    throw new Error("E_FRONTEND_SPEC: resources.inventory is required");
  }
  const requireAsset = async (
    value: unknown,
    name: string,
    load: (path: string) => Promise<unknown> = loadYamlDocument,
  ): Promise<string> => {
    if (typeof value !== "string" || !value.trim()) {
      throw new Error(`E_FRONTEND_CONFIG: ${name} is required`);
    }
    try {
      if (!FRONTEND_ASSET_CACHE.has(value)) {
        FRONTEND_ASSET_CACHE.set(value, freezeRecursively(await load(value)));
      }
    } catch (cause) {
      if (cause instanceof Error && cause.message.startsWith("E_FRONTEND_CONFIG:")) throw cause;
      throw new Error(`E_FRONTEND_CONFIG: ${name} could not load '${value}'`, { cause });
    }
    return value;
  };
  const ltsPath = await requireAsset(declaredResources.lts, "lts", async (path) => {
    const document: unknown = path.endsWith(".json")
      ? JSON.parse(await loadYamlSource(path))
      : await loadYamlDocument(path);
    if (document === null || document === undefined) {
      throw new Error(`E_YAML_SCHEMA: '${path}' resolved to empty document`);
    }
    return path.endsWith(".json") && isLtsTableDocument(document)
      ? document
      : parseLtsRulesData(document);
  });
  const tablePronouncer =
    ltsPath.endsWith(".json") && isLtsTableDocument(FRONTEND_ASSET_CACHE.get(ltsPath));
  let morphology: MorphologyContext | undefined;
  if (!tablePronouncer || declaredResources.morphology != null) {
    const path = await requireAsset(declaredResources.morphology, "morphology");
    const data = FRONTEND_ASSET_CACHE.get(path);
    const phonotacticsPath = await requireAsset(
      resolveResourceReference(path, isPlainObject(data) ? data.phonotactics_path : undefined),
      "morphology.phonotactics_path",
    );
    morphology = {
      path,
      data: data as MorphologyData,
      phonotactics: FRONTEND_ASSET_CACHE.get(phonotacticsPath) as PhonotacticsData,
    };
  }
  let stress: StressContext | undefined;
  if (!tablePronouncer || declaredResources.stress_policy != null) {
    const path = await requireAsset(
      declaredResources.stress_policy,
      "stress_policy",
      async (path) => {
        const raw = await loadYamlDocument(path);
        const phonotacticsPath = await requireAsset(
          resolveResourceReference(path, isPlainObject(raw) ? raw.phonotactics_path : undefined),
          "stress_policy.phonotactics_path",
        );
        const phonotactics = FRONTEND_ASSET_CACHE.get(phonotacticsPath) as PhonotacticsData;
        try {
          const policy = { ...parseStressPolicy(raw, phonotactics), phonotacticsPath };
          return { path, policy, phonotactics };
        } catch (cause) {
          throw new Error(`E_STRESS_POLICY: ${path}: ${String(cause)}`, { cause });
        }
      },
    );
    stress = FRONTEND_ASSET_CACHE.get(path) as StressContext;
  }
  validateFrontendRuntimeConfig(spec);
  const inventory = await preloadInventorySpecFromPath(inventoryPath);
  const speakerProfilePath =
    declaredResources.speaker_profile == null
      ? undefined
      : await requireAsset(declaredResources.speaker_profile, "speaker_profile", async (path) =>
          parseSpeakerProfileDocument(await loadYamlDocument(path)),
        );
  const sourceContourPath =
    declaredResources.source_contour == null
      ? undefined
      : await requireAsset(declaredResources.source_contour, "source_contour", async (path) =>
          parseSourceContourDocument(await loadYamlDocument(path)),
        );
  const textParserConfig = parseTextParserConfig(spec);
  const speakers = isPlainObject(spec.speakers) ? spec.speakers : {};
  const speakerDefinitionPath =
    speakers.definition_path == null
      ? undefined
      : await requireAsset(speakers.definition_path, "speakers.definition_path");
  if (textParserConfig) await requireAsset(textParserConfig.tablePath, "text_parser.table_path");
  const lexiconPath =
    declaredResources.lexicon == null
      ? undefined
      : await requireAsset(declaredResources.lexicon, "lexicon", preloadCmuDictionaryFromPath);
  const affectPresetsPath =
    declaredResources.affect_presets == null
      ? undefined
      : await requireAsset(declaredResources.affect_presets, "affect_presets", async (path) =>
          parseAffectPresets(await loadYamlDocument(path)),
        );
  const vqChannelsPath =
    declaredResources.vq_channels == null
      ? undefined
      : await requireAsset(declaredResources.vq_channels, "vq_channels", async (path) => {
          const document = await loadYamlDocument(path);
          return {
            channels: parseVoiceQualityChannels(document),
            rdPolicy: readRdPolicy(document),
          };
        });
  return assembleFrontendResources(spec, inventory, {
    inventoryPath,
    ltsPath,
    morphology,
    stress,
    speakerProfilePath,
    sourceContourPath,
    speakerDefinitionPath,
    textParserConfig,
    lexiconPath,
    affectPresetsPath,
    vqChannelsPath,
  });
}

function validateFrontendRuntimeConfig(spec: Record<string, unknown>): void {
  const normalization = isPlainObject(spec.normalization) ? spec.normalization : {};
  if (!Array.isArray(normalization.phases) || !normalization.phases.length)
    throw new Error("E_FRONTEND_CONFIG: normalization.phases is required");
  if (!parseRecognitionConfig(spec))
    throw new Error("E_FRONTEND_CONFIG: text_recognition is required");
  const punctuationTokens = isPlainObject(spec.transcription)
    ? spec.transcription.punctuation_tokens
    : undefined;
  if (
    !Array.isArray(punctuationTokens) ||
    !punctuationTokens.length ||
    !punctuationTokens.every(
      (token): token is string => typeof token === "string" && token.length > 0,
    )
  ) {
    throw new Error("E_FRONTEND_CONFIG: transcription.punctuation_tokens is required");
  }
}

/** Assemble already acquired documents; no loader or fallback is called here. */
function assembleFrontendResources(
  spec: Record<string, unknown>,
  inventory: InventorySpec,
  {
    inventoryPath,
    ltsPath,
    morphology,
    stress,
    speakerProfilePath,
    sourceContourPath,
    speakerDefinitionPath,
    textParserConfig,
    lexiconPath,
    affectPresetsPath,
    vqChannelsPath,
  }: {
    inventoryPath: string;
    ltsPath: string;
    morphology?: MorphologyContext;
    stress?: StressContext;
    speakerProfilePath?: string;
    sourceContourPath?: string;
    speakerDefinitionPath?: string;
    textParserConfig: TextParserConfig | null;
    lexiconPath?: string;
    affectPresetsPath?: string;
    vqChannelsPath?: string;
  },
): FrontendResources {
  const phonologyReference = inventoryPhonologyPath(inventory);
  const phonologyPath =
    phonologyReference === undefined
      ? undefined
      : resolveIncludePath(inventoryPath, phonologyReference);
  const vqChannels =
    vqChannelsPath === undefined
      ? undefined
      : {
          path: vqChannelsPath,
          ...(FRONTEND_ASSET_CACHE.get(vqChannelsPath) as {
            channels: readonly VoiceQualityChannel[];
            rdPolicy: RdPolicy;
          }),
        };
  const affectLibrary =
    affectPresetsPath === undefined
      ? undefined
      : (FRONTEND_ASSET_CACHE.get(affectPresetsPath) as AffectLibrary);
  if (affectLibrary && vqChannels) {
    validateAffectPresetChannels(affectLibrary, vqChannels.channels);
  }
  return freezeRecursively({
    inventory,
    ...(Object.hasOwn(spec, "inline_markers")
      ? { inlineMarkers: parseInlineMarkers(spec.inline_markers) }
      : {}),
    inventoryPath,
    inventoryDocuments:
      phonologyPath === undefined ? [inventoryPath] : [inventoryPath, phonologyPath],
    lts: { path: ltsPath, document: FRONTEND_ASSET_CACHE.get(ltsPath) },
    ...(!ltsPath.endsWith(".json") || !isLtsTableDocument(FRONTEND_ASSET_CACHE.get(ltsPath))
      ? {
          pronunciationLayers: parsePronunciationLayers(
            isPlainObject(spec.transcription) ? spec.transcription.pronunciation_layers : undefined,
          ),
        }
      : {}),
    ...(morphology === undefined ? {} : { morphology }),
    ...(stress === undefined ? {} : { stress }),
    ...(speakerDefinitionPath === undefined
      ? {}
      : {
          speakerDefinition: {
            path: speakerDefinitionPath,
            data: FRONTEND_ASSET_CACHE.get(speakerDefinitionPath),
          },
        }),
    ...(lexiconPath === undefined
      ? {}
      : {
          lexicon: {
            path: lexiconPath,
            dictionary: FRONTEND_ASSET_CACHE.get(lexiconPath) as CmuDictionary,
          },
        }),
    ...(affectPresetsPath === undefined || !affectLibrary
      ? {}
      : {
          affectPresets: {
            path: affectPresetsPath,
            library: affectLibrary,
          },
        }),
    ...(vqChannels ? { vqChannels } : {}),
    ...(textParserConfig === null
      ? {}
      : {
          textParser: {
            config: textParserConfig,
            table: FRONTEND_ASSET_CACHE.get(textParserConfig.tablePath) as TextParserTable,
          },
        }),
    ...(sourceContourPath === undefined
      ? {}
      : {
          sourceContour: {
            path: sourceContourPath,
            spec: FRONTEND_ASSET_CACHE.get(sourceContourPath) as SourceContourSpec,
          },
        }),
    ...(speakerProfilePath === undefined
      ? {}
      : {
          speakerProfile: {
            path: speakerProfilePath,
            spec: FRONTEND_ASSET_CACHE.get(speakerProfilePath) as SpeakerProfileSpec,
          },
        }),
  });
}

/** One prepared frontend, using the existing rulepack and resource caches. */
export type ResolvedFrontend = Readonly<{
  spec: CompiledRulepack;
  resources: FrontendResources;
  voices: Readonly<Record<string, VoiceDocument>>;
}>;

function requestedVoices(spec: CompiledRulepack, selectedVoice?: string): string[] {
  const registry = getVoiceRegistry(spec);
  return registry
    ? [
        ...new Set([
          registry.default,
          ...registry.voices,
          ...(selectedVoice ? [selectedVoice] : []),
        ]),
      ]
    : [];
}

/** Prepare the declared closure before synchronous execution. */
export function resolveFrontend(specPath: string, selectedVoice?: string): ResolvedFrontend {
  const spec = loadRulepackSpecFromPath(specPath);
  const resources = loadFrontendResources(spec);
  const registry = getVoiceRegistry(spec);
  const voices: Record<string, VoiceDocument> = Object.create(null);
  if (registry) {
    for (const name of requestedVoices(spec, selectedVoice)) {
      voices[voiceNameInRegistry(registry, name)] = loadFrontendVoiceDocument(registry, name);
    }
  }
  return freezeRecursively({ spec, resources, voices });
}

/** Acquire the same closure without synchronous loads on a cache miss. */
export async function preloadFrontend(
  specPath: string,
  selectedVoice?: string,
): Promise<ResolvedFrontend> {
  const spec = await preloadRulepackSpecFromPath(specPath);
  const resources = await preloadFrontendResources(spec);
  const registry = getVoiceRegistry(spec);
  const voices: Record<string, VoiceDocument> = Object.create(null);
  if (registry) {
    for (const name of requestedVoices(spec, selectedVoice)) {
      voices[voiceNameInRegistry(registry, name)] = await preloadFrontendVoiceDocument(
        registry,
        name,
      );
    }
  }
  return freezeRecursively({ spec, resources, voices });
}
