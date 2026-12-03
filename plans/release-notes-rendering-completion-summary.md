# Release notes rendering completion summary

Implemented bounded release note normalization for GitHub REST Markdown and updater HTML, strings, and versioned note arrays. Both Settings and the navbar prompt use one renderer that parses without browser resource loading and copies only allowed nodes into the DOM. The renderer also accepts older raw string payloads. Links use local fragment targets and a trusted update IPC action that validates HTTPS destinations in the main process; failed browser handoffs are caught in the renderer.

Added regression coverage for the normalized payload, Markdown and HTML rendering, malformed markup, encoded entities, remote image and event removal, link validation, and both update surfaces. The Electron smoke run confirmed the remote image URL was not requested.

Checks passed:

- `npm test` — 221 tests passed.
- `node GUI/node_modules/electron/cli.js tests/update-ui-smoke.cjs` — passed.
- `npm run build:css` — passed.

The integrated development window will be started by the team lead after merging this worktree.
