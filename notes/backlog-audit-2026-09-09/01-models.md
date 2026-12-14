
# 41: DECtalk dictionary build encodes phoneme merges and mapping tables in TypeScript literals

## Problem
`scripts/build-dectalk-dict.ts` decides ten phonological merges (`rr` to `ER`, `ix` to `IH`, `nx` to `NG`, `dz` to `D`, `lx` to `L`, and more) in a literal with no per-row reason, each losing a DECtalk contrast that the convergence goal in `goal.md` depends on. Three 50-plus-row tables transcribed from DECtalk C source, a duplicate vowel list, the `yu` split, stress-mark collapsing, silent character skipping, and a homograph collapse that discards the parsed POS field all live in code.

## Evidence
- `:281` and `:287` (`FIXUP_VOWEL`, `FIXUP_CONS`)
- `:62`, `:125`, `:186` (`ENUM_VALUE`, `USA_ARPA`, `PTAB`)
- `:250` (`VOWEL_RAW`, duplicates `dectalk-english/inventory.yaml`)
- `:305` (`mapToken`, the `yu` split); `:322-341` (`convertPhonemeField`: both stress marks collapse to primary; several marks and unknown chars silently skipped)
- `:369-388` homograph collapse; POS parsed at `:347` and never used

## Acceptance criteria
- A `public/rules/frontends/dectalk-english/dictionary-phoneme-map.yaml` declares the enum, ARPA, and PTAB tables, every merge with a `reason:` and a citation to the DECtalk source file, and the stress-mark and skip policies.
- Unknown characters produce a build diagnostic, not a silent skip.
- POS-conditioned pronunciations are preserved in the built dictionary, or their discard is recorded per entry, so a future POS stage can use them.
- The rebuilt `public/dectalk-dictionary.json` is byte-identical, or the diff is explained.

Effort: S for the fixups, M for the bulk tables.



# 48: Delete src/klatt-synth.ts, the dead parallel synthesizer

## Problem
`src/klatt-synth.ts` is a 1302-line standalone reimplementation of the synthesizer with hardcoded topology. Nothing in `src/` imports it; its only referents are `test/render-offline.html:11` and `tsconfig.core.json:13`. It is the densest concentration of uncited hardcoded policy in the repo (a 50-entry default parameter table, `-44` dB and x10 cascade compensation, `-84`/`-58` literals claiming to be `ndbScale`, a 500 Hz clamp over 228 Hz, PLSTEP detection by suffix matching, `burstDuration = 0.092` derived at a 10 kHz rate the runtime no longer uses, the formant count 6 baked in five times). It also carries paired goldens (`test/golden/ling-N-klatt-syn.json`) that must be maintained. `notes-remove-klattsynth-harness.md` records that this has come up before.

## Evidence
- `src/klatt-synth.ts:51-105, 481, 492, 498, 584, 697, 707-931, 952-965, 1008, 1026, 1042-1064, 1159-1300`
- `test/render-offline.html:11`, `tsconfig.core.json:13`, `test/golden/ling-*-klatt-syn.json`

## Acceptance criteria
- Decide explicitly, in the PR, whether the file is a conformance oracle worth keeping (then it needs citations and a stated role in `docs/host-contract.md`) or debt (then delete it, its goldens, its tsconfig entry, and `test/render-offline.html`, or repoint that page at the runtime).
- No `ndbScale` values exist anywhere outside `semantics.yaml` after the change.
- `npm test` and `npm run test:golden` pass.

Effort: S.



# 60: Quantal and perceptual validation diagnostics (Chistovich 3.5 Bark, Iseli bandwidth estimator, Stevens thresholds)

## Problem
Silent parameter mistakes (formants closer than the perceptual merge distance, bandwidths outside measured ranges, nasalization below audibility, breathiness below threshold) produce no diagnostic. The diagnostics system exists for exactly this, per AGENTS.md section 3.

