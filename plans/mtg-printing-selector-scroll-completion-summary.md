# MTG printing selector scroll restoration

## Changes

- Save the page scroll coordinates when the selector opens.
- On Cancel, Close, Escape, and successful Apply, remove the dialog before returning focus to the connected, enabled trigger and restoring the page scroll.
- Resolve the trigger by ID after Apply so a replacement control receives focus.
- Let programmatic closes preserve their caller's requested focus without restoring the selector's saved viewport.
- Extend the Electron smoke test with a 36-card MTG results page at 1536px and 1024px. It checks scroll and card position, focus, each user close path, fresh positions, and Apply that rebuilds the trigger.

## Verification

- `npm run build:css` — passed.
- `npm run test:printing-selector-ui` — passed.
- `npm test` — 220 passed.
- `npm run test:card-list-layout-ui` — passed.
- `npm run dev` was not run; the integration lead will run it on the integrated branch.
