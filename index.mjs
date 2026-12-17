/**
 * dsh-hydration-guard — Host Entry (Cordis plugin).
 * SSR hydration mismatch & React Server/Client boundary scanner.
 */
import { ownerAdmission, sendJson } from "./server/auth.mjs";
import { createHydrationGuardService } from "./server/service.mjs";

export const name = "dsh-hydration-guard";

const API_PREFIX = "/dsh-hydration-guard/api";

export function apply(ctx) {
  const service = createHydrationGuardService({ ctx });

  ctx.on?.("fs/write-intent", (payload) => {
    try {
      const target = payload?.path || payload?.filePath || "";
      const content = payload?.content || payload?.new_content || "";
      if (target && content) service.observeWriteIntent(target, content);
    } catch { /* ignore */ }
  });

  ctx.inject?.(["tools"], (toolCtx) => {
    const tools = toolCtx?.tools;
    if (!tools?.register) return;

    tools.register({
      name: "hydration_guard_scan",
      description: "Scan SSR/React/Next.js files for non-deterministic SSR renders (Math.random/Date.now/new Date()), unguarded window/document/localStorage globals, async Client Components, server-only imports in 'use client', missing 'use client' for hooks, and illegal DOM nesting.",
      parameters: {
        type: "object",
        properties: {
          files: { type: "array", items: { type: "string" }, description: "Optional explicit list of file paths." },
        },
      },
      output: { schema: { type: "string" }, render: (_args, value) => [{ type: "text", text: String(value) }] },
      async execute(args = {}) {
        return JSON.stringify(service.scanWorkspace(args), null, 2);
      },
    });

    tools.register({
      name: "hydration_guard_inspect_snippet",
      description: "Inspect a JSX/TSX/Vue/Svelte component snippet for SSR hydration or RSC boundary bugs.",
      parameters: {
        type: "object",
        properties: {
          code: { type: "string" },
          fileLabel: { type: "string" },
        },
        required: ["code"],
      },
      output: { schema: { type: "string" }, render: (_args, value) => [{ type: "text", text: String(value) }] },
      async execute(args = {}) {
        return JSON.stringify(service.inspectSnippet(args), null, 2);
      },
    });
  });

  ctx.inject?.(["connection", "webServer"], (webCtx) => {
    const registerFn = () =>
      webCtx.webServer.register({
        kind: "prefix",
        path: API_PREFIX,
        auth: "required",
        handler: async (req, res, peer) => {
          const admission = ownerAdmission(webCtx.connection, req, peer);
          if (!admission.ok) { sendJson(res, admission.status, { ok: false, error: "unauthorized" }); return; }
          let url;
          try { url = new URL(req.url || "/", "http://localhost"); }
          catch { sendJson(res, 400, { ok: false, error: "invalid-url" }); return; }
          const route = url.pathname.slice(API_PREFIX.length) || "/";
          try { await service.handleHttp(req, res, { route, url, method: req.method || "GET" }); }
          catch (error) {
            ctx.logger?.warn?.(`[dsh-hydration-guard] API error: ${String(error?.message || error)}`);
            sendJson(res, 500, { ok: false, error: "internal", message: String(error?.message || error) });
          }
        },
      });
    if (typeof webCtx.effect === "function") webCtx.effect(registerFn, "dsh-hydration-guard: API routes");
    else registerFn();
  });
}

export default { name, apply };
