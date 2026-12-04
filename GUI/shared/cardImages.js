"use strict";

// Blob URLs avoid another image request when a list, preview, or card tile is
// rebuilt. The main-process cache keeps the original bytes across page changes.
const images = new Map();
const previewQueue = [];
const upgradeQueue = [];
// Keep image IPC requests bounded and give thumbnails priority over upgrades.
const imageConcurrency = 8;
const upgradeConcurrency = 2;
let activeLoads = 0;
let activeUpgrades = 0;

function cachedImageUrl(source) {
  if (!source.startsWith("https:")) return Promise.resolve(source);
  if (images.has(source)) return images.get(source).promise;
  const entry = {};
  images.set(source, entry);
  entry.promise = require("electron").ipcRenderer.invoke("card-image:get", source)
    .then(({ bytes, mimeType }) => {
      entry.url = URL.createObjectURL(new Blob([bytes], { type: mimeType }));
      return entry.url;
    }).catch(error => {
      if (images.get(source) === entry) images.delete(source);
      throw error;
    });
  return entry.promise;
}

function cancelImageLoad(image) {
  image.__cardImageGeneration = (image.__cardImageGeneration || 0) + 1;
  image.__cardImageObserver?.disconnect();
  image.__cardImageObserver = null;
  const queued = image.__cardImageQueuedJob;
  if (queued) {
    const index = queued.queue.indexOf(queued);
    if (index >= 0) queued.queue.splice(index, 1);
    image.__cardImageQueuedJob = null;
  }
}

function enqueueImageLoad(image, load, { upgrade = false, priority = false } = {}) {
  const queue = upgrade ? upgradeQueue : previewQueue;
  const job = { image, load, queue, upgrade };
  image.__cardImageQueuedJob = job;
  if (priority) queue.unshift(job);
  else queue.push(job);
  pumpImageQueues();
}

function pumpImageQueues() {
  while (activeLoads < imageConcurrency) {
    const job = previewQueue.shift() || (activeUpgrades < upgradeConcurrency && upgradeQueue.shift());
    if (!job) return;
    job.image.__cardImageQueuedJob = null;
    activeLoads++;
    if (job.upgrade) activeUpgrades++;
    Promise.resolve().then(job.load).finally(() => {
      activeLoads--;
      if (job.upgrade) activeUpgrades--;
      pumpImageQueues();
    });
  }
}

function isScryfallImage(source) {
  try {
    const url = new URL(source);
    return url.protocol === "https:" && !url.username && !url.password && !url.port &&
      ["cards.scryfall.io", "api.scryfall.com"].includes(url.hostname);
  } catch { return false; }
}

// Keep the thumbnail visible until the print image has downloaded and decoded.
function setCardPreviewImage(image, face, { root = null, upgrade = true, eager = false } = {}) {
  cancelImageLoad(image);
  const generation = image.__cardImageGeneration;
  const current = () => image.__cardImageGeneration === generation;
  const full = face?.url;
  const preview = isScryfallImage(face?.previewUrl) ? face.previewUrl : null;
  const source = preview || full;
  if (!source) return;
  image.dataset.imageSource = source;

  const showFullImage = async () => {
    if (!current()) return;
    try {
      const url = await cachedImageUrl(full);
      if (!current()) return;
      const next = image.ownerDocument.createElement("img");
      next.src = url;
      await next.decode();
      if (!current()) return;
      image.src = url;
      image.dataset.imageSource = full;
    } catch {
      // A failed upgrade leaves the original preview in place.
    }
  };

  const load = () => {
    if (!current()) return;
    image.__cardImageObserver?.disconnect();
    image.__cardImageObserver = null;
    enqueueImageLoad(image, async () => {
      if (!current()) return;
      image.dispatchEvent(new Event("imageloadstart"));
      let loadedSource = source;
      try {
        const url = await cachedImageUrl(source).catch(error => {
          if (!current() || !preview || !full || full === preview) throw error;
          loadedSource = full;
          return cachedImageUrl(full);
        });
        if (!current()) return;
        image.src = url;
        image.dataset.imageSource = loadedSource;
      } catch {
        if (current()) image.dispatchEvent(new Event("error"));
        return;
      }
      if (upgrade && preview && loadedSource === preview && full !== preview && isScryfallImage(full)) {
        await image.decode().catch(() => {});
        if (current()) enqueueImageLoad(image, showFullImage, { upgrade: true, priority: eager });
      }
    }, { priority: eager });
  };

  const frame = image.closest?.(".card-image-frame") || image.parentElement;
  if (!eager && preview && typeof IntersectionObserver !== "undefined" && frame) {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) load();
    }, { root, rootMargin: "320px" });
    image.__cardImageObserver = observer;
    observer.observe(frame);
  } else load();
}

if (typeof window !== "undefined") window.addEventListener("unload", () => {
  for (const image of images.values()) if (image.url) URL.revokeObjectURL(image.url);
  images.clear();
});

module.exports = { cachedImageUrl, cancelCardImageLoad: cancelImageLoad, setCardPreviewImage };
