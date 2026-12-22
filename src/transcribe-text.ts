/**
 * Text-to-phoneme transcription module.
 *
 * Converts normalized text into a flat array of TranscriptionTokens,
 * each carrying an ARPABET phoneme, stress marker, and source word.
 *
 * Handles:
 * - CMU dictionary lookup via the G2P pipeline
 * - Diagnostic symbol mode (e.g. "/b/" -> ["B"])
 * - Punctuation tokens (., , ? etc.) -> SIL markers
 * - Provenance tracking for pronunciation decisions
 */

import type { HrgSchema } from "./declarative-frontend/hrg";
import { Utterance } from "./declarative-frontend/hrg";
import { runGraphRuleEngine } from "./declarative-frontend/hrg/rule-engine";
import { parseInventorySymbol } from "./declarative-frontend/inventory";
import type { CompiledRulepack } from "./declarative-frontend/rule-pack";
import type { SourceTranscriptionInput } from "./declarative-frontend/source-recognition";
import { pronounce, pronounceClause } from "./g2p";
import { isLtsTableDocument } from "./g2p/table-lts-pronounce";
import type { DictLookup, PronunciationResult } from "./g2p/types";
import { wordEntry } from "./g2p/word-entry";
import {
  DICTIONARY_CANDIDATE_OPERATIONS,
  type DictionaryCandidateOperation,
  LEXICON_SOURCE_KEYS,
  type LexiconSource,
  type LexiconSourceKey,
  type TranscriptionConfig,
  type TranscriptionOptions,
  type TranscriptionToken,
} from "./tts-frontend-types";

const TOKEN_SCHEMA = {
  itemTypes: {
    token: {
      features: {
        word: { kind: "string" },
        tokenType: { kind: "string", values: ["word", "punctuation"] },
        punctuationSymbol: {
          kind: "union",
          variants: [{ kind: "string" }, { kind: "null" }],
        },
        pronunciationKey: {
          kind: "union",
          variants: [{ kind: "string" }, { kind: "null" }],
        },
        active: { kind: "boolean" },
      },
    },
  },
  relations: { Token: { kind: "list", itemTypes: ["token"] } },
} as const satisfies HrgSchema;

type OrthographyInputToken = {
  tokenId: string;
  word: string;
  isPunctuation: boolean;
  /** A punctuation token that is not in the source text: a text rule supplied it. */
  supplied?: boolean;
  /** What is written in the source text where a supplied mark stands. */
  suppliedFor?: string;
  /** A punctuation token a text rule sent itself: it was not read as a delimiter. */
  sentMark?: boolean;
  /** A letter or a digit stands right before the token's span in the source text. */
  writtenAgainstPrevious?: boolean;
  /**
   * The written word this token comes from ends in one of the frontend's
   * `word_stretch_end_characters` ("Mr.", "dogs'").
   */
  endsWordStretch?: boolean;
  /** The frontend's named marks at the start or the end of the written word. */
  writtenMarks?: string[];
  /**
   * The token comes from the same place in the text as the word token before
   * it: a text rule made several words of one written word ("NW" spelled).
   */
  continuesWrittenWord?: boolean;
  /**
   * The token's word is what was written, and that has a capital first
   * letter and a lower-case second one ("New"): the form a dictionary search
   * that looks at a word's case calls capitalised.
   */
  writtenCapitalised?: boolean;
  /**
   * The word was written with an apostrophe at an end ("'and"), was not in
   * the dictionary so, and is looked up again without it.
   */
  edgeStripped?: boolean;
  /** What was written, when a text rule composed the token's word anew. */
  written?: string;
  /** The modes of the text that are on where the token's span begins. */
  textModes?: string[];
  symbol?: string;
  pronunciationKey?: string;
  parentDecisionId?: string;
};

type RequiredTranscriptionTables = {
  compoundRecovery: NonNullable<TranscriptionConfig["compound_recovery"]>;
  dictionaryCandidates: DictionaryCandidateOperation[];
  emptyPronunciation: NonNullable<TranscriptionConfig["empty_pronunciation"]>;
  diagnosticDelimiters: string;
  diagnosticSymbols: Record<string, string[]>;
  /** False when the frontend turns phoneme-symbol input off. */
  symbolInput: boolean;
  /** False when the frontend's dictionary is searched by the written word only. */
  elidedApostropheLookup: boolean;
  /** What each pronunciation source is, for the decision record of a word. */
  sources: Partial<Record<LexiconSourceKey, LexiconSource>>;
  letterNames: Record<string, string[]>;
  punctuationTokens: Set<string>;
  /** Characters that end a stretch of words when a written word ends in one. */
  wordStretchEndCharacters: string;
  /** The lengths of gathered text at which a stretch of words ends (gatheredStretchEnds). */
  wordStretchLimits?: readonly [number, number];
  /** Characters at a written word's start and end, with the name of each (writtenWordMarks). */
  writtenWordMarks?: { open: Record<string, string>; close: Record<string, string> };
};

/**
 * Build a dictionary lookup adapter over a flat word -> "ARPABET ..." map.
 *
 * The selected transcription resource owns which candidate conventions apply
 * and their order. CMU conventions are not assumed for every dictionary.
 */
function makeDictLookup(
  map: Record<string, string | undefined>,
  order: readonly DictionaryCandidateOperation[],
): DictLookup {
  return (word: string): string[] | null => {
    const lowerWord = word.toLowerCase();
    for (const operation of order) {
      let candidate: string | undefined;
      switch (operation) {
        case "exact":
          candidate = lowerWord;
          break;
        case "prepend-apostrophe":
          if (!lowerWord.startsWith("'")) candidate = `'${lowerWord}`;
          break;
        case "append-apostrophe":
          if (!lowerWord.endsWith("'")) candidate = `${lowerWord}'`;
          break;
        case "strip-trailing-apostrophe":
          if (lowerWord.endsWith("'") && lowerWord.length > 1) candidate = lowerWord.slice(0, -1);
          break;
        case "append-period":
          if (!lowerWord.endsWith(".")) candidate = `${lowerWord}.`;
          break;
        case "strip-alternate-suffix":
          // Preserve the existing adapter's original-case alternate fallback.
          if (word.includes("(")) candidate = word.replace(/\(\d+\)$/, "");
          break;
      }
      const entry = candidate === undefined ? undefined : wordEntry(map, candidate);
      if (entry) return entry.split(" ");
    }
    return null;
  };
}

// ---------------------------------------------------------------------------
// Helper functions
// ---------------------------------------------------------------------------

export function isPunctuationToken(word: string, config: TranscriptionConfig): boolean {
  return isPunctuationTokenWithTables(word, requireTranscriptionTables(config));
}

export function getDiagnosticSymbolPronunciation(
  word: string,
  config: TranscriptionConfig,
): string[] | null {
  return getDiagnosticSymbolPronunciationWithTables(word, requireTranscriptionTables(config));
}

export function shouldUseDiagnosticSymbolMode(
  words: string[],
  config: TranscriptionConfig,
): boolean {
  const tables = requireTranscriptionTables(config);
  const nonPunctuation = words.filter(
    (word) => word.length > 0 && !isPunctuationTokenWithTables(word, tables),
  );
  return (
    nonPunctuation.length > 0 &&
    nonPunctuation.every(
      (word) => getDiagnosticSymbolPronunciationWithTables(word, tables) !== null,
    )
  );
}

function requireStringArray(value: unknown, path: string): string[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(
      `E_TRANSCRIPTION_CONFIG_REQUIRED: transcription.${path} must be a non-empty string array`,
    );
  }
  return value.map((entry, index) => {
    if (typeof entry !== "string" || entry.length === 0) {
      throw new Error(
        `E_TRANSCRIPTION_CONFIG_REQUIRED: transcription.${path}[${index}] must be a non-empty string`,
      );
    }
    return entry;
  });
}

function requirePronunciationMap(value: unknown, path: string): Record<string, string[]> {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).length === 0
  ) {
    throw new Error(
      `E_TRANSCRIPTION_CONFIG_REQUIRED: transcription.${path} must be a non-empty map`,
    );
  }

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
      key,
      requireStringArray(entry, `${path}.${key}`),
    ]),
  );
}

