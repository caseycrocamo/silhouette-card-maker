"use strict";
function canChangePrinting(state, entry) {
  return ["ready", "partial", "error"].includes(state.status) && entry.status === "ready" && Boolean(entry.printing);
}

function createController({ adapter, onChange = () => {}, onDraft = () => {} }) {
  let generation = 0;
  let viewSequence = 0;
  const edits = new Map();
  const pendingPrintings = new Map();
  const state = { entries: [], errors: [], warnings: [], status: "empty", draft: "", progress: null, entriesStale: false };
  const notify = () => onChange(state);
  const sourceEntry = entry => !entry._sourceCaptured ? entry :
    { ...entry, setCode: entry._sourceSetCode, number: entry._sourceNumber };
  const baseIdentity = entry => entry._sourceIdentity || (adapter.identity ? adapter.identity(sourceEntry(entry)) : String(entry.id ?? entry.name ?? ""));
  const entryEditKey = (identity, entry) => `${identity}\u001f${entry._sourceOccurrence ?? 0}`;
  const identify = entry => entryEditKey(baseIdentity(entry), entry);
  const matches = (a, b) => (a._sourceOccurrence === undefined || b._sourceOccurrence === undefined || a._sourceOccurrence === b._sourceOccurrence) &&
    (adapter.matches ? adapter.matches(sourceEntry(a), sourceEntry(b)) : baseIdentity(a) === baseIdentity(b));
  const samePrinting = (a, b) => Boolean(a?.id === b?.id && a?.setCode === b?.setCode &&
    a?.number === b?.number && a?.faces?.length && a.faces.length === b?.faces?.length &&
    a.faces.every((face, index) => face.url === b.faces[index].url && face.previewUrl === b.faces[index].previewUrl));

  function replaceDraft(text) {
    state.draft = text;
    onDraft(text);
    notify();
  }
  function dirty(text, { retainEntries = false } = {}) {
    generation++;
    state.draft = text;
    state.status = text.trim() ? "dirty" : "empty";
    retainEntries = retainEntries && Boolean(text.trim());
    state.entriesStale = retainEntries && state.entries.length > 0;
    if (!retainEntries) {
      state.entries = [];
      pendingPrintings.clear();
    }
    edits.clear();
    state.errors = [];
    state.warnings = [];
    state.progress = null;
    onDraft(text);
    notify();
  }
  function stale() {
    generation++;
    state.status = state.draft.trim() ? "dirty" : "empty";
    state.entriesStale = state.entries.length > 0;
    state.progress = null;
    notify();
  }

  function reconcile(incoming, previous, { preserveEdits = false, keepMissing = false } = {}) {
    const unmatched = new Set(previous);
    const next = [];
    const occurrences = new Map();
    const previousByIdentity = new Map(previous.map(entry => [identify(entry), entry]));
    const exactMatches = new Map();
    incoming.forEach((item, index) => {
      const base = adapter.identity ? adapter.identity(item) : String(item.id ?? item.name ?? "");
      const occurrence = occurrences.get(base) || 0;
      occurrences.set(base, occurrence + 1);
      if (item._sourceOccurrence === undefined) item._sourceOccurrence = occurrence;
      const old = previousByIdentity.get(identify(item));
      if (old && unmatched.delete(old)) exactMatches.set(index, old);
    });
    incoming.forEach((item, index) => {
      let old = exactMatches.get(index);
      if (!old && adapter.matches) {
        for (const candidate of unmatched) {
          if (!matches(candidate, item)) continue;
          old = candidate;
          unmatched.delete(candidate);
          break;
        }
      }
      const edit = preserveEdits ? edits.get(identify(item)) || (old && edits.get(identify(old))) : null;
      const previousPrinting = old?.printing;
      const pendingPrinting = item.printing && pendingPrintings.get(identify(item))?.printing;
      const retainedPrinting = preserveEdits && previousPrinting && item.printing && previousPrinting.id !== item.printing.id
        ? previousPrinting : null;
      const printing = pendingPrinting || edit?.printing || retainedPrinting ||
        (samePrinting(previousPrinting, item.printing) ? previousPrinting : item.printing);
      const entry = old || { viewId: item.viewId || `mtg-view-${++viewSequence}` };
      Object.assign(entry, item, { viewId: old?.viewId || item.viewId || entry.viewId, printing,
        _sourceCaptured: true, _sourceIdentity: baseIdentity(item),
        _sourceSetCode: item._sourceCaptured ? item._sourceSetCode : item.setCode,
        _sourceNumber: item._sourceCaptured ? item._sourceNumber : item.number,
        error: item.error && !printing ? item.error : "", status: item.error && !printing ? "error" : printing ? "ready" : item.status || "loading" });
      if (edit) {
        if (edit.qty === 0) return;
        if (Number.isSafeInteger(edit.qty)) entry.qty = edit.qty;
      }
      next.push(entry);
    });
    if (keepMissing) next.push(...unmatched);
    return next;
  }

  async function search(text = state.draft, retry = false) {
    const token = ++generation;
    const previousEntries = [...state.entries];
    const previousErrors = state.errors;
    const keepExisting = Boolean(adapter.identity) || state.entriesStale;
    const previousResults = keepExisting ? previousEntries.map(entry => ({ ...entry })) : [];
    const preserveEdits = retry && adapter.preserveResolvedOnRetry && text === state.draft;
    const staged = new Map();
    if (!preserveEdits) edits.clear();
    state.draft = text;
    state.status = "loading";
    state.progress = null;
    if (!retry) state.errors = [];
    notify();
    try {
      const parsed = retry && !adapter.reimportOnRetry
        ? { entries: previousEntries, errors: previousErrors }
        : await adapter.parse(text, { isCurrent: () => token === generation, onProgress: progress => {
          if (token !== generation) return;
          if (progress.reset) staged.clear();
          for (const item of progress.entries || []) {
            const rowIndex = progress.rowIndex ?? staged.get(item.id)?.rowIndex ?? staged.size;
            staged.set(item.id, { item, rowIndex });
          }
          const incoming = [...staged.values()].sort((a, b) => a.rowIndex - b.rowIndex).map(({ item }) => item);
          const prior = keepExisting || (state.progress && !progress.reset) ? state.entries : [];
          state.entries = reconcile(incoming, prior, { preserveEdits, keepMissing: keepExisting });
          state.progress = { completed: progress.completed, total: progress.total,
            ready: incoming.filter(item => (item.printing || item.status === "ready") && !item.error && !item.token).length };
          if (progress.errors) state.errors = progress.errors;
          notify();
        } });
      if (token !== generation) return;
      const incoming = parsed.entries || [];
      if (!incoming.length && parsed.errors?.length && previousResults.length) {
        state.entries = previousResults;
        state.errors = parsed.errors;
        state.warnings = parsed.warnings || [];
        state.progress = null;
        state.entriesStale = true;
        state.status = "error";
        notify();
        return;
      }
      const prior = keepExisting || state.progress ? state.entries : [];
      state.entries = reconcile(incoming, prior, { preserveEdits });
      state.errors = parsed.errors || [];
      state.warnings = parsed.warnings || [];
      state.entriesStale = false;
      notify();

      const resolved = new Map();
      for (const entry of state.entries) {
        if (entry.status === "ready") continue;
        try {
          const identity = JSON.stringify([entry.printing?.id, entry.name, entry.setCode, entry.number]);
          if (!resolved.has(identity)) resolved.set(identity, Promise.resolve().then(() => adapter.resolve(entry)));
          const printing = await resolved.get(identity);
          if (token !== generation) return;
          entry.printing = printing;
          entry.error = "";
          entry.status = "ready";
        } catch (error) {
          if (token !== generation) return;
          entry.error = error.message;
          entry.status = "error";
        }
        notify();
      }
      if (token !== generation) return;
      state.progress = null;
      state.status = state.entries.some(e => e.status !== "ready") ? "error"
        : state.errors.length && adapter.allowPartial ? "partial"
          : state.errors.length ? "error" : state.entries.length ? "ready" : "empty";
      if (state.status === "ready" || state.status === "partial") {
        state.draft = adapter.serialize(state.entries);
        onDraft(state.draft);
      }
      if (state.status === "ready" || state.status === "empty") pendingPrintings.clear();
      notify();
    } catch (error) {
      if (token !== generation) return;
      state.errors = [{ message: error.message }];
      state.progress = null;
      if (previousResults.length) state.entries = previousResults;
      state.entriesStale = keepExisting && state.entries.length > 0;
      state.status = "error";
      notify();
    }
  }

  function applyPrinting(entry, printing, expectedPrinting) {
    if (!canChangePrinting(state, entry) || !state.entries.includes(entry) ||
      (expectedPrinting && entry.printing !== expectedPrinting) || !printing?.setCode || !printing.number || !printing.faces?.length) return false;
    if (entry._sourceIdentity === undefined) {
      entry._sourceCaptured = true;
      entry._sourceSetCode = entry.setCode;
      entry._sourceNumber = entry.number;
      entry._sourceIdentity = adapter.identity ? adapter.identity(entry) : String(entry.id ?? entry.name ?? "");
    }
    const key = identify(entry);
    if (state.status !== "ready") {
      // Failed results can omit draft lines. Keep the choice for the next search.
      const choice = pendingPrintings.get(key) || {};
      choice.printing = printing;
      pendingPrintings.set(key, choice);
      if (adapter.identity && !entry.token) {
        const exact = adapter.identity({ ...sourceEntry(entry), setCode: entry.printing.setCode, number: entry.printing.number });
        const exactKey = entryEditKey(exact, entry);
        if (!state.entries.some(other => other !== entry && identify(other) === exactKey)) {
          pendingPrintings.set(exactKey, choice);
        }
      }
    }
    entry.printing = printing;
    entry.setCode = printing.setCode;
    entry.number = printing.number;
    edits.set(key, { ...edits.get(key), printing });
    if (state.status === "ready") {
      state.draft = adapter.serialize(state.entries);
      onDraft(state.draft);
    }
    notify();
    return true;
  }
  function changeQuantity(entry, delta) {
    if (state.entriesStale || state.errors.length || !["ready", "partial", "error"].includes(state.status) || !state.entries.includes(entry) || ![-1, 1].includes(delta)) return false;
    const quantity = entry.qty + delta;
    if (!Number.isSafeInteger(quantity) || quantity < 0) return false;
    const key = identify(entry);
    edits.set(key, { ...edits.get(key), qty: quantity });
    if (quantity === 0) state.entries = state.entries.filter(item => item !== entry); else entry.qty = quantity;
    state.status = state.entries.some(item => item.status !== "ready") ? "error" : state.entries.length ? "ready" : "empty";
    state.draft = adapter.serialize(state.entries);
    onDraft(state.draft);
    notify();
    return true;
  }
  return { state, dirty, stale, search, applyPrinting, changeQuantity, replaceDraft,
    canExport: () => Boolean(!state.entriesStale && state.entries.length &&
      (state.status === "ready" || (adapter.allowPartial && state.status === "partial"))),
    cancel: () => generation++ };
}
module.exports = { canChangePrinting, createController };
