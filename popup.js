// popup.js

const btnHighlight = document.getElementById("btnHighlight");
const btnRefresh = document.getElementById("btnRefresh");
const listEl = document.getElementById("highlightsList");
const noItems = document.getElementById("noItems");

let selectedColor = "#fff176"; // Màu mặc định (vàng)

const colorButtons = document.querySelectorAll("#colorSelector button");
colorButtons.forEach(btn => {
  btn.addEventListener("click", e => {
    selectedColor = e.target.dataset.color;
    colorButtons.forEach(b => b.classList.remove("active"));
    e.target.classList.add("active");
  });
});


async function getActiveTab() {
  const tabs = await browser.tabs.query({ active: true, currentWindow: true });
  return tabs[0];
}

async function requestHighlightSelection() {
  const tab = await getActiveTab();
  if (!tab) return alert("No active tab");
  try {
    const ok = await ensureContentScript(tab.id);
    if (!ok) return showToast("Failed to load content script");
    
    const res = await browser.tabs.sendMessage(tab.id, {
      type: "HIGHLIGHT_SELECTION",
      color: selectedColor
    });    
        if (res && res.success) {
      showToast("Highlighted!");
      refreshList();
    } else {
      showToast(res && res.message ? res.message : "No text selected");
    }
  } catch (e) {
    showToast("Content script not ready. Try refreshing page.");
  }
}

function showToast(msg) {
  // quick native toast style
  const t = document.createElement("div");
  t.textContent = msg;
  t.style.position = "fixed";
  t.style.left = "50%";
  t.style.transform = "translateX(-50%)";
  t.style.bottom = "14px";
  t.style.background = "#212529";
  t.style.color = "white";
  t.style.padding = "8px 12px";
  t.style.borderRadius = "8px";
  t.style.zIndex = 9999;
  document.body.appendChild(t);
  setTimeout(()=> t.remove(), 1400);
}

// 🔧 Ensure content script is injected before sending any message
// 🔧 Ensure content script is injected before sending any message
async function ensureContentScript(tabId) {
  try {
    // thử gửi "ping" xem content script còn chạy không
    await browser.tabs.sendMessage(tabId, { type: "PING" });
    return true;
  } catch {
    // Nếu lỗi → tự inject lại content-script theo cách của Manifest V2
    try {
      await browser.tabs.executeScript(tabId, { file: "content-script.js" });
      console.log("✅ Injected content-script manually (MV2)");
      return true;
    } catch (err) {
      console.error("❌ Failed to inject content-script:", err);
      return false;
    }
  }
}

async function fetchHighlightsForPage() {
  const tab = await getActiveTab();
  if (!tab) return { url: null, highlights: [] };
  try {
    const res = await browser.tabs.sendMessage(tab.id, { type: "GET_HIGHLIGHTS_FOR_PAGE" });
    return res;
  } catch (e) {
    // If content script not available, fallback to reading storage directly
    const store = await browser.storage.local.get("highlights");
    const map = store.highlights || {};
    return { url: tab.url, highlights: map[tab.url] || [] };
  }
}

