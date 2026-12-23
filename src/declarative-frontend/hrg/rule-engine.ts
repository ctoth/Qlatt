import type { LtsContext } from "../../g2p/lts-document";
import {
  NUMBER_PHONEMIC_FORMS,
  type NumberPhonemicForm,
  numberPhonemicText,
} from "../../g2p/number-phonemic-text";
import { isPlainObject } from "../../yaml-loader";
import { type CelExpressionPlan, runCelClosure } from "../cel-compiler";
import { evaluateExpression } from "../cel-expressions";
import {
  type InventoryParameterFallback,
  type InventorySelection,
  type InventorySpec,
  materializePhonemeTarget,
} from "../inventory";
import { type CompiledRulepack, frameExpressionPlan, rulepackMapOrigins } from "../rule-pack";
import { trajectoryControlWindows } from "../trajectory-control-windows";
import {
  type FrameRegisterValue,
  type FrameRule,
  type FrameUnit,
  type FrameUnitResult,
  runFrameProgram,
} from "./frame-program";
import type { Item } from "./item";
import { inheritParameterScope, PARAMETER_SCOPE_FEATURE } from "./parameter-scope";
import { evalPath, isNavOp } from "./path";
import type { HrgNode } from "./relation";
import { applyScalarOp } from "./scalar-op";
import { applyToneAssociation } from "./tone-association";
import { type HrgTransaction, NOT_DERIVED } from "./transaction";
import type { ConditionEvidence, FeatureValue, TransactionJournalEntry } from "./types";
import type { Utterance } from "./utterance";

export { PARAMETER_SCOPE_FEATURE } from "./parameter-scope";

export interface GraphRuleEngineOptions {
  lts?: LtsContext;
  phases?: readonly string[];
  parameters?: Readonly<Record<string, unknown>>;
  /** The overlay of each parameter scope, by the scope's name (parameter-scope.ts). */
  parameterScopes?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  inventory?: GraphInventoryResource;
  evaluationOwner?: GraphRuleEvaluationOwner;
  captureTooling?: boolean;
  /** Called with a phase's name when the phase has run, for timing. */
  onPhaseEnd?: (phase: string) => void;
}

export interface GraphInventoryResource {
  spec: InventorySpec;
  decisionId: string;
  onInvalidParameter?: (fallback: InventoryParameterFallback) => void;
}

export interface GraphRuleEngineResult {
  transactions: readonly TransactionJournalEntry[];
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === "string")
    : [];
}

function activeItems(items: readonly Item[]): Item[] {
  return items.filter((item) => item.get("active") !== false);
}

/**
 * The projection of each policy tree that cannot change, by tree: every run
 * projects the compiled rulepack's parameters, which are frozen all the way
 * down, and a phrase is several runs. A projection kept here is frozen too,
 * because every later run's parameters share it.
 */
const policyProjections = new WeakMap<object, unknown>();

export function projectPolicyValues(value: unknown): unknown {
  if (!Array.isArray(value) && !isPlainObject(value)) return value;
  if (policyProjections.has(value)) return policyProjections.get(value);
  let read: readonly unknown[];
  let projected: unknown;
  if (Array.isArray(value)) {
    read = value;
    projected = value.map(projectPolicyValues);
  } else if (Object.hasOwn(value, "value")) {
    read = [value.value];
    projected = projectPolicyValues(value.value);
  } else {
    read = Object.values(value);
    projected = Object.fromEntries(
      Object.entries(value).map(([key, nested]) => [key, projectPolicyValues(nested)]),
    );
  }
  // Kept only when nothing it was made from can change: the tree is frozen
  // and each tree below it was kept. What is not a tree is passed through.
  if (
    Object.isFrozen(value) &&
    read.every(
      (nested) =>
        (!Array.isArray(nested) && !isPlainObject(nested)) || policyProjections.has(nested),
    )
  ) {
    if (projected !== null && typeof projected === "object") Object.freeze(projected);
    policyProjections.set(value, projected);
  }
  return projected;
}

export function mergeParameterRecords(
  base: Readonly<Record<string, unknown>>,
  override: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const current = merged[key];
    merged[key] =
      isPlainObject(current) && isPlainObject(value)
        ? mergeParameterRecords(current, value)
        : value;
  }
  return merged;
}

/**
 * The parameters of each scope, by name, carried on the parameters record of
 * a run under a key no expression can name. Absent when no scope is declared.
 */
const SCOPED_PARAMETERS = Symbol("parameterScopes");
type ScopedParameters = ReadonlyMap<string, Readonly<Record<string, unknown>>>;

function scopedParametersOf(
  params: Readonly<Record<string, unknown>>,
): ScopedParameters | undefined {
  return (params as { [SCOPED_PARAMETERS]?: ScopedParameters })[SCOPED_PARAMETERS];
}

/**
 * The parameters an Item's scope gives it, read on `transaction` so that the
 * decision that put the Item in its scope becomes a dependency. `params`
 * itself for an Item in no scope, and when no scope is declared.
 */
function parametersFor(
  params: Readonly<Record<string, unknown>>,
  item: Item | undefined,
  transaction: HrgTransaction,
): Readonly<Record<string, unknown>> {
  const scopes = scopedParametersOf(params);
  if (!scopes || !item?.has(PARAMETER_SCOPE_FEATURE)) return params;
  const name = transaction.read(item, PARAMETER_SCOPE_FEATURE);
  const scoped = typeof name === "string" ? scopes.get(name) : undefined;
  if (!scoped) {
    throw new Error(
      `E_HRG_PARAMETER_SCOPE: Item '${item.id}' is in the parameter scope '${String(name)}', which is not declared`,
    );
  }
  return scoped;
}

function numericAggregate(args: unknown[], mode: "min" | "max"): number {
  const values = (args.length === 1 && Array.isArray(args[0]) ? args[0] : args).map(
    (value: unknown) => {
      const number = typeof value === "bigint" ? Number(value) : value;
      if (typeof number !== "number" || !Number.isFinite(number)) {
        throw new TypeError(`${mode} requires finite numeric arguments`);
      }
      return number;
    },
  );
  return mode === "min" ? Math.min(...values) : Math.max(...values);
}

/** Fixed computations shared by transactional and requested expression contexts. */
export const PURE_GRAPH_MATH = {
  max: (...args: unknown[]) => numericAggregate(args, "max"),
  min: (...args: unknown[]) => numericAggregate(args, "min"),
  exp: (value: unknown) => Math.exp(Number(value)),
  sqrt: (value: unknown) => Math.sqrt(Number(value)),
  abs: (value: unknown) => Math.abs(Number(value)),
  log: (value: unknown) => Math.log(Number(value)),
  pow: (value: unknown, exponent: unknown) => Number(value) ** Number(exponent),
  contains: (container: unknown, candidate: unknown) =>
    typeof container === "string"
      ? container.includes(String(candidate))
      : Array.isArray(container) && container.includes(candidate),
};

type EvaluationContext = {
  values: Record<string, unknown>;
  /**
   * Give every entry of a `define:` block a value that is computed, by
   * `compute` from the entry's expression, when an expression first reads it,
   * and once: an entry nothing reads is never computed.
   */
  defineLazily: (
    definitions: Readonly<Record<string, unknown>>,
    compute: (expression: unknown) => unknown,
  ) => void;
  /** Position of this context's Item in the scope's Item list. */
  index: number;
  /**
   * Position of the Item the rule is evaluating on: this context's own Item,
   * or, for a context a scan made for a candidate, the Item of the context
   * the scan was called from. `params` is this Item's.
   */
  ruleIndex: number;
  /** The scope's record of the Item being evaluated; see `evaluate`. */
  cursor: { index: number; rule: number };
  functions: Record<string, (...args: unknown[]) => unknown>;
  isItemView: (value: unknown) => boolean;
  owner: GraphRuleEvaluationOwner;
};

export class GraphRuleEvaluationOwner {
  private activeFunctions: Record<string, (...args: unknown[]) => unknown> | null = null;
  private readonly boundFunctions = new Proxy<Record<string, (...args: unknown[]) => unknown>>(
    {},
    {
      get: (_target, property) =>
        typeof property === "string" ? this.activeFunctions?.[property] : undefined,
    },
  );

  evaluate(
    expression: string,
    values: Record<string, unknown>,
    functions: Record<string, (...args: unknown[]) => unknown>,
  ): unknown {
    const previous = this.activeFunctions;
    this.activeFunctions = functions;
    try {
      return evaluateExpression(expression, values, this.boundFunctions);
    } finally {
      this.activeFunctions = previous;
    }
  }
}

interface EvaluationContextOptions {
  utterance: Utterance;
  transaction: HrgTransaction;
  owner: GraphRuleEvaluationOwner;
  items: readonly Item[];
  index: number;
  params: Readonly<Record<string, unknown>>;
  extra?: Readonly<Record<string, unknown>>;
  bindings?: Readonly<Record<string, Item>>;
  relationName?: string;
  predicates?: Readonly<Record<string, unknown>>;
  inventory?: GraphInventoryResource;
}

/** The names an Item view answers beside the Item's features (`view` below). */
const DERIVED_VIEW_NAMES: ReadonlySet<string> = new Set([
  "sync_left",
  "sync_right",
  "syllable",
  "word",
  "parent",
  "daughters",
  "is_final",
  "next_boundary",
]);

/** What every context of one transaction over one Item list shares. */
type EvaluationScope = {
  at: (
    index: number,
    extra: Readonly<Record<string, unknown>>,
    bindings: Readonly<Record<string, Item>>,
  ) => EvaluationContext;
};

/**
 * Build the navigation functions, the views and the dependency recording for
 * one transaction over one list of Items, once. A context (`at`) is then only
 * the named values seen from one Item. A scope must not outlive its
 * transaction or serve another Item list: its functions record what they read
 * on that transaction and index into that list.
 */
