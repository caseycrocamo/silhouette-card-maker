# Silhouette Card Maker 1.7.0

December 4, 2026

## Card previews and PDF setup

- Show thumbnails first, then switch to print-quality images in the MTG card list and the selected printing preview.
- Reuse cached print images when you select **Next: Create PDF**. Save valid PNG files directly and download missing images as needed.
- Return to the same card list position when you use a printing or close the selector.
- Open manual double-sided printing help from Create PDF or PDF Preview. The portrait animation uses numbered cards to show how the two sides line up after a flip.

## Downloads and updates

- Package ad hoc signed apps for Apple silicon and Intel. macOS can ask for manual approval on first launch.
- Show formatted release notes in Settings and the update prompt.

# Silhouette Card Maker 1.6.0

November 28, 2026

## Faster Magic: The Gathering imports

- Look up initial printings in batches and load cards in parallel. Show results as they become available and keep them in deck order.
- Reuse cached cards across deck edits. Keep existing results visible during a refresh and preserve the selected face for cards that stay in the list.
- Load small front previews for nearby cards. Load back previews when you select **Flip card**.
- Fetch full-resolution images for PDF export. Reuse each downloaded image for all copies of the same printing.

## Shared printing controls

- Use the same copy buttons and printing selector in Simple, URL, CSV, JSON, and XML imports. Custom image cards keep their copy and face controls.
- Change the printing of a resolved card as soon as a search finishes, even if other cards failed. Keep the deck text and apply the choice when the repaired list loads.

# Silhouette Card Maker 1.5.0

November 23, 2026

## Card imports

- Use **Simple (recommended)** for plain card lists and text exports from Arena, MTGO, Archidekt, Deckstats, and Moxfield. Keep CSV, JSON, XML, and URL imports available.
- Convert URL decks to Simple card lists, then use the same card loader, image source, token handling, and deck cache. Edit the imported text directly.
- Choose whether to include maybeboard, sideboard, and tokens before fetching a URL. All three start unchecked for a new URL.
- Give Archidekt board tags priority over strategy tags. Exclude unchecked optional boards even when their cards also have tags such as Ramp or Draw. Keep token-making cards in the main deck.
- Show a loading count and card images as each card finishes. Keep loaded images in place as more results arrive.
- Add network timeouts, reuse image connections, and download images directly from the URLs supplied by Scryfall when possible.

## Card list interface

- Add **+** and **−** controls to URL imports. Update the list text and export counts when quantities change. Remove a card when its last copy is removed.
- Save imported list edits in the current session. Restore the source list or load another URL without changing the deck website.
- Fit the deck list text area to its contents, capped at the results panel's height on wide screens.
- Keep card images and the selected face in place when copy counts change. Place **Flip card** over the image's bottom-right corner.
- Show completed counts as **99 unique cards · 100 total cards**.
- Center game-option menus on their controls, use consistent text styles, and shorten the navbar wordmark to **SCM**.

## Development and checks

- Run current Python sources during local development, even when older worker executables are present. Keep packaged apps on bundled workers.
- Start development without rebuilding executables or installing packages. Build CSS before Electron starts and report startup failures.
- Add checks for URL section choices, whole-deck cache reuse, streaming progress, saved edits, image stability, and editor sizing.

# Silhouette Card Maker 1.4.1

November 11, 2026

## Interface improvements

- Keep navigation labels visible, with numbered steps and check badges for earlier stages.
- Open Templates and Settings in a sidebar below 1280 pixels. The hamburger changes to an X, and a dotted edge sweeps across the navbar to clear it.
- Use a faster wipe that matches the page background. Respect reduced-motion settings.
- Add space around dotted connectors, including at smaller widths.
- Keep page content and update notices below the navbar.

## Fixes

- Preserve the saved game when a Card List link contains an unknown game value.
- Restore keyboard focus and page scrolling when the sidebar closes.

# Silhouette Card Maker 1.4.0

November 11, 2026

## Features

- Import cards from 22 game groups through one game picker. Choose deck formats, image sources, scenario modes, and print setup in the options popup.
- Import MTG decks from CLI-supported text formats, deck URLs, CSV, JSON, and XML files. Preserve custom images, card quantities, and paired fronts and backs.
- Apply MTG printing preferences for sets, language, showcase and extra artwork, Universe Beyond cards, and related tokens. Keep manual printing choices and retry failed rows.
- Generate DXF cutting templates with named or custom sizes, page orientation, corner radii, and borderless layouts. Batch generation supports progress, cancellation, and layout optimization.
- Save custom sizes and layouts for PDF creation and calibration without restarting the app.
- Convert DXF templates with Silhouette Studio on Windows. Tools provides prompts, progress, stop controls, and calibration reuse. This feature requires an installed copy of Silhouette Studio.
- Set saved or per-run printer offsets, rotation, PPI, and output paths. Generate calibration sheets for selected paper sizes, including custom sizes.
- Generate MTG text-translation PDFs from pasted Markdown or a file. Select paper sizes from the shared catalog and preserve quality zero for lossless output.

