/* ============================================================
   SciCompC++ — learner notes (SQLite-backed via SCU.db)
   Per-unit reflections with ==highlight== / **bold** / `code`
   inline markup. Rendering is XSS-safe: input is HTML-escaped
   BEFORE any markup is applied. No dependencies.

   Storage: the SQLite database (SCU.db) is the source of truth.
   An in-memory cache (mirrored to localStorage "scu.notes.v1")
   keeps reads synchronous and covers the pre-boot window and
   wasm-unavailable fallback.
   ============================================================ */
window.SCU = window.SCU || {};
(function () {
  "use strict";

  const NKEY = "scu.notes.v1";
  let cache = null;

  function loadCache() {
    if (cache) return cache;
    try { cache = JSON.parse(localStorage.getItem(NKEY)) || {}; }
    catch (e) { cache = {}; }
    return cache;
  }
  function writeAll(o) {
    try { localStorage.setItem(NKEY, JSON.stringify(o)); } catch (e) { /* private mode */ }
  }
  /* db -> cache -> localStorage (called once the DB is authoritative) */
  function syncFromDb() {
    const fromDb = SCU.db.allNotes();
    if (!fromDb) return;
    cache = fromDb;
    writeAll(cache);
  }
  if (SCU.db) {
    SCU.db.onReady(syncFromDb);
    SCU.db.afterImport(syncFromDb);
  }

  SCU.notes = {
    get(id) { const n = loadCache()[id]; return n ? n.text : ""; },
    updated(id) { const n = loadCache()[id]; return n ? n.updated : 0; },
    has(id) { return !!loadCache()[id]; },
    count() { return Object.keys(loadCache()).length; },
    set(id, text) {
      const all = loadCache();
      text = String(text == null ? "" : text).replace(/\s+$/, "");
      if (text.trim()) all[id] = { text: text, updated: Date.now() };
      else delete all[id];
      writeAll(all);
      if (SCU.db) {
        if (all[id]) SCU.db.setNote(id, all[id].text, all[id].updated);
        else SCU.db.delNote(id);
      }
    },
    /* inline markup on ALREADY-ESCAPED text:
       ==highlight== -> <mark>, **bold** -> <b>, `code` -> <code> */
    inline(s) {
      return s
        .replace(/==([^=\n]+)==/g, "<mark>$1</mark>")
        .replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>")
        .replace(/`([^`\n]+)`/g, "<code>$1</code>");
    },
    /* escape-then-format: raw learner text is always safe to insert as HTML */
    html(text) {
      function esc(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
      return String(text).split(/\n{2,}/).map(function (p) {
        return "<p>" + SCU.notes.inline(esc(p)).replace(/\n/g, "<br>") + "</p>";
      }).join("");
    }
  };
})();