function buildEvaluationScope(
  options: Omit<EvaluationContextOptions, "index" | "extra" | "bindings">,
): EvaluationScope {
  const {
    utterance,
    transaction,
    owner,
    items,
    params,
    relationName,
    predicates = {},
    inventory,
  } = options;
  // The Item the expression being evaluated right now is about. One scope
  // serves every context made from it, so the functions that speak of "the
  // current Item" without naming it read this; `evaluate` sets it for the
  // length of one evaluation and puts the outer one back.
  const cursor = { index: -1, rule: -1 };
  const recurse = (index: number, extra: Readonly<Record<string, unknown>>): EvaluationContext =>
    at(index, extra, {}, cursor.rule >= 0 ? cursor.rule : index);
  const views = new Map<Item, Readonly<Record<string, unknown>>>();
  const silenceSymbol = (): string => {
    if (!inventory)
      throw new Error(
        "E_HRG_INVENTORY_REQUIRED: phoneme navigation requires the selected inventory",
      );
    transaction.dependOn(inventory.decisionId);
    return inventory.spec.silence_symbol;
  };
  const isNucleus = (type: unknown): boolean => {
    if (!inventory)
      throw new Error(
        "E_HRG_INVENTORY_REQUIRED: nucleus classification requires the selected inventory",
      );
    transaction.dependOn(inventory.decisionId);
    return inventory.spec.nucleus_types.includes(String(type));
  };
  const itemByView = new WeakMap<object, Item>();
  const structureRelation = utterance.getRelation("SylStructure");
  const structureAncestor = (item: Item, type: string): Item | undefined => {
    let node = structureRelation?.node(item) ?? null;
    while (node) {
      transaction.dependOn(node.write.decisionId);
      if (node.item.type.toLowerCase() === type) return node.item;
      node = node.parent;
    }
    return undefined;
  };
  const structureChildren = (item: Item): Item[] => {
    const node = structureRelation?.node(item);
    if (!node) return [];
    transaction.dependOn(node.write.decisionId);
    return node.daughters
      .map((daughter) => {
        transaction.dependOn(daughter.write.decisionId);
        return daughter.item;
      })
      .filter((child) => !child.has("active") || transaction.read(child, "active") !== false);
  };
  const isFinalSyllable = (item: Item): boolean => {
    if (item.type !== "syllable") return false;
    const parent = structureRelation?.node(item)?.parent?.item;
    if (!parent) return true;
    const siblings = structureChildren(parent).filter((candidate) => candidate.type === "syllable");
    return siblings[siblings.length - 1] === item;
  };
  const nextBoundary = (item: Item): Item | undefined => {
    const word = transaction.read(item, "word");
    if (typeof word !== "string" || transaction.read(item, "phoneme") === silenceSymbol())
      return undefined;
    const start = items.indexOf(item);
    for (let candidateIndex = start + 1; candidateIndex < items.length; candidateIndex += 1) {
      const candidate = items[candidateIndex];
      const breakIndex = transaction.read(candidate, "breakIndex");
      if (
        transaction.read(candidate, "phoneme") === silenceSymbol() ||
        transaction.read(candidate, "punctuationSymbol") != null ||
        (typeof breakIndex === "number" && breakIndex >= 2)
      )
        return candidate;
      const candidateWord = transaction.read(candidate, "word");
      if (typeof candidateWord === "string" && candidateWord !== word) return undefined;
    }
    return undefined;
  };
  const view = (item: Item | undefined): Readonly<Record<string, unknown>> | null => {
    if (!item) return null;
    let result = views.get(item);
    if (!result) {
      result = transaction.view(item, {
        get: (property) => {
          if (property === "segment" && item.type === "frame") {
            const links = utterance.latestAssociationWrites(item, "segment");
            for (const link of links) transaction.dependOn(link.decisionId);
            const active = links.filter((link) => link.active);
            if (active.length > 1) throw new Error(`E_FRAME_SEGMENT_CARDINALITY: ${item.id}`);
            return view(active[0] ? utterance.getItem(active[0].toItemId) : undefined);
          }
          if (!DERIVED_VIEW_NAMES.has(property)) return NOT_DERIVED;
          if (property === "sync_left" || property === "sync_right") {
            const anchor = utterance.temporalAnchor(item);
            if (!anchor) return null;
            transaction.dependOn(anchor.decisionId);
            return property === "sync_left" ? anchor.leftMarkId : anchor.rightMarkId;
          }
          if (property === "syllable" && !item.has("syllable")) {
            return view(structureAncestor(item, "syllable"));
          }
          if (property === "word" && !item.has("word")) {
            return view(structureAncestor(item, "word"));
          }
          if (property === "parent" && !item.has("parent")) {
            const parent = structureRelation?.node(item)?.parent;
            if (parent) transaction.dependOn(parent.write.decisionId);
            return view(parent?.item);
          }
          if (property === "daughters" && !item.has("daughters")) {
            return structureChildren(item).map((child) => view(child));
          }
          if (property === "is_final" && item.type === "syllable") {
            return isFinalSyllable(item);
          }
          if (property === "next_boundary") return view(nextBoundary(item));
          return NOT_DERIVED;
        },
        has: (property) =>
          (property === "segment" && item.type === "frame") ||
          (DERIVED_VIEW_NAMES.has(property) &&
            (property === "sync_left" ||
              property === "sync_right" ||
              (property === "syllable" && structureAncestor(item, "syllable") != null) ||
              (property === "word" && structureAncestor(item, "word") != null) ||
              (property === "parent" && structureRelation?.node(item)?.parent != null) ||
              (property === "daughters" && structureChildren(item).length > 0) ||
              (property === "is_final" && item.type === "syllable") ||
              property === "next_boundary")),
      });
      views.set(item, result);
      itemByView.set(result, item);
    }
    return result;
  };
  const resolveItem = (value: unknown): Item | undefined => {
    if (value == null || typeof value !== "object") return undefined;
    const local = itemByView.get(value);
    if (local) return local;
    if (!("id" in value)) return undefined;
    const id = Reflect.get(value, "id");
    return typeof id === "string" ? utterance.getItem(id) : undefined;
  };
  const offset = (value: unknown, amount: unknown): Readonly<Record<string, unknown>> | null => {
    const source = resolveItem(value);
    const sourceIndex = source ? items.indexOf(source) : -1;
    // A CEL integer literal arrives as a bigint, a double as a number.
    const distance =
      typeof amount === "number" || typeof amount === "bigint" ? Math.trunc(Number(amount)) : 1;
    const target = sourceIndex >= 0 ? items[sourceIndex + distance] : undefined;
    if (target && relationName) {
      const write = utterance.relation(relationName).node(target)?.write;
      if (write) transaction.dependOn(write.decisionId);
    }
    return view(target);
  };
  const merge = (left: unknown, right: unknown): Record<string, unknown> => {
    // A view is not a map of an Item's features: what it lists is a matter of
    // how views are made, and copying it would read every feature unasked.
    if (isItemView(left) || isItemView(right)) {
      throw new Error(
        `E_HRG_VIEW_NOT_A_MAP: rule '${transaction.metadata.ruleId}' passes an Item to merge(); merge takes maps, so name the features to copy`,
      );
    }
    return {
      ...(isPlainObject(left) ? left : {}),
      ...(isPlainObject(right) ? right : {}),
    };
  };
  const association = (
    sourceValue: unknown,
    nameValue: unknown,
  ): Readonly<Record<string, unknown>>[] => {
    const source = resolveItem(sourceValue);
    if (!source || typeof nameValue !== "string") return [];
    const targets: Readonly<Record<string, unknown>>[] = [];
    for (const write of utterance.latestAssociationWrites(source, nameValue)) {
      transaction.dependOn(write.decisionId);
      if (!write.active) continue;
      const target = utterance.getItem(write.toItemId);
      if (!target) continue;
      if (target.has("active") && transaction.read(target, "active") === false) continue;
      const targetView = view(target);
      if (targetView) targets.push(targetView);
    }
    return targets;
  };
  const pointAnchor = (
    sourceValue: unknown,
    ratioValue: unknown,
  ): Record<string, unknown> | null => {
    const source = resolveItem(sourceValue);
    const ratio = Number(ratioValue);
    if (!source || !Number.isFinite(ratio)) return null;
    const anchor = utterance.temporalAnchor(source);
    if (!anchor) return null;
    transaction.dependOn(anchor.decisionId);
    return { leftMarkId: anchor.leftMarkId, rightMarkId: anchor.rightMarkId, ratio };
  };
  const scan = (
    sourceValue: unknown,
    maxStepsValue: unknown,
    condition: unknown,
    direction: -1 | 1,
  ): Readonly<Record<string, unknown>> | null => {
    const source = resolveItem(sourceValue);
    const maxSteps = Math.trunc(Number(maxStepsValue));
    const sourceIndex = source ? items.indexOf(source) : -1;
    if (sourceIndex < 0 || !Number.isFinite(maxSteps) || maxSteps <= 0) return null;
    for (let offsetIndex = 1; offsetIndex <= maxSteps; offsetIndex += 1) {
      const candidateIndex = sourceIndex + direction * offsetIndex;
      const candidate = items[candidateIndex];
      if (!candidate) return null;
      if (relationName) {
        const write = utterance.relation(relationName).node(candidate)?.write;
        if (write) transaction.dependOn(write.decisionId);
      }
      const candidateContext = recurse(candidateIndex, {
        source: view(source),
        candidate: view(candidate),
        scan_offset: direction * offsetIndex,
      });
      if (conditionMatches(condition, candidateContext, predicates)) return view(candidate);
    }
    return null;
  };
  /**
   * Walk from the source (exclusive) until `stopPredicate` holds or the
   * relation ends, at most `maxSteps` items, and count the items on the way
   * for which `countPredicate` holds. The stopping item is not counted.
   */
  const countScan = (
    sourceValue: unknown,
    maxStepsValue: unknown,
    stopPredicate: unknown,
    countPredicate: unknown,
    direction: -1 | 1,
  ): number => {
    const source = resolveItem(sourceValue);
    const maxSteps = Math.trunc(Number(maxStepsValue));
    const sourceIndex = source ? items.indexOf(source) : -1;
    if (
      sourceIndex < 0 ||
      !Number.isFinite(maxSteps) ||
      typeof stopPredicate !== "string" ||
      typeof countPredicate !== "string"
    )
      return 0;
    let count = 0;
    for (let offsetIndex = 1; offsetIndex <= maxSteps; offsetIndex += 1) {
      const candidateIndex = sourceIndex + direction * offsetIndex;
      const candidate = items[candidateIndex];
      if (!candidate) break;
      if (relationName) {
        const write = utterance.relation(relationName).node(candidate)?.write;
        if (write) transaction.dependOn(write.decisionId);
      }
      const candidateContext = recurse(candidateIndex, {
        source: view(source),
        candidate: view(candidate),
        scan_offset: direction * offsetIndex,
      });
      if (conditionMatches({ predicate: stopPredicate }, candidateContext, predicates)) break;
      if (conditionMatches({ predicate: countPredicate }, candidateContext, predicates)) count += 1;
    }
    return count;
  };
  const relationItems = (nameValue: unknown): Item[] => {
    if (typeof nameValue !== "string") return [];
    const relation = utterance.getRelation(nameValue);
    if (!relation) throw new Error(`E_RELATION_UNKNOWN: unknown relation '${nameValue}'`);
    return activeItems(relation.listItems()).map((item) => {
      const write = relation.node(item)?.write;
      if (write) transaction.dependOn(write.decisionId);
      return item;
    });
  };
  const wordSegments = (source: Item): Item[] => {
    const word = structureAncestor(source, "word");
    if (!word) return [];
    const segments: Item[] = [];
    const visit = (item: Item): void => {
      if (item.type.toLowerCase() === "segment") {
        segments.push(item);
        return;
      }
      for (const child of structureChildren(item)) visit(child);
    };
    visit(word);
    return segments;
  };
  const findWithinWord = (
    sourceValue: unknown,
    condition: unknown,
    directionValue: unknown = "ahead",
  ): Readonly<Record<string, unknown>> | null => {
    const source = resolveItem(sourceValue);
    if (!source) return null;
    const word = structureAncestor(source, "word");
    const sourceIndex = items.indexOf(source);
    if (!word || sourceIndex < 0) return null;
    const directionName = typeof directionValue === "string" ? directionValue : "ahead";
    const directions: readonly (-1 | 1)[] =
      directionName === "behind" ? [-1] : directionName === "both" ? [1, -1] : [1];
    for (const direction of directions) {
      for (
        let candidateIndex = sourceIndex + direction;
        candidateIndex >= 0 && candidateIndex < items.length;
        candidateIndex += direction
      ) {
        const candidate = items[candidateIndex];
        if (structureAncestor(candidate, "word") !== word) break;
        const candidateContext = recurse(candidateIndex, {
          source: view(source),
          candidate: view(candidate),
        });
        if (conditionMatches(condition, candidateContext, predicates)) return view(candidate);
      }
    }
    return null;
  };
  const spanMs = (leftValue: unknown, rightValue: unknown): number => {
    const left = resolveItem(leftValue);
    const right = resolveItem(rightValue);
    let leftIndex = left ? items.indexOf(left) : -1;
    let rightIndex = right ? items.indexOf(right) : -1;
    if (leftIndex < 0 || rightIndex < 0) return 0;
    if (leftIndex > rightIndex) [leftIndex, rightIndex] = [rightIndex, leftIndex];
    let durationMs = 0;
    for (let itemIndex = leftIndex; itemIndex <= rightIndex; itemIndex += 1) {
      const duration = transaction.read(items[itemIndex], "duration");
      if (typeof duration === "number" && Number.isFinite(duration)) durationMs += duration;
    }
    return durationMs;
  };
  const navigatePath = (
    sourceValue: unknown,
    pathValue: unknown,
  ): Readonly<Record<string, unknown>> | FeatureValue | undefined | null => {
    const source = resolveItem(sourceValue);
    if (!source || typeof pathValue !== "string") return null;
    let startNode = relationName ? (utterance.relation(relationName).node(source) ?? null) : null;
    if (!startNode) startNode = source.nodes.values().next().value ?? null;
    if (!startNode) return null;
    const segments = pathValue
      .split(".")
      .map((segment) => segment.trim())
      .filter(Boolean);
    const endsInFeature = segments.length > 0 && !isNavOp(segments[segments.length - 1]);
    const result = evalPath(startNode, pathValue, {
      onStep: (node) => transaction.dependOn(node.write.decisionId),
      readFeature: (item, key) => transaction.read(item, key),
    });
    if (endsInFeature) return result.node ? result.value : null;
    return view(result.node?.item);
  };
  const isItemView = (value: unknown): boolean =>
    value !== null && typeof value === "object" && itemByView.has(value);
  // One context: the scope seen from one Item. Only the named values differ
  // between the contexts of a scope.
  const at = (
    index: number,
    extra: Readonly<Record<string, unknown>>,
    bindings: Readonly<Record<string, Item>>,
    ruleIndex: number = index,
  ): EvaluationContext => {
    const bindingViews = Object.fromEntries(
      Object.entries(bindings).map(([name, item]) => [name, view(item)]),
    );
    const navigationItems: Readonly<Record<string, Item | undefined>> = {
      current: items[index],
      prev: items[index - 1],
      next: items[index + 1],
      ...bindings,
    };
    const values = {
      current: view(items[index]),
      prev: view(items[index - 1]),
      next: view(items[index + 1]),
      current_index: index,
      params,
      sets: params.sets,
      maps: params.maps,
      transcription: params.transcription,
      ...bindingViews,
      ...extra,
    } as Record<string, unknown>;
    // Definitions whose values are computed when first read (`defineLazily`).
    let pending: {
      definitions: Readonly<Record<string, unknown>>;
      compute: (expression: unknown) => unknown;
    } | null = null;
    const started = new Set<string>();
    return {
      owner,
      index,
      ruleIndex,
      cursor,
      functions,
      defineLazily: (definitions, compute) => {
        pending = { definitions, compute };
      },
      isItemView,
      values: new Proxy(values, {
        get: (target, property, receiver) => {
          if (
            pending !== null &&
            typeof property === "string" &&
            !started.has(property) &&
            Object.hasOwn(pending.definitions, property)
          ) {
            // Marked first: a definition that reads itself finds no value.
            started.add(property);
            values[property] = pending.compute(pending.definitions[property]);
          }
          if (typeof property === "string" && relationName) {
            const item = navigationItems[property];
            // A text item's value has its own source ancestry. Its append write
            // also depends on preceding source spans for list ordering; reading
            // current text must not make those spans pronunciation ancestors.
            // Explicit prev/next navigation still records that ordering evidence.
            const write =
              item && !(property === "current" && item.type === "normalization")
                ? utterance.relation(relationName).node(item)?.write
                : undefined;
            if (write) transaction.dependOn(write.decisionId);
          }
          // The parameters of the scope of the Item the rule is evaluating on.
          if (property === "params") return parametersFor(params, items[ruleIndex], transaction);
          return Reflect.get(target, property, receiver);
        },
      }),
    };
  };
  // The functions of every context of this scope. None of them closes over an
  // Item position: those that mean "the current Item" read `cursor`.
  const functions: EvaluationContext["functions"] = {
    // #492, #493. Fold one source character at a time so expansions and
    // surrogate pairs cannot shift the UTF-16 coordinates of later warnings.
    foldSource: (text, start, replacements, unlisted, punctuation) => {
      if (
        typeof text !== "string" ||
        typeof start !== "number" ||
        !isPlainObject(replacements) ||
        typeof unlisted !== "string" ||
        !Array.isArray(punctuation)
      ) {
        throw new Error(
          "E_NORMALIZATION_FOLD: expected source text, offset, letter map, pattern and punctuation",
        );
      }
      const excluded = new RegExp(unlisted, "u");
      let result = "";
      let offset = start;
      for (const character of text) {
        const base = character.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
        const folded = Object.hasOwn(replacements, base) ? replacements[base] : base;
        if (typeof folded !== "string")
          throw new Error("E_NORMALIZATION_FOLD: expected a string replacement");
        if ([...folded].some((part) => excluded.test(part) && !punctuation.includes(part))) {
          utterance.diagnostics.warn(
            `Unsupported character '${character}' at source offset ${offset}`,
            { character, offset },
            "NORMALIZATION_UNSUPPORTED_CHARACTER",
          );
        }
        result += folded;
        offset += character.length;
      }
      return result;
    },
    vocabulary: (table, key) => {
      const invalidLookup = (message: string): never => {
        utterance.diagnostics.error(
          message,
          { table, key, ruleId: transaction.metadata.ruleId },
          "E_VOCABULARY_LOOKUP",
        );
        throw new Error(`E_VOCABULARY_LOOKUP: ${message}`);
      };
      if (typeof table !== "string" || typeof key !== "string" || !isPlainObject(params.maps))
        return invalidLookup("table and key must be strings and maps must exist");
      const entries = params.maps[table];
      if (
        !isPlainObject(entries) ||
        !Object.hasOwn(entries, key) ||
        typeof entries[key] !== "string"
      )
        return invalidLookup(`missing ${table}[${key}]`);
      const origins = isPlainObject(params.mapOrigins) ? params.mapOrigins[table] : undefined;
      const resource =
        isPlainObject(origins) && typeof origins[key] === "string"
          ? origins[key]
          : "<programmatic rulepack>";
      const source = items[cursor.index];
      const parents = source
        ? source.featureKeys().flatMap((field) => {
            const write = source.latestWrite(field);
            return write ? [write.decisionId] : [];
          })
        : [];
      const decision = utterance.provenance.add({
        stage: "rules",
        type: "normalization_vocabulary_lookup",
        subject: source?.id ?? table,
        reason: `${transaction.metadata.ruleId} read ${resource}: ${table}[${JSON.stringify(key)}]`,
        citations: [...transaction.metadata.citations],
        parents,
        vocabularyLookup: {
          resource,
          table,
          key,
          value: entries[key],
          ruleId: transaction.metadata.ruleId,
        },
      });
      transaction.dependOn(decision.id);
      return entries[key];
    },
    // A whole number as phonemic text, from the number phone lists of the
    // frontend's letter-to-sound table (src/g2p/number-phonemic-text.ts).
    number_phonemes: (digits, form) => {
      const invalid = (message: string): never => {
        utterance.diagnostics.error(
          message,
          { digits, form, ruleId: transaction.metadata.ruleId },
          "E_NUMBER_PHONEMES",
        );
        throw new Error(`E_NUMBER_PHONEMES: ${message}`);
      };
      if (typeof digits !== "string" || typeof form !== "string")
        return invalid("digits and form must be strings");
      if (!(NUMBER_PHONEMIC_FORMS as readonly string[]).includes(form))
        return invalid(`unknown form '${form}'`);
      if (!isPlainObject(params.lts) || typeof params.lts.path !== "string")
        return invalid("selected LTS context was not supplied");
      const lts = { path: params.lts.path, document: params.lts.document };
      const text = numberPhonemicText(digits, form as NumberPhonemicForm, lts);
      if (text === null) return invalid(`'${digits}' is not read as ${form}`);
      const source = items[cursor.index];
      const decision = utterance.provenance.add({
        stage: "rules",
        type: "normalization_number_composed",
        subject: source?.id ?? digits,
        reason: `${transaction.metadata.ruleId} read '${digits}' as ${form} from the number phone lists of ${lts.path}: ${text}`,
        citations: [...transaction.metadata.citations],
        parents: source
          ? source.featureKeys().flatMap((field) => {
              const write = source.latestWrite(field);
              return write ? [write.decisionId] : [];
            })
          : [],
      });
      transaction.dependOn(decision.id);
      return text;
    },
    ahead: (source, amount = 1) => offset(source, amount),
    behind: (source, amount = 1) => offset(source, -Number(amount)),
    total: (name) => relationItems(name).length,
    // The parameters as another Item's scope gives them (parameter-scope.ts).
    params_of: (value) => parametersFor(params, resolveItem(value), transaction),
    ...PURE_GRAPH_MATH,
    merge,
    // target(key) reads the inventory entry of that name. target(phoneme,
    // stress) selects a phoneme's entry for a lexical stress the way the
    // frontend does when it first makes a Segment: by the inventory's stress
    // markers, and for a secondary stress with no entry of its own by the
    // inventory's cited secondary_stress_fallback. A rule that spells the
    // entry's name itself ("AH2") goes past that policy.
    target: (...args) => {
      const phoneme = args[0];
      if (!inventory)
        throw new Error(
          "E_HRG_INVENTORY_REQUIRED: target() requires the selected frontend inventory",
        );
      transaction.dependOn(inventory.decisionId);
      const byStress = args.length > 1;
      const stress = args[1];
      const materialized = materializePhonemeTarget(phoneme, {
        inventorySpec: inventory.spec,
        diagnostics: utterance.diagnostics,
        onInvalidParameter: inventory.onInvalidParameter,
        ...(byStress
          ? {
              stress: stress == null ? null : Number(stress),
              onSelection: (selection: InventorySelection) => {
                const fallback = inventory.spec.secondary_stress_fallback;
                if (selection.secondaryStressFallback && fallback) {
                  transaction.cite(fallback.citations);
                }
              },
            }
          : {}),
      });
      return Object.freeze({ ...materialized, ...materialized.params });
    },
    assoc: association,
    midpoint: (source) => pointAnchor(source, 0.5),
    at_ratio: pointAnchor,
    at_sync: (markId) =>
      typeof markId === "string" ? { leftMarkId: markId, rightMarkId: markId, ratio: 0 } : null,
    at_offset: (markId, offsetMs) => {
      const offset = Number(offsetMs);
      return typeof markId === "string" && Number.isFinite(offset)
        ? { leftMarkId: markId, rightMarkId: markId, ratio: 0, offsetMs: offset }
        : null;
    },
    prev_point: (name, source, excludedTag) => {
      const candidates = relationItems(name);
      let candidate: Item | undefined;
      if (source === undefined) {
        candidate = candidates.at(-1);
      } else {
        const item = resolveItem(source);
        const interval = item && utterance.intervalAnchor(item);
        if (interval) transaction.dependOn(interval.decisionId);
        const end = interval ? utterance.axis.getMarkTime(interval.leftMarkId) : null;
        if (end == null)
          throw new Error("E_TIME_NO_BASE_SUPPORT: prev_point needs a resolved mark");
        let latest = -Infinity;
        for (const point of candidates) {
          if (transaction.read(point, "tag") === excludedTag) continue;
          const time = utterance.resolveAnchorTime(point);
          // Match lowering: last write wins at coincident anchors.
          if (time != null && time <= end && time >= latest) {
            latest = time;
            candidate = point;
          }
        }
      }
      const anchor = candidate ? utterance.temporalAnchor(candidate) : undefined;
      if (anchor) transaction.dependOn(anchor.decisionId);
      return view(candidate);
    },
    look_back_where: (source, maxSteps, expression) => scan(source, maxSteps, expression, -1),
    look_ahead_where: (source, maxSteps, expression) => scan(source, maxSteps, expression, 1),
    look_back_pred: (source, maxSteps, predicateName) =>
      typeof predicateName === "string"
        ? scan(source, maxSteps, { predicate: predicateName }, -1)
        : null,
    look_ahead_pred: (source, maxSteps, predicateName) =>
      typeof predicateName === "string"
        ? scan(source, maxSteps, { predicate: predicateName }, 1)
        : null,
    count_back_pred: (source, maxSteps, stopPredicate, countPredicate) =>
      countScan(source, maxSteps, stopPredicate, countPredicate, -1),
    count_ahead_pred: (source, maxSteps, stopPredicate, countPredicate) =>
      countScan(source, maxSteps, stopPredicate, countPredicate, 1),
    find_within_word: findWithinWord,
    path: navigatePath,
    span_ms: spanMs,
    trajectory_control_windows: trajectoryControlWindows,
    word_count: () => relationItems("Word").length,
    phone_count: () =>
      relationItems("Segment").filter((item) => {
        const phoneme = transaction.read(item, "phoneme");
        return phoneme !== silenceSymbol();
      }).length,
    clause_phone_count: () => {
      let left = cursor.index;
      let right = cursor.index;
      while (left > 0 && transaction.read(items[left - 1], "phoneme") !== silenceSymbol())
        left -= 1;
      while (
        right + 1 < items.length &&
        transaction.read(items[right + 1], "phoneme") !== silenceSymbol()
      )
        right += 1;
      let count = 0;
      for (let itemIndex = left; itemIndex <= right; itemIndex += 1) {
        if (transaction.read(items[itemIndex], "phoneme") !== silenceSymbol()) count += 1;
      }
      return count;
    },
    count_word_vowels: () => {
      const source = items[cursor.index];
      return source
        ? wordSegments(source).filter((item) => isNucleus(transaction.read(item, "type"))).length
        : 0;
    },
    cluster_position_in_word: () => {
      const source = items[cursor.index];
      if (!source) return 0;
      const segments = wordSegments(source);
      const sourceIndex = segments.indexOf(source);
      if (sourceIndex < 0 || isNucleus(transaction.read(source, "type"))) return 0;
      let position = 0;
      for (let itemIndex = sourceIndex - 1; itemIndex >= 0; itemIndex -= 1) {
        if (isNucleus(transaction.read(segments[itemIndex], "type"))) break;
        position += 1;
      }
      return position;
    },
    // ---------------------------------------------------------------------
    // Contiguous word-run accent helpers.
    //
    // Faithful port of the prosodic-annotator `assignAccent` word grouping:
    // a "word run" is the maximal contiguous run of non-SIL selected items
    // (suppressed items are already excluded from `items`) that share the
    // same `word` string, bounded by a SIL token or a word-string change.
    // Two ADJACENT words with identical orthography (e.g. "sip sip") merge
    // into one run exactly as the imperative pass merged them by contiguous
    // string equality — preserving byte-identical carrier placement rather
    // than the SylStructure word split.
    //
    // Citations: O'Shaughnessy 1976 (accent by word class),
    //   Allen, Hunnicutt & Klatt 1987 (accent levels).
    // ---------------------------------------------------------------------
    word_run_has_primary_stress: () => {
      const source = items[cursor.index];
      if (!source || transaction.read(source, "phoneme") === silenceSymbol()) return false;
      const word = transaction.read(source, "word");
      let hasPrimaryStress = false;
      for (let k = cursor.index; k >= 0; k -= 1) {
        if (transaction.read(items[k], "phoneme") === silenceSymbol()) break;
        if (transaction.read(items[k], "word") !== word) break;
        if (transaction.read(items[k], "stress") === 1) hasPrimaryStress = true;
      }
      for (let k = cursor.index + 1; k < items.length; k += 1) {
        if (transaction.read(items[k], "phoneme") === silenceSymbol()) break;
        if (transaction.read(items[k], "word") !== word) break;
        if (transaction.read(items[k], "stress") === 1) hasPrimaryStress = true;
      }
      return hasPrimaryStress;
    },
    // Qlatt #152: authored metrical stress overrides word-class eligibility.
    // Read the versioned stress provenance, keeping the rule's dependency DAG.
    word_has_metrical_stress: () => {
      const source = items[cursor.index];
      return source
        ? wordSegments(source).some((item) => {
            transaction.read(item, "stress");
            return item.latestWrite("stress")?.tag === "metrical_stress";
          })
        : false;
    },
    is_first_primary_stress_in_word_run: () => {
      const source = items[cursor.index];
      if (!source || transaction.read(source, "phoneme") === silenceSymbol()) return false;
      if (transaction.read(source, "stress") !== 1) return false;
      const word = transaction.read(source, "word");
      for (let k = cursor.index - 1; k >= 0; k -= 1) {
        if (transaction.read(items[k], "phoneme") === silenceSymbol()) break;
        if (transaction.read(items[k], "word") !== word) break;
        if (transaction.read(items[k], "stress") === 1) return false;
      }
      return true;
    },
    // True iff the current phone is the LAST phone of its contiguous word run
    // (the next active item is a SIL, a different word, or the end of the
    // utterance). This is the declarative-correct "last phone of the word" the
    // imperative assignBreakIndices word-boundary pass computed by raw-order
    // walking — but WITHOUT that walk's suppressed-SIL flush quirk (a suppressed
    // punctuation SIL wedged mid-word made the old pass stamp a spurious
    // word-INTERNAL breakIndex=1). Suppressed items are excluded from `items`,
    // so the run is not split by them. Citation: Silverman et al. 1992.
    is_last_in_word_run: () => {
      const source = items[cursor.index];
      if (!source || transaction.read(source, "phoneme") === silenceSymbol()) return false;
      const word = transaction.read(source, "word");
      const next = items[cursor.index + 1];
      if (!next) return true;
      if (transaction.read(next, "phoneme") === silenceSymbol()) return true;
      return transaction.read(next, "word") !== word;
    },
    // Terminal punctuation of the current item's intonational phrase.
    //
    // Scans forward (in selection order, over active items) to the first SIL
    // that carries a punctuation symbol and returns that symbol — the phrase
    // boundary the imperative `identifyPhrases` used to type the phrase
    // (declarative/question/exclamation/continuation). Returns "" when no
    // trailing punctuation SIL exists (the final phrase of unterminated text),
    // which the caller maps to the default declarative tune. Suppressed SILs
    // are excluded from `items`, matching the imperative !isSuppressedToken
    // boundary guard. Citations: Pierrehumbert 1980, Ladd 2008 Ch.3.
    phrase_terminal_punctuation: () => {
      for (let k = cursor.index; k < items.length; k += 1) {
        if (transaction.read(items[k], "phoneme") === silenceSymbol()) {
          const punct = transaction.read(items[k], "punctuationSymbol");
          if (typeof punct === "string" && punct !== "") return punct;
        }
      }
      return "";
    },
    syllable_index: () => {
      const source = items[cursor.index];
      const syllable = source ? structureAncestor(source, "syllable") : undefined;
      const word = source ? structureAncestor(source, "word") : undefined;
      if (!syllable || !word) return null;
      return structureChildren(word)
        .filter((item) => item.type.toLowerCase() === "syllable")
        .indexOf(syllable);
    },
    syllable_role: () => {
      const source = items[cursor.index];
      const syllable = source ? structureAncestor(source, "syllable") : undefined;
      if (!source || !syllable) return null;
      const segments = structureChildren(syllable).filter(
        (item) => item.type.toLowerCase() === "segment",
      );
      const sourceIndex = segments.indexOf(source);
      const nucleusIndex = segments.findIndex((item) => isNucleus(transaction.read(item, "type")));
      if (sourceIndex < 0 || nucleusIndex < 0) return null;
      return sourceIndex < nucleusIndex
        ? "onset"
        : sourceIndex === nucleusIndex
          ? "nucleus"
          : "coda";
    },
    syllable_position_in_word: () => {
      const source = items[cursor.index];
      const syllable = source ? structureAncestor(source, "syllable") : undefined;
      const word = source ? structureAncestor(source, "word") : undefined;
      if (!syllable || !word) return null;
      const syllables = structureChildren(word).filter(
        (item) => item.type.toLowerCase() === "syllable",
      );
      const syllableIndex = syllables.indexOf(syllable);
      if (syllableIndex < 0) return null;
      if (syllables.length === 1) return "only";
      if (syllableIndex === 0) return "initial";
      if (syllableIndex === syllables.length - 1) return "final";
      return "medial";
    },
  };
  return { at };
}

