/**
 * dsh-hydration-guard — Browser UI (Apple HIG SSR Hydration Workbench, zero external deps).
 */
window.__ModuleLoader__.load({
  id: "dsh-hydration-guard",
  factory: (require) => {
    const React = require("react");
    const { useState, useEffect, useCallback } = React;
    const h = React.createElement;

    const PANEL_ID = "dsh-hydration-guard-panel";
    const SIDE_ID = "dsh-hydration-guard-side";
    const API_BASE = "/dsh-hydration-guard/api";
    const STYLE_ID = "dsh-hydration-guard-style";

    const I18N = {
      en: {
        title: "Hydration Guard",
        subtitle: "SSR Mismatch · Browser Globals · RSC Server Leaks · Illegal DOM Nesting",
        findingsTab: "Hydration Alerts",
        inspectTab: "Snippet Check",
        filesScanned: "Files Scanned",
        hits: "Hydration Bugs",
        critical: "Critical",
        liveAlerts: "Live Alerts",
        scanBtn: "Scan Workspace",
        scanning: "Scanning...",
        inspectBtn: "Inspect Component",
        noScan: "Click Scan Workspace to uncover SSR hydration mismatches, browser global crashes, and RSC boundary leaks.",
        cleanMsg: "Zero SSR hydration or Server/Client boundary bugs detected.",
      },
      zh: {
        title: "Hydration Guard 水合哨兵",
        subtitle: "SSR 渲染不一致 · 浏览器全局变量越界 · 服务端边界泄露与非法 DOM 嵌套",
        findingsTab: "水合告警",
        inspectTab: "组件片段即检",
        filesScanned: "已扫组件",
        hits: "水合缺陷",
        critical: "高危",
        liveAlerts: "写入告警",
        scanBtn: "扫描 SSR/RSC 边界",
        scanning: "正在扫描...",
        inspectBtn: "检查组件片段",
        noScan: "点击「扫描 SSR/RSC 边界」，排查 Math.random()/Date.now()、裸用 window、async 客户端组件与非法标签嵌套。",
        cleanMsg: "全部组件水合安全，未发现服务端/客户端边界违规或 DOM 嵌套异常。",
      },
    };

    const CSS = `
.hg-root {
  --hg-bg: #f5f5f7; --hg-surface: #ffffff; --hg-glass: rgba(255,255,255,0.78);
  --hg-fill: rgba(118,118,128,0.12); --hg-border: rgba(60,60,67,0.12);
  --hg-text: #1d1d1f; --hg-text-2: rgba(29,29,31,0.68);
  --hg-blue: #0071e3; --hg-green: #248a3d; --hg-red: #d70015; --hg-red-tint: rgba(255,59,48,0.14);
  --hg-font: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "PingFang SC", sans-serif;
  --hg-mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  font-family: var(--hg-font); color: var(--hg-text); background: var(--hg-bg);
  height: 100%; display: flex; flex-direction: column; overflow: hidden; -webkit-font-smoothing: antialiased;
}
html.dark .hg-root, [data-theme="dark"] .hg-root, [data-color-mode="dark"] .hg-root {
  --hg-bg: #000000; --hg-surface: #1c1c1e; --hg-glass: rgba(28,28,30,0.78);
  --hg-fill: rgba(118,118,128,0.24); --hg-border: rgba(255,255,255,0.12);
  --hg-text: #f5f5f7; --hg-text-2: rgba(245,245,247,0.70);
  --hg-blue: #0a84ff; --hg-green: #30d158; --hg-red: #ff453a; --hg-red-tint: rgba(255,69,58,0.18);
}
@media (prefers-color-scheme: dark) {
  .hg-root {
    --hg-bg: #000000; --hg-surface: #1c1c1e; --hg-glass: rgba(28,28,30,0.78);
    --hg-fill: rgba(118,118,128,0.24); --hg-border: rgba(255,255,255,0.12);
    --hg-text: #f5f5f7; --hg-text-2: rgba(245,245,247,0.70);
    --hg-blue: #0a84ff; --hg-green: #30d158; --hg-red: #ff453a; --hg-red-tint: rgba(255,69,58,0.18);
  }
}
.hg-num { font-variant-numeric: tabular-nums; }
.hg-bar { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 16px; background: var(--hg-glass); backdrop-filter: blur(20px) saturate(180%); border-bottom: 1px solid var(--hg-border); flex-wrap: wrap; }
.hg-seg { display: inline-flex; padding: 2px; gap: 2px; background: var(--hg-fill); border-radius: 10px; }
.hg-seg button { border: 0; background: transparent; color: var(--hg-text-2); font-size: 12px; font-weight: 500; padding: 4px 10px; border-radius: 8px; cursor: pointer; }
.hg-seg button[aria-selected="true"] { background: var(--hg-surface); color: var(--hg-text); box-shadow: 0 1px 3px rgba(0,0,0,0.12); }
.hg-btn { border: 0; border-radius: 9999px; font-size: 12px; font-weight: 500; padding: 6px 13px; cursor: pointer; background: var(--hg-fill); color: var(--hg-text); }
.hg-btn-primary { background: var(--hg-blue); color: #fff; }
.hg-body { flex: 1; overflow-y: auto; padding: 14px 16px; display: flex; flex-direction: column; gap: 12px; }
.hg-bento { display: grid; grid-template-columns: repeat(auto-fit, minmax(135px, 1fr)); gap: 10px; }
.hg-card { background: var(--hg-surface); border: 1px solid var(--hg-border); border-radius: 14px; padding: 13px 15px; }
.hg-kpi-label { font-size: 11px; color: var(--hg-text-2); font-weight: 500; }
.hg-kpi-val { font-size: 21px; font-weight: 600; letter-spacing: -0.025em; margin-top: 3px; }
.hg-pill { display: inline-flex; align-items: center; gap: 6px; padding: 3px 9px; border-radius: 9999px; font-size: 11px; font-weight: 600; border: 1px solid var(--hg-border); background: var(--hg-fill); cursor: pointer; }
.hg-badge { display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 9999px; font-size: 11px; font-weight: 600; }
.hg-area { width: 100%; min-height: 110px; box-sizing: border-box; background: var(--hg-fill); border: 1px solid transparent; border-radius: 10px; padding: 9px 11px; color: var(--hg-text); font-family: var(--hg-mono); font-size: 12px; outline: none; resize: vertical; }
`;

    function ensureStyle() {
      if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return;
      const el = document.createElement("style"); el.id = STYLE_ID; el.textContent = CSS; document.head.appendChild(el);
    }

    function DualPaneIcon({ size = 18 }) {
      return h("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.75, strokeLinecap: "round", strokeLinejoin: "round" },
        h("rect", { x: 4, y: 4, width: 11, height: 11, rx: 2.5 }),
        h("rect", { x: 9, y: 9, width: 11, height: 11, rx: 2.5 })
      );
    }

    async function apiFetch(route, opts = {}) {
      const res = await fetch(`${API_BASE}${route}`, { headers: { "Content-Type": "application/json", ...(opts.headers || {}) }, ...opts });
      return res.json();
    }

    class ErrorBoundary extends React.Component {
      constructor(props) { super(props); this.state = { error: null }; }
      static getDerivedStateFromError(error) { return { error }; }
      render() {
        if (this.state.error) return h("div", { className: "hg-root", style: { padding: 16 } }, String(this.state.error.message || this.state.error));
        return this.props.children;
      }
    }

    function HydrationGuardPanel({ defaultLang = "zh" }) {
      const [lang, setLang] = useState(defaultLang);
      const t = I18N[lang] || I18N.en;
      const [tab, setTab] = useState("findings");
      const [state, setState] = useState(null);
      const [scan, setScan] = useState(null);
      const [snippet, setSnippet] = useState("");
      const [snipRes, setSnipRes] = useState(null);
      const [busy, setBusy] = useState(false);

      useEffect(() => { ensureStyle(); }, []);
      const refresh = useCallback(async () => {
        try { const res = await apiFetch("/state"); if (res?.ok) { setState(res); if (res.lastScan) setScan(res.lastScan); } } catch {}
      }, []);
      useEffect(() => { refresh(); }, [refresh]);

      async function runScan() {
        setBusy(true);
        try { const res = await apiFetch("/scan", { method: "POST", body: JSON.stringify({}) }); if (res?.ok) setScan(res); } finally { setBusy(false); }
      }
      async function runInspect() {
        setBusy(true);
        try { const res = await apiFetch("/inspect", { method: "POST", body: JSON.stringify({ code: snippet, fileLabel: "app/page.tsx" }) }); setSnipRes(res); } finally { setBusy(false); }
      }

      return h("div", { className: "hg-root" },
        h("div", { className: "hg-bar" },
          h("div", { style: { display: "flex", alignItems: "center", gap: 10 } },
            h(DualPaneIcon, { size: 19 }),
            h("div", null,
              h("div", { style: { fontSize: 14, fontWeight: 600, letterSpacing: "-0.02em" } }, t.title),
              h("div", { style: { fontSize: 11, color: "var(--hg-text-2)" } }, t.subtitle)
            )
          ),
          h("div", { style: { display: "flex", alignItems: "center", gap: 8 } },
            h("div", { className: "hg-seg" },
              h("button", { "aria-selected": tab === "findings", onClick: () => setTab("findings") }, t.findingsTab),
              h("button", { "aria-selected": tab === "inspect", onClick: () => setTab("inspect") }, t.inspectTab)
            ),
            h("button", { className: "hg-btn", onClick: () => setLang(lang === "zh" ? "en" : "zh") }, lang === "zh" ? "EN" : "中文"),
            h("button", { className: "hg-btn hg-btn-primary", disabled: busy, onClick: runScan }, busy ? t.scanning : t.scanBtn)
          )
        ),
        h("div", { className: "hg-body" },
          h("div", { className: "hg-bento hg-num" },
            h("div", { className: "hg-card" }, h("div", { className: "hg-kpi-label" }, t.filesScanned), h("div", { className: "hg-kpi-val" }, scan?.filesScanned ?? 0)),
            h("div", { className: "hg-card" }, h("div", { className: "hg-kpi-label" }, t.hits), h("div", { className: "hg-kpi-val", style: { color: (scan?.totalFindings || 0) > 0 ? "var(--hg-red)" : "var(--hg-green)" } }, scan?.totalFindings ?? 0)),
            h("div", { className: "hg-card" }, h("div", { className: "hg-kpi-label" }, t.critical), h("div", { className: "hg-kpi-val", style: { color: (scan?.criticalCount || 0) > 0 ? "var(--hg-red)" : "var(--hg-text)" } }, scan?.criticalCount ?? 0)),
            h("div", { className: "hg-card" }, h("div", { className: "hg-kpi-label" }, t.liveAlerts), h("div", { className: "hg-kpi-val" }, state?.liveAlerts?.length ?? 0))
          ),
          tab === "findings" && (!scan
            ? h("div", { className: "hg-card", style: { color: "var(--hg-text-2)", fontSize: 13 } }, t.noScan)
            : scan.totalFindings === 0
              ? h("div", { className: "hg-card", style: { color: "var(--hg-green)", fontSize: 13, fontWeight: 500 } }, t.cleanMsg)
              : h("div", { style: { display: "flex", flexDirection: "column", gap: 8 } },
                  ...scan.findings.slice(0, 60).map((f, idx) =>
                    h("div", { key: idx, className: "hg-card" },
                      h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 } },
                        h("span", { style: { fontFamily: "var(--hg-mono)", fontWeight: 600, fontSize: 12.5 } }, `${f.file}:${f.line}:${f.column}`),
                        h("span", { className: "hg-badge", style: { background: "var(--hg-red-tint)", color: "var(--hg-red)" } }, `${f.severity} · ${f.ruleId}`)
                      ),
                      h("div", { style: { fontSize: 12, color: "var(--hg-text-2)", marginTop: 4 } }, f.message),
                      h("div", { style: { fontSize: 11.5, color: "var(--hg-green)", marginTop: 4 } }, f.fixHint)
                    )
                  )
                )
          ),
          tab === "inspect" && h("div", { className: "hg-card", style: { display: "flex", flexDirection: "column", gap: 10 } },
            h("textarea", { className: "hg-area", value: snippet, onChange: (e) => setSnippet(e.target.value), placeholder: "Paste JSX/TSX component snippet..." }),
            h("div", null, h("button", { className: "hg-btn hg-btn-primary", disabled: busy, onClick: runInspect }, t.inspectBtn)),
            snipRes && h("pre", { style: { fontFamily: "var(--hg-mono)", fontSize: 11.5, background: "var(--hg-fill)", padding: "8px 10px", borderRadius: 10, margin: 0, overflowX: "auto" } }, JSON.stringify(snipRes, null, 2))
          )
        )
      );
    }

    function HeaderPill({ onClick }) {
      const [scan, setScan] = useState(null);
      useEffect(() => {
        ensureStyle(); let active = true;
        const load = async () => { try { const res = await apiFetch("/state"); if (active && res?.ok) setScan(res.lastScan); } catch {} };
        load(); const timer = setInterval(load, 15000); return () => { active = false; clearInterval(timer); };
      }, []);
      const cnt = scan?.totalFindings ?? 0;
      const dot = !scan ? "#8e8e93" : cnt > 0 ? "#ff3b30" : "#34c759";
      return h("button", { className: "hg-pill hg-num", onClick, title: "Open Hydration Guard" },
        h("span", { style: { width: 7, height: 7, borderRadius: "50%", background: dot, display: "inline-block" } }),
        h("span", null, scan ? `SSR · ${cnt} bugs` : "SSR · Ready")
      );
    }

    function apply(ctx) {
      const lang = String(ctx?.locale?.current || (typeof navigator !== "undefined" ? navigator.language : "zh")).toLowerCase().startsWith("zh") ? "zh" : "en";
      const wrap = () => () => h(ErrorBoundary, null, h(HydrationGuardPanel, { defaultLang: lang }));
      try {
        ctx.slots?.inject?.("main", function* () { yield ctx.slots.register({ name: "main", key: PANEL_ID }, wrap()); });
        ctx.slots?.inject?.("sidebar.panellist", () => ctx.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 61, label: () => "Hydration Guard" }, () => h(DualPaneIcon, { size: 18 })));
      } catch {}
      try {
        ctx.effect?.(() => ctx.sidebarRightTabs?.register?.({
          id: SIDE_ID, kind: SIDE_ID, priority: "extension", title: () => "Hydration Guard",
          guide: [{ id: "hydrationguard", order: 51, title: () => "Hydration Guard", description: () => "SSR Hydration & RSC Boundary Scanner" }],
        }), "dsh-hydration-guard: side tab");
        ctx.slots?.inject?.("sidebar.right.pane.tab", () => ctx.slots.register({ name: "sidebar.right.pane.tab", key: SIDE_ID }, wrap()));
        ctx.slots?.inject?.("conversation.session.header.utilities", () => ctx.slots.register({ name: "conversation.session.header.utilities", id: "dsh-hydration-guard-hdr", order: 33 }, () =>
          h(HeaderPill, { onClick: () => ctx.sidebarRight?.open?.({ kind: SIDE_ID }) || ctx.layout?.openPanel?.(PANEL_ID) })
        ));
      } catch {}
    }

    return { apply, inject: ["slots", "locale", "sidebarRightTabs", "sidebarRight", "layout"] };
  },
});
