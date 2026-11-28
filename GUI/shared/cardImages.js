"use strict";

// Blob URLs avoid another image request when a list, preview, or card tile is
// rebuilt. The main-process cache keeps the original bytes across page changes.
const images = new Map();
const previewQueue = [];
// Keep simultaneous preview IPC requests bounded; only intersecting frames enqueue work.
const previewConcurrency = 8;
let activePreviews = 0;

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
    const index = previewQueue.indexOf(queued);
    if (index >= 0) previewQueue.splice(index, 1);
    image.__cardImageQueuedJob = null;
  }
  pumpPreviewQueue();
}

function pumpPreviewQueue() {
  while (activePreviews < previewConcurrency && previewQueue.length) {
    const job = previewQueue.shift();
    if (job.image.__cardImageQueuedJob !== job || job.image.__cardImageGeneration !== job.generation) continue;
    job.image.__cardImageQueuedJob = null;
    activePreviews++;
    Promise.resolve().then(job.load).finally(() => {
      activePreviews--;
      pumpPreviewQueue();
    });
  }
}

function isScryfallPreview(source) {
  try {
    const url = new URL(source);
    return url.protocol === "https:" && !url.username && !url.password && !url.port &&
      ["cards.scryfall.io", "api.scryfall.com"].includes(url.hostname);
  } catch { return false; }
}

function setCardImage(image, source) {
  cancelImageLoad(image);
  const generation = image.__cardImageGeneration;
  image.dataset.imageSource = source;
  image.dispatchEvent(new Event("imageloadstart"));
  cachedImageUrl(source).then(url => {
    if (image.__cardImageGeneration === generation && image.dataset.imageSource === source) image.src = url;
  }).catch(() => {
    if (image.__cardImageGeneration === generation && image.dataset.imageSource === source) image.dispatchEvent(new Event("error"));
  });
}

// Small Scryfall previews are fetched only when their reserved card frame is
// near the viewport. Full PNG URLs remain the source for printing and export.
function setCardPreviewImage(image, face, { root = null } = {}) {
  cancelImageLoad(image);
  const generation = image.__cardImageGeneration;
  const preview = isScryfallPreview(face?.previewUrl) ? face.previewUrl : null;
  const source = preview || face?.url;
  if (!source) return;
  image.dataset.imageSource = source;

  const load = () => {
    if (image.__cardImageGeneration !== generation || image.dataset.imageSource !== source) return;
    image.__cardImageObserver?.disconnect();
    image.__cardImageObserver = null;
    image.__cardImageQueuedJob = { image, generation, load: async () => {
      if (image.__cardImageGeneration !== generation || image.dataset.imageSource !== source) return;
      image.dispatchEvent(new Event("imageloadstart"));
      try {
        const url = await cachedImageUrl(source).catch(error => {
          const current = image.__cardImageGeneration === generation && image.dataset.imageSource === source;
          if (!current || !preview || !face.url || face.url === preview) throw error;
          return cachedImageUrl(face.url);
        });
        if (image.__cardImageGeneration === generation && image.dataset.imageSource === source) image.src = url;
      } catch {
        if (image.__cardImageGeneration === generation && image.dataset.imageSource === source) {
          image.dispatchEvent(new Event("error"));
        }
      }
    } };
    previewQueue.push(image.__cardImageQueuedJob);
    pumpPreviewQueue();
  };

  const frame = image.closest?.(".card-image-frame") || image.parentElement;
  if (preview && typeof IntersectionObserver !== "undefined" && frame) {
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

module.exports = { cachedImageUrl, cancelCardImageLoad: cancelImageLoad, setCardImage, setCardPreviewImage };
