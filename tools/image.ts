// Image generation tool — wraps Z.AI GLM-Image.
//
// Pipeline: prompt → POST /images/generations → fetch image bytes →
// write to ./zai-output/ → return ImageContent (agent sees it) + file path.

import { join, relative } from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { generateImage, resolveApiKey } from "../client.ts";

const DEFAULT_SIZE = "1280x1280";
const OUTPUT_DIR = "zai-output";

export function registerImageTool(pi: ExtensionAPI): void {
  pi.registerTool({
    name: "zai_generate_image",
    label: "Z.AI Generate Image",
    description:
      "Generate an image from a text description using Z.AI GLM-Image. " +
      "The image is saved to ./zai-output/ and returned inline so you can see it. " +
      "Use for: diagrams, icons, illustrations, mockups, any raster image.",
    promptSnippet:
      "zai_generate_image(prompt, size?, filename?) — generate an image via Z.AI GLM-Image",
    renderShell: "default",
    executionMode: "sequential",
    parameters: Type.Object({
      prompt: Type.String({
        description:
          "Detailed text description of the image to generate. Be specific about style, subject, composition.",
      }),
      size: Type.Optional(
        Type.String({
          description:
            'Image dimensions, e.g. "1280x1280" (default, recommended for glm-image) or "1024x1024".',
          default: DEFAULT_SIZE,
        }),
      ),
      filename: Type.Optional(
        Type.String({
          description:
            "Output filename WITHOUT extension (e.g. \"diagram\"). Defaults to a timestamped name.",
        }),
      ),
    }),
    async execute(toolCallId, params, signal, _onUpdate, ctx) {
      return runGenerateImage(params, signal, ctx);
    },
  });
}

async function runGenerateImage(
  params: { prompt: string; size?: string; filename?: string },
  signal: AbortSignal | undefined,
  ctx: ExtensionContext,
) {
  const apiKey = await resolveApiKey(ctx);

  const result = await generateImage({
    prompt: params.prompt,
    size: params.size,
    apiKey,
    signal,
  });

  // Fetch the generated image so we can persist it and return it inline.
  const imgRes = await fetch(result.url, { signal });
  if (!imgRes.ok) {
    // Still return the URL so the user isn't left empty-handed.
    return {
      content: [
        {
          type: "text" as const,
          text: `Image generated but could not be fetched for local save (HTTP ${imgRes.status}). URL: ${result.url}`,
        },
      ],
      details: { url: result.url, model: result.model, fetched: false },
      isError: false,
    };
  }

  const buf = Buffer.from(await imgRes.arrayBuffer());
  const contentType = imgRes.headers.get("content-type") ?? "image/png";
  const mimeType = contentType.split(";")[0]?.trim() || "image/png";
  const ext = mimeType.includes("jpeg") || mimeType.includes("jpg") ? "jpg" : "png";

  const outDir = join(ctx.cwd, OUTPUT_DIR);
  await mkdir(outDir, { recursive: true });

  const base = params.filename?.trim() || `image-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  const outPath = join(outDir, `${base}.${ext}`);
  await writeFile(outPath, buf);

  const rel = relative(ctx.cwd, outPath);

  return {
    content: [
      {
        type: "image" as const,
        data: buf.toString("base64"),
        mimeType,
      },
      {
        type: "text" as const,
        text:
          `Generated with ${result.model} (${params.size ?? DEFAULT_SIZE}, ${formatBytes(
            buf.length,
          )}). Saved to \`${rel}\`. URL (expires): ${result.url}`,
      },
    ],
    details: {
      path: outPath,
      relativePath: rel,
      url: result.url,
      model: result.model,
      size: params.size ?? DEFAULT_SIZE,
      bytes: buf.length,
      mimeType,
    },
    isError: false,
  };
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}
