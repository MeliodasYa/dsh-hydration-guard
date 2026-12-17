/**
 * SSR hydration mismatch & React Server/Client boundary scanner (zero external dependencies).
 */
import path from "node:path";

const ELIGIBLE_EXTS = new Set([".js", ".mjs", ".cjs", ".jsx", ".ts", ".mts", ".cts", ".tsx", ".vue", ".svelte", ".astro"]);

export function isEligibleHydrationFile(filePath) {
  return ELIGIBLE_EXTS.has(path.extname(String(filePath || "")).toLowerCase());
}

export function stripJsCommentsPreserveLines(code) {
  let out = "";
  let i = 0;
  let inS = false, inD = false, inT = false, inLine = false, inBlock = false;
  while (i < code.length) {
    const ch = code[i];
    const next = code[i + 1];
    if (inLine) {
      if (ch === "\n") { inLine = false; out += "\n"; }
      else out += " ";
      i += 1; continue;
    }
    if (inBlock) {
      if (ch === "*" && next === "/") { inBlock = false; out += "  "; i += 2; }
      else { out += ch === "\n" ? "\n" : " "; i += 1; }
      continue;
    }
    if (inS) {
      out += ch;
      if (ch === "\\" && i + 1 < code.length) { out += next; i += 2; continue; }
      if (ch === "'") inS = false;
      i += 1; continue;
    }
    if (inD) {
      out += ch;
      if (ch === "\\" && i + 1 < code.length) { out += next; i += 2; continue; }
      if (ch === '"') inD = false;
      i += 1; continue;
    }
    if (inT) {
      out += ch;
      if (ch === "\\" && i + 1 < code.length) { out += next; i += 2; continue; }
      if (ch === "`") inT = false;
      i += 1; continue;
    }
    if (ch === "/" && next === "/") { inLine = true; out += "  "; i += 2; continue; }
    if (ch === "/" && next === "*") { inBlock = true; out += "  "; i += 2; continue; }
    if (ch === "'") inS = true;
    else if (ch === '"') inD = true;
    else if (ch === "`") inT = true;
    out += ch;
    i += 1;
  }
  return out;
}

