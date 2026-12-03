# Fix the Apple silicon DMG install

<!-- cspell:ignore codesign spctl blockmaps -->

## Goal

Ship an Apple silicon DMG that an M1 user can download, copy to Applications, and open with the default macOS security settings.

## Findings on the M1

- The downloaded 1.6.0 arm64 DMG matched the SHA-256 digest published by GitHub. `hdiutil verify` passed, and the image mounted with the app and the Applications shortcut in place. The app executable, Electron framework, and bundled executable entrypoints inspected were all arm64. [Version 1.6.0 release](https://github.com/caseycrocamo/silhouette-card-maker/releases/tag/v1.6.0)
- The mounted app had only a linker-generated ad hoc signature with no sealed bundle resources. Both `codesign --verify --deep --strict` and `spctl --assess --type execute` rejected it with `code has no resources but signature indicates they must be present`. Gatekeeper returned the same error for the quarantined 1.6.0 copy in Applications. This confirms a launch blocker after the app is copied.
- The 1.6.0 tag sets `mac.identity` to `null` and disables hardened runtime. The current release workflow checks the build host architecture, and the final verifier checks macOS artifact names. Neither check would catch this signature failure.

## Implementation

1. **Sign the full app.** Use a Developer ID Application certificate and enable hardened runtime for macOS distribution builds. Configure the release workflow to use the certificate and Apple notarization credentials from repository secrets. Verify that Electron helpers, frameworks, and bundled PyInstaller entrypoints are signed as needed before the outer app is sealed. Use only entitlements the packaged app and helpers require. Keep credentials out of files and logs. [Apple code signing and notarization requirements](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution)
2. **Notarize the shipped artifacts.** Produce a signed and notarized app for the ZIP and attach its ticket before making the final archive. Sign and notarize the distributable DMG and attach its ticket. Verify the order of signing, notarization, stapling, and packaging with the pinned Electron Builder version. Generate or refresh any blockmaps from the final bytes. Apply the same macOS steps on the Intel runner. [Apple packaging guidance](https://developer.apple.com/documentation/xcode/packaging-mac-software-for-distribution) · [Apple notarization workflow](https://developer.apple.com/documentation/security/customizing-the-notarization-workflow)
3. **Check the final files before upload.** On each macOS job, verify the DMG, mount it read-only, and check the Applications shortcut, app architecture, and bundled workers. Verify the app’s sealed signature, confirm the Developer ID identity and stapled tickets, and run Gatekeeper assessment. Extract the final ZIP into a temporary directory and check the app there too. Fail the macOS job on any required check before artifacts reach the publish job.
4. **Test a candidate and publish a patch.** Use the manual release workflow to make a signed candidate with the production packaging steps. Download and install it on an M1 before tagging the patch. Follow the repository release process after qualification. Keep the 1.6.0 assets available for diagnosis and direct users to the corrected release.

## Relevant files

- [GUI package configuration](/Users/braeburn/repos/silhouette-card-maker/GUI/package.json) for Electron Builder signing and targets.
- [Release workflow](/Users/braeburn/repos/silhouette-card-maker/.github/workflows/release.yml) for both macOS jobs and the upload gate.
- [Artifact verifier](/Users/braeburn/repos/silhouette-card-maker/scripts/verify-release.js) for the complete release set. Run macOS-specific checks on the native jobs before the existing cross-platform filename check.
- [GUI release documentation](/Users/braeburn/repos/silhouette-card-maker/GUI/README.md) for credential setup and release qualification.

## Verification

- Download the signed candidate in a browser on an M1 with Gatekeeper enabled. Use Finder to mount the DMG and drag the app to Applications. Open the copy from Applications with its quarantine attribute intact. Check a clean install and a replacement of 1.6.0. Confirm that existing user data is available after replacement.
- Generate a PDF and load an MTG card list in the installed app without a local Python runtime. These checks exercise the packaged PDF and card workers under the release signature. Verify the Intel DMG and both ZIPs on their matching architectures.
- Run `npm test` and `npm run dev`. Verify the development window opens and leave it running. Qualify the packaged candidate separately. After publication, confirm the release workflow and main checks passed and that the new release shows all four platform downloads.

## Prerequisite

The release owner needs a Developer ID Application certificate and Apple notarization credentials. Confirm those are available before a signed candidate can pass the release checks.
