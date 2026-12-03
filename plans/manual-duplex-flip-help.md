# Show how to flip a sheet for manual double-sided printing

## Goal

Give users a help button that shows how to turn a sheet over a long edge before printing the back. Put it next to the print mode summary on Create PDF and in the PDF Preview toolbar for a generated double-sided PDF.

## Current behavior

The PDF generator writes front and back pages in pairs. It produces landscape PDF pages even when the card layout uses portrait orientation internally. The README specifies long-edge duplex. For the landscape sheet shown in the guide, the long edges are at the top and bottom.

## Implementation

1. Add a shared icon-size `paper-button` with the accessible name “Manual double-sided printing help.” On Create PDF, show it after settings load when the saved mode is **Fronts and backs** and the output is PDF. Use the existing `sync()` path so changing, saving, and cancelling settings keeps the control in step with the summary. Pass the generated PDF’s duplex mode to the viewer in the existing navigation. Show the same help button in PDF Preview only when that handoff identifies a double-sided PDF.
2. Use one shared native dialog and a short local CSS animation. Show a landscape sheet with an asymmetric orientation mark and a highlighted long edge. Show the Front, turn the sheet 180 degrees around the horizontal axis parallel to that edge, then show the Back. Give the user a Replay button. Stop the animation on close, support Escape and keyboard navigation, and return focus to the help button. Present labeled stills when reduced motion is enabled.
3. Add short instructions next to the animation. For a manual trial, print page 1 at actual size, turn the sheet over a long edge, reload it, and print page 2 on the blank side. Keep the same print orientation and scale on both passes. The printed face and leading edge in the input tray depend on the printer. Tell users to follow their printer’s reload instructions or use a marked test sheet to check the feed direction before printing a batch. [HP manual duplex instructions](https://support.hp.com/us-en/document/ish_2486497-2193233-16)

## Relevant files

- [Create PDF markup](/Users/braeburn/repos/silhouette-card-maker/GUI/CreatePDF/create.html) and [page logic](/Users/braeburn/repos/silhouette-card-maker/GUI/CreatePDF/create.js) for the summary, committed settings, and viewer handoff.
- [PDF Preview markup](/Users/braeburn/repos/silhouette-card-maker/GUI/Utilities/pdf_viewer.html) and [viewer script](/Users/braeburn/repos/silhouette-card-maker/GUI/Utilities/pdf_viewer.js) for the toolbar and generated PDF context.
- [Shared button factory](/Users/braeburn/repos/silhouette-card-maker/GUI/shared/button.js) and [shared styles](/Users/braeburn/repos/silhouette-card-maker/GUI/styles/tailwind.css) for the help and Replay controls.
- [PDF page generation](/Users/braeburn/repos/silhouette-card-maker/utilities.py) and [printing instructions](/Users/braeburn/repos/silhouette-card-maker/README.md) for page order, orientation, and the flip edge.

## Verification

- Extend the [PDF settings smoke test](/Users/braeburn/repos/silhouette-card-maker/tests/pdf-settings-smoke.cjs) to check the help button in both views. Cover printing fronts only, fronts and backs, PNG output, a cancelled change, and opening PDF Preview without a duplex handoff. Check keyboard open and close, focus return, Replay, and the stills under reduced motion.
- Print a two-page sample with asymmetric marks. Follow the guide with a manual-feed printer and confirm that the back aligns and reads in the expected direction. Use a print made with the driver’s long-edge duplex setting as a reference if available.
- Run `npm test`, `npm run test:pdf-settings-ui`, and `npm run dev`. Verify and leave the development window open.