function trackSafeScopes(lines) {
  const lineSafe = new Array(lines.length).fill(false);
  let braceDepth = 0;
  let safeStartDepth = -1;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const entersEffectOrHandler =
      /\b(?:useEffect|useLayoutEffect|onMounted|beforeMount)\s*\(/.test(line) ||
      /\b(?:onClick|onChange|onSubmit|onInput|handle[A-Z]\w*)\s*[=:(]/.test(line) ||
      /typeof\s+(?:window|document|navigator)\s*!==\s*['"]undefined['"]/.test(line) ||
      /process\.browser\b|import\.meta\.client\b/.test(line);

    const prevLineGuard = i > 0 && /typeof\s+(?:window|document|navigator)\s*!==\s*['"]undefined['"]/.test(lines[i - 1]);

    if (entersEffectOrHandler || prevLineGuard) {
      lineSafe[i] = true;
      if (safeStartDepth === -1 && line.includes("{")) {
        safeStartDepth = braceDepth;
      }
    }

    for (const ch of line) {
      if (ch === "{") braceDepth += 1;
      else if (ch === "}") {
        braceDepth = Math.max(0, braceDepth - 1);
        if (safeStartDepth !== -1 && braceDepth <= safeStartDepth) {
          safeStartDepth = -1;
        }
      }
    }

    if (safeStartDepth !== -1) {
      lineSafe[i] = true;
    }
  }
  return lineSafe;
}

const NESTING_PATTERNS = [
  {
    name: "<p> cannot contain block elements (<div>/<section>/<ul>/<table>/<h1>-<h6>)",
    re: /<p\b[^>]*>[^<]*(?:<(?:div|section|article|ul|ol|table|h[1-6]|form)\b)/i,
  },
  {
    name: "<button> cannot contain interactive <button> or <a>",
    re: /<button\b[^>]*>[^<]*(?:<(?:button|a)\b)/i,
  },
  {
    name: "<a> cannot contain nested <a>",
    re: /<a\b[^>]*>[^<]*(?:<a\b)/i,
  },
  {
    name: "<table> requires <tbody>/<thead> wrapper around <tr>",
    re: /<table\b[^>]*>\s*<tr\b/i,
  },
];

export function scanHydrationText(rawText, fileLabel = "app/page.tsx") {
  const cleaned = stripJsCommentsPreserveLines(String(rawText || ""));
  const lines = cleaned.split(/\r?\n/);
  const normPath = fileLabel.replace(/\\/g, "/");
  const isUseClient = /^\s*['"]use client['"]\s*;?/m.test(lines.slice(0, 8).join("\n"));
  const isUseServer = /^\s*['"]use server['"]\s*;?/m.test(lines.slice(0, 8).join("\n"));
  const isAppRouter = /(?:^|\/)app\/.+\.[jt]sx?$/i.test(normPath);
  const safeScopes = trackSafeScopes(lines);
  const findings = [];

  const pushFinding = ({ ruleId, severity, line, column, snippet, message, fixHint }) => {
    findings.push({
      ruleId,
      severity,
      file: fileLabel,
      line,
      column,
      snippet: String(snippet || "").trim().slice(0, 140),
      message,
      fixHint,
    });
  };

  for (let i = 0; i < lines.length; i += 1) {
    const lineNum = i + 1;
    const line = lines[i];
    if (!line.trim()) continue;
    const inSafeScope = safeScopes[i];

    // 1. Non-deterministic SSR render output (causes React #418/#425 text/attr mismatch)
    if (!isUseServer && !inSafeScope) {
      const nondetM = /\b(?:Math\.random\s*\(\)|Date\.now\s*\(\)|new\s+Date\s*\(\s*\)|crypto\.randomUUID\s*\(\))/.exec(line);
      if (nondetM) {
        pushFinding({
          ruleId: "NON_DETERMINISTIC_SSR_RENDER",
          severity: "CRITICAL",
          line: lineNum,
          column: nondetM.index + 1,
          snippet: line,
          message: `Non-deterministic expression '${nondetM[0]}' evaluated during render causes SSR vs CSR hydration mismatch.`,
          fixHint: "Move dynamic clocks/random IDs into `useEffect` / `useId()` or pass a deterministic seed from the server.",
        });
      }
    }

    // 2. Unguarded browser globals in SSR render path or module top-level
    if (!isUseServer && !inSafeScope) {
      const browserM = /\b(window|document|localStorage|sessionStorage|navigator)\.(?!__ModuleLoader__)[A-Za-z_$]/.exec(line);
      if (browserM) {
        pushFinding({
          ruleId: "UNGUARDED_BROWSER_GLOBAL_IN_SSR",
          severity: "CRITICAL",
          line: lineNum,
          column: browserM.index + 1,
          snippet: line,
          message: `Unguarded access to browser global '${browserM[1]}' crashes during SSR pre-rendering (ReferenceError).`,
          fixHint: `Guard with \`typeof ${browserM[1]} !== "undefined"\` or move inside \`useEffect(() => ..., [])\`.`,
        });
      }
    }

    // 3. Async Client Component
    if (isUseClient) {
      const asyncCompM = /\basync\s+function\s+[A-Z][A-Za-z0-9_]*/.exec(line);
      if (asyncCompM) {
        pushFinding({
          ruleId: "ASYNC_CLIENT_COMPONENT",
          severity: "CRITICAL",
          line: lineNum,
          column: asyncCompM.index + 1,
          snippet: line,
          message: "Async Client Components are unsupported in React Client rendering and trigger Promise render errors.",
          fixHint: "Fetch async data in a parent Server Component and pass promises/props down, or use an effect/query hook.",
        });
      }

      // 4. Server-only module or private env leaked into "use client"
      const srvImportM = /\bfrom\s+['"](node:[^'"]+|fs|path|child_process|net|tls|pg|mysql2|better-sqlite3|ioredis|server-only)['"]/.exec(line) ||
        /\brequire\s*\(\s*['"](node:[^'"]+|fs|child_process|pg|better-sqlite3|server-only)['"]\s*\)/.exec(line);
      if (srvImportM) {
        pushFinding({
          ruleId: "SERVER_ONLY_IMPORT_IN_CLIENT",
          severity: "CRITICAL",
          line: lineNum,
          column: srvImportM.index + 1,
          snippet: line,
          message: `Server-only module '${srvImportM[1]}' imported inside a 'use client' module breaks client bundling.`,
          fixHint: "Extract server IO to a Server Action ('use server') or API route handler.",
        });
      }
      const privEnvM = /\bprocess\.env\.([A-Z0-9_]+)\b/.exec(line);
      if (privEnvM && !/^(?:NODE_ENV|NEXT_PUBLIC_|VITE_|PUBLIC_|REACT_APP_)/.test(privEnvM[1])) {
        pushFinding({
          ruleId: "SERVER_ONLY_IMPORT_IN_CLIENT",
          severity: "CRITICAL",
          line: lineNum,
          column: privEnvM.index + 1,
          snippet: line,
          message: `Private server env 'process.env.${privEnvM[1]}' read inside 'use client' resolves to undefined or exposes secrets.`,
          fixHint: "Keep non-public environment variables strictly in Server Components/APIs.",
        });
      }
    }

    // 5. Client hooks/events in App Router Server Component missing 'use client'
    if (isAppRouter && !isUseClient && !isUseServer) {
      const hookM = /\b(useState|useEffect|useLayoutEffect|useReducer|useRef|createContext)\s*\(/.exec(line);
      if (hookM) {
        pushFinding({
          ruleId: "CLIENT_HOOK_IN_SERVER_COMPONENT",
          severity: "HIGH",
          line: lineNum,
          column: hookM.index + 1,
          snippet: line,
          message: `Client React hook '${hookM[1]}' used under App Router without top-level 'use client' directive.`,
          fixHint: "Add `'use client';` as the first line or split the interactive subtree into a dedicated Client Component.",
        });
      }
    }
  }

  // 6. Illegal HTML/JSX DOM nesting across multi-line blocks (e.g. <p><div>...</div></p>)
  const joinedNormalized = cleaned.replace(/\r?\n/g, "\n");
  for (const pat of NESTING_PATTERNS) {
    let m;
    const re = new RegExp(pat.re.source, "gi");
    while ((m = re.exec(joinedNormalized)) !== null) {
      const lineNum = joinedNormalized.slice(0, m.index).split("\n").length;
      pushFinding({
        ruleId: "ILLEGAL_DOM_NESTING_HYDRATION",
        severity: "HIGH",
        line: lineNum,
        column: 1,
        snippet: m[0].replace(/\s+/g, " ").slice(0, 120),
        message: `Illegal DOM nesting (${pat.name}) causes browser HTML auto-repair and React hydration failure.`,
        fixHint: "Replace outer `<p>` with `<div>` / avoid nesting interactive elements or missing `<tbody>`.",
      });
    }
  }

  return findings;
}