function buildEvaluationContext(options: EvaluationContextOptions): EvaluationContext {
  return buildEvaluationScope(options).at(
    options.index,
    options.extra ?? {},
    options.bindings ?? {},
  );
}

function evaluate(
  expression: unknown,
  context: EvaluationContext,
  plan?: CelExpressionPlan,
): unknown {
  if (typeof expression !== "string") return expression;
  // Evaluation is synchronous and nests (a scan evaluates its condition in
  // the candidate's context), so the scope's cursor is set to this context's
  // Item for this one evaluation and the outer Item put back afterwards.
  const { cursor } = context;
  const outer = cursor.index;
  const outerRule = cursor.rule;
  cursor.index = context.index;
  cursor.rule = context.ruleIndex;
  try {
    // An expression the rulepack's plan compiled runs as its closure; the
    // context functions are the ones the interpreter would reach through
    // the owner while this evaluation is active.
    const closure = plan?.compiled.get(expression);
    return normalizeCelValue(
      closure
        ? runCelClosure(closure, expression, context.values, context.functions, () =>
            context.owner.evaluate(expression, context.values, context.functions),
          )
        : context.owner.evaluate(expression, context.values, context.functions),
      context.isItemView,
    );
  } finally {
    cursor.index = outer;
    cursor.rule = outerRule;
  }
}

