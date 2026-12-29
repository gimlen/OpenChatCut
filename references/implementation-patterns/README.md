# Implementation reference catalog

Use this index for evidence-backed architecture and implementation research. Each topic entry should use `templates/research-brief.md` and record exact repositories, commits, license status, relevant paths, tests inspected, compatibility, limitations, and date last verified.

## Current topics

| Topic | Reference / status |
|---|---|
| Local Qwen3-TTS adapter | [`local-qwen3-tts.md`](local-qwen3-tts.md) records the source comparison and decision. The implementation is an OpenChatCut-native provider; PolyMod/qwentts.cpp are contract references, not source donors. |
| Provider-neutral voice generation | Existing OpenChatCut voice plugin, validation, media persistence, and `submit_voice` flow. Reuse these boundaries before introducing new storage or timeline abstractions. |

Before adopting an entry, verify the referenced branch/commit and license again. Historical research is not proof of current repository state.