function getSpecTranscriptionConfig(specSource: unknown): TranscriptionConfig | undefined {
  return (specSource as { transcription?: TranscriptionConfig })?.transcription;
}

/** The selected frontend's declared lexicon sources. */
function requireLexiconSources(
  declared: TranscriptionConfig["sources"],
): Partial<Record<LexiconSourceKey, LexiconSource>> {
  if (declared === undefined) return {};
  if (!declared || typeof declared !== "object" || Array.isArray(declared)) {
    throw new Error("E_TRANSCRIPTION_CONFIG_REQUIRED: transcription.sources must be a map");
  }
  const sources: Partial<Record<LexiconSourceKey, LexiconSource>> = {};
  for (const [key, value] of Object.entries(declared)) {
    if (!(LEXICON_SOURCE_KEYS as readonly string[]).includes(key)) {
      throw new Error(
        `E_TRANSCRIPTION_CONFIG_REQUIRED: transcription.sources.${key} is not a lexicon source (${LEXICON_SOURCE_KEYS.join(", ")})`,
      );
    }
    const name = (value as LexiconSource | undefined)?.name;
    const citation = (value as LexiconSource | undefined)?.citation;
    if (
      typeof name !== "string" ||
      name.trim().length === 0 ||
      typeof citation !== "string" ||
      citation.trim().length === 0
    ) {
      throw new Error(
        `E_TRANSCRIPTION_CONFIG_REQUIRED: transcription.sources.${key} needs a name and a citation`,
      );
    }
    sources[key as LexiconSourceKey] = { name, citation };
  }
  return sources;
}

function requireTranscriptionTables(
  config: TranscriptionConfig | undefined,
): RequiredTranscriptionTables {
  if (!config || typeof config !== "object") {
    throw new Error("E_TRANSCRIPTION_CONFIG_REQUIRED: transcription config is required");
  }
  for (const key of [
    "compound_recovery",
    "dictionary_candidates",
    "empty_pronunciation",
    "diagnostic_symbol_delimiters",
  ] as const) {
    const entry = config[key];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new Error(`E_TRANSCRIPTION_CONFIG_REQUIRED: transcription.${key} is required`);
    }
    const citations = requireStringArray(entry.citations, `${key}.citations`);
    if (citations.some((citation) => !citation.trim())) {
      throw new Error(
        `E_TRANSCRIPTION_CONFIG_REQUIRED: transcription.${key}.citations must not be blank`,
      );
    }
  }
  const compound = config.compound_recovery!;
  if (
    !Number.isInteger(compound.max_span) ||
    compound.max_span < 0 ||
    !Array.isArray(compound.joiners) ||
    compound.joiners.some((joiner) => typeof joiner !== "string" || !joiner.length) ||
    (compound.max_span >= 2 && compound.joiners.length === 0)
  ) {
    throw new Error(
      "E_TRANSCRIPTION_CONFIG_REQUIRED: transcription.compound_recovery needs a nonnegative integer max_span and nonempty joiners when enabled",
    );
  }
  const candidates = requireStringArray(
    config.dictionary_candidates!.order,
    "dictionary_candidates.order",
  );
  if (
    candidates.some(
      (operation) => !(DICTIONARY_CANDIDATE_OPERATIONS as readonly string[]).includes(operation),
    )
  ) {
    throw new Error(
      "E_TRANSCRIPTION_CONFIG_REQUIRED: transcription.dictionary_candidates.order has an unknown operation",
    );
  }
  const empty = config.empty_pronunciation!;
  if (!Number.isFinite(empty.duration_ms) || empty.duration_ms <= 0) {
    throw new Error(
      "E_TRANSCRIPTION_CONFIG_REQUIRED: transcription.empty_pronunciation.duration_ms must be finite and positive",
    );
  }
  const delimiters = config.diagnostic_symbol_delimiters!.characters;
  if (typeof delimiters !== "string" || delimiters.length === 0) {
    throw new Error(
      "E_TRANSCRIPTION_CONFIG_REQUIRED: transcription.diagnostic_symbol_delimiters.characters must be nonempty",
    );
  }
  const symbolInput = config.diagnostic_symbol_input;
  if (symbolInput !== undefined && typeof symbolInput !== "boolean") {
    throw new Error(
      "E_TRANSCRIPTION_CONFIG_REQUIRED: transcription.diagnostic_symbol_input must be true or false",
    );
  }
  const elidedApostropheLookup = config.elided_apostrophe_lookup;
  if (elidedApostropheLookup !== undefined && typeof elidedApostropheLookup !== "boolean") {
    throw new Error(
      "E_TRANSCRIPTION_CONFIG_REQUIRED: transcription.elided_apostrophe_lookup must be true or false",
    );
  }
  const stretchEnd = config.word_stretch_end_characters;
  if (stretchEnd !== undefined && typeof stretchEnd !== "string") {
    throw new Error(
      "E_TRANSCRIPTION_CONFIG_REQUIRED: transcription.word_stretch_end_characters must be a string",
    );
  }
  const stretchLimits = config.word_stretch_length_limits;
  if (
    stretchLimits !== undefined &&
    !(
      Array.isArray(stretchLimits) &&
      stretchLimits.length === 2 &&
      stretchLimits.every((limit) => Number.isInteger(limit) && limit > 0)
    )
  ) {
    throw new Error(
      "E_TRANSCRIPTION_CONFIG_REQUIRED: transcription.word_stretch_length_limits must be two positive whole numbers",
    );
  }
  const marks = config.written_word_marks;
  const markNames = (side: unknown): side is Record<string, string> | undefined =>
    side === undefined ||
    (typeof side === "object" &&
      side !== null &&
      !Array.isArray(side) &&
      Object.entries(side).every(
        ([character, name]) =>
          character.length === 1 && typeof name === "string" && name.length > 0,
      ));
  if (
    marks !== undefined &&
    !(
      typeof marks === "object" &&
      marks !== null &&
      markNames(marks.open) &&
      markNames(marks.close)
    )
  ) {
    throw new Error(
      "E_TRANSCRIPTION_CONFIG_REQUIRED: transcription.written_word_marks must be open and close maps from one character to a name",
    );
  }
  return {
    compoundRecovery: compound,
    dictionaryCandidates: candidates as DictionaryCandidateOperation[],
    emptyPronunciation: empty,
    diagnosticDelimiters: delimiters,
    wordStretchEndCharacters: stretchEnd ?? "",
    ...(stretchLimits
      ? { wordStretchLimits: [stretchLimits[0] as number, stretchLimits[1] as number] as const }
      : {}),
    ...(marks ? { writtenWordMarks: { open: marks.open ?? {}, close: marks.close ?? {} } } : {}),
    symbolInput: symbolInput !== false,
    elidedApostropheLookup: elidedApostropheLookup !== false,
    sources: requireLexiconSources(config.sources),
    diagnosticSymbols: requirePronunciationMap(config.diagnostic_symbols, "diagnostic_symbols"),
    letterNames: requirePronunciationMap(config.letter_names, "letter_names"),
    punctuationTokens: new Set(requireStringArray(config.punctuation_tokens, "punctuation_tokens")),
  };
}

function isPunctuationTokenWithTables(word: string, tables: RequiredTranscriptionTables): boolean {
  return tables.punctuationTokens.has(word);
}

/**
 * The places in `text` where the text gathered so far is handed on because of
 * its length alone: the index of the character at which more than `limits[0]`
 * characters have been gathered and the character is white space, or at which
 * more than `limits[1]` have been gathered whatever the character.
 *
 * DECtalk's letter-to-sound gathers the characters it is sent and parses and
 * speaks them together (LTS/ls_task.c:365-372) when a white space character
 * follows a clause-mark character, when the character is the clause end 0x0b,
 * or at these two lengths (`temp>400` at white space, `temp>480`); a
 * character that is not text does the same (:446-470). Gathering starts
 * again after each. `endCharacters` are the clause-mark characters; the
 * characters 0x80 to 0x9f are a text parser's marks around what is not text.
 */
