# dsh-hydration-guard

Zero-token, zero-dependency SSR hydration mismatch and React Server/Client boundary scanner for **DeepSeek Harness (`dsh`)**.

## Rules Covered / 诊断规则

1. `NON_DETERMINISTIC_SSR_RENDER` (`CRITICAL`): `Math.random()`, `Date.now()`, `new Date()`, `crypto.randomUUID()` during render outside `useEffect` / event handlers.
2. `UNGUARDED_BROWSER_GLOBAL_IN_SSR` (`CRITICAL`): Direct `window.` / `document.` / `localStorage.` / `sessionStorage.` / `navigator.` access without `typeof ... !== "undefined"` or `useEffect`.
3. `ASYNC_CLIENT_COMPONENT` (`CRITICAL`): `async function Component` inside `"use client"` modules.
4. `SERVER_ONLY_IMPORT_IN_CLIENT` (`CRITICAL`): Server-only Node builtins / DB drivers / private `process.env.*` inside `"use client"`.
5. `CLIENT_HOOK_IN_SERVER_COMPONENT` (`HIGH`): `useState`/`useEffect`/hooks in Next.js `app/` components missing `"use client"`.
6. `ILLEGAL_DOM_NESTING_HYDRATION` (`HIGH`): `<p><div>`, `<button><button>`, `<a><a>`, and `<table><tr>` missing `<tbody>`.

```bash
npm run check
```