## Interface and reliability

- Keep all three navigation labels visible, with numbered steps and check badges for earlier stages.
- Use a compact sidebar for Templates and Settings below 1280 pixels. The menu icon changes to an X, and a dotted edge wipes the navbar away when the sidebar opens. Respect reduced-motion settings.
- Keep page content and update notices below the navbar, and add space around the dotted step connectors at narrow widths.
- Preserve the saved game when a Card List link contains an unknown game value.
- Open game options from bundled metadata without waiting for Python startup.
- Keep card selection focused on the deck and previews. Hide filename captions on PDF creation previews.
- Preserve successful imports, quantities, source files, custom image provenance, and paired cards when retrying errors.
- Wait for active jobs and worker cleanup before quitting or installing an update.
- Use Piltover Archive for Riftbound name lookup and correct Sorcery HTTP session handling.
- Preserve UTF-8 translation input and output paths on Windows, including names outside the active console character set.
- Bundle native workers so the installed app does not need a local Python installation.

## Testing and builds

- Use mocked card-provider responses in automated tests. Reject unmocked network access.
- Run full source Python tests on Python 3.12–3.15 for pushes and pull requests to main.
- Check frozen imports, templates, PDF creation, calibration, and translation during platform release builds.
- Publish packages only after main CI and platform release checks pass.
- Build Windows x64, Linux x64, macOS Intel, and macOS Apple silicon installers and archives.
- Use Node.js 22 or newer for development and builds.

Windows Studio automation and physical print alignment require checks with the installed application and printer. Automated checks use mock providers and cannot verify third-party service availability.

# Silhouette Card Maker 1.3.0

November 11, 2026

## New features

- Import deck lists from 20 additional game plugin groups. These include Yu-Gi-Oh!, Lorcana, One Piece, Netrunner, Riftbound, and the Arkham Horror and Lord of the Rings LCGs. Available formats, image sources, and scenario choices depend on the game.
- Create DXF cutting templates in Tools. Use named or custom card and paper sizes, corner radii, page orientation, and standard or borderless layouts. Generate missing templates, regenerate all templates, or optimize layouts in a batch with progress and cancellation between files.
- Save custom sizes and optimized layouts in app data. Use the same geometry in PDF creation without changing bundled layout files or restarting the app.
- Set printer rotation, per-run X/Y offsets, PPI, and an output PDF path. Per-run changes leave saved calibration values unchanged.
- Generate calibration sheets for selected paper sizes or all configured sizes, including custom paper sizes.

## Interface changes

- Choose every game from one consistent picker, including Magic: The Gathering and Pokémon.
- Choose the MTG task, deck format, image source, scenario, and print setup in a shared options popup. Use Options on the card-list page to change these choices.
- Open game options from bundled metadata without waiting for Python startup. A local Electron check opened the popup in 11 ms without the card worker.
- Keep the card-list page focused on the deck and card previews.
- Remove filename labels below front, double-sided, and generic-back previews on the Create PDF page.

## Fixes

- Preserve card quantities, source order, paired faces, and separate drafts for each game and format.
- Keep successful cards when part of an import fails. Show errors and warnings, and allow the import to be retried.
- Keep different images and backs for cards that share a name. Pair fronts and backs even when their file extensions differ.
- Match local Lord of the Rings back scans by card name or code.
- Keep current choices when the options popup is canceled. Keep existing card previews when only the print setup changes.
- Include all game plugin modules in packaged workers and use UTF-8 for worker requests on Windows.
- Keep template batches inside the update job lock so an update cannot interrupt a batch between files.
- Store default offset output in a writable folder and preserve drafts saved by earlier versions.

## Validation

Local checks cover JavaScript behavior, Python catalog and worker parity, game imports with fixtures, options, printing selection, PDF settings, calibration sheet rendering, and the custom-template-to-PDF workflow. Native macOS arm64 workers and the app bundle were built and opened.

Windows/Linux release packaging, live card-provider checks, physical print alignment, and packaged upgrade checks remain separate release checks. These notes describe the source release; installers are built separately.