function gatheredStretchEnds(
  text: string,
  endCharacters: string,
  limits: readonly [number, number],
): number[] {
  const ends: number[] = [];
  let gathered = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index] as string;
    const code = char.charCodeAt(0);
    if (code >= 0x80 && code <= 0x9f) {
      gathered = 0;
      continue;
    }
    const white = /\s/.test(char);
    const afterMark = index > 0 && endCharacters.includes(text[index - 1] as string);
    if ((white && afterMark) || code === 0x0b) {
      gathered = 0;
    } else if ((gathered > limits[0] && white) || gathered > limits[1]) {
      ends.push(index);
      gathered = 0;
    } else {
      gathered += 1;
    }
  }
  return ends;
}

/**
 * The named marks of the written word that starts at `start` in `text`: the
 * name of its first character if `marks.open` has it, and of its last if
 * `marks.close` has it and something is left after an opening mark. A written
 * word is what stands between two white spaces. A token that is not at the
 * start of its written word (a later part of it) has none.
 *
 * DECtalk's letter-to-sound parses the words it has gathered this way before
 * it speaks them (LTS/ls_task.c:5066-5106): a word is the characters up to
 * white space, `(` or `"` in front sets a mark and is skipped, and `)` or `"`
 * at the end sets one when `k - start >= 1`.
 */
function writtenWordMarks(
  text: string,
  start: number,
  marks: { open: Record<string, string>; close: Record<string, string> },
): string[] {
  // A token's span may begin with the white space before its word.
  let first = start;
  while (first < text.length && /\s/u.test(text[first] as string)) first += 1;
  let from = first;
  while (from > 0 && !/\s/u.test(text[from - 1] as string)) from -= 1;
  if (/[\p{L}\p{N}]/u.test(text.slice(from, first))) return [];
  let to = first;
  while (to < text.length && !/\s/u.test(text[to] as string)) to += 1;
  const word = text.slice(from, to);
  const found: string[] = [];
  const open = Object.hasOwn(marks.open, word[0] ?? "") ? marks.open[word[0] as string] : null;
  if (open) found.push(open);
  if (word.length - (open ? 1 : 0) >= 1) {
    const last = word.at(-1) as string;
    if (Object.hasOwn(marks.close, last)) found.push(marks.close[last] as string);
  }
  return found;
}

function getDiagnosticSymbolPronunciationWithTables(
  word: string,
  tables: RequiredTranscriptionTables,
): string[] | null {
  let normalized = word.toLowerCase();
  while (normalized && tables.diagnosticDelimiters.includes(normalized[0]!))
    normalized = normalized.slice(1);
  while (normalized && tables.diagnosticDelimiters.includes(normalized.at(-1)!))
    normalized = normalized.slice(0, -1);
  const phones = wordEntry(tables.diagnosticSymbols, normalized);
  return Array.isArray(phones) && phones.length > 0 ? [...phones] : null;
}

function rewriteOrthographyTokens(
  words: readonly (string | SourceTranscriptionInput)[],
  provenance: TranscriptionOptions["provenance"],
  tables: RequiredTranscriptionTables,
  compiledSpec: CompiledRulepack,
  existingUtterance?: Utterance,
  captureTooling?: boolean,
  textModeSpans?: Readonly<Record<string, readonly (readonly number[])[]>>,
): OrthographyInputToken[] {
  const entries = words.filter(
    (entry) => (typeof entry === "string" ? entry : entry.word).length > 0,
  );
  if (entries.length === 0) return [];
  const utterance = existingUtterance ?? new Utterance(TOKEN_SCHEMA, provenance ?? undefined);
  const beginInput = () =>
    utterance.beginTransaction({
      ruleId: "transcription_tokenize",
      phase: "transcribe",
      tag: "orthography",
      reason: "Tokenized normalized text into canonical Token Items",
      citations: ["Allen et al. 1987 Ch.2-3"],
    });
  const sharedInput = typeof entries[0] === "string" ? beginInput() : null;
  // Punctuation tokens that a text rule supplied: the mark is not in the
  // source text the token comes from (a text's end closed as a sentence).
  const suppliedPunctuation = new Set<string>();
  // For each of them, what is written in the source text where it stands.
  const suppliedFor = new Map<string, string>();
  // Punctuation tokens a text rule sent itself (terminal kind 'sent_mark'):
  // the mark was not read as the delimiter of the word before it.
  const sentMarks = new Set<string>();
  // Tokens whose source span has a letter or a digit right in front of it:
  // the token is written against the word before it ("p" and phonemic text
  // in the text parser's "p's"; not "'90s" after "The ", whose apostrophe is
  // stripped from a word of its own).
  const writtenAgainst = new Set<string>();
  // Word tokens whose written word ends in a character that ends a stretch
  // of words for the frontend (an abbreviation's period, a final apostrophe).
  const stretchEnds = new Set<string>();
  // Each word token with the text it was written in and where it ends there.
  const writtenWords: Array<{ tokenId: string; text: string; end: number }> = [];
  // What was written, for each word token a text rule composed anew.
  const composedFrom = new Map<string, string>();
  // The frontend's named marks on the written word, for the token it starts with.
  const markedWords = new Map<string, string[]>();
  // Word tokens made from the same place in the text as the word token right
  // before them. A written word is one word wherever words are counted,
  // however many are spoken for it: DECtalk counts each item between white
  // space once (LTS/ls_task.c:5066-5075).
  const continuesWritten = new Set<string>();
  // Word tokens that are their written word in lower case, where that word
  // has a capital first letter and a lower-case second one.
  const writtenCapitalised = new Set<string>();
  // For each token, the modes of the text that are on where its span begins.
  const modesAt = new Map<string, string[]>();
  let writtenBefore: { textId: string; start: number; end: number } | null = null;
  entries.forEach((entry, index) => {
    const input = sharedInput ?? beginInput();
    const word = typeof entry === "string" ? entry : entry.word;
    // A terminal a text rule declared a word is one, whatever its text: a
    // mark standing alone that the frontend's lexicon speaks by its name.
    const declaredWord = typeof entry !== "string" && entry.source.get("kind") === "word";
    const punctuation = !declaredWord && isPunctuationTokenWithTables(word, tables);
    const token = input.createItem("token", `token_${index.toString()}`);
    if (punctuation && typeof entry !== "string" && entry.source.get("kind") === "sent_mark") {
      sentMarks.add(token.id);
    }
    let writtenHere: typeof writtenBefore = null;
    if (typeof entry !== "string") {
      const sourceTextId = String(entry.source.get("sourceTextId"));
      const sourceText = utterance.getItem(sourceTextId)?.get("text");
      const start = entry.source.get("sourceStart");
      const end = entry.source.get("sourceEnd");
      if (typeof sourceText === "string" && typeof start === "number" && typeof end === "number") {
        if (!punctuation && end > start) {
          writtenHere = { textId: sourceTextId, start, end };
          // Or from the place where that word token's text ends, with no
          // white space between and no mark spoken between ("12%" read as
          // a number and the sign's word: one item between white space).
          if (
            writtenBefore?.textId === sourceTextId &&
            ((writtenBefore.start === start && writtenBefore.end === end) ||
              // (A token's text may begin with the white space before its
              // word: that is no such place. Nor is the end of phonemic
              // text, which is no item of letter-to-sound's: the character
              // before must be a letter or a digit.)
              (writtenBefore.end === start &&
                !/\s/.test(sourceText[start] ?? " ") &&
                /[A-Za-z0-9]/.test(sourceText[start - 1] ?? " ")))
          ) {
            continuesWritten.add(token.id);
          }
        }
        const written = sourceText.slice(start, end);
        if (textModeSpans) {
          const on = Object.keys(textModeSpans).filter((mode) =>
            (textModeSpans[mode] ?? []).some(
              (span) => (span[0] as number) <= start && start < (span[1] as number),
            ),
          );
          if (on.length > 0) modesAt.set(token.id, on);
        }
        if (punctuation && !written.includes(word)) {
          suppliedPunctuation.add(token.id);
          suppliedFor.set(token.id, written);
        }
        if (start > 0 && /[A-Za-z0-9]/.test(sourceText[start - 1] as string)) {
          writtenAgainst.add(token.id);
        }
        if (
          !punctuation &&
          written.length > 0 &&
          tables.wordStretchEndCharacters.includes(written.at(-1) as string)
        ) {
          stretchEnds.add(token.id);
        }
        if (!punctuation) writtenWords.push({ tokenId: token.id, text: sourceText, end });
        if (!punctuation && tables.writtenWordMarks) {
          const marks = writtenWordMarks(sourceText, start, tables.writtenWordMarks);
          if (marks.length > 0) markedWords.set(token.id, marks);
        }
        if (!punctuation && /^[A-Z][a-z]/.test(written) && written.toLowerCase() === word) {
          writtenCapitalised.add(token.id);
        }
        // A word a text rule composed is known to its neighbours by what
        // was written ("9:30" for a time written out as phonemic text).
        if (declaredWord && written !== word) composedFrom.set(token.id, written);
      }
    }
    writtenBefore = writtenHere;
    if (typeof entry !== "string") {
      input.read(entry.source, "normalizedText");
      input.set(token, "sourceNormalizationId", entry.source.id);
      input.associate("source_normalization", token, entry.source);
    }
    input.set(token, "word", word);
    input.set(token, "tokenType", punctuation ? "punctuation" : "word");
    input.set(token, "punctuationSymbol", punctuation ? word : null);
    input.set(token, "pronunciationKey", null);
    input.set(token, "active", true);
    input.append("Token", token);
    if (!sharedInput) input.commit();
  });
  sharedInput?.commit();
  // A stretch of words also ends where the text gathered since the last end
  // grows past the frontend's limit: the last word written before that place.
  if (tables.wordStretchLimits) {
    const places = new Map<string, number[]>();
    for (const word of writtenWords) {
      const ends =
        places.get(word.text) ??
        gatheredStretchEnds(word.text, tables.wordStretchEndCharacters, tables.wordStretchLimits);
      places.set(word.text, ends);
    }
    for (const [text, ends] of places) {
      const words = writtenWords.filter((word) => word.text === text);
      for (const place of ends) {
        const last = words.findLast((word) => word.end <= place);
        if (last) stretchEnds.add(last.tokenId);
      }
    }
  }
  runGraphRuleEngine(utterance, compiledSpec, {
    phases: ["orthography"],
    ...(captureTooling === undefined ? {} : { captureTooling }),
  });

  return utterance
    .relation("Token")
    .listItems()
    .filter((token) => token.get("active") !== false)
    .map((token) => {
      const word = token.get("word");
      const tokenType = token.get("tokenType");
      const punctuationSymbol = token.get("punctuationSymbol");
      const pronunciationKey = token.get("pronunciationKey");
      if (typeof word !== "string" || (tokenType !== "word" && tokenType !== "punctuation")) {
        throw new Error(`E_TRANSCRIPTION_TOKEN_REQUIRED: Token '${token.id}' is incomplete`);
      }
      return {
        tokenId: token.id,
        word,
        isPunctuation: tokenType === "punctuation",
        ...(suppliedPunctuation.has(token.id) ? { supplied: true } : {}),
        ...(suppliedFor.has(token.id) ? { suppliedFor: suppliedFor.get(token.id) as string } : {}),
        ...(sentMarks.has(token.id) ? { sentMark: true } : {}),
        ...(writtenAgainst.has(token.id) ? { writtenAgainstPrevious: true } : {}),
        ...(stretchEnds.has(token.id) ? { endsWordStretch: true } : {}),
        ...(markedWords.has(token.id)
          ? { writtenMarks: markedWords.get(token.id) as string[] }
          : {}),
        ...(continuesWritten.has(token.id) ? { continuesWrittenWord: true } : {}),
        ...(writtenCapitalised.has(token.id) ? { writtenCapitalised: true } : {}),
        ...(composedFrom.has(token.id) ? { written: composedFrom.get(token.id) as string } : {}),
        ...(modesAt.has(token.id) ? { textModes: modesAt.get(token.id) as string[] } : {}),
        ...(typeof punctuationSymbol === "string" ? { symbol: punctuationSymbol } : {}),
        ...(typeof pronunciationKey === "string" && pronunciationKey.length > 0
          ? { pronunciationKey }
          : {}),
        parentDecisionId:
          token.latestWrite("pronunciationKey")?.decisionId ??
          token.latestWrite("word")?.decisionId,
      };
    });
}

