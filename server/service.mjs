/**
 * Stateful SSR hydration & RSC boundary audit service for dsh-hydration-guard.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readJsonBody, sendJson } from "./auth.mjs";
import { isEligibleHydrationFile, scanHydrationText } from "./scanner.mjs";

export function getDefaultStorageDir() {
  const dshHome = process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
  const dir = path.join(dshHome, "dsh-hydration-guard");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function walkFiles(rootDir, maxFiles = 400) {
  const out = [];
  const walk = (dir, depth = 0) => {
    if (depth > 6 || out.length >= maxFiles) return;
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (e.name.startsWith(".") || ["node_modules", "dist", "build", ".next", ".nuxt", "coverage"].includes(e.name)) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full, depth + 1);
      else if (isEligibleHydrationFile(full)) out.push(full);
    }
  };
  walk(rootDir, 0);
  return out;
}

export function createHydrationGuardService({ storageDir = getDefaultStorageDir(), defaultCwd = process.cwd() } = {}) {
  const reportPath = path.join(storageDir, "last-scan.json");
  const liveAlerts = [];

  function loadLastScan() {
    try { if (fs.existsSync(reportPath)) return JSON.parse(fs.readFileSync(reportPath, "utf8")); } catch { /* ignore */ }
    return null;
  }

  function observeWriteIntent(targetPath, content) {
    if (!targetPath || !content || !isEligibleHydrationFile(targetPath)) return [];
    const findings = scanHydrationText(content, targetPath);
    if (findings.length > 0) {
      liveAlerts.unshift({ timestamp: new Date().toISOString(), file: targetPath, count: findings.length, findings: findings.slice(0, 8) });
      if (liveAlerts.length > 20) liveAlerts.length = 20;
    }
    return findings;
  }

  function scanWorkspace({ cwd = defaultCwd, files = [] } = {}) {
    const targetRoot = path.resolve(defaultCwd, cwd);
    const targetFiles = Array.isArray(files) && files.length > 0
      ? files.map((f) => path.resolve(targetRoot, f)).filter((f) => fs.existsSync(f) && isEligibleHydrationFile(f))
      : walkFiles(targetRoot);

    const findings = [];
    for (const f of targetFiles) {
      try {
        const text = fs.readFileSync(f, "utf8");
        const rel = path.relative(targetRoot, f).replace(/\\/g, "/") || path.basename(f);
        findings.push(...scanHydrationText(text, rel));
      } catch { /* ignore */ }
    }

    const report = {
      ok: true,
      timestamp: new Date().toISOString(),
      cwd: targetRoot,
      filesScanned: targetFiles.length,
      totalFindings: findings.length,
      criticalCount: findings.filter((f) => f.severity === "CRITICAL").length,
      findings,
    };
    try { fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), "utf8"); } catch { /* ignore */ }
    return report;
  }

  function inspectSnippet({ code = "", fileLabel = "app/page.tsx" } = {}) {
    const findings = scanHydrationText(String(code || ""), fileLabel);
    return { ok: true, fileLabel, totalFindings: findings.length, findings };
  }

  async function handleHttp(req, res, { route, method }) {
    if (method === "GET" && route === "/state") {
      sendJson(res, 200, { ok: true, liveAlerts, lastScan: loadLastScan() });
      return;
    }
    if (method === "POST" && route === "/scan") {
      const body = await readJsonBody(req);
      sendJson(res, 200, scanWorkspace(body));
      return;
    }
    if (method === "POST" && route === "/inspect") {
      const body = await readJsonBody(req);
      sendJson(res, 200, inspectSnippet(body));
      return;
    }
    sendJson(res, 404, { ok: false, error: "not-found" });
  }

  return { observeWriteIntent, scanWorkspace, inspectSnippet, handleHttp };
}