## Papers (notes.md already extracted)
- `papers/Chistovich_1979_CenterGravityEffectVowel`: critical distance 3.0 to 3.5 Bark; Bark formula; merging weighted by A2/A1.
- `papers/Stevens_1972_QuantalNatureSpeech`, `papers/Stevens_1989_QuantalNatureSpeech`: nasalization audibility 6 to 9 dB; breathiness H1 +5 to 8 dB; critical spacing.
- `papers/Iseli_2007_VoiceSourceAgeSexVowel`: bandwidth estimator `Bi = 80 + 120 * Fi / 5000`; formant and bandwidth tables by vowel, sex, and age.
- `papers/deCheveigne_1999_FormantBandwidthCompetingVowels`: the 4x bandwidth, 10 dB amplitude, 6 percent F0 equivalence.

## Acceptance criteria
- Track-level diagnostics (warn) for: adjacent formants within 3.5 Bark; bandwidth more than a stated factor from the Iseli estimate; nasal pole-zero pair below the audibility threshold; each with the citation in the message.
- A `bandwidth_estimate` realize rule usable as a cited default replacing engineering-estimate bandwidths in the inventory.
- `npm run lint:audio` surfaces the new diagnostics on the corpus.

Effort: S.



# 62: van Santen sums-of-products duration model as a selectable alternative to the Klatt rules

## Problem
van Santen 1994 is cited three times, only for accent interactions. The duration model itself (r = 0.93, 73 percent listener preference over Klatt rules) is not implemented. The Klatt path should stay available for A/B comparison.

## Papers (notes.md already extracted)
- `papers/vanSanten_1994_SegmentalDurationTTS`: sums-of-products definition; Klatt restated as a special case; 8-factor vowel model (32 params); intervocalic-consonant model; piecewise multiplicative correction; category tree; directional invariance; position encoded as word-initial plus word-final; speaking-rate table; Table 1 stress-ratio consonant durations.
- `papers/vanSanten_1993_SegmentalDuration`, `papers/vanSanten_1997_ProsodicModeling`.

## Acceptance criteria
- A `duration_model:` policy switch in `frontend.yaml` selecting `klatt` or `sums_of_products`.
- The SoP model as YAML tables (factor levels and S values) with the paper's parameter values where published, engineering-estimate labels where not.
- Provenance records name the factor terms that contributed to each segment duration.
- A corpus comparison of the two models against Crystal and House 1988 class means, recorded in the PR.

Effort: L.



# 63: Syllable-level and progressive phrase-final lengthening (Campbell and Isard 1991, Byrd 2003, Beckman 1990, Turk 2000)

## Problem
`pre_boundary_lengthening` applies a boundary-strength-scaled multiplier uniformly across the final word. The roadmap notes deferred progressive lengthening as future work. The library now has the formalism: rhyme segments lengthen more than onsets, IP-final and word-final lengthening are separate effects, and word-final lengthening should not be implemented at all.

## Papers (notes.md already extracted)
- `papers/Campbell_Isard_1991_SegmentDurationsSyllable`: z-score elasticity, syllable-duration solve for k, progressive weighting `0.75^(n-i)`, Table I z-means by position.
- `papers/Byrd_2003_ElasticPhraseBoundaryLengthening`: pi-gesture clock slowing with boundary strength 0 to 1.
- `papers/Beckman_1990_LengtheningsShorteningsProsodic`: IP-final 30 to 50 percent rate-independent; word-final 10 to 20 percent speaker-dependent.
- `papers/Turk_2000_WordBoundaryDurationPatterns`: word-final lengthening not supported; word-initial onset lengthening supported; accentual lengthening asymmetric.

## Current state
- `public/rules/frontends/qlatt-english/phases/duration.yaml:182`.

## Acceptance criteria
- Progressive lengthening within the final syllable using the Campbell and Isard weighting, expressed as a scalar rule (or a new `syllable_elastic` rule kind if CEL cannot reach the rhyme), cited.
- IP-final and word-initial effects declared separately per Beckman and Turk; no word-final rule.
- Duration goldens regenerated with the per-position changes summarized.

Effort: M.



# 66: Tilt (Taylor 2000) and Fujisaki command-response F0 generators as selectable contour models

