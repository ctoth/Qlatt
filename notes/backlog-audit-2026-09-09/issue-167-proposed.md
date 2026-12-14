**Context.** A speaker's regional variety (SSB, General American, Scottish) touches the lexicon, the postlexical rules, the vowel inventory, the tune grammar, and the duration policy, but the frontends have no concept of it. Every frontend is General American by construction: CMU phonemes, `phases/postlexical.yaml` with t-flapping, Hillenbrand vowel targets. Note the naming collision: in this codebase `accent` means pitch accent (`policy/accent-policy.yaml`, `isAccented`). The regional sense is called **variety** everywhere below.

**Decisions.**

- A variety is a bundle directory `public/rules/frontends/<frontend>/varieties/<id>/` containing up to five files, each optional: `lexicon-overlay.yaml` (#168), `postlexical.yaml` (#169), `inventory-overlay.yaml` (#170), `tune-weights.yaml` and `duration-overlay.yaml` (#171). `frontend.yaml` gains `varieties: { dir, default, ids: [...] }` mirroring the `speakers:` block.
- Variety is a property of the voice. Each `speakers/*.yaml` entry gains `variety: <id>`; a voice without one takes the frontend default. `VoiceIdentity` in the Direction Track gains an optional `variety` field that overrides the voice's. `options.variety` overrides both, for tooling.
- Bundle resources are prepared at frontend load; effective selection happens per request alongside voice resolution (#155), and emits a `variety_selected` decision naming the bundle files that exist. A missing bundle file means "inherit the frontend default", not an error. An unknown id throws `E_VARIETY_UNKNOWN` listing the ids.
- Bundle files use the overlay contract adopted under #249; existing duplicate-rejecting include semantics are not an override implementation.
- First varieties: `ssb`, `gam`, `sco` (Scottish Standard English). `gam` is the empty bundle: it must render byte-identical to today.

**Acceptance.** `gam` golden renders unchanged. Selecting `ssb` on a voice changes provenance to show the bundle files consulted. Unknown id errors are tested. `explain` output names the variety.

Citations: Fitt & Isard 1999 (accent as a rule layer over one lexicon); Wells 1982.
Related: #155, #121, #45.

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Current include semantics in rule-pack.ts reject duplicate keyed definitions and do not implement a general overlay of params/inventory. Do not claim existing include merging implements varieties. Selection cannot happen only once at cached frontend load: options.variety and Direction Track voice are request-specific. Resolve a request-local immutable effective view, preserving the stated precedence and keeping cached base data uncontaminated; test alternating varieties and concurrent utterances. #249 owns the adopted overlay/language boundary, #248 resource identity and #141 closure. Prepare bundle data at load time, select the effective variety per request. Do not create a second general overlay engine here.
