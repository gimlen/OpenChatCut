# Research Brief: Local Qwen3-TTS in OpenChatCut

- Status: Adapter and managed runtime implementation committed; owner-machine verification remains pending.
- Last verified: 2026-12-29.
- Research owner: OpenChatCut implementation session.
- Related feature: `docs/LOCAL_TTS_QWEN3.md`.
- Project type and constraints: TypeScript/React/Electron video editor; preserve existing media and Agent architecture; local inference is required; paid TTS must remain optional.

## Problem and scope

Add local speech synthesis to OpenChatCut without replacing its current voice subsystem, creating a second media system, or requiring cloud credentials. The initial vertical slice targets a locally running qwentts.cpp-compatible Qwen3-TTS server. It creates a normal OpenChatCut audio asset; it does not automatically add the asset to the timeline.

## Existing project context

OpenChatCut was inspected at `gimlen/OpenChatCut` `main`, commit `f992924ed294a2488b8f558b9ce2fa90c7329c13` (2026-12-25). It already has:

- `src/agent/skills/voice/SKILL.md` and `references/video-sync.md` for TTS and narration/timeline sync guidance;
- `server/plugins/voice.ts`, `voice-types.ts`, `voice-validation.ts`, `voice-ai-sdk.ts`, `voice-providers.ts`, and `voice-media.ts` for provider dispatch, validation, cloud providers, and media persistence;
- `src/generate/voice.ts` and the `submit_voice` Agent schema/input builder for creating an audio `MediaAsset`;
- a server keystore and settings UI for provider configuration.

The appropriate seam is the existing provider route: add one provider-specific server adapter and retain the established `submit_voice` → server voice plugin → `voice-media` → `MediaAsset` path.

## Candidates

### Candidate A — qwentts.cpp-compatible local HTTP service

- Repository: https://github.com/ServeurpersoCom/qwentts.cpp
- Version / commit checked: `master` `f7e9ad57e01b2fb6a3f55785d683e09a19cc0153`.
- Relevant code: `src/tts-server.h`, `tools/tts-server.cpp`.
- Observed API: `GET /v1/audio/voices`; `POST /v1/audio/voices` to register a cloned WAV/reference transcript; `DELETE /v1/audio/voices/{name}`; `POST /v1/audio/speech`; `GET /health`.
- Registration accepts either `wav_b64` or pre-extracted speaker/codec payloads. A matching `ref_text` activates the reference-transcript/ICL path.
- Voice registration replaces an existing name; registry state is in-memory. The inspected server implementation supports cloned-voice registration only when the loaded model type is `base`.
- Speech parsing supports `seed`, `temperature`, `language`, and `response_format: "wav"`; WAV output is a one-shot PCM WAV response.
- Decision: use its documented HTTP contract. OpenChatCut computes a content-addressed internal registration name, checks the server voice list, registers only when needed, and reconstructs the registration when the server has lost its in-memory registry.

### Candidate B — PolyMod Qwen3-TTS adapter

- Repository: https://github.com/gimlen/PolyMod
- Version / commit checked: `main` `bc0f1380447c2ac1771556841fe3324743f61281`.
- Relevant paths: `docs/TTS_V0.md`, `polymod/tts/ports.py`, `polymod/tts/domain/models.py`, `polymod/tts/application/service.py`, `polymod/tts/infrastructure/qwen_server.py`, `tests/test_tts_qwen_server.py`.
- Useful patterns: reference WAV plus optional same-stem `.txt`, provider-neutral ports, resident local server, PCM WAV validation, actual frame-count duration calculation, segment timing, and source provenance.
- Limitation: PolyMod returns segment-level timing, not word alignment. Word-level subtitles still require ASR or forced alignment.
- License: no repository `LICENSE` file was present in the inspected tree. This does not grant permission to copy source code.
- Decision: use as architectural/API reference only. The OpenChatCut implementation is TypeScript and does not import PolyMod Python code.

### Candidate C — AutoActor VoxCPM2 TTS

- Repository: https://github.com/gimlen/AutoActor
- Version / commit checked: `main` `5d9fe201584632689aad27c71cefabb0e4ed8dc3`.
- Relevant paths: `src/autoactor/ports/tts.py`, `src/autoactor/adapters/voxcpm2_cli.py`, `src/autoactor/application/generate_scene.py`, `src/autoactor/domain/models.py`, `src/autoactor/infrastructure/sqlite_schema.py`, and `VOICE_QA_REPORT.md`.
- Useful patterns: provider-neutral TTS contract, validated reference profiles, per-line take provenance, generation attempt journaling, actual audio metadata, and measurement-only acoustic QA.
- License: the repository `LICENSE` states `Proprietary software. All rights reserved.`
- Decision: do not copy source code into OpenChatCut. Keep VoxCPM2 as a possible second adapter behind the same local TTS boundary only after a separate licensing/compatibility decision and a Russian speech benchmark.

### Baseline — current OpenChatCut cloud TTS path

- Strength: provider dispatch, validation, UI settings, tool schema, media persistence, and timeline synchronization guidance already exist.
- Limitation: the inspected OpenAI TTS config couples its base URL to `IMAGE_BASE_URL` and requires an OpenAI API key; the current providers do not accept a local reference WAV in the generic contract.
- Decision: extend the existing subsystem instead of adding a parallel TTS application or reusing the image-generation endpoint.

## Comparative assessment

