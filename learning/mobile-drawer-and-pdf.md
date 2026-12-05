# Mobile drawer, editing from a plan, PDF export

- **Drawer:** a panel that slides in over the page from the side. On phones the sidebar is a drawer: `position: fixed`, pushed off screen with `transform: translateX(-100%)`, and the `open` class moves it back. The dark **backdrop** behind it closes it when tapped.
- **Media query:** CSS that only applies in some situations, like `@media (max-width: 800px)` (narrow screens) or `@media print` (printing).
- **Print stylesheet:** the `@media print` rules hide the app's buttons and editor and show only `PrintSheet`. "Export PDF" calls `window.print()`, and the browser's print dialog saves it as a PDF.
- **Who can edit a drill:** anyone on the drill's team. The server already allowed it; the plan page just had no button.
