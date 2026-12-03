"use strict";

function initManualDuplexHelp(button) {
  if (!button) return;
  const dialog = document.createElement("dialog");
  dialog.id = "manualDuplexHelpDialog";
  dialog.className = "manual-duplex-dialog";
  dialog.setAttribute("aria-labelledby", "manualDuplexTitle");
  dialog.innerHTML = `
    <div class="manual-duplex-header">
      <h2 id="manualDuplexTitle">Manual double-sided printing</h2>
      <button type="button" class="paper-button paper-button--icon" data-duplex-close aria-label="Close help">×</button>
    </div>
    <div class="manual-duplex-content">
      <div class="duplex-stage" aria-hidden="true">
        <div class="duplex-scene">
          <div class="duplex-sheet duplex-sheet--front"><span class="duplex-orientation-mark">TOP</span><span class="duplex-face-label">Front</span><span class="duplex-long-edge"></span></div>
          <div class="duplex-sheet duplex-sheet--back"><span class="duplex-orientation-mark">TOP</span><span class="duplex-face-label">Back</span><span class="duplex-long-edge"></span></div>
        </div>
      </div>
      <div class="duplex-stills" aria-label="Flip the sheet over a long edge">
        <div class="duplex-still"><div class="duplex-still-sheet"><span class="duplex-orientation-mark">TOP</span><span>Front</span><i></i></div><span>1. Front</span></div>
        <div class="duplex-still"><div class="duplex-still-sheet duplex-still-sheet--back"><span class="duplex-orientation-mark">TOP</span><span>Back</span><i></i></div><span>2. Back after the flip</span></div>
      </div>
      <p class="duplex-screen-reader" aria-live="polite">The front faces you. Turn the sheet 180 degrees over a long edge to see the back.</p>
      <div class="manual-duplex-instructions">
        <p>For a manual test, print page 1 at actual size. Turn the sheet over a long edge, reload it, then print page 2 on the blank side. Keep the same print orientation and scale for both passes.</p>
        <p>The printed face and leading edge depend on your printer. Follow its reload instructions, or mark a test sheet to check the feed direction before you print a batch.</p>
      </div>
    </div>
    <footer class="manual-duplex-footer">
      <button type="button" class="paper-button paper-button--compact" data-duplex-replay>Replay</button>
      <button type="button" class="paper-button paper-button--compact" data-duplex-close>Close</button>
    </footer>`;
  document.body.append(dialog);
  const replay = dialog.querySelector("[data-duplex-replay]");
  let opener = null;
  const closeAndRestore = () => {
    const returnFocus = opener;
    dialog.close();
    dialog.classList.remove("is-animating");
    setTimeout(() => returnFocus?.focus(), 0);
    opener = null;
  };
  const start = () => {
    dialog.classList.remove("is-animating");
    void dialog.offsetWidth;
    dialog.classList.add("is-animating");
  };
  button.addEventListener("click", () => {
    opener = button;
    dialog.showModal();
    start();
    replay.focus();
  });
  dialog.querySelectorAll("[data-duplex-close]").forEach((close) =>
    close.addEventListener("click", closeAndRestore),
  );
  replay.addEventListener("click", start);
  dialog.addEventListener("close", () => {
    dialog.classList.remove("is-animating");
    const returnFocus = opener;
    opener = null;
    setTimeout(() => returnFocus?.focus(), 0);
  });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeAndRestore();
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeAndRestore();
      return;
    }
    if (event.key !== "Tab") return;
    const controls = [...dialog.querySelectorAll("button:not(:disabled), a[href]")];
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
}

window.addEventListener("DOMContentLoaded", () =>
  initManualDuplexHelp(document.getElementById("manualDuplexHelp")),
);