| Criterion | Local qwentts.cpp | PolyMod adapter code | AutoActor VoxCPM2 | Existing OpenChatCut TTS |
|---|---|---|---|---|
| Local/no paid API | Yes, when server and model are installed locally | Yes | Yes | Not for all current providers |
| OpenChatCut integration cost | Low/moderate: provider adapter | High: Python architecture differs | High: subprocess/runtime boundary differs | Already integrated |
| Reference voice WAV | Yes | Yes | Yes | Not in generic provider contract |
| Segment timing | One asset per call | Yes, segment-level | Per-Line WAV/Take, not word timing | Asset duration only |
| License posture for code reuse | Inspect qwentts.cpp license before copying code; this integration uses HTTP contract | License not confirmed in inspected tree | Proprietary | OpenChatCut repository is AGPL-3.0-or-later |
| Decision | Select initial runtime contract | Pattern reference only | Defer | Preserve and extend |

## Recommendation

**Adopt** the existing OpenChatCut provider/media path and **adapt** the qwentts.cpp HTTP contract behind a local Qwen3-TTS provider.

Do not copy source code from PolyMod or AutoActor. Do not create a second project database, asset model, renderer, or timeline system. OpenChatCut owns the managed server lifecycle and imports both GGUF models into its own data profile. qwentts.cpp source is pinned by an MIT-licensed submodule; compiled runtime binaries are staged outside ASAR and user model weights are excluded from Git and installers.

## Runtime and data ownership

- qwentts.cpp source commit `f7e9ad57e01b2fb6a3f55785d683e09a19cc0153` is MIT licensed; initialize the nested `ggml` submodule recursively.
- The build script provisions `tts-server` for the current OS/architecture. Vulkan requires a Vulkan SDK, CUDA requires the CUDA toolkit, macOS selects Metal, and CPU remains the portable fallback.
- Talker and tokenizer GGUF files live in the active OpenChatCut data profile, not in Git or the packaged application. Imports are bounded, SHA-256 recorded, and re-verified after restart.
- The runtime manager owns only the process it launches. A healthy local service already listening on the configured endpoint is external and will not be stopped by the application.

## Reusable findings

- qwentts.cpp voice registration is an operation with model/runtime cost, not a cheap per-speech parameter. Do not re-register unchanged WAV references for every utterance.
- Its registered voice names are process-local. Check `GET /v1/audio/voices` and re-register on demand after a service restart.
- Use a stable content fingerprint for the WAV and matching transcript. An internal fingerprinted voice name prevents a changed reference from silently overwriting a profile still used by a concurrent request.
- `ref_text` must be omitted when the matching file does not exist; an existing but empty transcript should fail clearly.
- Always inspect the generated WAV header and use the actual sample rate; never infer duration from text length.
- Segment timings returned by PolyMod are not word timings. The current OpenChatCut vertical slice remains one asset per `submit_voice` call.

## Risks and unknowns

| Item | Evidence / uncertainty | Mitigation or validation |
|---|---|---|
| Server compatibility | Endpoint and payload shape checked in qwentts.cpp source; local server build/version not yet exercised | Mocked contract tests plus owner machine smoke test against the exact runtime |
| Voice registration model type | Inspected upstream server rejects reference registration for model types other than `base` | Document model requirement; report server error without fallback to cloud |
| Registry lifecycle | Upstream voice registry is process-local | Check voice list and re-register when absent |
| WAV compatibility | Parser validates PCM WAV and supported sample formats; exact model output not yet tested on owner hardware | Run real sample and compare actual header/metadata |
| Local path behavior | Depends on whether OpenChatCut runs as desktop app or remote server | Configure an absolute path visible to the OpenChatCut server process |
| Remote endpoint security | A configurable URL can point beyond loopback | Default to `127.0.0.1`; use only trusted networks and server-side network controls for remote endpoints |
| License provenance | PolyMod license absent; AutoActor proprietary; qwentts.cpp license should be inspected before source-code reuse | No source code is copied into this provider; re-check upstream licenses before any future code reuse |

## Implementation and verification plan

1. Add provider types, strict option validation, settings, keystore configuration, Agent capability discovery, and the `submit_voice` schema.
2. Add a server-side adapter for reference registration and one-shot PCM WAV speech generation.
3. Keep the existing `voice-media` asset persistence and `MediaAsset` response.
4. Add deterministic mocked HTTP tests for registration, reuse, server restart, changed reference fingerprint, transcript handling, invalid WAV, and provider-specific option rejection.
5. Run `npm run verify:speech-providers`, the generated tool-catalog check, and `npm run build` in the OpenChatCut checkout.
6. On the owner machine, configure a running qwentts.cpp base model and reference WAV; synthesize a Russian sample and verify that the returned audio is audible and its duration/sample rate are read from the WAV.

## Sources and evidence

- OpenChatCut: https://github.com/gimlen/OpenChatCut/tree/f992924ed294a2488b8f558b9ce2fa90c7329c13
- PolyMod: https://github.com/gimlen/PolyMod/tree/bc0f1380447c2ac1771556841fe3324743f61281
- AutoActor: https://github.com/gimlen/AutoActor/tree/5d9fe201584632689aad27c71cefabb0e4ed8dc3
- qwentts.cpp: https://github.com/ServeurpersoCom/qwentts.cpp/tree/f7e9ad57e01b2fb6a3f55785d683e09a19cc0153
- AutoActor license: https://github.com/gimlen/AutoActor/blob/5d9fe201584632689aad27c71cefabb0e4ed8dc3/LICENSE