async function refreshList() {
  const store = await browser.storage.local.get("highlights");
  const map = store.highlights || {};
  const allEntries = Object.entries(map);
  listEl.innerHTML = "";
  
  if (allEntries.length === 0) {
    noItems.style.display = "block";
    document.getElementById("totalCount").textContent = "0 highlights total";
    return;
  }
  noItems.style.display = "none";

  // Đếm tổng số highlight
  const totalCount = allEntries.reduce((sum, [_, arr]) => sum + arr.length, 0);
  document.getElementById("totalCount").textContent = `${totalCount} highlight${totalCount>1?'s':''} total`;

  // Render từng trang
  allEntries.reverse().forEach(([url, arr]) => {
    const pageGroup = document.createElement("div");
    pageGroup.className = "mb-3 border rounded p-2 bg-white shadow-sm";

    // Header nhóm
    const host = new URL(url).hostname.replace(/^www\./, "");
    const count = arr.length;
    const header = `
      <div class="d-flex justify-content-between align-items-center mb-1">
        <div><strong>${host}</strong> <small class="text-muted">(${count})</small></div>
        <div>
          <a href="${url}" target="_blank" class="text-decoration-none small text-primary">Open</a>
          <button class="btn btn-sm btn-outline-danger ms-1 btn-clear-page" data-url="${url}">Clear</button>
        </div>
      </div>
    `;
    pageGroup.innerHTML = header;

    // Danh sách highlight
    const ul = document.createElement("ul");
    ul.className = "list-group list-group-flush";
    arr.slice().reverse().forEach(h => {
      const li = document.createElement("li");
      li.className = "list-group-item small";
      li.style.transition = "all 0.3s ease";
    
      const shortText = escapeHtml(truncate(h.text, 100));
      const fullText = escapeHtml(h.text);
    
      li.innerHTML = `
      <div class="d-flex justify-content-between align-items-start">
        <div style="flex:1; margin-right:10px;">
          <div class="highlight-text collapsed" style="max-height: 8em; overflow:hidden;">
            ${shortText}
          </div>
          <div class="created">${new Date(h.created).toLocaleString()}</div>
        </div>
        <div class="btn-group-vertical" role="group">
          <button class="btn btn-sm btn-outline-primary btn-focus"
            data-id="${h.id}" data-url="${url}"
            data-bs-toggle="tooltip" data-bs-placement="left" title="View">
            <i class="fa-solid fa-eye"></i>
          </button>
          <button class="btn btn-sm btn-outline-success btn-copy"
            data-text="${escapeHtml(h.text)}"
            data-bs-toggle="tooltip" data-bs-placement="left" title="Copy">
            <i class="fa-solid fa-copy"></i>
          </button>
          <button class="btn btn-sm btn-outline-secondary btn-translate"
            data-text="${escapeHtml(h.text)}"
            data-bs-toggle="tooltip" data-bs-placement="left" title="Translate">
            <i class="fa-solid fa-language"></i>
          </button>
          <button class="btn btn-sm btn-outline-info btn-read"
            data-text="${escapeHtml(h.text)}"
            data-bs-toggle="tooltip"
            data-bs-placement="left"
            title="Read aloud">
            <i class="fa-solid fa-volume-high"></i>
          </button>
          <button class="btn btn-sm btn-outline-danger btn-delete"
            data-id="${h.id}" data-url="${url}"
            data-bs-toggle="tooltip" data-bs-placement="left" title="Delete">
            <i class="fa-solid fa-circle-xmark"></i>
          </button>
        </div>
      </div>
    `;
    
    
    
      const textEl = li.querySelector(".highlight-text");
      textEl.dataset.full = fullText;
      textEl.dataset.short = shortText;
    
      // 👇 Thêm hiệu ứng mở rộng / thu gọn
      textEl.addEventListener("click", () => {
        const isCollapsed = textEl.classList.contains("collapsed");
    
        if (isCollapsed) {
          textEl.innerHTML = textEl.dataset.full;
          textEl.classList.remove("collapsed");
          textEl.style.maxHeight = textEl.scrollHeight + "px"; // cho mượt mà
          textEl.style.overflow = "visible";
          textEl.style.transition = "max-height 0.3s ease";
        } else {
          textEl.innerHTML = textEl.dataset.short;
          textEl.classList.add("collapsed");
          textEl.style.maxHeight = "8em";
          textEl.style.overflow = "hidden";
          textEl.style.transition = "max-height 0.3s ease";
        }
      });
    
      ul.appendChild(li);
    });
    
    pageGroup.appendChild(ul);
    listEl.appendChild(pageGroup);
  });

  // Xử lý các nút
  listEl.querySelectorAll(".btn-focus").forEach(b => {
    b.addEventListener("click", async ev => {
      const id = ev.currentTarget.dataset.id;
      const url = ev.currentTarget.dataset.url;
      const tabs = await browser.tabs.query({ url });
      if (tabs.length) {
        browser.tabs.sendMessage(tabs[0].id, { type: "FOCUS_HIGHLIGHT", id });
      } else {
        window.open(url, "_blank");
      }
    });
  });

  listEl.querySelectorAll(".btn-delete").forEach(b => {
    b.addEventListener("click", async ev => {
      const id = ev.currentTarget.dataset.id;
      const url = ev.currentTarget.dataset.url;
      const store = await browser.storage.local.get("highlights");
      const map = store.highlights || {};
      map[url] = (map[url] || []).filter(h => h.id !== id);
      await browser.storage.local.set({ highlights: map });
      refreshList();
    });
  });

  listEl.querySelectorAll(".btn-clear-page").forEach(b => {
    b.addEventListener("click", async ev => {
      const url = ev.currentTarget.dataset.url;
      const store = await browser.storage.local.get("highlights");
      const map = store.highlights || {};
      delete map[url];
      await browser.storage.local.set({ highlights: map });
      refreshList();
    });
  });

  listEl.querySelectorAll(".btn-copy").forEach(b => {
    b.addEventListener("click", async ev => {
      try {
        await navigator.clipboard.writeText(ev.currentTarget.dataset.text);
        showToast("Copied!");
      } catch {
        showToast("Failed to copy");
      }
    });
  });
  listEl.querySelectorAll(".btn-translate").forEach(b => {
    b.addEventListener("click", async ev => {
      const text = ev.currentTarget.dataset.text;
      showToast("Translating...");
      try {
        const res = await browser.runtime.sendMessage({ type: "TRANSLATE_TEXT", text });
        console.log("🔁 Translate response:", res);

        if (!res) {
          showToast("No response");
          return;
        }

        if (res.error) {
          showToast("Translate failed");
        } else if (res.skipped) {
          showToast("Already Vietnamese");
        } else if (res.translated) {
          // gọi modal trong try/catch riêng — nếu bootstrap bị lỗi thì dùng fallback
          try {
            showTranslationModal(text, res.translated);
          } catch (modalErr) {
            console.error("Modal error:", modalErr);
            // fallback nhẹ: alert hoặc custom inline box
            showTranslationFallback(text, res.translated);
          }
        } else {
          showToast("Unexpected response");
        }
      } catch (err) {
        console.error("Translate error:", err);
        showToast("Error translating");
      }
    });
  });
  listEl.querySelectorAll(".btn-read").forEach(b => {
    b.addEventListener("click", ev => {
      const text = ev.currentTarget.dataset.text;
      if (!text) return showToast("No text");
      
      try {
        // Ngừng đọc cũ (nếu đang đọc)
        window.speechSynthesis.cancel();
  
        const utter = new SpeechSynthesisUtterance(text);
        utter.rate = 1.0; // tốc độ đọc (0.5–2)
        utter.pitch = 1.0;
        utter.lang = "en"; // nếu muốn tự động, có thể đặt "auto" hoặc detect sau
        utter.lang = "vi-VN";

        
        showToast("🔊 Reading...");
        window.speechSynthesis.speak(utter);
  
        utter.onend = () => showToast("✅ Done reading");
      } catch (err) {
        console.error("TTS error:", err);
        showToast("TTS not supported");
      }
    });
  });
  
  // Kích hoạt tooltip Bootstrap sau khi render
const tooltipTriggerList = [].slice.call(document.querySelectorAll('[data-bs-toggle="tooltip"]'));
tooltipTriggerList.forEach(el => {
  new bootstrap.Tooltip(el);
});

}