/**
 * A CEL result as the engine uses it: integers as numbers, maps as plain
 * objects. A list or object with nothing to convert inside is returned as it
 * is, not copied: most results that are objects are policy tables or targets,
 * which are large and already in that form.
 */
function normalizeCelValue(value: unknown, isItemView: (value: unknown) => boolean): unknown {
  if (value === null || (typeof value !== "object" && typeof value !== "bigint")) return value;
  if (isItemView(value)) return value;
  if (typeof value === "bigint") {
    const number = Number(value);
    if (!Number.isSafeInteger(number)) {
      throw new Error(
        `E_HRG_CEL_INTEGER_RANGE: ${value.toString()} is outside the safe integer range`,
      );
    }
    return number;
  }
  if (value instanceof Map) {
    return Object.fromEntries(
      [...value.entries()].map(([key, nested]) => [
        String(key),
        normalizeCelValue(nested, isItemView),
      ]),
    );
  }
  if (Array.isArray(value)) {
    let converted: unknown[] | null = null;
    for (let index = 0; index < value.length; index += 1) {
      const entry = value[index];
      const normal = normalizeCelValue(entry, isItemView);
      if (normal === entry) continue;
      converted ??= [...value];
      converted[index] = normal;
    }
    return converted ?? value;
  }
  if (!isPlainObject(value)) return value;
  let converted: Record<string, unknown> | null = null;
  for (const [key, nested] of Object.entries(value)) {
    const normal = normalizeCelValue(nested, isItemView);
    if (normal === nested) continue;
    converted ??= { ...value };
    converted[key] = normal;
  }
  return converted ?? value;
}

function evaluateStructured(value: unknown, context: EvaluationContext): unknown {
  if (typeof value === "string") return evaluate(value, context);
  if (Array.isArray(value)) return value.map((entry) => evaluateStructured(entry, context));
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, evaluateStructured(entry, context)]),
  );
}

function evaluateCondition(
  condition: unknown,
  context: EvaluationContext,
  predicates: Readonly<Record<string, unknown>>,
): ConditionEvidence {
  if (condition == null || condition === "") {
    return Object.freeze({ kind: "constant", value: condition, matched: true });
  }
  if (typeof condition === "string") {
    const value = evaluate(condition, context);
    return Object.freeze({
      kind: "expression",
      expression: condition,
      value,
      matched: Boolean(value),
    });
  }
  if (!isPlainObject(condition)) {
    return Object.freeze({ kind: "constant", value: condition, matched: Boolean(condition) });
  }
  if (typeof condition.predicate === "string") {
    const evidence = evaluateCondition(predicates[condition.predicate], context, predicates);
    return Object.freeze({
      kind: "predicate",
      predicate: condition.predicate,
      matched: evidence.matched,
      evidence,
    });
  }
  if (typeof condition.expr === "string") {
    const value = evaluate(condition.expr, context);
    return Object.freeze({
      kind: "expression",
      expression: condition.expr,
      value,
      matched: Boolean(value),
    });
  }
  if (Array.isArray(condition.all)) {
    const evaluated: ConditionEvidence[] = [];
    for (const entry of condition.all) {
      const evidence = evaluateCondition(entry, context, predicates);
      evaluated.push(evidence);
      if (!evidence.matched) {
        return Object.freeze({
          kind: "all",
          matched: false,
          evaluated: Object.freeze(evaluated),
          total: condition.all.length,
        });
      }
    }
    return Object.freeze({
      kind: "all",
      matched: true,
      evaluated: Object.freeze(evaluated),
      total: condition.all.length,
    });
  }
  if (Array.isArray(condition.any)) {
    const evaluated: ConditionEvidence[] = [];
    for (const entry of condition.any) {
      const evidence = evaluateCondition(entry, context, predicates);
      evaluated.push(evidence);
      if (evidence.matched) {
        return Object.freeze({
          kind: "any",
          matched: true,
          evaluated: Object.freeze(evaluated),
          total: condition.any.length,
        });
      }
    }
    return Object.freeze({
      kind: "any",
      matched: false,
      evaluated: Object.freeze(evaluated),
      total: condition.any.length,
    });
  }
  if (condition.not != null) {
    const evidence = evaluateCondition(condition.not, context, predicates);
    return Object.freeze({ kind: "not", matched: !evidence.matched, evidence });
  }
  return Object.freeze({ kind: "constant", value: condition, matched: false });
}

function conditionMatches(
  condition: unknown,
  context: EvaluationContext,
  predicates: Readonly<Record<string, unknown>>,
): boolean {
  return evaluateCondition(condition, context, predicates).matched;
}

function evaluateDispatch(
  value: unknown,
  context: EvaluationContext,
  predicates: Readonly<Record<string, unknown>>,
): unknown {
  if (!isPlainObject(value) || !Array.isArray(value.dispatch)) {
    return evaluateStructured(value, context);
  }
  for (const branch of value.dispatch) {
    if (!isPlainObject(branch)) continue;
    if (branch.when != null && conditionMatches(branch.when, context, predicates)) {
      return evaluateStructured(branch.value, context);
    }
    if (Object.hasOwn(branch, "default")) {
      return evaluateStructured(branch.default, context);
    }
  }
  return null;
}

function updateNestedValue(
  transaction: HrgTransaction,
  item: Item,
  field: string,
  value: unknown,
  tag: string,
): void {
  const [root, ...path] = field.split(".");
  if (path.length === 0) {
    transaction.set(item, root, value, tag);
    return;
  }
  const existing = transaction.read(item, root);
  const update = (source: FeatureValue | undefined, index: number): unknown => {
    const key = path[index];
    const record = isPlainObject(source) ? source : {};
    return Object.freeze({
      ...record,
      [key]: index === path.length - 1 ? value : update(record[key], index + 1),
    });
  };
  transaction.set(item, root, update(existing, 0), tag);
}

type ScalarObservation = { code: string; message: string; data: Record<string, unknown> };

function applyEffects(
  transaction: HrgTransaction,
  resolveTarget: (name: string) => Item | undefined,
  defaultTarget: string,
  effects: unknown,
  context: EvaluationContext,
  predicates: Readonly<Record<string, unknown>>,
  relationSpec: unknown,
  scalarContext: (item: Item) => EvaluationContext,
  observations: ScalarObservation[],
): void {
  if (!Array.isArray(effects)) return;
  for (const effect of effects) {
    if (!isPlainObject(effect) || typeof effect.field !== "string") continue;
    if (typeof effect.tag !== "string" || effect.tag.length === 0) {
      throw new Error("E_EFFECT_TAG_REQUIRED: apply effect requires a tag");
    }
    const targetName = typeof effect.target === "string" ? effect.target : defaultTarget;
    const item = resolveTarget(targetName);
    if (!item) throw new Error(`E_EFFECT_TARGET_UNKNOWN: unknown effect target '${targetName}'`);
    const incomingSource = Array.isArray(effect.dispatch)
      ? { dispatch: effect.dispatch }
      : effect.value;
    const incoming = evaluateDispatch(incomingSource, context, predicates);
    const root = effect.field.split(".")[0];
    const current = transaction.read(item, root);
    const scalarConfigs =
      isPlainObject(relationSpec) && isPlainObject(relationSpec.scalars)
        ? relationSpec.scalars
        : {};
    const scalarConfig =
      !effect.field.includes(".") && isPlainObject(scalarConfigs[root])
        ? scalarConfigs[root]
        : null;
    // A `mul` effect may override the field's declared resolution (#218): a
    // rate law cited to scale total duration (Crystal & House 1982) must not
    // be forced through the Klatt 1976 incompressible-floor formula.
    // The override changes only the multiplication formula; the declared
    // resolution still owns the floor computation and the floor clamp below.
    const resolution =
      scalarConfig && typeof scalarConfig.resolution === "string"
        ? scalarConfig.resolution.toLowerCase()
        : scalarConfig
          ? "standard"
          : null;
    const mulResolution =
      typeof effect.resolution === "string" ? effect.resolution.toLowerCase() : resolution;
    // A scalar that declares `quantum` keeps every resolved value on a
    // multiple of it; one that does not keeps the value its rules computed.
    const quantum =
      typeof scalarConfig?.quantum === "number" && scalarConfig.quantum > 0
        ? scalarConfig.quantum
        : null;
    const roundValue = (value: number): number =>
      quantum === null ? value : Math.round(value / quantum) * quantum;
    let floor = Number.NEGATIVE_INFINITY;
    let fallbackObservation: ScalarObservation | undefined;
    if (resolution === "klatt" && scalarConfig) {
      if (typeof scalarConfig.floor === "number" && Number.isFinite(scalarConfig.floor)) {
        floor = scalarConfig.floor;
      } else if (typeof scalarConfig.floor_field === "string") {
        const declaredFloor = transaction.read(item, scalarConfig.floor_field);
        if (typeof declaredFloor === "number" && Number.isFinite(declaredFloor))
          floor = declaredFloor;
      }
      if (!Number.isFinite(floor) && isPlainObject(scalarConfig.floor_fallback)) {
        const fallback = scalarConfig.floor_fallback;
        const value = evaluateStructured(fallback.value, scalarContext(item));
        if (typeof value !== "number" || !Number.isFinite(value)) {
          throw new Error(
            `E_SCALAR_FLOOR_REQUIRED: '${root}' fallback must produce a finite floor`,
          );
        }
        floor = value;
        transaction.cite(fallback.citations as string[]);
        fallbackObservation = {
          code: root === "duration" ? "W_DURATION_FLOOR_FALLBACK" : "W_SCALAR_FLOOR_FALLBACK",
          message:
            "Scalar used the declared CEL fallback because no per-item floor was established",
          data: { item: item.id, rule: transaction.metadata.ruleId, field: root, floor },
        };
      }
      if (!Number.isFinite(floor) && typeof scalarConfig.floor_field === "string") {
        throw new Error(
          `E_SCALAR_FLOOR_REQUIRED: '${root}' requires a finite '${scalarConfig.floor_field}' or declared fallback`,
        );
      }
      if (!Number.isFinite(floor)) {
        floor =
          typeof scalarConfig.min === "number" && Number.isFinite(scalarConfig.min)
            ? scalarConfig.min
            : 0;
      }
    }
    let resolved: unknown = incoming;
    switch (effect.op) {
      case "add":
        resolved = roundValue(applyScalarOp("add", Number(current ?? 0), Number(incoming)));
        break;
      case "mul":
        resolved =
          mulResolution === "klatt"
            ? roundValue(Number(incoming) * (Number(current ?? 0) - floor) + floor)
            : roundValue(applyScalarOp("mul", Number(current ?? 0), Number(incoming)));
        break;
      case "max":
        resolved = applyScalarOp("max", Number(current), Number(incoming));
        break;
      case "min":
        resolved = applyScalarOp("min", Number(current), Number(incoming));
        break;
      case "unset":
        resolved = null;
        break;
      default:
        if (typeof resolved === "number") resolved = roundValue(resolved);
        break;
    }
    if (typeof resolved === "number" && scalarConfig) {
      let numericResolved = resolution === "klatt" && resolved < floor ? floor : resolved;
      const minimum = scalarConfig.min;
      const maximum = scalarConfig.max;
      if (typeof minimum === "number" && Number.isFinite(minimum)) {
        numericResolved = Math.max(numericResolved, minimum);
      }
      if (typeof maximum === "number" && Number.isFinite(maximum)) {
        numericResolved = Math.min(numericResolved, maximum);
      }
      if (root === "duration" && numericResolved !== resolved) {
        observations.push({
          code: "W_DURATION_CLAMP",
          message: "Duration clamped to scalar bounds",
          data: {
            item: item.id,
            rule: transaction.metadata.ruleId,
            before: resolved,
            after: numericResolved,
            floor,
            minimum,
            maximum,
          },
        });
      }
      resolved = roundValue(numericResolved);
    }
    if (fallbackObservation) {
      fallbackObservation.data.requested = incoming;
      fallbackObservation.data.applied = resolved;
      observations.push(fallbackObservation);
    }
    updateNestedValue(transaction, item, effect.field, resolved, effect.tag);
  }
}

function ruleTag(rule: Readonly<Record<string, unknown>>, ruleName: string): string {
  if (isPlainObject(rule.expand_text) && typeof rule.expand_text.tag === "string")
    return rule.expand_text.tag;
  if (typeof rule.tag === "string" && rule.tag) return rule.tag;
  if (isPlainObject(rule.associate_tones) && typeof rule.associate_tones.tag === "string")
    return rule.associate_tones.tag;
  if (Array.isArray(rule.apply)) {
    const tagged = rule.apply.find(
      (effect) => isPlainObject(effect) && typeof effect.tag === "string",
    );
    if (isPlainObject(tagged) && typeof tagged.tag === "string") return tagged.tag;
  }
  return ruleName;
}

