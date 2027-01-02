# ADR: OpenChatCut owns the local Qwen3-TTS runtime and model data

- Status: Accepted
- Date: 2026-12-29

## Context

The first local Qwen3 provider depended on an absolute reference-audio path and a separately started qwentts.cpp server. That made a fresh OpenChatCut installation depend on unrelated project directories and manual process orchestration.

## Decision

1. Voice references are imported into the active OpenChatCut data profile, not referenced from other project checkouts and not sent through general media/R2 upload.
2. Talker and tokenizer GGUF files are imported into the profile's model directory. They are never committed to Git or bundled into the application installer.
3. qwentts.cpp source is pinned as an MIT-licensed Git submodule. The build script compiles a local server for the current OS/architecture and stages its executable plus runtime libraries outside ASAR.
4. OpenChatCut starts and stops only the process it owns. A healthy server already running at the configured loopback endpoint is treated as externally managed; remote endpoints remain externally managed.
5. The existing `submit_voice → voice-media → MediaAsset` pipeline remains the only media persistence path.
6. Runtime/model/reference failures are explicit and never trigger paid-provider fallback.

## Consequences

- A source checkout needs Git, CMake, a C++ toolchain, and an optional backend SDK (Vulkan/CUDA/Metal) to build the runtime.
- A packaged desktop build must stage a compatible runtime before electron-builder packages the application.
- Model downloads/imports are user-data operations and must be repeated only on a new device or after model removal.
- Model updates require changing the pinned runtime source commit or the selected model catalog deliberately.
- Every runtime, model, and reference file is scoped to the OpenChatCut data profile.
