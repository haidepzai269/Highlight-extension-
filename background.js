// background.js
// Hiện tại không làm gì đặc biệt, nhưng giữ file để tương thích manifest v2
browser.runtime.onInstalled.addListener(() => {
  console.log("Quick Highlighter installed");
});

// background.js
browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete" && /^https?:/.test(tab.url)) {
    browser.tabs.sendMessage(tabId, { type: "APPLY_STORED_HIGHLIGHTS" }).catch(() => {});
  }
});

// ==========================
// 🔤 Handle translation (Google translate JSON endpoint)
// ==========================
browser.runtime.onMessage.addListener(async (msg, sender) => {
  if (msg.type === "TRANSLATE_TEXT") {
    const text = msg.text?.trim();
    console.log("🟦 [Translate] Received text:", text);
    if (!text) return { error: true };

    try {
      // ✅ Dùng Google Translate JSON endpoint (no CORS, no API key)
      const apiUrl = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=vi&dt=t&q=" + encodeURIComponent(text);

      console.log("🌐 [Translate] Request:", apiUrl);

      const res = await fetch(apiUrl);
      const data = await res.json();

      console.log("📦 [Translate] Raw response:", data);

      const translated = data?.[0]?.map(x => x[0]).join("") || "";

      if (!translated) {
        console.error("❌ [Translate] No translation text found");
        return { error: true };
      }

      console.log("✅ [Translate] Translated text:", translated);
      return { translated };
    } catch (err) {
      console.error("🔥 [Translate] Exception:", err);
      return { error: true };
    }
  }
});

