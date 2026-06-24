// OCR / layout parsing tool — wraps Z.AI GLM-OCR.
//
// Pipeline: image/PDF (url or base64) → POST /layout_parsing → markdown +
// segments → write full result to ./zai-output/*.md → return (truncated for
// context safety; the complete content always lives in the file).

import { join, relative } from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { parseLayout, resolveApiKey } from "../client.ts";

const OUTPUT_DIR = "zai-output";
const MAX_INLINE_CHARS = 6000; // keep assistant context lean; full result is on disk

export function registerOcrTool(pi: ExtensionAPI): void {
  pi.registerTool({
    name: "zai_ocr",
    label: "Z.AI OCR",
    description:
      "Extract text and layout from an image or PDF using Z.AI GLM-OCR. " +
      "Input can be a URL or a local file path (which is read and base64-encoded). " +
      "Returns Markdown of the recognized content; the full result is saved to ./zai-output/. " +
      "Great for screenshots of code, scanned docs, tables, diagrams.",
    promptSnippet:
      "zai_ocr(file, filename?) — OCR an image/PDF to Markdown via Z.AI GLM-OCR",
    renderShell: "default",
    executionMode: "sequential",
    parameters: Type.Object({
      file: Type.String({
        description:
          "Image or PDF to recognize: a public URL (https://...), or a local file path to encode.",
      }),
      filename: Type.Optional(
        Type.String({
          description: "Output filename WITHOUT extension. Defaults to a timestamped name.",
        }),
      ),
    }),
    async execute(toolCallId, params, signal, _onUpdate, ctx) {
      return runOcr(params, signal, ctx);
    },
  });
}

async function runOcr(
  params: { file: string; filename?: string },
  signal: AbortSignal | undefined,
  ctx: ExtensionContext,
) {
  const apiKey = await resolveApiKey(ctx);

  // Accept a local path — GLM-OCR wants a URL or base64. Encode local files.
  const fileRef = await resolveFileRef(params.file, ctx);

  const result = await parseLayout({
    file: fileRef,
    apiKey,
    signal,
    returnCropImages: false,
  });

  const outDir = join(ctx.cwd, OUTPUT_DIR);
  await mkdir(outDir, { recursive: true });
  const base =
    params.filename?.trim() || `ocr-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  const outPath = join(outDir, `${base}.md`);
  await writeFile(outPath, result.content, "utf8");

  const rel = relative(ctx.cwd, outPath);
  const truncated = truncateForContext(result.content, MAX_INLINE_CHARS);

  return {
    content: [
      {
        type: "text" as const,
        text:
          `OCR (${result.model}) → \`${rel}\` (${result.content.length} chars).` +
          (truncated.truncated
            ? " Full content saved to file; showing first portion below:\n\n"
            : " Content:\n\n") +
          truncated.text +
          (result.images.length
            ? `\n\n_${result.images.length} image segment(s) detected (not inlined)._`
            : ""),
      },
    ],
    details: {
      path: outPath,
      relativePath: rel,
      model: result.model,
      chars: result.content.length,
      imageSegments: result.images.length,
    },
    isError: false,
  };
}

/** z.ai accepts a URL or a base64 data URI. Encode local files into the latter. */
async function resolveFileRef(
  input: string,
  ctx: ExtensionContext,
): Promise<string> {
  const trimmed = input.trim();

  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^data:/.test(trimmed)) return trimmed;

  // Treat as a local path (relative to cwd or absolute).
  const { isAbsolute, resolve: resolvePath } = await import("node:path");
  const abs = isAbsolute(trimmed) ? trimmed : resolvePath(ctx.cwd, trimmed);
  const buf = readFileSync(abs);
  const mime = guessMime(abs);
  return `data:${mime};base64,${buf.toString("base64")}`;
}

function guessMime(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".webp")) return "image/webp";
  return "application/octet-stream";
}

function truncateForContext(text: string, max: number): {
  text: string;
  truncated: boolean;
} {
  if (text.length <= max) return { text, truncated: false };
  return {
    text: `${text.slice(0, max)}\n\n…[truncated — see saved file for full content]`,
    truncated: true,
  };
}
