# Render release notes in Settings and the update prompt

## Goal

Show readable headings, lists, emphasis, code, and links in both update surfaces. Keep the prompt compact and the full notes readable in Settings.

## Current behavior

The release workflow publishes Markdown from `RELEASE_NOTES.md`. GitHub REST returns that source in `body`. The installed Electron Updater’s GitHub provider can supply HTML from the release feed when update metadata omits notes. The update service flattens notes to text and caps the payload at 20,000 characters. Settings puts that text in a `<pre>`, and the navbar update prompt puts it in a `<p>` via `textContent`. This displays markup as typed. [GitHub Releases API](https://docs.github.com/en/rest/releases/releases#get-a-release-by-tag-name)

## Implementation

1. **Keep the source format.** Replace `plainNotes()` in the update service with bounded normalization that preserves the format and order of each note. Mark REST notes as Markdown. Handle the updater’s HTML feed notes, plain strings, and versioned arrays. Verify the adapter against the pinned provider and the release workflow’s metadata. If the updater supplies a string without format information, recognize supported HTML markup and use Markdown as the fallback. Keep the current empty-result behavior and input size limit.
2. **Share one renderer.** Render Markdown with a maintained parser. Use a non-browser HTML parser that cannot fetch resources. Construct fresh DOM nodes from an explicit allowlist of headings, paragraphs, lists, inline emphasis, code, line breaks, and links. Construct text with text nodes. Drop scripts, embedded content, remote images, and attributes from the source except the validated link destination. Resolve GitHub-relative links against the release URL. Open approved HTTPS destinations in the system browser through a constrained update IPC action with main-process URL validation. Keep notes from navigating the Electron window.
3. **Use the renderer in both views.** Replace the Settings `<pre>` and banner notes `<p>` with containers that accept block content. Use shared typography and wrap long text and URLs. Keep progress, error, and manual install instructions in their own text elements so the same renderer handles only release notes. Preserve the banner’s scroll limit, actions, and empty-note message. Keep updater availability, download, and install behavior as it is.

## Relevant files

- [Release provider](/Users/braeburn/repos/silhouette-card-maker/GUI/Utilities/releaseProvider.js) and [update service](/Users/braeburn/repos/silhouette-card-maker/GUI/Utilities/updateService.js) for the two sources and their shared state.
- [Settings markup](/Users/braeburn/repos/silhouette-card-maker/GUI/Settings/settings.html), [Settings renderer](/Users/braeburn/repos/silhouette-card-maker/GUI/Settings/settings.js), and [navbar update banner](/Users/braeburn/repos/silhouette-card-maker/GUI/shared/navbar.js) for the two rendering sites.
- [Update controls](/Users/braeburn/repos/silhouette-card-maker/GUI/shared/updateControls.js) and [update IPC](/Users/braeburn/repos/silhouette-card-maker/GUI/Utilities/updateIpc.js) for the trusted sender check and browser handoff.

## Verification

- Extend the [update service tests](/Users/braeburn/repos/silhouette-card-maker/tests/updateService.test.js) with HTML, Markdown, plain text, a versioned array, empty notes, and an oversized input. Check that source order and payload limits survive normalization.
- Extend the [Electron update smoke test](/Users/braeburn/repos/silhouette-card-maker/tests/update-ui-smoke.cjs) to assert rendered elements in Settings and the banner for both formats. Include malformed markup, a note with encoded entities, and the existing fixture containing a remote image with an event handler. Verify that disallowed elements and attributes are absent, no resource loads from note content, safe links use the browser action, and invalid links are inert. Keep the narrow-window, long-note, and update action checks.
- Exercise the new URL validation in [update IPC tests](/Users/braeburn/repos/silhouette-card-maker/tests/updateIpc.test.js). Run `npm test`, `node GUI/node_modules/electron/cli.js tests/update-ui-smoke.cjs`, and `npm run dev`. Verify and leave the development window open.
