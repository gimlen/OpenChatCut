# Local Qwen3-TTS

OpenChatCut keeps its existing `submit_voice` → `MediaAsset` flow. Local Qwen3-TTS is an additional provider, not a second media system and not a timeline auto-placement feature.

## Runtime contract

The adapter targets a qwentts.cpp-compatible HTTP server. For local loopback endpoints, OpenChatCut manages the server process and starts it when required; an already-running compatible service is treated as externally managed. The server must use a base Qwen3-TTS model with the cloned-voice registry enabled; the upstream runtime rejects reference registration for model types other than `base`.

- `POST /v1/audio/voices` registers the configured reference WAV. The body contains `name`, base64 `wav_b64`, and optional `ref_text`.
- `POST /v1/audio/speech` synthesizes the requested text. The body contains `input`, `voice`, `language`, `response_format: "wav"`, and optional `seed` / `temperature`. Voice registration is checked against `GET /v1/audio/voices`; content-addressed internal voice names avoid overwriting a different reference, repeated calls reuse an existing registration, and a restarted TTS server is repopulated on demand.

The qwentts.cpp runtime is built from the pinned source submodule with `npm run setup:qwen3-tts` or from Settings. See `docs/LOCAL_TTS_QWEN3_RUNTIME.md` for backend prerequisites, model import, packaging, and process ownership. Local synthesis starts a managed loopback server when runtime and both verified models are ready. OpenChatCut never silently starts a paid provider.

## Settings

Open Settings → Озвучка / TTS → Локальный Qwen3-TTS and configure:

| Setting | Default / requirement |
|---|---|
| Local service URL | `http://127.0.0.1:8080` |
| API key | Optional; sent as a Bearer token only when configured |
| Voice name | `local_voice` on a fresh install |
| Reference WAV | Import a WAV through OpenChatCut Settings; it is copied to the active OpenChatCut data profile |
| Language | `Russian` |
| Timeout | 300 seconds; accepted range 1–3600 |

An optional TXT transcript is imported separately through the same Settings page. Both files are stored under the active profile's `voice-references/` directory, independently of any other project. They are not written to Git or mirrored through R2. The transcript is paired automatically with the imported WAV. Empty transcripts are rejected. The WAV formats accepted by the adapter match qwentts.cpp: PCM16/PCM24 or IEEE Float32, mono/stereo, 8–192 kHz; reference files are limited to 50 MiB.

The provider is advertised to Agent when a managed reference has been imported. The reference setting is an internal marker (`managed:qwen3/reference.wav`); the actual file stays inside the OpenChatCut data profile. Legacy absolute paths remain accepted for compatibility, but are not the portable setup. The service URL defaults to localhost; a fresh installation uses the generic voice name `local_voice`. Keep the inference service on a trusted network. If it is exposed beyond localhost, protect it with network controls and configure its API key when supported.

Environment equivalents are listed in `.env.example`. Settings values are stored through the existing server keystore; do not reuse `IMAGE_BASE_URL` or cloud TTS API keys.

## Request controls

For `provider: "qwen3-local"`, the tool accepts:

- `language`: human-readable language name; defaults to Settings.
- `seed`: integer 0–4294967295.
- `temperature`: 0–2; defaults to 0.9.
- `voiceId`: optional registered voice name override; otherwise the configured voice name is used.

Other provider-specific options are rejected. The output must be a valid PCM WAV. The adapter reads the actual sample rate from the WAV header before the existing media save/probe path runs.

## Timing and limitations

This initial adapter produces one audio asset per `submit_voice` call. It does not yet expose per-segment timing, per-word alignment, a multi-profile voice catalog, scene composition, or a generation-attempt journal. For long narration, the existing Voice Skill can split text into several calls; OpenChatCut still measures the actual duration of every saved asset. Word-level captions continue to require ASR or forced alignment.

## Verification

Run `npm run verify:speech-providers`. The dedicated local adapter verification uses a temporary reference WAV and mocked HTTP responses; it does not require the Qwen runtime or model weights.


## Independent installation

OpenChatCut owns the runtime build, model files, and voice reference. No file path from another project is required. Model files are user data in the OpenChatCut profile, and the qwentts.cpp binary is staged as an application resource outside ASAR. A new computer needs the runtime built or packaged and the model pair imported once.
