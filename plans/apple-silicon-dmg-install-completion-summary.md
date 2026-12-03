<!-- cspell:ignore blockmap notarization notarized notarize stapler -->
# Apple silicon DMG install completion

## Work

- Enabled Developer ID signing, hardened runtime, Gatekeeper assessment, and required notarization in the pinned electron-builder 24 configuration. Enabled DMG signing.
- Added macOS workflow steps to require certificate and App Store Connect secrets, stage them in runner temporary files, notarize and staple each DMG, refresh an existing DMG blockmap, and verify artifacts before upload.
- Added native artifact checks for the DMG and ZIP, signing identity and team, tickets, Gatekeeper, Applications shortcut, app architecture, and signatures and architectures of bundled workers.
- Documented repository secret setup and candidate qualification steps. Added release tests for macOS build settings and workflow requirements.

## Validation

- `npm --prefix GUI run test:release`: passed, 10 tests.
- `npm test`: passed, 222 tests.
- CSpell check for `GUI/README.md`: passed.
- Did not run `npm run dev`; the integration lead will run it on the integrated branch.

## Qualification gaps

- The repository has no Actions secrets. A signed and notarized candidate cannot be built until the Developer ID certificate and App Store Connect API key secrets are configured.
- No signed artifact was available for macOS Gatekeeper or Finder installation checks. Qualify the candidate on Apple silicon and Intel hardware before tagging a release.
