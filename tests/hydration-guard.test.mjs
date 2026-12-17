import assert from "node:assert/strict";
import test from "node:test";
import { apply as applyPlugin } from "../index.mjs";
import { scanHydrationText } from "../server/scanner.mjs";

test("Catches all 6 SSR hydration and RSC boundary errors", () => {
  const clientBroken = `'use client';
import fs from "node:fs";
const cached = localStorage.getItem("k");
export async function Widget() {
  const nonce = Math.random();
  const key = process.env.DB_PASSWORD;
  return <p><div>{nonce}{key}</div></p>;
}
`;
  const hits1 = scanHydrationText(clientBroken, "components/Widget.tsx");
  const r1 = new Set(hits1.map((h) => h.ruleId));
  assert.ok(r1.has("NON_DETERMINISTIC_SSR_RENDER"));
  assert.ok(r1.has("UNGUARDED_BROWSER_GLOBAL_IN_SSR"));
  assert.ok(r1.has("ASYNC_CLIENT_COMPONENT"));
  assert.ok(r1.has("SERVER_ONLY_IMPORT_IN_CLIENT"));
  assert.ok(r1.has("ILLEGAL_DOM_NESTING_HYDRATION"));

  const serverBroken = `import { useState } from "react";
export default function Page() {
  const [n, setN] = useState(0);
  return <button onClick={() => setN(n + 1)}><a href="/x">Go</a></button>;
}
`;
  const hits2 = scanHydrationText(serverBroken, "app/dashboard/page.tsx");
  const r2 = new Set(hits2.map((h) => h.ruleId));
  assert.ok(r2.has("CLIENT_HOOK_IN_SERVER_COMPONENT"));
  assert.ok(r2.has("ILLEGAL_DOM_NESTING_HYDRATION"));
});

test("Suppresses false positives inside useEffect, typeof window guards, and NEXT_PUBLIC env", () => {
  const safeCode = `'use client';
import { useEffect, useState } from "react";
export function SafeCard() {
  const [now, setNow] = useState(0);
  const pub = process.env.NEXT_PUBLIC_APP_URL;
  useEffect(() => {
    setNow(Date.now());
    localStorage.setItem("seen", "1");
  }, []);
  const w = typeof window !== "undefined" ? window.innerWidth : 0;
  return <div><span>{now} {w} {pub}</span></div>;
}
`;
  const hits = scanHydrationText(safeCode, "app/SafeCard.tsx");
  assert.equal(hits.length, 0);
});

test("Cordis plugin registration enforces ownerAdmission 403/200 and passive write-intent alerts", async () => {
  const routes = []; const tools = []; const hooks = new Map();
  applyPlugin({
    on(e, fn) { hooks.set(e, fn); },
    inject(deps, fn) {
      if (deps.includes("tools")) fn({ tools: { register: (t) => tools.push(t) } });
      if (deps.includes("webServer")) fn({ connection: { admit: () => ({ peer: { principal: { kind: "owner" } } }) }, webServer: { register: (r) => routes.push(r) } });
    },
  });
  assert.equal(tools.length, 2);
  assert.equal(routes.length, 1);

  let status = 0; let body = "";
  const mockRes = { headersSent: false, writeHead(s) { status = s; }, end(b) { body = b; } };
  await routes[0].handler({ url: "/dsh-hydration-guard/api/state", method: "GET" }, mockRes, { principal: { kind: "guest" } });
  assert.equal(status, 403);

  hooks.get("fs/write-intent")?.({ path: "app/page.tsx", content: "export default function P(){ return <span>{Math.random()}</span>; }" });
  await routes[0].handler({ url: "/dsh-hydration-guard/api/state", method: "GET" }, mockRes, { principal: { kind: "owner" } });
  assert.equal(status, 200);
  assert.ok(body.includes("NON_DETERMINISTIC_SSR_RENDER"));
});
