# Manual duplex flip help: completion summary

## Work

- Added a shared accessible help button and native dialog to Create PDF and PDF Preview.
- The button follows saved print mode and output format. The PDF handoff includes the duplex mode.
- Added a short 180-degree long-edge flip animation, Replay control, keyboard support, focus return, and still diagrams for reduced motion.
- Added manual-feed test instructions and printer-feed guidance.
- Extended the PDF settings Electron smoke test for front-only PDFs, duplex PDFs, PNG output, cancelled settings, preview without a duplex handoff, Replay, keyboard use, focus return, and reduced motion.

## Verification

- `npm test`: passed, 220 tests.
- `npm run test:pdf-settings-ui`: passed.
- `npm run build:css`: passed.
- Physical printing was not available. The back-page alignment and feed direction still need a two-page print trial on a manual-feed printer.
- Printer reload guidance follows [HP's manual duplex instructions](https://support.hp.com/us-en/document/ish_2486497-2193233-16).