interface Match {
  phaseName: string;
  ruleName: string;
  transaction: HrgTransaction;
  items: readonly Item[];
  index: number;
  bindings: Readonly<Record<string, Item>>;
  nodes: Readonly<Record<string, HrgNode>>;
  defaultTarget: string;
  relationName: string;
  contour?: Readonly<Record<string, unknown>>;
  phrase?: Readonly<Record<string, unknown>>;
  attemptItemIds: readonly string[];
}

/**
 * Group phrase-domain matches into phrases.
 *
 * A phrase ends when an item between two consecutive matches (inclusive of the
 * later match) carries a `breakIndex` at or above `resetBreakIndex`. The reset
 * boundary is detected on ANY intervening relation item — including non-matched
 * items such as a punctuation SIL — so a boundary between two selected carriers
 * still splits the group. Shared by the `contour` timing seed and the `scan`
 * positional primitive so both derive identical phrase boundaries.
 *
 * The reset condition is supplied by the caller as `shouldReset(item, itemIndex,
 * referenceMatch)`. The default (`reset_break_index`) tests the intervening
 * item's `breakIndex`; the `reset_where` variant evaluates a CEL predicate on
 * the intervening item, mirroring `identifyPhrases` (split at a SIL carrying a
 * punctuation symbol) from the imperative annotator.
 *
 * Citation: Silverman et al. 1992 (ToBI break index tier).
 */
function groupMatchesByPhrase(
  matches: readonly Match[],
  shouldReset: (item: Item, itemIndex: number, referenceMatch: Match) => boolean,
): Match[][] {
  const groups: Match[][] = [];
  let group: Match[] = [];
  let previousIndex = -1;
  for (const match of matches) {
    let reset = false;
    if (previousIndex >= 0) {
      for (let itemIndex = previousIndex + 1; itemIndex <= match.index; itemIndex += 1) {
        if (shouldReset(match.items[itemIndex], itemIndex, match)) {
          reset = true;
          break;
        }
      }
    }
    if (reset && group.length > 0) {
      groups.push(group);
      group = [];
    }
    group.push(match);
    previousIndex = match.index;
  }
  if (group.length > 0) groups.push(group);
  return groups;
}

/**
 * Build the phrase-group reset predicate for a phrase-domain rule block
 * (`contour` or `scan`). A `reset_where` CEL predicate takes precedence and is
 * evaluated per intervening item against a full evaluation context (so it can
 * see `current.*`, declared sets/maps, and the `lower()`/`isTrue()` builtins);
 * otherwise the block resets on `breakIndex >= reset_break_index` (default 4),
 * matching the historical behaviour with a raw feature read.
 */
function makePhraseResetPredicate(
  block: Readonly<Record<string, unknown>>,
  deps: PhraseGroupingDeps,
): (item: Item, itemIndex: number, referenceMatch: Match) => boolean {
  if (typeof block.reset_where === "string") {
    const resetWhere = block.reset_where;
    return (_item, itemIndex, referenceMatch) => {
      const context = buildEvaluationContext({
        utterance: deps.utterance,
        transaction: referenceMatch.transaction,
        owner: deps.owner,
        items: referenceMatch.items,
        index: itemIndex,
        params: deps.params,
        relationName: referenceMatch.relationName,
        predicates: deps.predicates,
        inventory: deps.inventory,
      });
      return conditionMatches(resetWhere, context, deps.predicates);
    };
  }
  const resetBreakIndex = typeof block.reset_break_index === "number" ? block.reset_break_index : 4;
  return (item) => Number(item.get("breakIndex") ?? 0) >= resetBreakIndex;
}

interface PhraseGroupingDeps {
  utterance: Utterance;
  owner: GraphRuleEvaluationOwner;
  params: Readonly<Record<string, unknown>>;
  predicates: Readonly<Record<string, unknown>>;
  inventory?: GraphInventoryResource;
}

function attachContourContexts(
  matches: Match[],
  rule: Readonly<Record<string, unknown>>,
  deps: PhraseGroupingDeps,
): void {
  if (!isPlainObject(rule.contour) || rule.contour.domain !== "phrase" || matches.length === 0)
    return;
  const groups = groupMatchesByPhrase(matches, makePhraseResetPredicate(rule.contour, deps));

  for (const phrase of groups) {
    for (const match of phrase) {
      let phraseDurationMs = 0;
      let elapsedMs = 0;
      for (const member of phrase) {
        const item = member.items[member.index];
        const duration = match.transaction.read(item, "duration");
        if (typeof duration !== "number" || !Number.isFinite(duration)) {
          throw new Error(`E_CONTOUR_DURATION_REQUIRED: Item '${item.id}' has no finite duration`);
        }
        if (member === match) elapsedMs += duration / 2;
        else if (member.index < match.index) elapsedMs += duration;
        phraseDurationMs += duration;
      }
      for (const item of match.items) {
        if (item.has("breakIndex")) match.transaction.read(item, "breakIndex");
      }
      match.contour = Object.freeze({
        elapsed_sec: elapsedMs / 1000,
        phrase_duration_sec: phraseDurationMs / 1000,
        progress: phraseDurationMs > 0 ? elapsedMs / phraseDurationMs : 0,
      });
    }
  }
}

/**
 * Phrase-domain SCAN primitive.
 *
 * Generalizes the `contour` timing seed: where `contour` exposes phrase-relative
 * *timing* aggregates for its own `apply`, `scan` exposes phrase-relative
 * *positional* aggregates over the selected matches, consumed by the rule's own
 * `constraint`/`define`/`apply`. The selected items (those passing `select.where`)
 * are grouped into phrases by the same `reset_break_index` boundary logic; each
 * match then receives a frozen `phrase` context:
 *
 * - `count`         — number of selected matches in this phrase group
 * - `index`         — 0-based position of the current match within its group
 * - `is_first`      — index === 0
 * - `is_last`       — index === count - 1 (e.g. "last accent carrier in phrase")
 *
 * `index` doubles as an index-within-phrase counter that resets at each phrase
 * boundary (via `reset_break_index`). Provenance: breakIndex reads on the match
 * items are recorded so writes derived from the `phrase` context depend on the
 * boundary decisions that defined the grouping.
 *
 * Citations: Silverman et al. 1992 (break index tier), Ladd 2008 (nuclear accent
 * = last accent in phrase; constant-proportion downstep resets at IP boundary).
 */
function attachPhraseScanContexts(
  matches: Match[],
  rule: Readonly<Record<string, unknown>>,
  deps: PhraseGroupingDeps,
): void {
  if (!isPlainObject(rule.scan) || rule.scan.domain !== "phrase" || matches.length === 0) return;
  const groups = groupMatchesByPhrase(matches, makePhraseResetPredicate(rule.scan, deps));

  for (const phrase of groups) {
    const count = phrase.length;
    for (let position = 0; position < phrase.length; position += 1) {
      const match = phrase[position];
      // Record breakIndex reads so writes derived from `phrase.*` depend on the
      // boundary decisions that defined this grouping (mirrors `contour`).
      for (const item of match.items) {
        if (item.has("breakIndex")) match.transaction.read(item, "breakIndex");
      }
      match.phrase = Object.freeze({
        count,
        index: position,
        is_first: position === 0,
        is_last: position === count - 1,
      });
    }
  }
}

function beginRuleTransaction(
  utterance: Utterance,
  phaseName: string,
  ruleName: string,
  rule: Readonly<Record<string, unknown>>,
): HrgTransaction {
  return utterance.beginTransaction({
    ruleId: ruleName,
    phase: phaseName,
    tag: ruleTag(rule, ruleName),
    reason: `${ruleName} matched`,
    citations: stringArray(rule.citations),
  });
}

function applyAssociations(
  transaction: HrgTransaction,
  specs: unknown,
  active: boolean,
  resolveTarget: (name: string) => Item | undefined,
): void {
  if (!Array.isArray(specs)) return;
  for (const spec of specs) {
    if (!isPlainObject(spec) || typeof spec.assoc_name !== "string" || !spec.assoc_name) continue;
    const fromName = typeof spec.from === "string" ? spec.from : "current";
    const toName = typeof spec.to === "string" ? spec.to : "current";
    const from = resolveTarget(fromName);
    const to = resolveTarget(toName);
    if (!from || !to) continue;
    if (active) transaction.associate(spec.assoc_name, from, to);
    else transaction.disassociate(spec.assoc_name, from, to);
  }
}

/** Issue #143: bounded, ordered text replacement, independent of acoustic anchors. */
function applyTextExpansion(
  utterance: Utterance,
  match: Match,
  action: unknown,
  context: EvaluationContext,
): void {
  if (!isPlainObject(action)) return;
  const fail = (message: string): never => {
    utterance.diagnostics.error(message, { rule: match.ruleName }, "E_TEXT_EXPANSION");
    throw new Error(`E_TEXT_EXPANSION: ${message}`);
  };
  const output = evaluate(action.output, context);
  if (!Array.isArray(output)) fail("output must be a list");
  const records = output as unknown[];
  const allowed = stringArray(action.allowed_types);
  for (const record of records) {
    if (!isPlainObject(record) || typeof record.type !== "string" || !allowed.includes(record.type))
      fail("undeclared output type");
    const entry = record as Record<string, unknown>;
    if (entry.type === "terminal") {
      if (
        typeof entry.text !== "string" ||
        !entry.text.length ||
        // `kind: 'word'` says the terminal is one word whatever its text is:
        // a punctuation mark that is spoken by its name, or text with white
        // space in it (phonemic text of several words). `kind: 'sent_mark'`
        // says the terminal is a punctuation mark the rule itself sends: it
        // was not read as the delimiter of the word before it.
        (entry.kind !== undefined && entry.kind !== "word" && entry.kind !== "sent_mark") ||
        (entry.kind !== "word" && /\s/.test(entry.text)) ||
        !entry.text.trim().length ||
        Object.keys(entry).some((key) => !["type", "text", "kind"].includes(key))
      )
        fail("terminal requires text, and may say kind: 'word' or 'sent_mark'");
    } else if (entry.type === "request") {
      if (
        typeof entry.kind !== "string" ||
        !entry.kind.trim() ||
        !isPlainObject(entry.payload) ||
        Object.values(entry.payload).some((value) => typeof value !== "string") ||
        Object.keys(entry).some((key) => !["type", "kind", "payload"].includes(key))
      )
        fail("request requires a nonempty kind and string payload fields");
    } else fail("unsupported output type");
  }
  const source = match.items[match.index];
  if (source.type !== "normalization") fail("source must be a normalization item");
  const transaction = match.transaction;
  transaction.set(source, "active", false, String(action.tag));
  let previous = source;
  for (const [index, raw] of records.entries()) {
    const record = raw as Record<string, unknown>;
    const item = transaction.createItem("normalization", `${source.id}:${match.ruleName}:${index}`);
    inheritParameterScope(transaction, item, source);
    for (const field of ["sourceStart", "sourceEnd", "sourceTextId"])
      transaction.set(item, field, transaction.read(source, field));
    transaction.read(source, "text");
    transaction.read(source, "payload");
    transaction.set(item, "active", true);
    transaction.set(item, "outputType", record.type);
    transaction.set(item, "kind", record.kind ?? "");
    transaction.set(item, "payload", record.payload ?? {});
    transaction.set(item, "text", record.text ?? "");
    transaction.set(item, "normalizedText", record.text ?? "");
    transaction.associate("normalization_source", item, source);
    transaction.insertAfter(match.relationName, previous, item);
    previous = item;
  }
}

