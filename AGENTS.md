<!-- Satellite context file — extends the global hub (~/.claude/CLAUDE.md | ~/.pi/agent/AGENTS.md). Host-neutral; project-specific only. Do not duplicate hub standards here. -->

# zai-media

> Z.AI media tools for [Pi](https://github.com/earendil-works/pi-coding-agent) — generate images and OCR documents via GLM models, exposed as agent-invokable tools. pi-package. MIT.

**Org context:** getpipher is the Pi coding-agent ecosystem. No GitLab mirror for getpipher.

## What

Pi's agent loop speaks one protocol: `messages` → `chat/completions` → streamed text. Non-chat models — image generators, OCR engines — use different endpoints with different request/response shapes, so they **cannot** be defined as models in `models.json`. `zai-media` wraps them as **tools** instead: the chat model reasons and decides *when* to call them; the tools call the right endpoint and hand the result back (including the image itself, inline).

| Tool | Z.AI endpoint | Model | Output |
| --- | --- | --- | --- |
| `zai_generate_image` | `/images/generations` | `glm-image` | `.png`/`.jpg` saved to `./zai-output/` **+ returned inline** (the agent sees it) |
| `zai_ocr` | `/layout_parsing` | `glm-ocr` | `.md` saved to `./zai-output/` **+ content returned** |

Because `zai_generate_image` returns an `ImageContent` block, a vision-capable chat model (e.g. `glm-5v-turbo`) can inspect its own generated output in the next turn.

## Prerequisites

A **Z.AI API key**. Either:

1. **Recommended** — run `/login` in Pi and configure the **`zai`** provider. `zai-media` reuses that key automatically (no extra setup).
2. Or export it via env (see README).

## Structure

```
tools/        # zai_generate_image + zai_ocr tool definitions
client.ts     # Z.AI API client
index.ts      # pi package entry (registers tools)
```

## Notes

- No build step — tools are TS loaded directly by pi.
- Outputs land in `./zai-output/` (gitignored) and are also returned inline to the agent.