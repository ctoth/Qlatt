**Context.** A voice is an entry in the selected frontend's `speakers:` registry (`frontend.yaml` `speakers.dir` plus `speakers.voices`, read by `getVoiceRegistry` from any frontend spec). Today only `options.speaker` selects one. The Direction Track's `global.voice` is lowered to a `voice_identity` direction and attached to the utterance, but nothing reads it, so a track that names a voice renders with the default. A script with a cast needs the voice to travel with the speech, not the API call.

**Decisions.**

- `global.voice.name` resolves against the selected frontend's registry in `src/tts-frontend.ts`, before speaker-profile resolution. It overrides `options.speaker`; both are recorded in the `speaker_profile_selected` decision.
- An unknown name throws `E_VOICE_UNKNOWN` listing the registry's voices, as `resolveVoice` does now. A frontend without a registry throws `E_VOICE_REGISTRY_MISSING` naming the frontend; a track with no voice name is unchanged.
- `global.voice.baseF0Hz` and `sex` continue to apply as overrides on top of the resolved voice, in that order: registry voice, then identity fields.
- Voice is utterance-scoped. Mid-utterance voice change is not supported; a script splits at speaker changes (see the play-script issue).
- Registries for qlatt-english and qlatt-beauty are out of scope here; this issue makes name resolution frontend-neutral so they work when added.

**Acceptance.** A direction track with `global.voice.name` renders the named voice with no `speaker` option on dectalk-english; provenance shows the override; both error paths are tested.

Related: #121 (GUI voice, speaker, direction controls), #45 (speaker profile fields).

## Source audit and implementation boundary (2026-09-09)

Audited source: `ad9c73d5968e3491e98e9cccf7979703900e2e4e` (master and local HEAD matched).

Wire selection before resolveVoice/resolveSpeakerProfile, preserving the named-speaker versus override union and the declared precedence with global.voice fields. Current Direction Track voice.name is data without this selection consumer. Test voice identity in resolved speaker and resulting frames, not just a provenance message. Frontends lacking registries use explicit error/neutral controls as already scoped. @render_options@ carries this existing frontend contract into headless script rendering; #76 owns package pairing.