function showTranslationModal(original, translated) {
  // Nếu bootstrap có sẵn -> dùng modal bootstrap
  if (window.bootstrap && typeof window.bootstrap.Modal === "function") {
    const modalEl = document.createElement("div");
    modalEl.className = "modal fade";
    modalEl.tabIndex = -1;
    modalEl.innerHTML = `
      <div class="modal-dialog modal-dialog-centered">
        <div class="modal-content">
          <div class="modal-header">
            <h6 class="modal-title">Translation</h6>
            <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
          </div>
          <div class="modal-body" style="white-space:pre-wrap;">
            <div><strong>Original:</strong></div>
            <div class="mb-2 text-muted small">${original}</div>
            <hr>
            <div><strong>Vietnamese:</strong></div>
            <div>${translated}</div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modalEl);
    const modal = new bootstrap.Modal(modalEl);
    modal.show();
    modalEl.addEventListener("hidden.bs.modal", () => modalEl.remove());
    return;
  }

  // Nếu không có bootstrap -> dùng fallback nhẹ
  showTranslationFallback(original, translated);
}

function showTranslationFallback(original, translated) {
  // Simple non-bootstrap overlay modal (minimal styles)
  const overlay = document.createElement("div");
  overlay.style.position = "fixed";
  overlay.style.left = 0;
  overlay.style.top = 0;
  overlay.style.right = 0;
  overlay.style.bottom = 0;
  overlay.style.background = "rgba(0,0,0,0.4)";
  overlay.style.zIndex = 99999;
  overlay.style.display = "flex";
  overlay.style.alignItems = "center";
  overlay.style.justifyContent = "center";
  overlay.innerHTML = `
    <div style="background:white; padding:16px; border-radius:8px; max-width:90%; max-height:80%; overflow:auto; box-shadow:0 6px 18px rgba(0,0,0,0.25);">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <strong>Translation</strong>
        <button id="__closeTransBtn" style="background:#eee;border:0;padding:6px 10px;border-radius:6px;cursor:pointer;">Close</button>
      </div>
      <div style="white-space:pre-wrap; margin-bottom:8px;"><strong>Original:</strong><div style="color:#666;margin-top:6px;">${original}</div></div>
      <hr>
      <div style="white-space:pre-wrap;"><strong>Vietnamese:</strong><div style="margin-top:6px;">${translated}</div></div>
    </div>
  `;
  document.body.appendChild(overlay);
  overlay.querySelector("#__closeTransBtn").addEventListener("click", () => overlay.remove());
  // close on click outside
  overlay.addEventListener("click", (ev) => {
    if (ev.target === overlay) overlay.remove();
  });
}


btnHighlight.addEventListener("click", requestHighlightSelection);
btnRefresh.addEventListener("click", refreshList);

// initial
refreshList();




function truncate(s, n) {
  if (!s) return "";
  return s.length > n ? s.slice(0,n) + "…" : s;
}
function escapeHtml(s) {
  return s.replace(/[&<>"']/g, function(m){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":"&#39;"})[m]; });
}