## Problem
F0 is generated from ToBI point targets with linear interpolation and a symmetric parabolic sag; `notes-sound-quality.md` asks for smoother contours. Taylor 2000 is uncited and its notes carry the full Tilt to RFC conversions, quadratic contour synthesis, and a ToBI to Tilt mapping table. Fujisaki is cited but no command-response phrase/accent generator exists in any frontend; the `fujisaki-resonator` crate is unrelated (klsyn88 formant history compensation), which will mislead readers.

## Papers (notes.md already extracted)
- `papers/Taylor_2000_TiltModelIntonation`: `A_rise = A_event * (1 + tilt) / 2`, `f0(t) = A_abs + A - 2A(t/D)^2`, ToBI mapping (H* to tilt -1 at 40 ms; L+H* to tilt +1 at -70 ms).
- `papers/Fujisaki_InformationProsodyModeling`: phrase and accent command filters.

## Current state
- `public/rules/frontends/qlatt-english/phases/prosody.yaml` point rules; `f0_layer` rule kind already inserts PhraseCommand and Tilt layers (19 uses), so the layer plumbing may already be half there.

## Acceptance criteria
- A `contour_model:` policy switch selecting `tobi_points`, `tilt`, or `fujisaki`.
- Tilt: each accent point gains `tilt`, `amplitude`, `duration`, `position` from the Taylor mapping table, realized by the existing layer renderer.
- Fujisaki: phrase and accent commands emitted per break index and accent, with alpha and beta constants cited.
- Rename or document `crates/fujisaki-resonator` so nobody concludes the model is done.

Effort: M each.



# 68: Rate-dependent and casual-speech reduction beyond duration scaling (Gay 1978, van Son 1997)

## Problem
Rate changes scale durations and apply a single undershoot coefficient that is an explicit engineering estimate. Gay 1978 gives the rate-invariant-target rule with explicit compressions (nucleus about 0.77, closure 0.90 to 0.95, transition 0.85 to 0.90) and a 40 to 80 Hz transition-onset shift for fast speech, and separates stress effects from rate. van Son 1997 gives the casual-speech reduction pattern and the finding that w, l, j, r do not reduce.

## Papers (notes.md already extracted)
- `papers/Gay_1978_SpeakingRateFormantMovements`, `papers/vanSon_1997_ConsonantReduction`, `papers/Crystal_1982_SegmentalDurationsConnectedSpeech`. In-repo: `notes-speech-rate-research.md`, `notes-speech-rate-impl.md`.

## Current state
- `duration.yaml:333,347` (`speech_rate_scaling`, `pause_rate_scaling`); `formant.yaml:450` (`vowel_rate_undershoot`); `frontend.yaml:21-24` (0.3 estimate).

## Acceptance criteria
- Per-class rate compressions from Gay replace the uniform multiplier; the undershoot coefficient is replaced by Gay's transition-onset shift, both cited.
- A `casual` register policy applies van Son reductions with the sonorant exemption.
- The 0.3 engineering estimate is gone.

Effort: M.



# 69: Sonorant, liquid, and locus targets from measurement (Dalston 1975, Delattre 1955)

## Problem
`place_f2_locus`, `dark_l_allophony`, and `r_f3_lowering` exist but their target values come from policy params. Two uncited papers give synthesis-ready numbers: Dalston tabulates F1 to F3 steady states, steady-state durations, transition durations, and transition rates for w, r, l by adult male, adult female, and child; Delattre gives the F2 loci by place, the F1 locus for voiced stops, and the 50 percent silent-interval rule.

## Papers (notes.md already extracted)
- `papers/Dalston_1975_SonorantAcoustics`, `papers/Delattre_1955_AcousticLociTransitionalCues`.

## Acceptance criteria
- Policy params in `formant.yaml` and the w, r, l entries in `inventory.yaml` cite the specific Dalston and Delattre table rows; values updated where they differ.
- The closure-to-transition ratio rule from Delattre added to the structural phase for voiced stops, cited.
- Goldens regenerated with the changed phonemes listed.

Effort: S.



# 71: Expressive voice-quality profiles from the emotion literature (Scherer 1986, Banse 1996, Mozziconacci 2002)

