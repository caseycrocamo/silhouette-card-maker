# Restore the MTG card list scroll position after choosing a printing

## Goal

When the printing selector closes, return the user to the same part of the card list. Keep keyboard focus on the card that opened the selector when that control is still available.

## Current behavior

Above 1100 pixels, the open dialog puts `.card-list-page` in a fixed, independently scrolling column. This removes the card list from the document flow and can reset the document scroll position. The selector also calls `focus()` on close, which lets Chromium scroll the card into view. Apply has its own focus path because a card update can replace the original button.

## Implementation

1. In `openPrintingSelector()`, save the originating window’s document scroll coordinates before opening the dialog. Keep them with the selector instance so every opening starts with the current viewport.
2. Route Cancel, Close, Escape, and successful Apply through the same restore step. Close and remove the dialog first so the normal card list layout returns. Find a replacement trigger by its existing ID if Apply replaced the original. Focus the connected, enabled trigger with `preventScroll`, then restore the saved coordinates without smooth scrolling. Restore the scroll position even if the trigger is gone. Let Chromium clamp the coordinates if the list became shorter.
3. Keep failed Apply in the drawer with its current error message. Preserve the existing abort and image cleanup behavior. Verify that retry, search, and deck edits which close the selector still control their own subsequent layout and focus. If restoration must wait for a frame in Electron, limit it to the same page and skip it if a new selector has opened.

## Relevant files

- [Printing selector](/Users/braeburn/repos/silhouette-card-maker/GUI/MagicTheGathering/printingSelector.js) for open, close, Apply, and focus restoration.
- [Card List layout](/Users/braeburn/repos/silhouette-card-maker/GUI/CardList/decklist.css) for the fixed desktop column.
- [Result grid](/Users/braeburn/repos/silhouette-card-maker/GUI/shared/cardList/resultsGrid.js) for trigger IDs and row replacement. [Card List page](/Users/braeburn/repos/silhouette-card-maker/GUI/CardList/decklist.js) for programmatic close paths.

## Verification

- Extend the [printing selector Electron smoke test](/Users/braeburn/repos/silhouette-card-maker/tests/printing-selector-smoke.cjs) with a real MTG results page long enough to scroll well below the top. Record a nonzero scroll position and the relative position of the clicked card. Check Close, Cancel, Escape, and successful Apply, including an Apply that replaces the trigger. Confirm that the viewport returns to its original position within one pixel and that focus returns to the correct card.
- Repeat above and below the 1100-pixel breakpoint. Open a different card from another scroll position to confirm the saved position is fresh. Check that a failed Apply leaves the drawer open and that a deck edit still closes it.
- Run `npm test`, `npm run test:printing-selector-ui`, and `npm run test:card-list-layout-ui`. Run `npm run dev` and leave the verified window open for local testing.