// ---------------------------------------------------------------------------
// Main transcription function
// ---------------------------------------------------------------------------

/**
 * Transcribe normalized text into a flat array of phoneme tokens.
 *
 * Each word is looked up through the G2P pipeline (CMU dict -> morphology ->
 * Elovitz LTS), and punctuation marks are converted to SIL pause tokens.
 * Diagnostic symbol mode (e.g. "/b/") bypasses G2P and maps directly to
 * ARPABET symbols.
 *
 * @param text - Normalized text or words owned by normalization Items in options.utterance
 * @param options - Selected compiled frontend, lexicon and optional provenance collector
 * @returns Flat array of TranscriptionToken objects
 */
export function transcribeText(
  text: string | readonly SourceTranscriptionInput[],
  options: TranscriptionOptions,
): TranscriptionToken[] {
  const provenance = options.provenance ?? options.utterance?.provenance ?? null;
  // Lookup and compound recovery share the supplied map. Without one, the
  // empty map sends words to the selected letter-to-sound implementation.
  // An explicit lookup override remains authoritative for direct lookup.
  const effectiveDictMap = options.dictionaryMap ?? {};
  const compiledSpec = options.compiledSpec;
  const resources = options.resources;
  const lts = options.lts ?? resources.lts;
  const morphology = options.morphology ?? resources.morphology;
  const stress = options.stress ?? resources.stress;
  const pronunciationLayers = resources.pronunciationLayers;
  const cfg = options.transcriptionConfig ?? getSpecTranscriptionConfig(compiledSpec);
  const transcriptionTables = requireTranscriptionTables(cfg);
  const effectiveDictLookup =
    options.dictLookup ??
    makeDictLookup(effectiveDictMap, transcriptionTables.dictionaryCandidates);
  if (options.dictionaryMap === undefined && options.dictLookup === undefined) {
    const frontendId = options.frontendId ?? "unspecified";
    options.diagnostics?.info(
      `Frontend '${frontendId}' has no supplied lexicon; using letter-to-sound`,
      { frontendId },
      "I_FRONTEND_NO_LEXICON",
    );
  }

  // Each selected resource declares its source; another frontend's names
  // cannot supply provenance for it. LTS and morphology are required resources.
  const table =
    lts.path.endsWith(".json") && isLtsTableDocument(lts.document) ? lts.document : undefined;
  const undeclared = [
    ...(resources.lexicon ? ["dictionary"] : []),
    "lts-rules",
    "morphology",
    "spelling",
    ...(transcriptionTables.symbolInput ? ["diagnostic-symbol"] : []),
    ...(table?.numberPhones ? ["number"] : []),
    ...(table?.phonemeCharacters &&
    table.phonemicMarks?.[0] !== undefined &&
    table.phonemicMarks?.[1] !== undefined
      ? ["phonemic"]
      : []),
  ].filter((key) => transcriptionTables.sources[key as LexiconSourceKey] === undefined);
  if (undeclared.length > 0) {
    throw new Error(
      `E_TRANSCRIPTION_CONFIG_REQUIRED: the frontend has its own lexicon files and must declare transcription.sources.${undeclared.join(", transcription.sources.")}`,
    );
  }
  const lexiconSource = (key: LexiconSourceKey): LexiconSource => {
    const used = transcriptionTables.sources[key];
    if (!used) {
      throw new Error(
        `E_TRANSCRIPTION_CONFIG_REQUIRED: a word was pronounced by '${key}' but transcription.sources.${key} is not declared`,
      );
    }
    return used;
  };
  const _isEffectivePunctuation = (word: string): boolean =>
    isPunctuationTokenWithTables(word, transcriptionTables);
  const getEffectiveSymbol = (word: string): string[] | null => {
    return getDiagnosticSymbolPronunciationWithTables(word, transcriptionTables);
  };

  const writtenWords = rewriteOrthographyTokens(
    typeof text === "string" ? text.split(" ") : text,
    provenance,
    transcriptionTables,
    compiledSpec,
    options.utterance,
    options.captureTooling,
    options.textModeSpans,
  );
  // A frontend that searches its dictionary by the written word looks a word
  // up with its apostrophes first and, on a miss, without the ones at its
  // ends ("'em" is the dictionary's word, "'hello'" is "hello"; DECtalk 4.63
  // LTS/ls_task.c:2161 lookup as written, 2244-2325 strip, 2477-2478 lookup
  // again).
  const orthographyWords = transcriptionTables.elidedApostropheLookup
    ? writtenWords
    : writtenWords.map((token) => {
        if (token.isPunctuation || !/^'|'$/.test(token.word)) return token;
        if (effectiveDictLookup(token.word)) return token;
        const stripped = token.word.replace(/^'+|'+$/g, "");
        // The word was not found as written: a lookup that is made before
        // the apostrophes are stripped has missed it (edgeStripped).
        return stripped.length > 0 ? { ...token, word: stripped, edgeStripped: true } : token;
      });
  const flatPhonemeList: TranscriptionToken[] = [];
  const dictionaryMisses: { word: string; token: string; applied: string }[] = [];
  const emptyPronunciations: { word: string; token: string; applied: string; duration: number }[] =
    [];
  const hasDirectDictionaryEntry = (token: string): boolean =>
    typeof wordEntry(effectiveDictMap, token.toLowerCase()) === "string";

  // Use effective lookup functions for symbol mode detection
  const nonPunctuation = orthographyWords.filter((w) => w.word.length > 0 && !w.isPunctuation);
  const useSymbolMode =
    transcriptionTables.symbolInput &&
    nonPunctuation.length > 0 &&
    nonPunctuation.every((w) => !w.pronunciationKey && getEffectiveSymbol(w.word) !== null);

  // The words between two punctuation marks are pronounced in each other's
  // context (a frontend's lexicon may choose between a word's entries by its
  // neighbours). A word spoken by its letter name or as a symbol takes no
  // part.
  const inClause = new Map<number, PronunciationResult>();
  if (!useSymbolMode) {
    // A run that ends at a mark a text rule supplied does not stand against
    // punctuation: the text has none there.
    const pronounceRun = (
      run: readonly number[],
      atWrittenPunctuation = true,
      endMark?: string,
      endMarkSent = false,
    ): void => {
      const results = pronounceClause(
        run.map((position) => orthographyWords[position].word),
        effectiveDictLookup,
        {
          lts,
          pronunciationLayers,
          morphology,
          stress,
          frontendId: options.frontendId,
          diagnostics: options.diagnostics,
          atWrittenPunctuation,
          ...(endMark === undefined ? {} : { endMark }),
          ...(endMarkSent ? { endMarkSent } : {}),
          stretchEnds: run.map((position) => orthographyWords[position].endsWordStretch === true),
          written: run.map((position) => orthographyWords[position].written),
          writtenCapitalised: run.map(
            (position) => orthographyWords[position].writtenCapitalised === true,
          ),
          edgeStripped: run.map((position) => orthographyWords[position].edgeStripped === true),
          modes: run.map((position) => orthographyWords[position].textModes),
        },
      );
      run.forEach((position, order) => {
        inClause.set(position, results[order]);
      });
    };
    let run: number[] = [];
    orthographyWords.forEach((token, position) => {
      if (token.isPunctuation) {
        if (run.length > 0) {
          pronounceRun(run, token.supplied !== true, token.word, token.sentMark === true);
        }
        run = [];
      } else if (token.word && typeof token.pronunciationKey !== "string") {
        run.push(position);
      }
    });
    if (run.length > 0) pronounceRun(run);
  }

  for (let index = 0; index < orthographyWords.length; ) {
    const inputToken = orthographyWords[index];
    const word = inputToken?.word ?? "";
    if (!word) {
      index += 1;
      continue; // Skip empty strings resulting from multiple spaces
    }

    if (inputToken.isPunctuation) {
      flatPhonemeList.push({
        phoneme: resources.inventory.silence_symbol,
        stress: null,
        sourceTokenId: inputToken.tokenId,
        isPunctuation: true,
        symbol: inputToken.symbol ?? word,
        word: word, // Associate punctuation with itself as the 'word'
        ...(inputToken.supplied ? { supplied: true } : {}),
        ...(inputToken.suppliedFor === undefined ? {} : { suppliedFor: inputToken.suppliedFor }),
        ...(inputToken.sentMark ? { sentMark: true } : {}),
      });
      index += 1;
    } else {
      let sourceWord = word;
      let consumedWords = 1;
      const parentDecisionId = inputToken.parentDecisionId;

      // Recover only the compounds declared by the selected transcription policy.
      const maxCompoundSpan = transcriptionTables.compoundRecovery.max_span;
      for (
        let span = Math.min(maxCompoundSpan, orthographyWords.length - index);
        span >= 2;
        span -= 1
      ) {
        const parts = orthographyWords.slice(index, index + span);
        if (
          parts.some(
            (part) => !part.word || part.isPunctuation || typeof part.pronunciationKey === "string",
          )
        ) {
          continue;
        }
        const partWords = parts.map((part) => part.word);
        if (partWords.every((part) => hasDirectDictionaryEntry(part))) continue;
        const candidates = transcriptionTables.compoundRecovery.joiners.map((joiner) =>
          partWords.join(joiner),
        );
        const match = candidates.find((candidate) => hasDirectDictionaryEntry(candidate));
        if (match) {
          sourceWord = match;
          consumedWords = span;
          break;
        }
      }

      const letterPronunciation =
        typeof inputToken.pronunciationKey === "string"
          ? (wordEntry(transcriptionTables.letterNames, inputToken.pronunciationKey) ?? null)
          : null;
      const symbolPronunciation =
        letterPronunciation == null && useSymbolMode ? getEffectiveSymbol(sourceWord) : null;
      // Use the multi-layer G2P pipeline: dict -> morphology -> LTS + stress.
      const pronResult:
        | PronunciationResult
        | { phonemes: string[]; source: "letter-name"; word: string } =
        letterPronunciation != null
          ? {
              phonemes: [...letterPronunciation],
              source: "letter-name",
              word: sourceWord.toLowerCase(),
            }
          : symbolPronunciation == null
            ? ((consumedWords === 1 ? inClause.get(index) : undefined) ??
              pronounce(sourceWord, effectiveDictLookup, {
                lts,
                pronunciationLayers,
                morphology,
                stress,
                frontendId: options.frontendId,
                diagnostics: options.diagnostics,
              }))
            : {
                phonemes: symbolPronunciation,
                source: "unknown",
                word: sourceWord.toLowerCase(),
              };

      const selectedLayer =
        "pronunciationLayer" in pronResult ? pronResult.pronunciationLayer : undefined;
      const dictionaryAttempted =
        !selectedLayer ||
        (pronunciationLayers &&
          pronunciationLayers.order.indexOf("dictionary") <
            pronunciationLayers.order.indexOf(selectedLayer));
      // Select provenance citation based on which layer handled the word
      let decisionType: string;
      let reason: string;
      let citations: string[];
      if (letterPronunciation != null) {
        decisionType = "letter_name_pronunciation_selected";
        const declared = lexiconSource("spelling");
        reason = `Used ${declared.name} for '${sourceWord}' via ${inputToken.pronunciationKey ?? ""}`;
        citations = [declared.citation];
      } else if (symbolPronunciation != null) {
        decisionType = "symbol_pronunciation_selected";
        reason = `Used diagnostic symbol pronunciation for '${sourceWord}'`;
        citations = [lexiconSource("diagnostic-symbol").citation];
      } else if (pronResult.source === "number") {
        decisionType = "number_pronunciation_selected";
        reason = `Spoke the digits '${sourceWord}' as ${(pronResult.parts ?? []).length.toString()} words from the frontend's number phone lists`;
        citations = [lexiconSource("number").citation];
      } else if (pronResult.source === "phonemic") {
        decisionType = "phonemic_pronunciation_selected";
        reason = `Spoke the phonemic text '${sourceWord.slice(1, -1)}' as the phones its characters name: ${pronResult.phonemes.join(" ")}`;
        citations = [lexiconSource("phonemic").citation];
      } else if (pronResult.source === "dictionary") {
        const used = lexiconSource("dictionary");
        decisionType = "dictionary_pronunciation_selected";
        reason = `Used ${used.name} pronunciation for '${sourceWord}'`;
        citations = [used.citation];
      } else if (pronResult.source === "morphology") {
        const used = lexiconSource("morphology");
        decisionType = "morphology_pronunciation_selected";
        reason = `${used.name} for '${sourceWord}' (root: ${pronResult.rootWord ?? "?"})`;
        citations = [used.citation];
      } else if (pronResult.source === "spelling") {
        const used = lexiconSource("spelling");
        decisionType = "spelling_pronunciation_selected";
        reason = `Word '${sourceWord}' ${pronResult.word.length === 1 ? "is one letter" : "has no vowel"} and is not in the dictionary; used ${used.name}`;
        citations = [used.citation];
      } else if (pronResult.source === "position") {
        const used = lexiconSource("position");
        decisionType = "position_pronunciation_selected";
        reason = `Word '${sourceWord}' is spoken by where it stands; used ${used.name}`;
        citations = [used.citation];
      } else if (pronResult.source === "number-abbreviation") {
        const used = lexiconSource("number-abbreviation");
        decisionType = "number_abbreviation_pronunciation_selected";
        reason = `Word '${sourceWord}' follows a number; used ${used.name}`;
        citations = [used.citation];
      } else if (pronResult.source === "mode-character") {
        const used = lexiconSource("mode-character");
        decisionType = "mode_character_pronunciation_selected";
        reason = `Word '${sourceWord}' is one character and the ${pronResult.mode ?? ""} mode of the text is on where it stands; used ${used.name}`;
        citations = [used.citation];
      } else if (pronResult.source === "hyphenated") {
        const used = lexiconSource("hyphenated");
        decisionType = "hyphenated_pronunciation_selected";
        reason = `Word '${sourceWord}' is written with a hyphen; used ${used.name}`;
        citations = [used.citation];
      } else {
        const used = lexiconSource("lts-rules");
        decisionType = "fallback_pronunciation_selected";
        reason = dictionaryAttempted
          ? `Word '${sourceWord}' not in dictionary; used ${used.name}`
          : `Selected ${used.name} for '${sourceWord}' before dictionary lookup`;
        citations = [used.citation];
        if (dictionaryAttempted) {
          dictionaryMisses.push({
            word: sourceWord,
            token: inputToken.tokenId,
            applied: pronResult.source,
          });
        }
      }

      if (selectedLayer && pronunciationLayers) {
        reason += `; selected layer ${selectedLayer} using declared order ${pronunciationLayers.order.join(" -> ")}`;
        citations = [...citations, ...pronunciationLayers.citations];
      }

      const pronunciationDecision = provenance?.add({
        stage: "transcribe",
        type: decisionType,
        subject: `word:${sourceWord}`,
        reason,
        citations:
          consumedWords > 1
            ? [...citations, ...transcriptionTables.compoundRecovery.citations]
            : citations,
        parents:
          typeof parentDecisionId === "string" && parentDecisionId.length > 0
            ? [parentDecisionId]
            : undefined,
      });

      let stressDecisionId = pronunciationDecision?.id;
      if ("lexicalStress" in pronResult && pronResult.lexicalStress) {
        const decisionIds = new Map<string, string>();
        for (const step of pronResult.lexicalStress.decisions) {
          const parents = step.parents
            .map((id) => decisionIds.get(id))
            .filter((id): id is string => id !== undefined);
          if (pronunciationDecision) parents.push(pronunciationDecision.id);
          const decision = provenance?.add({
            stage: "transcribe",
            type: step.tag,
            subject: `${inputToken.tokenId}:stress:${step.domain}`,
            reason: `${step.rule}: ${step.reason}; feet=${JSON.stringify(step.feet)}; excluded=${JSON.stringify(step.excludedOwners ?? step.excluded)}`,
            citations: step.citations,
            parents: [...new Set(parents)],
          });
          if (decision) {
            decisionIds.set(step.id, decision.id);
            stressDecisionId = decision.id;
          }
          if (step.tag === "stress_input_fallback")
            options.diagnostics?.info(
              step.reason,
              { token: inputToken.tokenId, rule: step.rule },
              "STRESS_INPUT_ASSUMPTION",
            );
        }
      }

      // A token spoken as several words (a number in digits) gives each word
      // its own identity, so that each becomes a Word: `<token>:<n>` and
      // `<digits>#<n>`. A pause between two of them is a comma's silence.
      const spokenParts: Array<{
        phonemes: readonly string[];
        tokenId: string;
        word: string;
        phraseStart?: "vp" | "pp";
        pauseBefore?: boolean;
        morphemeAfter?: readonly number[];
        rulesBlockedAt?: readonly number[];
        numbersAt?: readonly { at: number; numbers: readonly number[] }[];
      }> =
        "parts" in pronResult && pronResult.parts && pronResult.parts.length > 0
          ? pronResult.parts.map((part, partIndex) => ({
              phonemes: part.phonemes,
              tokenId: `${inputToken.tokenId}:${partIndex.toString()}`,
              word: `${sourceWord}#${(partIndex + 1).toString()}`,
              ...(part.phraseStart ? { phraseStart: part.phraseStart } : {}),
              ...(part.pauseBefore ? { pauseBefore: true } : {}),
              ...(part.morphemeAfter ? { morphemeAfter: part.morphemeAfter } : {}),
              ...(part.rulesBlockedAt ? { rulesBlockedAt: part.rulesBlockedAt } : {}),
              ...(part.numbersAt ? { numbersAt: part.numbersAt } : {}),
            }))
          : [
              {
                phonemes: pronResult.phonemes,
                tokenId: inputToken.tokenId,
                word: sourceWord,
                ...("phraseStart" in pronResult && pronResult.phraseStart
                  ? { phraseStart: pronResult.phraseStart }
                  : {}),
              },
            ];
      if (pronResult.phonemes.length > 0) {
        const spokenPhones = spokenParts.flatMap((part) =>
          part.phonemes.map((phoneWithStress, phoneIndex) => ({
            part,
            phoneIndex,
            phoneWithStress,
          })),
        );
        for (const { part, phoneIndex, phoneWithStress } of spokenPhones) {
          // The first number written on a phone in phonemic text is its
          // duration in milliseconds; none, or 0, leaves it to the rules
          // (DECtalk 4.63 PH/ph_task.c:835-852, p_us_tim.c:192).
          // The second is its pitch: a note to sing or a target in hertz
          // (PH/ph_sort.c:1657-1728); what it is, is the frontend's rules'.
          const writtenNumbers = part.numbersAt?.find((entry) => entry.at === phoneIndex)?.numbers;
          const writtenDuration = writtenNumbers?.[0];
          const writtenPitch = writtenNumbers?.[1];
          if (phoneIndex === 0 && part.pauseBefore) {
            flatPhonemeList.push({
              phoneme: resources.inventory.silence_symbol,
              stress: null,
              sourceTokenId: `${part.tokenId}:pause`,
              continuesWrittenWord: true,
              isPunctuation: true,
              symbol: ",",
              word: ",",
              _pronDecisionId: stressDecisionId,
            });
          }
          const match = parseInventorySymbol(phoneWithStress, resources.inventory);
          if (match) {
            flatPhonemeList.push({
              phoneme: match.phoneme,
              stress: match.stress,
              sourceTokenId: part.tokenId,
              word: part.word,
              // Phonemic text is no word of letter-to-sound's: it is sent on
              // symbol by symbol (CMD/cm_text.c:1118-1144). Text a rule
              // composed for a written word and named the word in (a word
              // spelled in the spelling mode) is that word, which
              // letter-to-sound has in its list.
              ...(pronResult.source === "phonemic" &&
              !("forWrittenWord" in pronResult && pronResult.forWrittenWord)
                ? { phonemicText: true }
                : {}),
              // The last word of phonemic text has no word boundary after it
              // (joinPhonemicText below).
              ...(pronResult.source === "phonemic" &&
              !("wordBoundaryAfter" in pronResult && pronResult.wordBoundaryAfter) &&
              part === spokenParts.at(-1)
                ? { _joinsNextWord: true }
                : {}),
              // Phonemic text written against the word before it has no word
              // boundary before it either (joinPhonemicText below).
              ...(pronResult.source === "phonemic" &&
              inputToken.writtenAgainstPrevious &&
              part === spokenParts[0]
                ? { _joinsPreviousWord: true }
                : {}),
              // A phrase start after the token's last word is the next
              // word's (startPhraseAtNextWord below).
              ...("phraseStartAfter" in pronResult &&
              pronResult.phraseStartAfter &&
              part === spokenParts.at(-1)
                ? { _phraseStartAfter: pronResult.phraseStartAfter }
                : {}),
              // The rules that read a word's classes are the phonetic stage's.
              ...("formClasses" in pronResult && pronResult.formClasses
                ? {
                    formClasses: pronResult.receivedFormClasses ?? pronResult.formClasses,
                    textFormClasses: pronResult.formClasses,
                  }
                : {}),
              ...(part !== spokenParts[0] || inputToken.continuesWrittenWord
                ? { continuesWrittenWord: true }
                : {}),
              ...("conjunctionRole" in pronResult && pronResult.conjunctionRole
                ? { conjunctionRole: pronResult.conjunctionRole }
                : {}),
              ...(inputToken.endsWordStretch ? { endsWordStretch: true } : {}),
              ...(inputToken.writtenMarks && part === spokenParts[0]
                ? { writtenMarks: inputToken.writtenMarks }
                : {}),
              ...("readAhead" in pronResult && pronResult.readAhead ? { readAhead: true } : {}),
              ...(part.phraseStart ? { phraseStart: part.phraseStart } : {}),
              ...(part.morphemeAfter?.includes(phoneIndex) ? { morphemeBoundaryAfter: true } : {}),
              ...(part.rulesBlockedAt?.includes(phoneIndex) ? { rulesBlocked: true } : {}),
              ...(writtenDuration !== undefined && writtenDuration !== 0
                ? { writtenDurationMs: writtenDuration }
                : {}),
              ...(writtenPitch !== undefined && writtenPitch !== 0 ? { writtenPitch } : {}),
              // A silence among a word's phones: phonemic text wrote it.
              ...(match.phoneme === resources.inventory.silence_symbol
                ? { writtenSilence: true }
                : {}),
              // Indices of a one-word result are indices into its phones.
              ...(spokenParts.length === 1 &&
              "rulesBlockedAt" in pronResult &&
              pronResult.rulesBlockedAt?.includes(phoneIndex)
                ? { rulesBlocked: true }
                : {}),
              ...(spokenParts.length === 1 &&
              "boundaryAfterAt" in pronResult &&
              pronResult.boundaryAfterAt?.includes(phoneIndex)
                ? { morphemeBoundaryAfter: true }
                : {}),
              _pronDecisionId: stressDecisionId,
            });
          } else {
            options.diagnostics?.warn(
              "Pronunciation symbol rejected by inventory grammar",
              { symbol: phoneWithStress, token: inputToken.tokenId },
              "PHONEME_SYMBOL_REJECTED",
            );
            provenance?.add({
              stage: "transcribe",
              type: "phoneme_symbol_rejected",
              subject: inputToken.tokenId,
              reason: `Rejected '${phoneWithStress}' against inventory symbol_grammar '${resources.inventory.symbol_grammar}'`,
              citations: [...resources.inventoryDocuments],
              parents: stressDecisionId ? [stressDecisionId] : [],
            });
          }
        }
        // A pause the lexicon puts after the word (a part number that ends
        // in a slowly spelled part): a comma's, and no written mark.
        if ("pauseAfter" in pronResult && pronResult.pauseAfter) {
          flatPhonemeList.push({
            phoneme: resources.inventory.silence_symbol,
            stress: null,
            sourceTokenId: `${inputToken.tokenId}:pause-after`,
            continuesWrittenWord: true,
            isPunctuation: true,
            symbol: ",",
            word: ",",
            _pronDecisionId: stressDecisionId,
          });
        }
      } else {
        emptyPronunciations.push({
          word: sourceWord,
          token: inputToken.tokenId,
          applied: resources.inventory.silence_symbol,
          duration: transcriptionTables.emptyPronunciation.duration_ms,
        });
        flatPhonemeList.push({
          phoneme: resources.inventory.silence_symbol,
          stress: null,
          sourceTokenId: inputToken.tokenId,
          duration: transcriptionTables.emptyPronunciation.duration_ms,
          word: sourceWord,
          _pronDecisionId: pronunciationDecision?.id,
        });
      }
      index += consumedWords;
    }
  }
  if (dictionaryMisses.length)
    options.diagnostics?.info(
      "Dictionary misses handled by the configured G2P pipeline",
      { count: dictionaryMisses.length, affected: dictionaryMisses },
      "G2P_DICTIONARY_FALLBACK",
    );
  if (emptyPronunciations.length)
    options.diagnostics?.warn(
      "Empty pronunciations represented as silence",
      {
        count: emptyPronunciations.length,
        affected: emptyPronunciations,
        citations: transcriptionTables.emptyPronunciation.citations,
      },
      "EMPTY_PRONUNCIATION_SILENCE",
    );
  joinPhonemicText(flatPhonemeList, provenance);
  startPhraseAtNextWord(flatPhonemeList, provenance);
  return flatPhonemeList; // Return the flat list of phoneme objects
}