function applySplice(
  utterance: Utterance,
  match: Match,
  splice: unknown,
  context: EvaluationContext,
): void {
  if (!isPlainObject(splice) || !Array.isArray(splice.insert)) return;
  // Replacing a range with no new items deletes it from the active relation.
  if (splice.insert.length === 0 && splice.type !== "replace_range") return;
  const transaction = match.transaction;
  const resolveTarget = (name: string): Item | undefined =>
    name === "current"
      ? match.items[match.index]
      : name === "next"
        ? match.items[match.index + 1]
        : name === "prev"
          ? match.items[match.index - 1]
          : match.bindings[name];
  if (splice.type !== "replace_range" && splice.type !== "insert_at_boundary") {
    throw new Error(`E_SPLICE_TYPE_UNSUPPORTED: unsupported splice type '${String(splice.type)}'`);
  }
  const source = resolveTarget(
    typeof splice.target === "string" ? splice.target : match.defaultTarget,
  );
  if (!source) throw new Error("E_HRG_SPLICE_SOURCE: splice has no source Item");
  const sourceAnchor = utterance.intervalAnchor(source);
  const explicitSuppressed = stringArray(splice.suppress)
    .map(resolveTarget)
    .filter((item): item is Item => item != null);
  let leftMarkId = sourceAnchor?.leftMarkId;
  let rightMarkId = sourceAnchor?.rightMarkId;
  const rangeSuppressed: Item[] = [];
  if (splice.type === "replace_range") {
    const left = evaluate(splice.range_left, context);
    const right = evaluate(splice.range_right, context);
    if (typeof left === "string") leftMarkId = left;
    if (typeof right === "string") rightMarkId = right;
    if (!leftMarkId || !rightMarkId) {
      throw new Error("E_SPLICE_RANGE_REQUIRED: replace_range requires an anchored range");
    }
    for (const item of match.items) {
      const anchor = utterance.intervalAnchor(item);
      if (!anchor) continue;
      transaction.dependOn(anchor.decisionId);
      if (
        utterance.axis.compare(leftMarkId, anchor.leftMarkId) <= 0 &&
        utterance.axis.compare(anchor.rightMarkId, rightMarkId) <= 0
      ) {
        rangeSuppressed.push(item);
      }
    }
  }
  const suppressed = [...new Set([...rangeSuppressed, ...explicitSuppressed])];
  for (const item of new Set(suppressed)) transaction.set(item, "active", false);

  const orderedSuppressed = [...new Set(suppressed)].sort(
    (left, right) => match.items.indexOf(left) - match.items.indexOf(right),
  );
  let previous = orderedSuppressed[orderedSuppressed.length - 1] ?? source;
  const inserted: Item[] = [];
  const lastPlacedFor = new Map<Item, Item>();
  for (let index = 0; index < splice.insert.length; index += 1) {
    const rawTemplate = splice.insert[index];
    if (!isPlainObject(rawTemplate)) continue;
    const segment = isPlainObject(rawTemplate.segment) ? rawTemplate.segment : null;
    const template = segment ?? rawTemplate;
    const item = transaction.createItem(
      source.type,
      `${source.id}:${transaction.metadata.ruleId}:${index.toString()}`,
    );
    inheritParameterScope(transaction, item, source);
    const copySourceName = typeof template.copy_from === "string" ? template.copy_from : null;
    const copySource = copySourceName ? resolveTarget(copySourceName) : undefined;
    if (copySourceName && !copySource) {
      // A `define` name is an expression value, not an Item a template can copy.
      throw new Error(
        `E_HRG_SPLICE_COPY_SOURCE: rule '${transaction.metadata.ruleId}' copy_from '${copySourceName}' is not current, next, prev or a pattern capture`,
      );
    }
    if (copySource) {
      const copyFields =
        Array.isArray(template.copy_fields) && Object.hasOwn(template, "target")
          ? stringArray(template.copy_fields)
          : copySource.featureKeys();
      for (const field of copyFields) {
        const value = transaction.read(copySource, field);
        if (value !== undefined) transaction.set(item, field, value);
      }
    }
    const targetExpression = Object.hasOwn(template, "target") ? template.target : null;
    const target = targetExpression !== null ? evaluate(targetExpression, context) : null;
    if (context.isItemView(target)) {
      throw new Error(
        `E_HRG_VIEW_NOT_A_MAP: rule '${transaction.metadata.ruleId}' target is an Item; a target is a map of fields, and an Item's features are copied with copy_from`,
      );
    }
    if (targetExpression !== null && !isPlainObject(target)) {
      throw new Error(
        `E_HRG_SPLICE_TARGET: rule '${transaction.metadata.ruleId}' target must evaluate to an object`,
      );
    }
    if (isPlainObject(target)) {
      for (const [field, value] of Object.entries(target)) {
        if (field === "params") continue;
        transaction.set(item, field, value);
      }
    }
    const templateFields =
      segment && isPlainObject(segment.fields)
        ? {
            ...segment.fields,
            ...(Object.hasOwn(segment, "phoneme") ? { phoneme: segment.phoneme } : {}),
          }
        : template;
    for (const [field, expression] of Object.entries(templateFields)) {
      if (
        field === "copy_from" ||
        field === "copy_fields" ||
        field === "outside_structure" ||
        field === "target" ||
        field === "fields"
      )
        continue;
      const value = evaluateStructured(expression, context);
      if (value !== undefined) transaction.set(item, field, value);
    }
    transaction.insertAfter(match.relationName, previous, item);
    // A whole copy of another Item is that Item re-emitted, so it takes that
    // Item's place in the tree (its own syllable and word, or none for a
    // punctuation silence). Anything else is a new piece of the source, unless
    // the template says `outside_structure: true`: an Item that belongs to no
    // word (a silence put between two words).
    const owner = copySource && targetExpression === null ? copySource : source;
    const ownerNode =
      template.outside_structure === true
        ? undefined
        : utterance.getRelation("SylStructure")?.node(owner);
    if (ownerNode?.parent) {
      const siblings = ownerNode.parent.daughters;
      const ownerFollowsInsertion =
        !suppressed.includes(owner) &&
        match.items.indexOf(owner) > match.items.indexOf(orderedSuppressed.at(-1) ?? source);
      const after =
        lastPlacedFor.get(owner) ??
        (ownerFollowsInsertion ? (siblings[siblings.indexOf(ownerNode) - 1]?.item ?? null) : owner);
      transaction.addDaughter("SylStructure", ownerNode.parent.item, item, after);
      lastPlacedFor.set(owner, item);
    }
    inserted.push(item);
    previous = item;
  }
  if (splice.type === "insert_at_boundary") {
    const boundary = evaluate(splice.boundary, context);
    if (typeof boundary !== "string") {
      throw new Error("E_SPLICE_BOUNDARY_REQUIRED: insert_at_boundary requires a boundary mark");
    }
    const side = splice.side === "before" ? "before" : "after";
    const neighbor = match.items.find((item) => {
      const anchor = utterance.intervalAnchor(item);
      return side === "after" ? anchor?.leftMarkId === boundary : anchor?.rightMarkId === boundary;
    });
    const neighborAnchor = neighbor ? utterance.intervalAnchor(neighbor) : undefined;
    leftMarkId = side === "after" ? boundary : neighborAnchor?.leftMarkId;
    rightMarkId = side === "after" ? neighborAnchor?.rightMarkId : boundary;
    if (!leftMarkId || !rightMarkId) {
      throw new Error("E_SPLICE_BOUNDARY_ADJACENT_REQUIRED");
    }
  }
  if (inserted.length > 0 && leftMarkId && rightMarkId) {
    transaction.partitionAnchors(inserted, leftMarkId, rightMarkId);
  } else if (splice.insert.length === 0 && rangeSuppressed.length && leftMarkId && rightMarkId) {
    // Keep the base intervals contiguous without changing a surviving duration.
    const next = match.items[match.items.indexOf(rangeSuppressed[rangeSuppressed.length - 1]) + 1];
    const neighbor = next ?? match.items[match.items.indexOf(rangeSuppressed[0]) - 1];
    const anchor = neighbor && utterance.intervalAnchor(neighbor);
    if (anchor) {
      transaction.dependOn(anchor.decisionId);
      transaction.partitionAnchors(
        [neighbor],
        next ? leftMarkId : anchor.leftMarkId,
        next ? anchor.rightMarkId : rightMarkId,
      );
    }
  }
}

function applyPointActions(
  utterance: Utterance,
  match: Match,
  rule: Readonly<Record<string, unknown>>,
  context: EvaluationContext,
  predicates: Readonly<Record<string, unknown>>,
): void {
  const actions = [
    ...(isPlainObject(rule.insert_point)
      ? [{ spec: rule.insert_point, relationName: rule.insert_point.relation, f0Layer: false }]
      : []),
    ...(Array.isArray(rule.insert_points)
      ? rule.insert_points
          .filter(isPlainObject)
          .map((spec) => ({ spec, relationName: spec.relation, f0Layer: false }))
      : []),
    ...(isPlainObject(rule.insert_f0_layer)
      ? [{ spec: rule.insert_f0_layer, relationName: rule.insert_f0_layer.relation, f0Layer: true }]
      : []),
  ];
  for (let index = 0; index < actions.length; index += 1) {
    const { spec, relationName, f0Layer } = actions[index];
    if (typeof relationName !== "string" || relationName.length === 0) {
      if (f0Layer)
        throw new Error("E_HRG_F0_CONTROL_RELATION: f0_layer insert requires a relation");
      continue;
    }
    if (spec.when != null && !conditionMatches(spec.when, context, predicates)) continue;
    let realizedTone: Item | undefined;
    if (isPlainObject(spec.tone)) {
      const source = match.items[match.index];
      const failTone = (message: string): never => {
        utterance.diagnostics.error(
          message,
          { rule: match.ruleName, item: source.id, role: spec.tone },
          "E_TONE_REALIZATION",
        );
        throw new Error(`E_TONE_REALIZATION: ${message}`);
      };
      const candidates: Item[] = [];
      for (const link of utterance.latestAssociationWrites(source, String(spec.tone.association))) {
        match.transaction.dependOn(link.decisionId);
        if (!link.active) continue;
        const candidate = utterance.getItem(link.toItemId);
        if (candidate && match.transaction.read(candidate, "role") === spec.tone.role)
          candidates.push(candidate);
      }
      if (candidates.length === 0) continue;
      if (candidates.length !== 1) failTone("point recipe requires exactly one tone for its role");
      realizedTone = candidates[0];
      for (const field of realizedTone.featureKeys()) match.transaction.read(realizedTone, field);
      const bearers = utterance.latestAssociationWrites(realizedTone, String(spec.tone.bearer));
      for (const link of bearers) match.transaction.dependOn(link.decisionId);
      if (!bearers.some((link) => link.active)) failTone("cannot realize an unassociated tone");
      // Association constrains phonetic alignment: the selected source must be
      // the bearer itself or a descendant in the declared structural relation.
      // The actual alignment formula stays in the point rule.
      const allowedBearers = new Set(
        bearers.filter((link) => link.active).map((link) => link.toItemId),
      );
      let contained = allowedBearers.has(source.id);
      if (typeof spec.tone.within === "string") {
        let node: HrgNode | null | undefined = utterance.relation(spec.tone.within).node(source);
        while (node) {
          match.transaction.dependOn(node.write.decisionId);
          if (allowedBearers.has(node.item.id)) contained = true;
          node = node.parent;
        }
      }
      if (!contained) failTone("point alignment source is outside its associated bearer");
    }
    const relation = utterance.relation(relationName);
    const itemTypes = relation.itemTypes();
    if (itemTypes.length !== 1) {
      throw new Error(
        `E_HRG_POINT_ITEM_TYPE: relation '${relationName}' must declare exactly one Item type`,
      );
    }
    const anchorValue = evaluate(spec.at, context);
    if (
      !isPlainObject(anchorValue) ||
      typeof anchorValue.leftMarkId !== "string" ||
      typeof anchorValue.rightMarkId !== "string" ||
      typeof anchorValue.ratio !== "number" ||
      (anchorValue.offsetMs != null && typeof anchorValue.offsetMs !== "number")
    ) {
      throw new Error("E_HRG_POINT_ANCHOR: point action requires a valid temporal anchor");
    }
    const source = match.items[match.index];
    const point = match.transaction.createItem(
      itemTypes[0],
      `${source.id}:${match.transaction.metadata.ruleId}:point:${index.toString()}`,
    );
    inheritParameterScope(match.transaction, point, source);
    match.transaction.set(point, "value", evaluateDispatch(spec.value, context, predicates));
    if (typeof spec.tag === "string") match.transaction.set(point, "tag", spec.tag);
    if (f0Layer) {
      if (typeof spec.layer === "string") match.transaction.set(point, "layer", spec.layer);
      if (Object.hasOwn(spec, "duration_frames")) {
        match.transaction.set(point, "duration_frames", evaluate(spec.duration_frames, context));
      }
      if (Array.isArray(spec.profile_points)) {
        // An entry is a number or, like `value` and `duration_frames`, an
        // expression over the matched item.
        match.transaction.set(
          point,
          "profile_points",
          spec.profile_points.map((entry) =>
            typeof entry === "string" ? evaluate(entry, context) : entry,
          ),
        );
      }
    }
    match.transaction.append(relationName, point);
    if (realizedTone) match.transaction.associate("realizes_tone", point, realizedTone);
    match.transaction.anchorPoint(
      point,
      anchorValue.leftMarkId,
      anchorValue.rightMarkId,
      anchorValue.ratio,
      typeof anchorValue.offsetMs === "number" ? anchorValue.offsetMs : undefined,
    );
  }
}

function executeMatch(
  utterance: Utterance,
  owner: GraphRuleEvaluationOwner,
  rule: Readonly<Record<string, unknown>>,
  relationSpec: unknown,
  match: Match,
  params: Readonly<Record<string, unknown>>,
  predicates: Readonly<Record<string, unknown>>,
  captureTooling: boolean,
  inventory?: GraphInventoryResource,
): void {
  const resolveTarget = (name: string): Item | undefined =>
    name === "current" ? match.items[match.index] : match.bindings[name];
  const contextBase = {
    utterance,
    transaction: match.transaction,
    owner,
    items: match.items,
    index: match.index,
    params,
    bindings: match.bindings,
    relationName: match.relationName,
    predicates,
    inventory,
  };
  const scopeExtra = {
    ...(match.contour ? { contour: match.contour } : {}),
    ...(match.phrase ? { phrase: match.phrase } : {}),
  };
  const context = buildEvaluationContext({ ...contextBase, extra: scopeExtra });
  declareRuleDefinitions(rule, context);
  const constraintEvidence = evaluateCondition(rule.constraint, context, predicates);
  if (!constraintEvidence.matched) {
    if (captureTooling)
      utterance._recordRuleAttempt({
        status: "constraint_failed",
        phase: match.phaseName,
        rule: match.ruleName,
        itemIds: match.attemptItemIds,
        journalLength: utterance.journal().length,
        source: "rule",
        evidence: constraintEvidence,
      });
    return;
  }
  try {
    const observations: ScalarObservation[] = [];
    applyEffects(
      match.transaction,
      resolveTarget,
      match.defaultTarget,
      rule.apply,
      context,
      predicates,
      relationSpec,
      (item) => buildEvaluationContext({ ...contextBase, index: match.items.indexOf(item) }),
      observations,
    );
    if (isPlainObject(rule.contour)) {
      applyEffects(
        match.transaction,
        resolveTarget,
        match.defaultTarget,
        rule.contour.apply,
        context,
        predicates,
        relationSpec,
        (item) => buildEvaluationContext({ ...contextBase, index: match.items.indexOf(item) }),
        observations,
      );
    }
    applyAssociations(match.transaction, rule.associate, true, resolveTarget);
    applyAssociations(match.transaction, rule.disassociate, false, resolveTarget);
    if (isPlainObject(rule.associate_tones)) {
      applyToneAssociation(
        utterance,
        match.transaction,
        match.items[match.index],
        rule.associate_tones,
        (expression) => evaluate(expression, context),
      );
    }
    applyTextExpansion(utterance, match, rule.expand_text, context);
    applySplice(utterance, match, rule.splice, context);
    applyPointActions(utterance, match, rule, context, predicates);
    if (rule.suppress === true || rule.delete === true) {
      for (const item of new Set(Object.values(match.bindings))) {
        match.transaction.set(item, "active", false);
      }
    }
    const transaction = match.transaction.commit();
    // Rejected atomic rule attempts must not report clamps that never committed.
    for (const observation of observations) {
      utterance.diagnostics.warn(observation.message, observation.data, observation.code);
    }
    if (captureTooling)
      utterance._recordRuleAttempt({
        status: "fired",
        phase: match.phaseName,
        rule: match.ruleName,
        itemIds: match.attemptItemIds,
        journalLength: utterance.journal().length,
        transactionId: transaction.id,
      });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const missingTarget = /unknown effect target '([^']+)'/.exec(message)?.[1];
    if (captureTooling)
      utterance._recordRuleAttempt(
        missingTarget
          ? {
              status: "missing_target",
              phase: match.phaseName,
              rule: match.ruleName,
              itemIds: match.attemptItemIds,
              journalLength: utterance.journal().length,
              target: missingTarget,
            }
          : {
              status: "transaction_rejected",
              phase: match.phaseName,
              rule: match.ruleName,
              itemIds: match.attemptItemIds,
              journalLength: utterance.journal().length,
              message,
            },
      );
    throw error;
  }
}

