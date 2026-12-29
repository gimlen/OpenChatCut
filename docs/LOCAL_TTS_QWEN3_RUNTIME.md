# Independent local Qwen3-TTS runtime

OpenChatCut manages its Qwen3-TTS model files, voice references, and the local qwentts.cpp server without depending on another application checkout.

## Model files

Import both files under Settings → Voice/TTS → Local Qwen3-TTS:
- `qwen-talker-1.7b-base-Q4_K_M.gguf`
- `qwen-tokenizer-12hz-Q4_K_M.gguf`

They are copied into the active OpenChatCut data profile at `models/qwen3-tts/`. Imports validate the GGUF magic, size bounds, and SHA-256. Model files remain user data: they are never committed to Git or included in the installer. Download the matching model pair from the upstream Qwen3-TTS GGUF distribution before importing them.

## Runtime build and packaging

The qwentts.cpp source is pinned as the MIT-licensed `vendor/qwentts.cpp` submodule at commit `f7e9ad57e01b2fb6a3f55785d683e09a19cc0153`.

Run `npm run setup:qwen3-tts` in a source checkout to build `tts-server` for the current OS and architecture. The build needs Git, CMake, and a native C/C++ toolchain. macOS selects Metal. Windows/Linux select CPU unless `VULKAN_SDK` or CUDA toolkit environment variables are present. The Settings panel also provides a backend selector; for the AMD Vulkan path choose `Vulkan` and make sure the Vulkan SDK is installed with `VULKAN_SDK` set before building. To explicitly select a backend outside the app, set `OPENCHATCUT_QWEN3_TTS_BACKEND=cpu|vulkan|cuda|metal`. Vulkan on Windows requires the Vulkan SDK; e.g. AMD GPU users install it and set `VULKAN_SDK` before building.

An existing compatible executable may be adopted with `OPENCHATCUT_QWEN3_TTS_SERVER`; its executable and sibling shared libraries are copied into the OpenChatCut runtime staging directory. This is a migration/advanced option, not a dependency on another project.

The staged executable and libraries live under `desktop-resources/qwen3-tts/` and are copied into packaged Electron resources outside ASAR. Runtime build is an explicit setup step, not hidden inside `npm run build`.

## Runtime lifecycle

For a loopback endpoint, OpenChatCut checks `/health` and starts its own server automatically when local Qwen synthesis is requested and the verified models/runtime are present. If a compatible server is already healthy on the configured endpoint, it is treated as externally managed and will not be stopped by OpenChatCut. Remote endpoints remain externally managed.

The Settings page exposes runtime status, explicit build/start/stop actions, model import status, compute backend selection, and reference WAV/TXT import. The runtime manager passes the selected backend's device name (`Vulkan0`, `CUDA0`, or `MTL0`) to qwentts.cpp when starting the managed process. Runtime/model/reference errors are reported directly; there is no silent paid-provider fallback.

All models and reference files live in the active OpenChatCut data profile. A new computer needs the runtime built or packaged and the model pair imported once; it does not need PolyMod.
