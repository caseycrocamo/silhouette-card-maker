# Plan Completion Report

## 1. Blind Spots Analysis

- The macOS signing settings and the release note dependencies both changed the GUI package manifest. The merged manifest contains both changes. A clean dependency install succeeded.
- The PDF help follows saved settings and the generated file’s duplex mode. Its reduced-motion view hides Replay and keeps the front and back diagrams available.
- The updater’s Markdown and HTML both pass through a parser that cannot load resources. Both views build the permitted elements from scratch. Links open in the system browser through a validated HTTPS action.

## 2. Completion Status

| Plan | Status |
| --- | --- |
| MTG selector scroll | **Completed.** |
| Apple silicon DMG | **Partial.** The signing, notarization, and verification workflow is in place. The repository has no Actions signing secrets. A signed candidate, Finder installation tests, and patch publication remain pending. |
| Manual duplex help | **Completed.** A physical alignment check remains open. |
| Release notes | **Completed.** |

## 3. Test Coverage

- The integrated Node suite passed all 223 tests. The Python GUI backend suite passed 299 tests and 24 nested checks.
- The printing selector, card list layout, PDF settings, and update UI Electron tests passed. They cover scroll and focus restoration on both layouts, duplex help visibility and keyboard controls, reduced motion, and safe rendering of both note formats.
- `npm run dev` opened the integrated app on the M1. The development window is running.
- The macOS release workflow passed its syntax checks. The native verifier rejected the published 1.6.0 arm64 DMG because it lacks a Developer ID signature. A successful notarization and first launch still need a signed candidate.
- The existing navbar smoke fails on the wordmark assertion. Its fixture expects `Silhouette`, while the main branch already displays `SCM`.

## 4. Action Items

1. Configure the Apple signing and notarization secrets in GitHub Actions. Build a candidate and verify clean and replacement installs on Apple silicon and Intel before publishing the patch.
2. Run a two-page manual duplex print on a physical printer to confirm the feed direction and back-page alignment.