/**
 * Give a match's context the rule's `define:` entries. An entry is evaluated
 * when an expression of this match first reads it (the constraint, an effect,
 * another entry), once, and an entry nothing reads is not evaluated at all.
 *
 * A rule's `define:` block is often shared by many rules (a YAML anchor), and
 * a rule reads a few of its entries: most matches fail a constraint that
 * names one or two, and a rule that fires uses those its own effects name.
 * Evaluating every entry for every match was most of the duration phase's
 * time.
 *
 * Evaluation records what it reads on the rule's transaction, and those
 * records become the parents of the decision a firing rule commits. So a
 * decision's parents are what its rule read, not what the block it shares
 * could have read. An entry that would throw, or that would record something
 * of its own (`vocabulary`, `target`), does so only when it is read.
 *
 * The entries are added to the one context: building a context is the costly
 * part of a match (every navigation function is a closure over it), and one
 * context keeps one view per Item for the whole rule.
 */
function declareRuleDefinitions(
  rule: Readonly<Record<string, unknown>>,
  context: EvaluationContext,
): void {
  // A rule that defines nothing has an empty block; its reads need no check.
  if (!isPlainObject(rule.define) || Object.keys(rule.define).length === 0) return;
  context.defineLazily(rule.define, (expression) => evaluate(expression, context));
}

function selectMatches(
  utterance: Utterance,
  owner: GraphRuleEvaluationOwner,
  phaseName: string,
  ruleName: string,
  rule: Readonly<Record<string, unknown>>,
  params: Readonly<Record<string, unknown>>,
  predicates: Readonly<Record<string, unknown>>,
  captureTooling: boolean,
  inventory?: GraphInventoryResource,
): Match[] {
  if (!isPlainObject(rule.select) || typeof rule.select.relation !== "string") return [];
  const items = activeItems(utterance.relation(rule.select.relation).listItems());
  const relation = utterance.relation(rule.select.relation);
  const matches: Match[] = [];
  for (let index = 0; index < items.length; index += 1) {
    const transaction = beginRuleTransaction(utterance, phaseName, ruleName, rule);
    const context = buildEvaluationContext({
      utterance,
      transaction,
      owner,
      items,
      index,
      params,
      relationName: rule.select.relation,
      predicates,
      inventory,
    });
    const evidence = evaluateCondition(rule.select.where, context, predicates);
    if (!evidence.matched) {
      if (captureTooling)
        utterance._recordRuleAttempt({
          status: "select_where_failed",
          phase: phaseName,
          rule: ruleName,
          itemIds: Object.freeze([items[index].id]),
          journalLength: utterance.journal().length,
          evidence,
        });
      continue;
    }
    const node = relation.node(items[index]);
    if (!node) throw new Error("E_HRG_MATCH_NODE: selected Item has no relation node");
    matches.push({
      phaseName,
      ruleName,
      transaction,
      items,
      index,
      bindings: Object.freeze({ current: items[index] }),
      nodes: Object.freeze({ current: node }),
      defaultTarget: "current",
      relationName: rule.select.relation,
      attemptItemIds: Object.freeze([items[index].id]),
    });
  }
  return matches;
}

function patternMatches(
  utterance: Utterance,
  owner: GraphRuleEvaluationOwner,
  phaseName: string,
  ruleName: string,
  rule: Readonly<Record<string, unknown>>,
  patterns: Readonly<Record<string, unknown>>,
  params: Readonly<Record<string, unknown>>,
  predicates: Readonly<Record<string, unknown>>,
  captureTooling: boolean,
  inventory?: GraphInventoryResource,
): Match[] {
  if (typeof rule.match !== "string") return [];
  const pattern = patterns[rule.match];
  if (
    !isPlainObject(pattern) ||
    typeof pattern.relation !== "string" ||
    !Array.isArray(pattern.sequence)
  ) {
    return [];
  }
  const items = activeItems(utterance.relation(pattern.relation).listItems());
  const relation = utterance.relation(pattern.relation);
  const matches: Match[] = [];
  for (let start = 0; start < items.length; start += 1) {
    const attemptItemIds = Object.freeze(
      items.slice(start, start + pattern.sequence.length).map((item) => item.id),
    );
    const transaction = beginRuleTransaction(utterance, phaseName, ruleName, rule);
    const bindings: Record<string, Item> = {};
    const nodes: Record<string, HrgNode> = {};
    const contextBase = {
      utterance,
      transaction,
      owner,
      items,
      params,
      bindings,
      relationName: pattern.relation,
      predicates,
      inventory,
    };
    let matched = true;
    for (let offset = 0; offset < pattern.sequence.length; offset += 1) {
      const step = pattern.sequence[offset];
      const index = start + offset;
      const item = items[index];
      if (!item || !isPlainObject(step) || typeof step.capture !== "string") {
        const evidence: ConditionEvidence = Object.freeze({
          kind: "constant",
          value: item ? step : null,
          matched: false,
        });
        if (captureTooling)
          utterance._recordRuleAttempt({
            status: "pattern_step_failed",
            phase: phaseName,
            rule: ruleName,
            itemIds: attemptItemIds,
            journalLength: utterance.journal().length,
            pattern: rule.match,
            stepIndex: offset,
            capture: isPlainObject(step) && typeof step.capture === "string" ? step.capture : null,
            evidence,
          });
        matched = false;
        break;
      }
      const context = buildEvaluationContext({ ...contextBase, index });
      const evidence = evaluateCondition(step.where, context, predicates);
      if (!evidence.matched) {
        if (captureTooling)
          utterance._recordRuleAttempt({
            status: "pattern_step_failed",
            phase: phaseName,
            rule: ruleName,
            itemIds: attemptItemIds,
            journalLength: utterance.journal().length,
            pattern: rule.match,
            stepIndex: offset,
            capture: step.capture,
            evidence,
          });
        matched = false;
        break;
      }
      bindings[step.capture] = item;
      const node = relation.node(item);
      if (!node) throw new Error("E_HRG_MATCH_NODE: pattern Item has no relation node");
      nodes[step.capture] = node;
    }
    const captureNames = Object.keys(bindings);
    if (!matched || captureNames.length === 0) continue;
    const defaultTarget = captureNames[0];
    const index = items.indexOf(bindings[defaultTarget]);
    const context = buildEvaluationContext({ ...contextBase, index });
    const constraintEvidence = evaluateCondition(pattern.constraint, context, predicates);
    if (!constraintEvidence.matched) {
      if (captureTooling)
        utterance._recordRuleAttempt({
          status: "constraint_failed",
          phase: phaseName,
          rule: ruleName,
          itemIds: attemptItemIds,
          journalLength: utterance.journal().length,
          source: "pattern",
          evidence: constraintEvidence,
        });
      continue;
    }
    matches.push({
      phaseName,
      ruleName,
      transaction,
      items,
      index,
      bindings: Object.freeze({ ...bindings }),
      nodes: Object.freeze({ ...nodes }),
      defaultTarget,
      relationName: pattern.relation,
      attemptItemIds,
    });
  }
  return matches;
}

function isStructuralRule(rule: Readonly<Record<string, unknown>>): boolean {
  return (
    isPlainObject(rule.splice) ||
    isPlainObject(rule.expand_text) ||
    isPlainObject(rule.associate_tones) ||
    isPlainObject(rule.insert_point) ||
    (Array.isArray(rule.insert_points) && rule.insert_points.length > 0) ||
    isPlainObject(rule.insert_f0_layer) ||
    rule.suppress === true ||
    rule.delete === true ||
    (Array.isArray(rule.associate) && rule.associate.length > 0) ||
    (Array.isArray(rule.disassociate) && rule.disassociate.length > 0)
  );
}

function finalizePhase(
  utterance: Utterance,
  spec: CompiledRulepack,
  phase: CompiledRulepack["phases"][number],
  captureTooling: boolean,
): void {
  if (phase.compute_times) {
    const baseRelations = Object.entries(spec.relations)
      .filter((entry) => isPlainObject(entry[1]) && entry[1].type === "base")
      .map(([name]) => name);
    if (baseRelations.length !== 1) {
      throw new Error("E_TIME_BASE_RELATION: compute_times requires exactly one base relation");
    }
    const items = activeItems(utterance.relation(baseRelations[0]).listItems());
    const transaction = utterance.beginTransaction({
      ruleId: `${phase.name}:compute_times`,
      phase: phase.name,
      tag: "timing",
      reason: `resolve temporal marks after ${phase.name}`,
      citations: ["Taylor, Black & Caley 2001"],
    });
    const markTimes = new Map<string, number>();
    let elapsedMs = 0;
    let previousRight: string | null = null;
    for (const item of items) {
      const anchor = utterance.intervalAnchor(item);
      if (!anchor)
        throw new Error(`E_TIME_ANCHOR_REQUIRED: Item '${item.id}' has no interval anchor`);
      transaction.dependOn(anchor.decisionId);
      if (previousRight && utterance.axis.compare(previousRight, anchor.leftMarkId) !== 0) {
        throw new Error("E_BASE_OVERLAP: active base intervals are not contiguous");
      }
      const duration = transaction.read(item, "duration");
      if (typeof duration !== "number" || !Number.isFinite(duration) || duration < 0) {
        throw new Error(
          `E_TIME_DURATION_REQUIRED: Item '${item.id}' has no finite non-negative duration`,
        );
      }
      const existingLeft = markTimes.get(anchor.leftMarkId);
      if (existingLeft != null && existingLeft !== elapsedMs) throw new Error("E_BASE_OVERLAP");
      markTimes.set(anchor.leftMarkId, elapsedMs);
      elapsedMs += duration;
      const existingRight = markTimes.get(anchor.rightMarkId);
      if (existingRight != null && existingRight !== elapsedMs) throw new Error("E_BASE_OVERLAP");
      markTimes.set(anchor.rightMarkId, elapsedMs);
      previousRight = anchor.rightMarkId;
    }
    for (const [markId, timeMs] of markTimes) transaction.resolveMarkTime(markId, timeMs);
    transaction.commit();
  }

  for (const relationName of phase.resolve_points) {
    for (const item of activeItems(utterance.relation(relationName).listItems())) {
      if (utterance.resolveAnchorTime(item) == null) {
        throw new Error(`E_TIME_NO_BASE_SUPPORT: point Item '${item.id}' cannot be resolved`);
      }
    }
  }
  if (captureTooling) utterance.checkpoint(phase.name, "after");
}

/**
 * Run one frame program (frame-program.ts) for the rules of kind `frame` a
 * phase lists, and write each Item's frames to the program's feature.
 *
 * Units: the first Item starts one, and so does every Item the program's
 * `unit` condition accepts; any other Item extends the unit before it. A
 * unit owns the frames between its two ends, each rounded to the frame clock
 * that starts at the first Item; an Item of the unit gets the frames it
 * overlaps and need not start on one. Unit features are read once per
 * unit through that unit's transaction, so the decision that records a unit's
 * frames depends on the decisions behind every feature it read.
 *
 * Provenance is one transaction a unit and one write an Item, not one a
 * frame or a rule: the write's citations are the program's and those of each
 * rule that assigned in the unit, and the value written to the unit's first
 * Item lists those rules with the first and last frame they assigned in
 * (`fired`). A frame's column value points at that write.
 */
