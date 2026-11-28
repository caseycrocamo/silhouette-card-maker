"use strict";
const { createButton } = require("../button");
const { cancelCardImageLoad, setCardPreviewImage } = require("../cardImages");
const { createLoadingIndicator } = require("../loadingIndicator");
const { canChangePrinting } = require("./controller");
const renderedResults = new WeakMap();

function imageKey(printing) {
  return JSON.stringify((printing?.faces || []).map(face => [face.contentId ?? face.url, face.previewUrl]));
}

function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

function renderResults(container, state, options) {
  const { onPrintingExact, normalizePrinting, onRetry, onQuantity, emptyMessage, canRetryImport } = options;
  const doc = container.ownerDocument;
  const el = (tag, text, className) => {
    const node = doc.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  let view = renderedResults.get(container);
  if (!view || view.grid.parentNode !== container) {
    container.replaceChildren();
    view = { rows: new Map(), messages: el("div"), footer: el("div"),
      grid: el("div", undefined, "grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5") };
    container.append(view.messages, view.grid, view.footer);
    renderedResults.set(container, view);
  }
  view.options = options;
  view.state = state;
  view.messages.replaceChildren();
  view.footer.replaceChildren();
  const grid = view.grid;
  const focusedControl = grid.contains(doc.activeElement) ? doc.activeElement : null;

  const idCounts = new Map();
  for (const entry of state.entries) {
    idCounts.set(entry.id, (idCounts.get(entry.id) || 0) + 1);
  }
  const keys = new Set(state.entries.map(entry => entry.viewId ?? entry.id));
  for (const [key, record] of view.rows) {
    if (!keys.has(key)) {
      if (record.image) cancelCardImageLoad(record.image);
      record.row.remove(); view.rows.delete(key);
    }
  }

  for (const error of state.errors) {
    const message = el("p", `${error.line ? `Line ${error.line}: ` : ""}${error.message}`, "text-red-300 mb-3");
    message.setAttribute("role", "alert");
    view.messages.appendChild(message);
  }
  if (!state.entries.length) {
    view.messages.appendChild(el("p", state.status === "loading" ? "Loading cards…" :
      state.status === "dirty" ? "The list changed. Search again to refresh the cards." :
      emptyMessage || "Enter a deck list to see your cards.", "text-content-light"));
  }

  const editable = !state.entriesStale && ["ready", "partial", "error"].includes(state.status);
  const quantityEditable = editable && !state.errors.length;
  const patchRow = (record, entry) => {
    record.entry = entry;
    const recordId = idCounts.get(entry.id) === 1 ? entry.id : entry.viewId ?? entry.id;
    if (record.controlId !== recordId) {
      record.controlId = recordId;
      record.row.dataset.entryId = String(recordId);
      if (record.add) record.add.id = `quantity-add-${recordId}`;
      if (record.remove) record.remove.id = `quantity-remove-${recordId}`;
      if (record.trigger) record.trigger.id = `change-printing-${recordId}`;
    }
    setText(record.title, `${entry.printing?.name || entry.name} ×${entry.qty}`);
    setText(record.meta, entry.printing
      ? [entry.printing.setCode, entry.printing.number].filter(Boolean).join(" ") || "Image ready"
      : entry.status === "loading" ? "Loading image…" : entry.error || "");
    if (record.add) record.add.disabled = !quantityEditable || !Number.isSafeInteger(entry.qty + 1);
    if (record.remove) record.remove.disabled = !quantityEditable || entry.qty <= 0;
    if (record.trigger) record.trigger.disabled = !canChangePrinting(state, entry);
    if (record.preview) {
      const nextImageKey = imageKey(entry.printing);
      if (record.imageKey !== nextImageKey) {
        record.imageKey = nextImageKey;
        record.face = 0;
        const faces = entry.printing?.faces || [];
        record.image.alt = faces[0]?.name || entry.printing?.name || entry.name;
        if (faces.length) setCardPreviewImage(record.image, faces[0]);
        if (record.flip) record.flip.setAttribute("aria-pressed", "false");
      } else if (record.image && entry.printing?.faces?.length) {
        const face = entry.printing.faces[record.face] || entry.printing.faces[0];
        record.image.alt = face.name || entry.printing.name;
        if (record.imageFailed && record.status === "loading" && editable) setCardPreviewImage(record.image, face);
      }
    }
    record.status = state.status;
    if (record.lowRes) record.lowRes.hidden = !(entry.printing?.width && entry.printing.width < 600);
    if (record.custom) record.custom.hidden = !entry.printing?.custom;
    if (record.token) record.token.hidden = !entry.token;
  };

  state.entries.forEach((entry, index) => {
    const key = entry.viewId ?? entry.id;
    let record = view.rows.get(key);
    const printing = entry.printing;
    const needsPreview = Boolean(printing);
    const needsTrigger = Boolean(printing?.rawCard && !printing.custom && onPrintingExact && normalizePrinting);
    const needsFlip = Boolean(printing?.faces?.length > 1);
    const needsQuantity = Boolean(onQuantity);
    const rebuild = !record || record.hasPreview !== needsPreview || record.hasTrigger !== needsTrigger ||
      record.hasFlip !== needsFlip || record.hasQuantity !== needsQuantity;
    if (rebuild && record) {
      if (record.image) cancelCardImageLoad(record.image);
      record.row.remove(); view.rows.delete(key); record = null;
    }
    if (!record) {
      const row = el("article", undefined, "paper-surface p-3 min-w-0");
      row.dataset.viewId = String(key);
      record = { row, entry, hasPreview: needsPreview, hasTrigger: needsTrigger, hasFlip: needsFlip, hasQuantity: needsQuantity };
      let preview;
      if (needsPreview) {
        preview = el("div", undefined, "card-image-preview");
        const frame = el("div", undefined, "card-image-frame");
        const status = el("div", undefined, "card-image-status");
        const image = el("img");
        image.alt = printing.name;
        image.decoding = "async";
        image.className = "w-full rounded-lg";
        image.addEventListener("imageloadstart", () => {
          record.imageFailed = false;
          image.hidden = true; status.hidden = false; status.replaceChildren(createLoadingIndicator(doc)); frame.setAttribute("aria-busy", "true");
        });
        image.addEventListener("load", () => { image.hidden = false; status.hidden = true; frame.setAttribute("aria-busy", "false"); });
        image.addEventListener("error", () => {
          record.imageFailed = true;
          image.hidden = true; status.hidden = false; status.textContent = "Preview could not load. Search again to reload this image."; frame.setAttribute("aria-busy", "false");
        });
        frame.append(image, status);
        preview.appendChild(frame);
        record.preview = preview; record.image = image; record.imageFrame = frame; record.imageKey = null;
        if (needsTrigger) {
          const trigger = createButton({ size: "image", ariaLabel: `Change printing for ${entry.name}`, onClick: () => {
              const current = record.entry, currentPrinting = current.printing, latest = view.state;
              if (!latest.entries.includes(current) || !canChangePrinting(latest, current) || !currentPrinting?.rawCard) return;
              const { openPrintingSelector } = require("../../MagicTheGathering/printingSelector");
              openPrintingSelector({ card: currentPrinting.rawCard, trigger, onApply: raw => {
                const now = view.state;
                if (record.entry !== current || current.printing !== currentPrinting || !now.entries.includes(current) || !canChangePrinting(now, current)) return false;
                return view.options.onPrintingExact(current, view.options.normalizePrinting(raw), currentPrinting);
              }});
            } }, doc);
          trigger.setAttribute("aria-haspopup", "dialog");
          trigger.setAttribute("aria-describedby", "printingHint");
          trigger.title = `Change printing for ${entry.name}`;
          trigger.appendChild(record.imageFrame);
          preview.prepend(trigger); record.trigger = trigger;
        }
        row.appendChild(preview);
        if (needsFlip) {
          const flip = createButton({ text: "Flip card", size: "compact", ariaLabel: `Flip ${printing.name}`,
            onClick: event => {
              event.preventDefault(); event.stopPropagation();
              const current = record.entry, faces = current.printing?.faces || [];
              if (faces.length < 2) return;
              record.face = (record.face + 1) % faces.length;
              setCardPreviewImage(record.image, faces[record.face]);
              record.image.alt = faces[record.face].name || current.printing.name;
              flip.setAttribute("aria-pressed", String(record.face !== 0));
            } }, doc);
          flip.classList.add("card-image-flip"); flip.setAttribute("aria-pressed", "false");
          preview.appendChild(flip); record.flip = flip;
        }
      }
      record.title = el("h3", undefined, "font-semibold mt-3 break-words");
      row.appendChild(record.title);
      if (needsQuantity) {
        const controls = el("div", undefined, "flex items-center gap-2 mt-3");
        controls.setAttribute("role", "group"); controls.setAttribute("aria-label", `Copies of ${entry.name}`);
        for (const [delta, text, verb] of [[-1, "−", "Remove"], [1, "+", "Add"]]) {
          const button = createButton({ text, size: "icon",
            ariaLabel: `${verb} one copy of ${entry.name}`, disabled: true,
            onClick: () => { const current = record.entry; if (!view.state.entriesStale) view.options.onQuantity(current, delta); } }, doc);
          if (delta === 1) record.add = button; else record.remove = button;
          controls.appendChild(button);
        }
        row.appendChild(controls);
      }
      record.meta = el("p", undefined, "text-sm text-content-light mt-1"); row.appendChild(record.meta);
      record.lowRes = el("p", "Low-resolution source. Check print quality before making a full sheet.", "text-sm text-content-light mt-2"); row.appendChild(record.lowRes);
      record.custom = el("p", "Custom image — printing selection unavailable", "text-sm text-content-light mt-2"); row.appendChild(record.custom);
      record.token = el("p", "Related token", "text-sm text-content-light mt-2"); row.appendChild(record.token);
      view.rows.set(key, record);
    }
    patchRow(record, entry);
    const position = grid.children[index];
    if (position !== record.row) grid.insertBefore(record.row, position || null);
  });
  if (focusedControl?.isConnected && !focusedControl.disabled && doc.activeElement !== focusedControl) {
    focusedControl.focus({ preventScroll: true });
  }

  for (const warning of state.warnings || []) {
    const message = el("p", warning.message || String(warning), "text-sm text-content-light mt-2");
    message.setAttribute("role", "status"); view.footer.appendChild(message);
  }
  if (state.entries.some(e => e.status === "error") && state.status !== "loading")
    view.footer.appendChild(createButton({ text: "Retry failed cards", size: "compact", onClick: onRetry }, doc));
  else if (state.errors.length && canRetryImport && state.status !== "loading")
    view.footer.appendChild(createButton({ text: "Retry import", size: "compact", onClick: onRetry }, doc));
}
module.exports = { renderResults };
