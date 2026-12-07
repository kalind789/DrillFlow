# Better phone layout, session preview, own domain

- **Why a page can be wider than the phone:** a grid column of `1fr` is never narrower than its widest child. `minmax(0, 1fr)` says "it may shrink", so a wide table can't widen the whole page.
- **Tap target:** the area a finger can hit. About 44px is comfortable.
- **Zoom on focus:** iPhone Safari zooms in when a field's text is under 16px.
- **`dvh`:** "dynamic viewport height": the screen height not covered by the browser's toolbars.
- **`useSyncExternalStore` and `matchMedia`:** `useIsPhone` lets React ask the same question as a CSS media query, and redraw when the answer changes.
- **Domain:** the address people type (drillflowsoccer.com). **DNS** points it at the host (Vercel).
- **Origin and CORS:** an origin is scheme + host (+ port). `https://drillflowsoccer.com` and `https://www.drillflowsoccer.com` are different origins. The API only answers browsers from the origins listed in `FRONTEND_ORIGIN`.