/**
 * A phrase start that a token's reading ends in belongs to the word after
 * it. DECtalk's time routine sends the hour, a verb-phrase start, and the
 * minutes unless they are "00" (LTS/l_us_pr1.c:1182-1199); the text task then
 * sends the word boundary (LTS/ls_task.c:3612-3625) and the next word. Of two
 * markers in a row the phonemic stage keeps the stronger (PH/ph_task.c:856-885):
 * the word boundary after the phrase start is dropped, and so is a
 * prepositional-phrase start the next word brings. Punctuation after the
 * token ends the clause and the mark with it.
 *
 * Measured on DECtalk 4.63 say.exe, as the symbols the phonemic stage
 * receives: "Dinner is at 6:00 sharp." has S IH K S, verb-phrase start,
 * SH AA R P; "We close at 5:30 today." has the mark between F AY V and
 * TH RR T IY and a word boundary before "today".
 */
function startPhraseAtNextWord(
  phones: TranscriptionToken[],
  provenance: TranscriptionOptions["provenance"],
): void {
  phones.forEach((phone, index) => {
    const mark = phone._phraseStartAfter;
    if (!mark) return;
    delete phone._phraseStartAfter;
    const next = phones[index + 1];
    // Every phone of the token's last word carries the mark; act at the last.
    if (!next || next.sourceTokenId === phone.sourceTokenId || next.isPunctuation) return;
    for (let at = index + 1; phones[at]?.sourceTokenId === next.sourceTokenId; at += 1) {
      (phones[at] as TranscriptionToken).phraseStart = mark;
    }
    provenance?.add({
      stage: "transcribe",
      type: "phrase_start_from_previous_word",
      subject: next.sourceTokenId,
      reason: `'${next.word}' starts a ${mark === "vp" ? "verb" : "prepositional"} phrase: '${phone.word}' ends in that mark`,
      citations: [
        "DECtalk 4.63 LTS/l_us_pr1.c:1182-1199 (ls_proc_do_time: the hour, a verb-phrase start, the minutes unless 00)",
        "DECtalk 4.63 PH/ph_task.c:856-885 (of two markers in a row the stronger is kept)",
      ],
      parents: phone._pronDecisionId ? [phone._pronDecisionId] : [],
    });
  });
}

