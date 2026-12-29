# Local Qwen3-TTS

OpenChatCut keeps its existing `submit_voice` → `MediaAsset` flow. Local Qwen3-TTS is an additional provider, not a second media system and not a timeline auto-placement feature.

## Runtime contract

The adapter targets a qwentts.cpp-compatible HTTP server that is started separately. The server must use a base Qwen3-TTS model with the cloned-voice registry enabled; the upstream runtime rejects reference registration for model types other than `base`.

- `POST /v1/audio/voices` registers the configured reference WAV. The body contains `name`, base64 `wav_b64`, and optional `ref_text`.
- `POST /v1/audio/speech` synthesizes the requested text. The body contains `input`, `voice`, `language`, `response_format: "wav"`, and optional `seed` / `temperature`. Voice registration is checked against `GET /v1/audio/voices`; content-addressed internal voice names avoid overwriting a different reference, repeated calls reuse an existing registration, and a restarted TTS server is repopulated on demand.

The server must already be running. OpenChatCut does not download model weights, launch the inference server, or silently start a paid provider.

## Settings

Open Settings → 配音 / TTS → 本地 Qwen3-TTS and configure:

| Setting | Default / requirement |
|---|---|
| Local service URL | `http://127.0.0.1:8080` |
| API key | Optional; sent as a Bearer token only when configured |
| Voice name | `low_bass_russ` |
| Reference WAV | Required absolute path to a PCM WAV file |
| Language | `Russian` |
| Timeout | 300 seconds; accepted range 1–3600 |

A same-stem `.txt` file beside the WAV is optional and is sent as the reference transcript for ICL cloning. If the file exists but is empty, the request fails rather than silently switching modes. The WAV must be PCM, mono/stereo, 16/24/32-bit and 8–192 kHz; reference files are limited to 50 MiB.

The provider is advertised to Agent when the reference WAV path is configured. The service URL defaults to localhost; a configured voice name defaults to `low_bass_russ`. Keep the inference service on a trusted network. If it is exposed beyond localhost, protect it with network controls and configure its API key when supported.

Environment equivalents are listed in `.env.example`. Settings values are stored through the existing server keystore; do not reuse `IMAGE_BASE_URL` or cloud TTS API keys.

## Request controls

For `provider: "qwen3-local"`, the tool accepts:

- `language`: human-readable language name; defaults to Settings.
- `seed`: integer 0–4294967295.
- `temperature`: 0–2; defaults to 0.9.
- `voiceId`: optional registered voice name override; otherwise the configured voice name is used.

Other provider-specific options are rejected. The output must be a valid PCM WAV. The adapter reads the actual sample rate from the WAV header before the existing media save/probe path runs.

## Timing and limitations

This initial adapter produces one audio asset per `submit_voice` call. It does not expose PolyMod's per-segment timing contract, per-word alignment, reference-profile catalog, scene composition, or a generation-attempt journal. For long narration, the existing Voice Skill can split text into several calls; OpenChatCut still measures the actual duration of every saved asset. Word-level captions continue to require ASR or forced alignment.

## Verification

Run `npm run verify:speech-providers`. The dedicated local adapter verification uses a temporary reference WAV and mocked HTTP responses; it does not require the Qwen runtime or model weights.