function runFrameRules(
  utterance: Utterance,
  owner: GraphRuleEvaluationOwner,
  spec: CompiledRulepack,
  phase: CompiledRulepack["phases"][number],
  programName: string,
  params: Readonly<Record<string, unknown>>,
  predicates: Readonly<Record<string, unknown>>,
  captureTooling: boolean,
  inventory?: GraphInventoryResource,
): void {
  const program = spec.frame_programs[programName];
  if (!isPlainObject(program) || typeof program.relation !== "string") {
    throw new Error(`E_FRAME_PROGRAM_UNKNOWN: frame program '${programName}' is not declared`);
  }
  const relationName = program.relation;
  const plan = frameExpressionPlan(spec);
  const writeKey = String(program.write);
  const tag = String(program.tag);
  const programCitations = stringArray(program.citations);
  const rules: FrameRule[] = [];
  for (const ruleName of phase.rules) {
    const rule = spec.rules[ruleName];
    if (!isPlainObject(rule) || rule.kind !== "frame" || rule.program !== programName) continue;
    rules.push({
      name: ruleName,
      unit: typeof rule.unit === "string" ? rule.unit : null,
      start: rule.at === "start",
      when: typeof rule.when === "string" ? rule.when : null,
      set: (Array.isArray(rule.set) ? rule.set : []).filter(isPlainObject).map((assignment) => ({
        register: String(assignment.register),
        value: String(assignment.value),
        tag: String(assignment.tag),
      })),
      citations: stringArray(rule.citations),
    });
  }
  const items = activeItems(utterance.relation(relationName).listItems());
  if (items.length === 0) return;

  const begin = (reason: string): HrgTransaction =>
    utterance.beginTransaction({
      ruleId: `${phase.name}:${programName}`,
      phase: phase.name,
      tag,
      reason,
      citations: programCitations,
    });
  const contextAt = (transaction: HrgTransaction, index: number): EvaluationContext =>
    buildEvaluationContext({
      utterance,
      transaction,
      owner,
      items,
      index,
      params,
      relationName,
      predicates,
      inventory,
    });

  // Grouping reads belong to no unit's decision; this transaction is never
  // committed, like the one of a select that does not match.
  const grouping = begin(`group ${relationName} Items into units of ${programName}`);
  const starts: number[] = [0];
  for (let index = 1; index < items.length; index += 1) {
    if (
      program.unit == null ||
      evaluateCondition(program.unit, contextAt(grouping, index), predicates).matched
    ) {
      starts.push(index);
    }
  }
  const framePeriodMs = evaluate(program.frame_ms, contextAt(grouping, 0));
  if (typeof framePeriodMs !== "number" || !(framePeriodMs > 0)) {
    throw new Error(
      `E_FRAME_PERIOD: frame program '${programName}' frame_ms is ${String(framePeriodMs)}`,
    );
  }
  const leadFrames =
    program.lead_in_frames == null ? 0 : evaluate(program.lead_in_frames, contextAt(grouping, 0));
  if (typeof leadFrames !== "number" || !Number.isInteger(leadFrames) || leadFrames < 0) {
    throw new Error(
      `E_FRAME_LEAD_IN: frame program '${programName}' lead_in_frames is ${String(leadFrames)}`,
    );
  }

  const featureSpecs = Object.entries(isPlainObject(program.features) ? program.features : {});
  const edgeFeatures: Record<string, unknown> = {};
  for (const [name, declaration] of featureSpecs) {
    edgeFeatures[name] = isPlainObject(declaration) ? declaration.edge : null;
  }
  let cursorMs = 0;
  const units = starts.map((start, unitIndex) => {
    const members = items.slice(start, starts[unitIndex + 1] ?? items.length);
    const transaction = begin(
      `frames of ${members.map((item) => item.id).join(", ")} by ${programName}`,
    );
    const context = contextAt(transaction, start);
    const features: Record<string, unknown> = {};
    for (const [name, declaration] of featureSpecs) {
      features[name] = evaluate(
        isPlainObject(declaration) ? declaration.value : null,
        context,
        plan,
      );
    }
    // Frame k of the run covers [k, k + 1) frame periods from the first
    // Item's start. A unit owns the frames between its rounded ends; an Item
    // inside it need not start on a frame.
    const firstFrame = Math.round(cursorMs / framePeriodMs);
    const memberSpans = members.map((item) => {
      const duration = transaction.read(item, "duration");
      if (typeof duration !== "number" || !Number.isFinite(duration) || duration < 0) {
        throw new Error(
          `E_FRAME_DURATION: Item '${item.id}' has no finite non-negative duration for frame program '${programName}'`,
        );
      }
      const span = { startMs: cursorMs, endMs: cursorMs + duration };
      cursorMs += duration;
      return span;
    });
    const exactEnd = cursorMs / framePeriodMs;
    const endFrame = Math.max(firstFrame, Math.round(exactEnd));
    if (Math.abs(exactEnd - endFrame) > 1e-6) {
      utterance.diagnostics.warn(
        "Frame program rounded a unit that does not end on a frame",
        {
          itemId: members[members.length - 1]?.id,
          program: programName,
          endMs: cursorMs,
          framePeriodMs,
          endFrame,
        },
        "HRG_FRAME_DURATION_ROUNDED",
      );
    }
    // The unit's last frames may be a unit of their own, with every feature
    // at its edge value: a pause that belongs to what follows.
    const tail =
      program.tail_frames == null
        ? 0
        : evaluate(program.tail_frames, contextAt(transaction, start + members.length - 1), plan);
    if (typeof tail !== "number" || !Number.isInteger(tail) || tail < 0) {
      throw new Error(
        `E_FRAME_TAIL: frame program '${programName}' tail_frames is ${String(tail)} at Item '${members[members.length - 1]?.id}'`,
      );
    }
    const tailFrames = Math.min(tail, endFrame - firstFrame);
    // The unit's frames have the parameters of its first Item's scope.
    const unitParams = parametersFor(params, members[0], transaction);
    const first = members[0];
    const unitScope =
      unitParams !== params && first ? String(first.get(PARAMETER_SCOPE_FEATURE)) : "";
    return {
      members,
      memberSpans,
      firstFrame,
      endFrame,
      tailFrames,
      transaction,
      features,
      unitParams,
      unitScope,
    };
  });

  // Machine units: the lead-in, then each unit and its tail if it has one.
  // A unit whose parameters are the run's says nothing of them. The lead-in
  // has the first unit's, and a tail, which belongs to what follows, those
  // of the unit after it.
  const scopedParams = (
    unit: (typeof units)[number] | undefined,
  ): { params?: Readonly<Record<string, unknown>> } =>
    unit && unit.unitParams !== params ? { params: unit.unitParams } : {};
  const machineUnits: FrameUnit[] = [];
  // The scope each machine unit's frames ran in ("" for none), for the frame
  // values of a run that has a scoped unit.
  const machineScopes: string[] = [];
  if (leadFrames > 0) {
    machineUnits.push({ features: edgeFeatures, frames: leadFrames, ...scopedParams(units[0]) });
    machineScopes.push(units[0]?.unitScope ?? "");
  }
  const mainIndex: number[] = [];
  units.forEach((unit, unitIndex) => {
    mainIndex.push(machineUnits.length);
    machineUnits.push({
      features: unit.features,
      frames: unit.endFrame - unit.firstFrame - unit.tailFrames,
      ...scopedParams(unit),
    });
    machineScopes.push(unit.unitScope);
    if (unit.tailFrames > 0) {
      const after = units[unitIndex + 1] ?? unit;
      machineUnits.push({
        features: edgeFeatures,
        frames: unit.tailFrames,
        ...scopedParams(after),
      });
      machineScopes.push(after.unitScope);
    }
  });
  const runScopes = machineScopes.some((name) => name !== "")
    ? machineUnits.flatMap((unit, index) =>
        new Array<string>(unit.frames).fill(machineScopes[index] as string),
      )
    : undefined;
  const results = runFrameProgram({
    registers: program.registers as Record<string, FrameRegisterValue>,
    outputs: program.outputs as Record<string, string>,
    rules,
    units: machineUnits,
    edgeFeatures,
    params,
    plan,
    ...(isPlainObject(program.group)
      ? {
          group: {
            start: typeof program.group.start === "string" ? program.group.start : null,
            totals: (isPlainObject(program.group.totals) ? program.group.totals : {}) as Record<
              string,
              string
            >,
          },
        }
      : {}),
  });
  // Every column over the whole run, lead-in first.
  const runColumns: Record<string, number[]> = {};
  for (const result of results) {
    for (const [column, values] of Object.entries(result.columns)) {
      runColumns[column] = (runColumns[column] ?? []).concat(values);
    }
  }
  const runFrames = machineUnits.reduce((sum, unit) => sum + unit.frames, 0) - leadFrames;
  const delayFrames = program.delay_frames == null ? 0 : Number(program.delay_frames);
  if (!Number.isInteger(delayFrames) || delayFrames < 0) {
    throw new Error(
      `E_FRAME_DELAY: frame program '${programName}' delay_frames is ${String(program.delay_frames)}`,
    );
  }
  const lead = leadFrames > 0 ? results[0] : undefined;
  const citationsByRule = new Map(rules.map((rule) => [rule.name, rule.citations]));
  // The places in a run column of the frames an Item shows, `from` to `to`.
  const columnFrames = (from: number, to: number): number[] =>
    Array.from(
      { length: Math.max(0, Math.max(from, to) - from) },
      (_unused, index) => from + leadFrames + index,
    );

  units.forEach((unit, unitIndex) => {
    const result = results[mainIndex[unitIndex] as number] as FrameUnitResult;
    const tailResult =
      unit.tailFrames > 0 ? results[(mainIndex[unitIndex] as number) + 1] : undefined;
    const fired = [
      ...(unitIndex === 0 && lead ? lead.fired : []),
      ...result.fired,
      ...(tailResult?.fired ?? []),
    ];
    unit.transaction.cite(fired.flatMap((firing) => citationsByRule.get(firing.rule) ?? []));
    unit.members.forEach((item, memberIndex) => {
      const span = unit.memberSpans[memberIndex] as { startMs: number; endMs: number };
      const leadHere = unitIndex === 0 && memberIndex === 0 && lead ? leadFrames : 0;
      // The frames shown while this Item lasts: those it overlaps, moved
      // `delayFrames` earlier, and for the first Item the lead-in as well.
      // Frame 0 is the first Item's first; the lead-in's are negative.
      const from = Math.max(
        -leadFrames,
        leadHere > 0 ? -leadFrames : Math.floor(span.startMs / framePeriodMs + 1e-6) - delayFrames,
      );
      const to = Math.min(runFrames, Math.ceil(span.endMs / framePeriodMs - 1e-6) - delayFrames);
      const columns: Record<string, number[]> = {};
      for (const [column, values] of Object.entries(runColumns)) {
        columns[column] = values.slice(from + leadFrames, Math.max(from, to) + leadFrames);
      }
      unit.transaction.set(
        item,
        writeKey,
        {
          period_ms: framePeriodMs,
          origin_ms: (from + delayFrames) * framePeriodMs - span.startMs,
          columns,
          // In a run with a scoped unit: the parameter scope in force while
          // each of these frames is shown. A frame is shown `delayFrames`
          // after it was computed, so that is the scope of the frame being
          // computed then, not of the frame shown; past the run's end, the
          // last frame's.
          ...(runScopes
            ? {
                scopes: columnFrames(from, to).map(
                  (frame) =>
                    runScopes[Math.min(frame + delayFrames, runScopes.length - 1)] as string,
                ),
              }
            : {}),
          // On the unit's first Item: the rules that assigned in this unit
          // (and in the lead-in, when this Item carries it), by unit frame.
          fired:
            memberIndex === 0
              ? [
                  ...(leadHere > 0 ? (lead?.fired ?? []) : []).map((firing) => ({
                    ...firing,
                    lead_in: true,
                  })),
                  ...result.fired.map((firing) => ({ ...firing, lead_in: false })),
                  // And in the unit's tail, by the tail's own frame numbers.
                  ...(tailResult?.fired ?? []).map((firing) => ({
                    ...firing,
                    lead_in: false,
                    tail: true,
                  })),
                ]
              : [],
          ...(isPlainObject(program.after) &&
          unitIndex === units.length - 1 &&
          memberIndex === unit.members.length - 1
            ? { after: program.after }
            : {}),
        },
        tag,
      );
    });
    const committed = unit.transaction.commit();
    if (captureTooling) {
      const itemIds = Object.freeze(unit.members.map((item) => item.id));
      for (const ruleName of new Set(fired.map((firing) => firing.rule))) {
        utterance._recordRuleAttempt({
          status: "fired",
          phase: phase.name,
          rule: ruleName,
          itemIds,
          journalLength: utterance.journal().length,
          transactionId: committed.id,
        });
      }
    }
  });
}

export function runGraphRuleEngine(
  utterance: Utterance,
  spec: CompiledRulepack,
  options: GraphRuleEngineOptions = {},
): GraphRuleEngineResult {
  const startJournalLength = utterance.journal().length;
  const selectedPhases = options.phases ? new Set(options.phases) : null;
  const specParameters = projectPolicyValues(spec.parameters);
  const optionParameters = projectPolicyValues(options.parameters ?? {});
  if (!isPlainObject(specParameters) || !isPlainObject(optionParameters)) {
    throw new Error("E_HRG_PARAMETERS: compiled and runtime parameters must be objects");
  }
  const runParameters = mergeParameterRecords(specParameters, optionParameters);
  const withResources = (
    parameters: Readonly<Record<string, unknown>>,
  ): Record<string | symbol, unknown> => ({
    ...parameters,
    sets: spec.string_sets,
    maps: spec.maps,
    mapOrigins: rulepackMapOrigins(spec),
    transcription: spec.transcription,
    lts: options.lts,
  });
  // Each declared scope's parameters, made once: the run's with the scope's
  // overlay laid over them. Every one of them, and the run's own, carries
  // the whole table, so that `params_of` works from any of them.
  const scopeOverlays = Object.entries(options.parameterScopes ?? {});
  const scoped = new Map<string, Readonly<Record<string, unknown>>>();
  const root = withResources(runParameters);
  if (scopeOverlays.length > 0) {
    root[SCOPED_PARAMETERS] = scoped;
    for (const [name, overlay] of scopeOverlays) {
      const projected = projectPolicyValues(overlay);
      if (!isPlainObject(projected)) {
        throw new Error(`E_HRG_PARAMETERS: parameter scope '${name}' must be an object`);
      }
      const own = withResources(mergeParameterRecords(runParameters, projected));
      own[SCOPED_PARAMETERS] = scoped;
      scoped.set(name, Object.freeze(own) as Readonly<Record<string, unknown>>);
    }
  }
  const params = Object.freeze(root) as Readonly<Record<string, unknown>>;
  const predicates = spec.predicates;
  const evaluationOwner = options.evaluationOwner ?? new GraphRuleEvaluationOwner();
  const captureTooling = options.captureTooling ?? true;
  let timingFinalized = false;

  for (const phase of spec.phases) {
    if (selectedPhases && !selectedPhases.has(phase.name)) continue;
    if (captureTooling) utterance.checkpoint(phase.name, "before");
    const frameProgramsRun = new Set<string>();
    for (const ruleName of phase.rules) {
      const rule = spec.rules[ruleName];
      if (!isPlainObject(rule)) continue;
      if (rule.kind === "frame") {
        // The frame rules of a program run together, every frame, in the
        // order the phase lists them; the first one met runs them all.
        const programName = String(rule.program);
        if (!frameProgramsRun.has(programName)) {
          frameProgramsRun.add(programName);
          runFrameRules(
            utterance,
            evaluationOwner,
            spec,
            phase,
            programName,
            params,
            predicates,
            captureTooling,
            options.inventory,
          );
        }
        continue;
      }
      const matches = isPlainObject(rule.select)
        ? selectMatches(
            utterance,
            evaluationOwner,
            phase.name,
            ruleName,
            rule,
            params,
            predicates,
            captureTooling,
            options.inventory,
          )
        : patternMatches(
            utterance,
            evaluationOwner,
            phase.name,
            ruleName,
            rule,
            spec.patterns,
            params,
            predicates,
            captureTooling,
            options.inventory,
          );
      const phraseGroupingDeps: PhraseGroupingDeps = {
        utterance,
        owner: evaluationOwner,
        params,
        predicates,
        inventory: options.inventory,
      };
      attachContourContexts(matches, rule, phraseGroupingDeps);
      attachPhraseScanContexts(matches, rule, phraseGroupingDeps);
      if (timingFinalized && matches.length > 0 && isStructuralRule(rule)) {
        throw new Error(
          `E_FINALIZE_DIRTY: structural rule '${ruleName}' executed after finalize stage`,
        );
      }
      for (const match of matches) {
        executeMatch(
          utterance,
          evaluationOwner,
          rule,
          spec.relations[match.relationName],
          match,
          params,
          predicates,
          captureTooling,
          options.inventory,
        );
      }
    }
    finalizePhase(utterance, spec, phase, captureTooling);
    options.onPhaseEnd?.(phase.name);
    if (phase.compute_times) timingFinalized = true;
  }
  return {
    transactions: utterance.journal().slice(startJournalLength),
  };
}
