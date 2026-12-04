"use strict";

function initManualDuplexHelp(button) {
  if (!button) return;
  const faces = [
    { side: "front", label: "Front", cards: [1, 2, 3, 4, 5, 6] },
    { side: "back", label: "Back", cards: [2, 1, 4, 3, 6, 5] },
  ];
  const sheet = ({ side, label, cards }) => `
    <div class="duplex-sheet duplex-sheet--${side}">
      <span class="duplex-face-label">${label}</span>
      <div class="duplex-cards">
        ${cards.map(number => `<span class="duplex-card" data-card="${number}">${number}</span>`).join("")}
      </div>
      <span class="duplex-long-edge"></span>
    </div>`;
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
        <div class="duplex-scene">${faces.map(sheet).join("")}</div>
      </div>
      <div class="duplex-stills" aria-hidden="true">${faces.map(face => `<div class="duplex-still">${sheet(face)}</div>`).join("")}</div>
      <div class="manual-duplex-instructions">
        <p>Print page 1 at actual size. Hold the sheet upright and turn it left to right over a long edge. Reload it, then print page 2 on the blank side. Keep the same print orientation and scale for both passes.</p>
        <p>The printed face and leading edge depend on your printer. Follow its reload instructions, or mark a test sheet to check the feed direction before you print a batch.</p>
      </div>
    </div>
    <footer class="manual-duplex-footer">
      <button type="button" class="paper-button paper-button--compact" data-duplex-replay>Replay</button>
      <button type="button" class="paper-button paper-button--compact" data-duplex-close>Close</button>
    </footer>`;
  document.body.append(dialog);
  const replay = dialog.querySelector("[data-duplex-replay]");
  const start = () => {
    dialog.classList.remove("is-animating");
    void dialog.offsetWidth;
    dialog.classList.add("is-animating");
  };
  button.addEventListener("click", () => {
    dialog.showModal();
    start();
    replay.focus();
  });
  dialog.querySelectorAll("[data-duplex-close]").forEach((close) =>
    close.addEventListener("click", () => dialog.close()),
  );
  replay.addEventListener("click", start);
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    dialog.classList.remove("is-animating");
    button.focus({ preventScroll: true });
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.key !== "Tab") return;
    const controls = [...dialog.querySelectorAll("button:not(:disabled)")].filter(control => control.getClientRects().length);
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
