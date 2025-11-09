// content-script.js
const HIGHLIGHT_CLASS = "quick-highlighter-highlight";
const HIGHLIGHT_STYLE_ID = "quick-highlighter-style";

function ensureStyle() {
  if (document.getElementById(HIGHLIGHT_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = HIGHLIGHT_STYLE_ID;
  style.textContent = `
    .${HIGHLIGHT_CLASS} {
      transition: background-color 0.25s ease, box-shadow 0.25s ease;
      border-radius: 2px;
      cursor: pointer;
    }
    /* chỉ dùng màu vàng nếu không có inline background-color */
    .${HIGHLIGHT_CLASS}:not([style*="background-color"]) {
      background-color: #fff176;
    }
    .${HIGHLIGHT_CLASS}.flash {
      outline: 2px solid rgba(255,193,7,0.6);
      transition: outline 0.3s ease;
    }
  `;
  document.head.appendChild(style);
}

ensureStyle();

// convert #rrggbb -> rgba(r,g,b,a)
function hexToRgba(hex, alpha = 1) {
  try {
    const h = hex.replace("#", "");
    const r = parseInt(h.substring(0, 2), 16);
    const g = parseInt(h.substring(2, 4), 16);
    const b = parseInt(h.substring(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  } catch {
    return `rgba(255,241,118,${alpha})`;
  }
}

function wrapRangeWithSpan(range, id, color = "#fff176") {
  const span = document.createElement("span");
  span.className = HIGHLIGHT_CLASS;
  span.dataset.highlightId = id;

  // set inline styles (inline có độ ưu tiên cao)
  span.style.backgroundColor = color;
  span.style.boxShadow = `0 0 0 2px ${hexToRgba(color, 0.35)} inset`;

  try {
    const docFrag = range.extractContents();
    span.appendChild(docFrag);
    range.insertNode(span);
  } catch (e) {
    try {
      range.surroundContents(span);
    } catch (err) {
      console.warn("Could not wrap selection cleanly", err);
      return null;
    }
  }
  return span;
}

async function saveHighlightForCurrentPage(id, text, color) {
  const url = location.href;
  const key = "highlights";
  const store = await browser.storage.local.get(key);
  const map = store[key] || {};
  const arr = map[url] || [];
  arr.push({ id, text, color, created: Date.now() });
  map[url] = arr;
  await browser.storage.local.set({ [key]: map });
}

async function removeHighlightById(id) {
  const url = location.href;
  const key = "highlights";
  const store = await browser.storage.local.get(key);
  const map = store[key] || {};
  map[url] = (map[url] || []).filter(h => h.id !== id);
  await browser.storage.local.set({ [key]: map });
}

function findAndWrapText(text, id, color = "#fff176") {
  if (!text) return null;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    // skip invisible/empty nodes
    if (!node.nodeValue || !node.nodeValue.trim()) continue;
    const idx = node.nodeValue.indexOf(text);
    if (idx >= 0) {
      const range = document.createRange();
      range.setStart(node, idx);
      range.setEnd(node, idx + text.length);
      const span = wrapRangeWithSpan(range, id, color);
      if (span) flashElement(span);
      return span;
    }
  }
  return null;
}

function flashElement(el) {
  if (!el) return;
  el.classList.add("flash");
  setTimeout(() => el.classList.remove("flash"), 700);
}

async function applyStoredHighlights() {
  const url = location.href;
  const { highlights = {} } = await browser.storage.local.get("highlights");
  const arr = highlights[url] || [];
  for (const h of arr) {
    if (!document.querySelector(`[data-highlight-id="${h.id}"]`)) {
      findAndWrapText(h.text, h.id, h.color || "#fff176");
    }
  }
}

async function handleHighlightSelection(color = "#fff176") {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed) return { success: false, message: "No text selected" };
  const text = sel.toString().trim();
  if (!text) return { success: false, message: "Empty selection" };

  const range = sel.getRangeAt(0).cloneRange();
  const id = `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
  const span = wrapRangeWithSpan(range, id, color);
  if (!span) return { success: false, message: "Could not create highlight" };

  await saveHighlightForCurrentPage(id, text, color);
  sel.removeAllRanges();
  return { success: true, id, text, color };
}

function focusHighlightById(id) {
  const el = document.querySelector(`[data-highlight-id="${id}"]`);
  if (!el) return { success: false };
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  flashElement(el);
  return { success: true };
}

async function deleteHighlightById(id) {
  const el = document.querySelector(`[data-highlight-id="${id}"]`);
  if (el) {
    const parent = el.parentNode;
    while (el.firstChild) parent.insertBefore(el.firstChild, el);
    parent.removeChild(el);
  }
  await removeHighlightById(id);
  return { success: true };
}

// // message listener: use async sendResponse pattern to return async results
// browser.runtime.onMessage.addListener((msg, sender, sendResponse) => {
//   (async () => {
//     if (msg?.type === "HIGHLIGHT_SELECTION") {
//       sendResponse(await handleHighlightSelection(msg.color));
//     } else if (msg?.type === "GET_HIGHLIGHTS_FOR_PAGE") {
//       const url = location.href;
//       const { highlights = {} } = await browser.storage.local.get("highlights");
//       sendResponse({ url, highlights: highlights[url] || [] });
//     } else if (msg?.type === "FOCUS_HIGHLIGHT") {
//       sendResponse(focusHighlightById(msg.id));
//     } else if (msg?.type === "DELETE_HIGHLIGHT") {
//       sendResponse(await deleteHighlightById(msg.id));
//     }
//   })();
//   return true; // indicate we'll call sendResponse async
// });

// // browser.runtime.onMessage.addListener((msg, sender, sendResponse) => {
// //   (async () => {
// //     if (msg?.type === "APPLY_STORED_HIGHLIGHTS") {
// //       await applyStoredHighlights();
// //       sendResponse({ success: true });
// //       return;
// //     }
// //     if (msg?.type === "HIGHLIGHT_SELECTION") {
// //       sendResponse(await handleHighlightSelection(msg.color));
// //     } else if (msg?.type === "GET_HIGHLIGHTS_FOR_PAGE") {
// //       const url = location.href;
// //       const { highlights = {} } = await browser.storage.local.get("highlights");
// //       sendResponse({ url, highlights: highlights[url] || [] });
// //     } else if (msg?.type === "FOCUS_HIGHLIGHT") {
// //       sendResponse(focusHighlightById(msg.id));
// //     } else if (msg?.type === "DELETE_HIGHLIGHT") {
// //       sendResponse(await deleteHighlightById(msg.id));
// //     }
// //   })();
// //   return true;
// // });

browser.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    if (msg?.type === "PING") {
      sendResponse({ pong: true });
      return;
    }

    if (msg?.type === "HIGHLIGHT_SELECTION") {
      sendResponse(await handleHighlightSelection(msg.color));
    } else if (msg?.type === "GET_HIGHLIGHTS_FOR_PAGE") {
      const url = location.href;
      const { highlights = {} } = await browser.storage.local.get("highlights");
      sendResponse({ url, highlights: highlights[url] || [] });
    } else if (msg?.type === "FOCUS_HIGHLIGHT") {
      sendResponse(focusHighlightById(msg.id));
    } else if (msg?.type === "DELETE_HIGHLIGHT") {
      sendResponse(await deleteHighlightById(msg.id));
    }
  })();
  return true;
});

applyStoredHighlights();
