// zai-media — Z.AI media tools for Pi.
//
// Non-chat GLM models (image generation, OCR) cannot live in models.json
// because Pi's agent loop only speaks /chat/completions. Instead, we wrap
// each non-chat endpoint as an agent-invokable tool — the tool-adapter pattern.
// The chat model reasons; these tools are its hands for producing media.
//
// Tools registered:
//   • zai_generate_image  → /images/generations  (GLM-Image) → .png + ImageContent
//   • zai_ocr             → /layout_parsing       (GLM-OCR)   → .md   + TextContent
//
// Phase 2 (planned): zai_transcribe (audio), zai_generate_video (async poll).

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { registerImageTool } from "./tools/image.ts";
import { registerOcrTool } from "./tools/ocr.ts";

export default function (pi: ExtensionAPI): void {
  registerImageTool(pi);
  registerOcrTool(pi);
}
