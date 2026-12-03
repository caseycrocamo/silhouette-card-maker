'use strict';

const MarkdownIt = require('markdown-it');
const parse5 = require('parse5');

const MAX_NOTES_LENGTH = 20_000;
const markdown = new MarkdownIt({ html: true, breaks: true });
const ALLOWED_TAGS = new Set([
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'ul', 'ol', 'li', 'strong', 'em', 'b', 'i',
  'del', 's', 'code', 'pre', 'br', 'blockquote', 'a',
]);
const DROP_TAGS = new Set(['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'img', 'video', 'audio', 'canvas', 'template']);

function looksLikeHtml(value) {
  return /^\s*<(?:h[1-6]|div|p|ul|ol|li|strong|em|b|i|del|s|code|pre|br|blockquote|a)\b/i.test(value);
}

function normalizeReleaseNotes(value) {
  const sourceSections = Array.isArray(value) ? value : [value];
  let remaining = MAX_NOTES_LENGTH;
  const sections = [];
  for (const source of sourceSections) {
    const text = typeof source === 'string' ? source : (source?.content ?? source?.note ?? source?.releaseNotes);
    const version = typeof source?.version === 'string'
      ? source.version.slice(0, Math.min(80, Math.max(0, remaining - 4))) : '';
    const headingLength = version ? version.length + 4 : 0;
    const content = typeof text === 'string' ? text.slice(0, remaining - headingLength) : '';
    const format = ['html', 'markdown'].includes(source?.format)
      ? source.format : (looksLikeHtml(content) ? 'html' : 'markdown');
    if (version || content) sections.push({ version, format, content });
    remaining -= headingLength + content.length;
    if (!remaining) break;
  }
  return sections.length ? { sections } : '';
}

function safeLink(value, baseUrl) {
  try {
    const url = new URL(value, baseUrl);
    if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) return null;
    return url.href;
  } catch (_) { return null; }
}

function appendSafeNodes(parent, nodes, document, baseUrl, depth = 0) {
  if (depth > 64) return;
  for (const node of nodes || []) {
    if (node.nodeName === '#text') {
      parent.appendChild(document.createTextNode(node.value || ''));
      continue;
    }
    if (!node.tagName) continue;
    const tag = node.tagName.toLowerCase();
    if (DROP_TAGS.has(tag)) continue;
    if (!ALLOWED_TAGS.has(tag)) {
      appendSafeNodes(parent, node.childNodes, document, baseUrl, depth + 1);
      continue;
    }
    const element = document.createElement(tag);
    if (tag === 'a') {
      const href = (node.attrs || []).find((attribute) => attribute.name === 'href');
      const destination = href && safeLink(href.value, baseUrl);
      if (!destination) {
        appendSafeNodes(parent, node.childNodes, document, baseUrl, depth + 1);
        continue;
      }
      element.dataset.releaseUrl = destination;
      element.href = '#release-note-link';
      element.rel = 'noopener noreferrer';
    }
    parent.appendChild(element);
    appendSafeNodes(element, node.childNodes, document, baseUrl, depth + 1);
  }
}

function renderReleaseNotes(container, payload, baseUrl, openLink) {
  container.replaceChildren();
  if (typeof payload === 'string') payload = normalizeReleaseNotes(payload);
  const sections = payload && Array.isArray(payload.sections) ? payload.sections : [];
  for (const section of sections) {
    if (section.version) {
      const heading = container.ownerDocument.createElement('h4');
      heading.textContent = section.version;
      container.appendChild(heading);
    }
    const content = String(section.content || '').slice(0, MAX_NOTES_LENGTH);
    const html = section.format === 'html' ? content : markdown.render(content);
    const fragment = parse5.parseFragment(html);
    appendSafeNodes(container, fragment.childNodes, container.ownerDocument, baseUrl);
  }
  if (!container._releaseLinkHandler) {
    container.addEventListener('click', (event) => {
      const link = event.target.closest && event.target.closest('a[data-release-url]');
      if (!link || !container.contains(link)) return;
      event.preventDefault();
      const destination = safeLink(link.dataset.releaseUrl, baseUrl);
      if (destination) Promise.resolve().then(() => openLink(destination)).catch((error) => {
        console.error('Could not open release note link', error);
      });
    });
    container._releaseLinkHandler = true;
  }
}

module.exports = { MAX_NOTES_LENGTH, normalizeReleaseNotes, safeLink, renderReleaseNotes };