/**
 * Phonemic text has no word boundary after it: its phones and those of the
 * word that follows are one word. DECtalk's letter-to-sound sends the symbol
 * that ends a word after each word it reads (LTS/ls_task.c:1144-1260
 * ls_task_do_right_punct, the word boundary unless a mark was stripped from
 * the word); phonemic text is sent on symbol by symbol with nothing after it
 * (CMD/cm_text.c:1118-1144). A phrase mark in front of the next word still
 * parts the two, and so does punctuation.
 *
 * Measured on DECtalk 4.63 say.exe, as the symbols the phonemic stage
 * receives: "john.smith@example.com", which its text parser writes with
 * phonemic text for each period, is JH AA N, boundary, D AA T S M IH TH,
 * boundary, AE T, boundary, IX G Z AE M P EL, boundary, D AA T K AA M;
 * "...but nobody came." starts D AA T B AH T; "...and then" has the phrase
 * mark of "and" after D AA T.
 */
function joinPhonemicText(
  phones: TranscriptionToken[],
  provenance: TranscriptionOptions["provenance"],
): void {
  for (let start = 0; start < phones.length; ) {
    const first = phones[start] as TranscriptionToken;
    if (!first._joinsNextWord) {
      start += 1;
      continue;
    }
    let end = start;
    while (
      end < phones.length &&
      phones[end]?._joinsNextWord &&
      phones[end]?.sourceTokenId === first.sourceTokenId
    ) {
      end += 1;
    }
    const next = phones[end];
    const run = phones.slice(start, end);
    for (const phone of run) delete phone._joinsNextWord;
    // The words before phonemic text are a stretch of their own: an item
    // that is not a character makes letter-to-sound parse and speak the text
    // it has gathered before the item is sent on (LTS/ls_task.c:446-470).
    const before = phones[start - 1];
    if (before && !before.isPunctuation) {
      for (let at = start - 1; phones[at]?.sourceTokenId === before.sourceTokenId; at -= 1) {
        (phones[at] as TranscriptionToken).endsWordStretch = true;
      }
    }
    if (
      next &&
      !next.isPunctuation &&
      !next.phraseStart &&
      // Phonemic text after phonemic text is joined when its own turn comes.
      next.sourceTokenId !== first.sourceTokenId
    ) {
      const {
        formClasses,
        textFormClasses,
        conjunctionRole,
        readAhead,
        endsWordStretch,
        continuesWrittenWord,
      } = next;
      for (const phone of run) {
        phone.sourceTokenId = next.sourceTokenId;
        phone.word = next.word;
        if (formClasses) phone.formClasses = formClasses;
        if (textFormClasses) phone.textFormClasses = textFormClasses;
        if (conjunctionRole) phone.conjunctionRole = conjunctionRole;
        if (readAhead) phone.readAhead = readAhead;
        if (endsWordStretch) phone.endsWordStretch = endsWordStretch;
        if (next.writtenMarks) phone.writtenMarks = next.writtenMarks;
        if (continuesWrittenWord) phone.continuesWrittenWord = continuesWrittenWord;
        else delete phone.continuesWrittenWord;
      }
      // The word's own text begins here: its class reached the phonetics
      // after the phonemic text had gone by (PH/ph_task.c:598-601).
      next.wordTextStart = true;
      provenance?.add({
        stage: "transcribe",
        type: "phonemic_text_joined",
        subject: next.sourceTokenId,
        reason: `Phonemic text ${run.map((phone) => phone.phoneme).join(" ")} has no word boundary after it: one word with '${next.word}'`,
        citations: [
          "DECtalk 4.63 CMD/cm_text.c:1118-1144 (phonemic text is sent on symbol by symbol)",
          "DECtalk 4.63 LTS/ls_task.c:1144-1260 (ls_task_do_right_punct: the word boundary is sent after a word letter-to-sound read)",
        ],
        parents: first._pronDecisionId ? [first._pronDecisionId] : [],
      });
    } else if (next && !next.isPunctuation && next.phraseStart === "pp") {
      // The phrase start parts the two words, with no word boundary before
      // it: the phone sort gives the phonemic text's last phone the phrase
      // start's boundary alone (PH/ph_sort.c:1462-1496).
      for (let at = end; phones[at]?.sourceTokenId === next.sourceTokenId; at += 1) {
        (phones[at] as TranscriptionToken).phraseStartUnbounded = true;
      }
      provenance?.add({
        stage: "transcribe",
        type: "phrase_start_without_word_boundary",
        subject: next.sourceTokenId,
        reason: `Phonemic text ${run.map((phone) => phone.phoneme).join(" ")} has no word boundary after it: '${next.word}' starts its phrase with none before it`,
        citations: [
          "DECtalk 4.63 CMD/cm_text.c:1118-1144 (phonemic text is sent on symbol by symbol)",
          "DECtalk 4.63 PH/ph_sort.c:1462-1496 (a word boundary and a phrase start each add their own value to the phone before them)",
        ],
        parents: first._pronDecisionId ? [first._pronDecisionId] : [],
      });
    }
    start = end;
  }
  // Phonemic text written against the word before it ("p" and z in the text
  // parser's "p's"): that word is the last of the text letter-to-sound had
  // gathered, and what follows it is not a character, so its delimiter
  // routine sends no word boundary (LTS/ls_task.c:1153-1154). The word is
  // one with the phonemic text, and with whatever that was joined to above.
  for (let at = 1; at < phones.length; at += 1) {
    const phone = phones[at] as TranscriptionToken;
    if (!phone._joinsPreviousWord) continue;
    delete phone._joinsPreviousWord;
    const before = phones[at - 1] as TranscriptionToken;
    if (before.isPunctuation || before.sourceTokenId === phone.sourceTokenId) continue;
    const joined: TranscriptionToken[] = [];
    for (let back = at - 1; phones[back]?.sourceTokenId === before.sourceTokenId; back -= 1) {
      joined.unshift(phones[back] as TranscriptionToken);
    }
    const { formClasses, textFormClasses, conjunctionRole, readAhead, continuesWrittenWord } =
      phone;
    for (const earlier of joined) {
      earlier.sourceTokenId = phone.sourceTokenId;
      earlier.word = phone.word;
      if (formClasses) earlier.formClasses = formClasses;
      else delete earlier.formClasses;
      if (textFormClasses) earlier.textFormClasses = textFormClasses;
      else delete earlier.textFormClasses;
      if (conjunctionRole) earlier.conjunctionRole = conjunctionRole;
      else delete earlier.conjunctionRole;
      if (readAhead) earlier.readAhead = readAhead;
      else delete earlier.readAhead;
      if (continuesWrittenWord) earlier.continuesWrittenWord = continuesWrittenWord;
      else delete earlier.continuesWrittenWord;
      // The marks written on the word joined after it, as the phonemic
      // text's own phones took them above.
      if (phone.writtenMarks) earlier.writtenMarks = phone.writtenMarks;
    }
    provenance?.add({
      stage: "transcribe",
      type: "word_joined_to_phonemic_text",
      subject: phone.sourceTokenId,
      reason: `'${before.word}' is written against phonemic text ${phone.phoneme}…: no word boundary between them`,
      citations: [
        "DECtalk 4.63 LTS/ls_task.c:446-470 (an item that is not a character ends the gathered text), 1153-1154 (the delimiter routine sends nothing when the item after the word is not a character)",
        "DECtalk 4.63 CMD/cm_text.c:1118-1144 (phonemic text is sent on symbol by symbol)",
      ],
      parents: phone._pronDecisionId ? [phone._pronDecisionId] : [],
    });
  }
}