## Problem
The affect presets are engineering estimates plus scattered citations. Scherer, Banse, and Mozziconacci give per-emotion acoustic profiles stated jointly in loudness, F0 range, and voice quality, which cannot be expressed until the vocal-effort param exists. Once it does, the presets can be re-derived from cited profiles.

## Papers
- `papers/Scherer_1986_VocalAffectExpressionReview`, `papers/Banse_1996_VocalEmotionAcousticProfiles`, `papers/Mozziconacci_2002_ProsodyEmotions`, `papers/Mozziconacci_1998_SpeechEmotionProsody`, `papers/Burkhardt_2005_GermanEmotionalSpeechDatabase`, `papers/Goudbeek_2010_ValencePotencyVocalEmotion`, `papers/Juslin_2003_CommunicationEmotionsVocalExpression`.

## Acceptance criteria
- Each emotion preset in the (by then declarative) preset YAML cites the profile row it was derived from, with effort, F0 mean, F0 range, rate, and voice quality fields filled from the paper.
- Engineering-estimate labels removed where a published profile now supplies the value.

Effort: M. Depends on the vocal-effort and affect-preset issues.



# 72: Amplitude contouring and stress cue weighting (Fry 1958; notes-sound-quality.md issue 4)

## Problem
`notes-sound-quality.md` issue 4 lists four misses: no AV-tracks-F0 correlation, no spectral emphasis on accented vowels, instant AV 0 to 62 dB steps at consonant-vowel boundaries, and possibly missing glottalization at phrase boundaries. Fry 1958 supplies the cue weighting (duration is the primary graded cue, F0 is all-or-none past about 5 Hz, intensity is secondary). `stress_spectral_tilt` already covers the spectral-balance half (Sluijter 1996).

## Papers
- `papers/Fry_1958_PerceptionStress`; the vocal-effort issue supplies the AV to F0 coupling.

## Acceptance criteria
- A consonant-vowel AV transition rule (ramp over a cited duration) in the formant or prosody phase.
- Accent amplitude boost bounded by Fry's intensity-to-duration equivalence, cited.
- A phrase-boundary glottalization rule, or a recorded decision not to add one.
- The four items in `notes-sound-quality.md` issue 4 each closed or explicitly deferred.

Effort: S.



# 73: Paper library and crate hygiene: loose PDFs, misnamed crate, missing module citations, stale rule notes

## Problem
The gap analysis turned up housekeeping that will mislead the next reader.

## Checklist
- [ ] `papers/ishizaka1972.pdf` and `papers/rosenberg_JASA_1971.pdf` sit loose with no directory and no `notes.md`; both are prerequisites for the two-mass source and Rosenberg C issues. Run them through the paper-reader and add to `paper-quest.md`.
- [ ] `crates/fujisaki-resonator` implements klsyn88 `parwv.c` formant history compensation, not the Fujisaki intonation model. Rename (e.g. `history-compensated-resonator`) or add a leading `//!` comment saying so.
- [ ] Nine crates have no `//!` module doc comment citing their paper, contrary to AGENTS.md: `resonator`, `antiresonator`, `lf-source`, `oversampled-glottal-source`, `impulsive-source`, `square-source`, `triangular-source`, `tilt-filter`, `aerodynamic-model`.
- [ ] `notes-proposed-frontend-rules.md` lists `t_flapping`, `t_glottalization`, `polysyllabic_shortening`, `f0_downstep`, and `dac_coarticulation_scaling` as remaining; they are implemented (`postlexical.yaml:79,140`, `duration.yaml:156`, `accent-inventory.yaml`, `formant.yaml:374`). Update the note.
- [ ] Hawks and Miller 1995 bandwidth formula is not in the library; add to `papers-to-find.md` under Formant Bandwidth.
- [ ] `papers/Richards_1968_AcousticRadiationFundamentals` appears miscollected (its own notes say so); move to `unused-papers/` or annotate.
- [ ] `papers/Bjorklund_2016_SubglottalPressureSPL` notes flag a PDF retrieval failure; verify the numbers before citing them in code.
- [ ] Of 362 papers with notes, 255 are not referenced from any source file. Add a script (`scripts/paper-coverage.ts`) that reports the referenced and unreferenced sets so this number is tracked.

