# Unify the MTG printing selector and update deck results in place

## Summary

Use the URL import’s card controls for Simple and the other MTG imports. Keep one MTG result grid and one printing drawer. When the deck text changes, keep the last results visible while the user edits and searches. Then add, remove, or update the affected cards in place.

## Current behavior

- URL imports fetch deck metadata and then send the same card lookup request as Simple. All MTG formats already use the same result grid. The page supplies the `+` and `−` buttons only for URL imports. A Scryfall-backed result can already open the same printing drawer from any format.
- Typing in the editor calls `dirty()`, which clears the results. The worker’s initial progress event also clears the list. During the URL fetch, the page can pass a new display-state object on each update, which causes the grid to discard its existing nodes.
- The grid keeps a row when its entry and printing objects are the same. A fresh lookup can return equivalent objects with new references. The worker assigns IDs by row position, so inserting a line can give an existing card a different ID.

## Implementation

1. **Share the MTG card controls.** Pass the same quantity handler to the result grid for Simple, URL, CubeCobra CSV, Scryfall JSON, and MPCFill XML. Keep URL draft restoration and reset behavior in the page’s URL flow. Use the existing shared `paper-button` controls in the grid for `+`, `−`, Flip card, and the clickable Change printing image. Route every eligible Scryfall result through `openPrintingSelector()` and `applyPrinting()`. Keep quantity and face controls available for applicable custom-image rows. After checking callers, remove the unused MTG set-only dropdown path and its adapter and controller methods. The existing drawer supplies search, sort, previews, pagination, Apply, and Cancel.

2. **Keep results visible during a deck edit and refresh.** Give the controller a way to mark an existing MTG draft stale and retain its displayed entries. Use it for edits to the current deck, while keeping the clear operation for a blank deck, a different import source or format, and initial load. Close the drawer and invalidate pending work on edits. Disable quantity changes, printing changes, and exports until results match the draft. Search stays explicit. Stage the incoming worker results per search generation. Treat a progress reset as the start of that staging area, then reconcile incoming cards into the visible grid. Remove cards that are absent from the completed result once the refreshed list is known. Keep the current error and retry behavior, and use the existing generation guard to reject stale progress and completions.

3. **Reuse card and image nodes across updates.** Keep the grid mounted across progress and status changes. Reconcile existing rows by card source identity, with an occurrence index for duplicate lines. Include the explicit set and collector number when present, and use the custom image or slot provenance and token identity where applicable. Account for Simple and URL drafts that add the resolved set and number when they serialize. Exclude quantity from the match and avoid relying on the worker’s positional row IDs. Patch quantity, metadata, and button state on the existing row. Preserve the loaded image and selected face if the printing and image source are equivalent. When a printing changes, update that row’s image and face controls. Bind click handlers to the current entry so a reused row can never act on a removed or replaced entry. Keep focus on the active control when possible and use the URL flow’s neighboring-row focus behavior after a removal. Let the drawer restore focus after Apply.

4. **Use the edited entries for the draft and export.** Continue writing quantities and exact set and collector numbers into the Simple and converted URL drafts. Preserve the original structured source for the editor and retry. Keep structured quantity, removal, and printing edits in the current deck state, and reapply them to matched rows on retry of the same source. Clear those edits when a different source is loaded. Use the current entries for PDF export, including custom backs and repeated MPCFill slots. Keep the existing structured text export format. If the controller rejects a stale or invalid Apply, pass that failure to the drawer so it can show its existing error state.

Implement steps 1 and 2 before completing row reconciliation. Verify draft and export behavior after the shared controls and grid updates work together.

## Relevant files

- [Card List page](/Users/braeburn/repos/silhouette-card-maker/GUI/CardList/decklist.js) for editor input, URL handoff, shared control wiring, and focus after a quantity change.
- [Card List controller](/Users/braeburn/repos/silhouette-card-maker/GUI/shared/cardList/controller.js) for `dirty()`, `search()`, `applyPrinting()`, `changeQuantity()`, and export readiness.
- [Result grid](/Users/braeburn/repos/silhouette-card-maker/GUI/shared/cardList/resultsGrid.js) for the row cache, image preview, and card controls.
- [Printing selector](/Users/braeburn/repos/silhouette-card-maker/GUI/MagicTheGathering/printingSelector.js) for the existing drawer and Apply flow.
- [Import adapter](/Users/braeburn/repos/silhouette-card-maker/GUI/CardList/adapters/mtgImport.js), [MTG adapter](/Users/braeburn/repos/silhouette-card-maker/GUI/CardList/adapters/mtg.js), and [MTG worker](/Users/braeburn/repos/silhouette-card-maker/plugins/gui_adapters/mtg.py) for source formats, exact printing data, progress, and export.
- [Shared button factory](/Users/braeburn/repos/silhouette-card-maker/GUI/shared/button.js) and [shared button styles](/Users/braeburn/repos/silhouette-card-maker/GUI/styles/tailwind.css) for all card controls.

## Verification

- Extend the URL and MTG import Electron smoke tests to compare controls on equivalent URL, Simple, and structured cards. Verify that `+` and `−` change the copy count, clicking art opens the same drawer, Flip card works independently, and custom art has no printing trigger. Cover each structured path with fixtures, including repeated MPCFill slots and custom backs.
- Save references to the result grid and to an unchanged card’s row and image in an Electron test. Edit a quantity in the text, insert a card before an existing card, then search with delayed worker progress. Assert that the same grid, row, image, and flipped face survive and the image does not load again. Verify final order, duplicate lines, removals, and disabled actions while results are stale. Check an empty draft, a failed search, and a second edit before the first search finishes.
- Apply a same-set variant and verify that only the target card updates, focus returns to its trigger, and the exact printing and copy count reach the draft and PDF image plan. Check a structured retry with a removal and a manual selection, and check the URL reset flow. Use the existing selector smoke test for keyboard access, paging, image cache reuse, and cancellation.
- Run `npm test`, `npm run test:mtg-url-ui`, `npm run test:mtg-imports-ui`, `npm run test:printing-selector-ui`, and `npm run test:card-list-ui`.

## Scope decisions

- The list that stays visible is the card result grid beside the deck editor. The modal printing drawer still closes when the deck text changes, which invalidates a pending choice for the old draft.
- Structured card edits apply to the open deck, retries of the same source, and PDF export. The plan keeps the current source text and structured text export behavior.
