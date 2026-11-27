/* ============================================================
   SciCompC++ — SQLite persistence layer (local file database)
   All learner-generated content (notes, progress, activity log)
   lives in a real SQLite database (sql.js WASM, vendored locally
   in assets/vendor/ — zero network, works offline from file://).

   Persistence model:
     - SQLite is the single source of truth once booted.
     - After every commit the whole DB image is serialized and
       mirrored to localStorage ("scu.sqlite.v1") so the state
       survives reloads without any server.
     - ⤓/⤒ buttons export / import the actual .sqlite file on
       disk, giving the user a portable local database file.

   Tables:
     meta(k,v) · notes(unit_id, text, updated_ms)
     progress(unit_id, done, updated_ms)
     activity(id, ts, kind, detail)

   Works in Node too: eval this file, then SCU.db.boot({ initSqlJs, locateFile }).
   ============================================================ */
window.SCU = window.SCU || {};
(function () {
  "use strict";

  const LS_KEY = "scu.sqlite.v1";
  const SCHEMA_VERSION = 1;
  const HEADER = "SQLite format 3\0";

  const SCHEMA =
    "CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);" +
    "CREATE TABLE IF NOT EXISTS notes (unit_id TEXT PRIMARY KEY, text TEXT NOT NULL, updated_ms INTEGER NOT NULL);" +
    "CREATE TABLE IF NOT EXISTS progress (unit_id TEXT PRIMARY KEY, done INTEGER NOT NULL, updated_ms INTEGER NOT NULL);" +
    "CREATE TABLE IF NOT EXISTS activity (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, kind TEXT NOT NULL, detail TEXT);" +
    "CREATE TABLE IF NOT EXISTS sessions (id INTEGER PRIMARY KEY AUTOINCREMENT, unit_id TEXT NOT NULL, started_ms INTEGER NOT NULL, ended_ms INTEGER NOT NULL, seconds REAL NOT NULL);" +
    "CREATE TABLE IF NOT EXISTS annotations (unit_id TEXT NOT NULL, anchor TEXT NOT NULL, text TEXT NOT NULL, updated_ms INTEGER NOT NULL, PRIMARY KEY(unit_id, anchor));";

  let SQLCtor = null, db = null;
  const queue = [];            // writes buffered until boot completes
  const onReadyFns = [];       // sync hooks (notes/progress -> db reconciliation)
  const afterImportFns = [];
  let saveTimer = null;

  /* ---- base64 (chunked: plain btoa dies on large arrays) ---- */
  function bytesToB64(bytes) {
    let s = "";
    const CH = 0x8000;
    for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    return btoa(s);
  }
  function b64ToBytes(b64) {
    const s = atob(b64);
    const u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; ++i) u[i] = s.charCodeAt(i);
    return u;
  }
  function nowMs() { return Date.now(); }

  /* ---- persistence mirror ---- */
  function persist() {
    if (!db) return;
    try { localStorage.setItem(LS_KEY, bytesToB64(db.export())); } catch (e) { /* quota/private mode */ }
  }
  function schedulePersist() {
    if (saveTimer) return;
    saveTimer = setTimeout(function () { saveTimer = null; persist(); }, 400);
  }
  function persistNow() {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    persist();
  }

  /* ---- write through (buffered pre-boot) ---- */
  function run(op) {
    if (db) { op(db); schedulePersist(); }
    else queue.push(op);
  }

  function legacyJSON(key) {
    try { return JSON.parse(localStorage.getItem(key)) || null; }
    catch (e) { return null; }
  }

  /* first-ever boot: import the legacy localStorage state */
  function migrateLegacy() {
    const prog = legacyJSON("scu.progress.v1");
    if (prog) {
      for (const id in prog) if (Object.prototype.hasOwnProperty.call(prog, id)) {
        db.run("INSERT OR REPLACE INTO progress(unit_id,done,updated_ms) VALUES(?,?,?)", [id, 1, nowMs()]);
      }
    }
    const notes = legacyJSON("scu.notes.v1");
    if (notes) {
      for (const id in notes) if (Object.prototype.hasOwnProperty.call(notes, id)) {
        db.run("INSERT OR REPLACE INTO notes(unit_id,text,updated_ms) VALUES(?,?,?)", [id, notes[id].text, notes[id].updated]);
      }
    }
    db.run("INSERT INTO activity(ts,kind,detail) VALUES(?,?,?)", [nowMs(), "db_migrate_legacy",
      Object.keys(prog || {}).length + " progress, " + Object.keys(notes || {}).length + " notes"]);
  }

  function rows(d, sql, params) {
    const stmt = d.prepare(sql);
    if (params) stmt.bind(params);
    const out = [];
    while (stmt.step()) out.push(stmt.get());
    stmt.free();
    return out;
  }

  async function boot(opts) {
    if (db) return SCU.db.ready;
    opts = opts || {};
    const init = opts.initSqlJs || (typeof initSqlJs === "function" ? initSqlJs : null);
    if (!init) throw new Error("sql.js not available (initSqlJs missing)");
    SQLCtor = await init({
      locateFile: opts.locateFile || function (f) {
        return new URL("assets/vendor/" + f, document.baseURI).href;
      }
    });

    /* 1) restore previous DB image from the mirror */
    let restored = false;
    const b64 = localStorage.getItem(LS_KEY);
    if (b64) {
      try {
        const bytes = b64ToBytes(b64);
        let head = "";
        for (let i = 0; i < 16; ++i) head += String.fromCharCode(bytes[i]);
        if (head === HEADER) {
          const cand = new SQLCtor.Database(bytes);
          const n = rows(cand, "SELECT count(*) FROM sqlite_master WHERE type='table' AND name IN ('meta','notes','progress','activity')")[0][0];
          if (n >= 4) {
            db = cand; restored = true;
            db.run(SCHEMA);            // older mirrors lack `sessions` — idempotent upgrade
          }
          else cand.close();
        }
      } catch (e) { if (db) { db.close(); db = null; } }
    }

    /* 2) fresh DB + one-time legacy migration */
    if (!db) {
      db = new SQLCtor.Database();
      db.run(SCHEMA);
      db.run("INSERT OR REPLACE INTO meta(k,v) VALUES('schema_version',?)", [String(SCHEMA_VERSION)]);
      migrateLegacy();
    }

    /* 3) replay writes that happened before the DB was ready */
    while (queue.length) {
      try { queue.shift()(db); } catch (e) { /* drop malformed op */ }
    }

    persistNow();
    for (const fn of onReadyFns) { try { fn(); } catch (e) { /* noop */ } }
    resolveReady(SCU.db);
    return SCU.db;
  }

  /* ---- public API (synchronous reads, buffered writes) ---- */
  let resolveReady;
  const ready = new Promise(function (res) { resolveReady = res; });

  SCU.db = {
    ready,                   // resolves with SCU.db once booted
    boot: function (opts) { return boot(opts); },
    isReady: function () { return !!db; },

    /* --- notes --- */
    setNote: function (unitId, text, updatedMs) {
      run(function (d) {
        d.run("INSERT INTO notes(unit_id,text,updated_ms) VALUES(?,?,?) " +
              "ON CONFLICT(unit_id) DO UPDATE SET text=excluded.text, updated_ms=excluded.updated_ms",
              [unitId, text, updatedMs || nowMs()]);
        d.run("INSERT INTO activity(ts,kind,detail) VALUES(?,?,?)", [nowMs(), "note_save", unitId]);
      });
    },
    delNote: function (unitId) {
      run(function (d) {
        d.run("DELETE FROM notes WHERE unit_id=?", [unitId]);
        d.run("INSERT INTO activity(ts,kind,detail) VALUES(?,?,?)", [nowMs(), "note_delete", unitId]);
      });
    },
    getNote: function (unitId) {
      if (!db) return null;
      const r = rows(db, "SELECT text, updated_ms FROM notes WHERE unit_id=?", [unitId]);
      return r.length ? { text: r[0][0], updated: r[0][1] } : null;
    },
    allNotes: function () {
      if (!db) return null;
      const out = {};
      for (const r of rows(db, "SELECT unit_id, text, updated_ms FROM notes")) out[r[0]] = { text: r[1], updated: r[2] };
      return out;
    },

    /* --- progress --- */
    setDone: function (unitId, done) {
      run(function (d) {
        d.run("INSERT INTO progress(unit_id,done,updated_ms) VALUES(?,?,?) " +
              "ON CONFLICT(unit_id) DO UPDATE SET done=excluded.done, updated_ms=excluded.updated_ms",
              [unitId, done ? 1 : 0, nowMs()]);
        d.run("INSERT INTO activity(ts,kind,detail) VALUES(?,?,?)", [nowMs(), done ? "progress_done" : "progress_undo", unitId]);
      });
    },
    getDone: function (unitId) {
      if (!db) return null;
      const r = rows(db, "SELECT done FROM progress WHERE unit_id=?", [unitId]);
      return r.length ? !!r[0][0] : null;
    },
    allDone: function () {
      if (!db) return null;
      const out = {};
      for (const r of rows(db, "SELECT unit_id FROM progress WHERE done=1")) out[r[0]] = true;
      return out;
    },

    /* --- activity log --- */
    log: function (kind, detail) {
      run(function (d) { d.run("INSERT INTO activity(ts,kind,detail) VALUES(?,?,?)", [nowMs(), kind, detail]); });
    },
    activity: function (n) {
      if (!db) return null;
      const lim = Math.max(1, Math.min(n || 50, 1000));
      return rows(db, "SELECT ts, kind, detail FROM activity ORDER BY id DESC LIMIT " + lim)
        .map(function (r) { return { ts: r[0], kind: r[1], detail: r[2] }; });
    },

    /* --- margin annotations (floating note chips on key content) --- */
    setAnnotation: function (unitId, anchor, text, updatedMs) {
      run(function (d) {
        d.run("INSERT INTO annotations(unit_id,anchor,text,updated_ms) VALUES(?,?,?,?) " +
              "ON CONFLICT(unit_id,anchor) DO UPDATE SET text=excluded.text, updated_ms=excluded.updated_ms",
              [unitId, anchor, text, updatedMs || nowMs()]);
        d.run("INSERT INTO activity(ts,kind,detail) VALUES(?,?,?)", [nowMs(), "anno_save", unitId + " " + anchor]);
      });
    },
    delAnnotation: function (unitId, anchor) {
      run(function (d) {
        d.run("DELETE FROM annotations WHERE unit_id=? AND anchor=?", [unitId, anchor]);
        d.run("INSERT INTO activity(ts,kind,detail) VALUES(?,?,?)", [nowMs(), "anno_delete", unitId + " " + anchor]);
      });
    },
    getAnnotation: function (unitId, anchor) {
      if (!db) return null;
      const r = rows(db, "SELECT text, updated_ms FROM annotations WHERE unit_id=? AND anchor=?", [unitId, anchor]);
      return r.length ? { text: r[0][0], updated: r[0][1] } : null;
    },
    /* { anchor: {text, updated} } map for one unit */
    annotationsFor: function (unitId) {
      if (!db) return null;
      const out = {};
      for (const r of rows(db, "SELECT anchor, text, updated_ms FROM annotations WHERE unit_id=?", [unitId]))
        out[r[0]] = { text: r[1], updated: r[2] };
      return out;
    },

    /* --- study sessions (timer + history) --- */
    commitTime: function (unitId, startedMs, endedMs, seconds) {
      if (!(seconds > 0)) return;
      run(function (d) {
        d.run("INSERT INTO sessions(unit_id,started_ms,ended_ms,seconds) VALUES(?,?,?,?)",
              [unitId, startedMs, endedMs, seconds]);
        d.run("INSERT INTO activity(ts,kind,detail) VALUES(?,?,?)",
              [nowMs(), "time_commit", unitId + " " + Math.round(seconds) + "s"]);
      });
    },
    sessionsRecent: function (n) {
      if (!db) return null;
      const lim = Math.max(1, Math.min(n || 20, 500));
      return rows(db, "SELECT unit_id, started_ms, ended_ms, seconds FROM sessions ORDER BY id DESC LIMIT " + lim)
        .map(function (r) { return { unit: r[0], started: r[1], ended: r[2], seconds: r[3] }; });
    },
    timeByUnit: function () {
      if (!db) return null;
      const out = {};
      for (const r of rows(db, "SELECT unit_id, sum(seconds) FROM sessions GROUP BY unit_id")) out[r[0]] = r[1];
      return out;
    },
    totalSeconds: function () {
      if (!db) return 0;
      return rows(db, "SELECT coalesce(sum(seconds),0) FROM sessions")[0][0];
    },
    /* per-day study totals for the last nDays days (oldest first), day = local YYYY-MM-DD */
    dayTotals: function (nDays) {
      if (!db) return null;
      const days = Math.max(1, Math.min(nDays || 14, 366));
      const DAY = 86400000;
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const out = [];
      for (let i = days - 1; i >= 0; --i) {
        const t0 = today.getTime() - i * DAY;
        out.push({ day: new Date(t0), start: t0, end: t0 + DAY, seconds: 0 });
      }
      const cutoff = out[0].start;
      const has = {};
      for (const r of rows(db, "SELECT started_ms, seconds FROM sessions WHERE started_ms >= ? ORDER BY started_ms", [cutoff])) {
        // bucket by local calendar day of the session start
        const d = new Date(r[0]); d.setHours(0, 0, 0, 0);
        const key = d.getTime();
        has[key] = (has[key] || 0) + r[1];
      }
      for (const b of out) b.seconds = has[b.start] || 0;
      return out;
    },

    /* --- stats --- */
    stats: function () {
      if (!db) return null;
      const one = function (sql) { return rows(db, sql)[0][0]; };
      return {
        notes: one("SELECT count(*) FROM notes"),
        progress: one("SELECT count(*) FROM progress WHERE done=1"),
        activity: one("SELECT count(*) FROM activity"),
        sessions: one("SELECT count(*) FROM sessions"),
        studySeconds: one("SELECT coalesce(sum(seconds),0) FROM sessions"),
        bytes: db.export().length
      };
    },

    /* --- export / import (the real local .sqlite file) --- */
    exportB64: function () {
      if (!db) throw new Error("db not ready");
      persistNow();
      return bytesToB64(db.export());
    },
    importB64: function (b64) {
      const bytes = b64ToBytes(b64);
      let head = "";
      for (let i = 0; i < 16; ++i) head += String.fromCharCode(bytes[i]);
      if (head !== HEADER) throw new Error("not a SQLite database file");
      const cand = new SQLCtor.Database(bytes);
      const n = rows(cand, "SELECT count(*) FROM sqlite_master WHERE type='table' AND name IN ('meta','notes','progress','activity')")[0][0];
      if (n < 4) { cand.close(); throw new Error("database schema mismatch"); }
      cand.run(SCHEMA);            // idempotent: adds `sessions` to older files
      if (db) db.close();
      db = cand;
      persistNow();
      SCU.db.log("db_import", "replaced active database");
      for (const fn of afterImportFns) { try { fn(); } catch (e) { /* noop */ } }
    },
    exportFile: function () {
      const b64 = SCU.db.exportB64();
      const bin = atob(b64);
      const u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; ++i) u[i] = bin.charCodeAt(i);
      const blob = new Blob([u], { type: "application/x-sqlite3" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "sciComp-learning.sqlite";
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    },
    importFile: function (file) {
      return new Promise(function (resolve, reject) {
        const fr = new FileReader();
        fr.onload = function () {
          try {
            const bytes = new Uint8Array(fr.result);
            let s = "";
            const CH = 0x8000;
            for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
            SCU.db.importB64(btoa(s));
            resolve();
          } catch (e) { reject(e); }
        };
        fr.onerror = function () { reject(new Error("file read failed")); };
        fr.readAsArrayBuffer(file);
      });
    },

    /* --- hooks --- */
    onReady: function (fn) { if (db) { try { fn(); } catch (e) { /* noop */ } } else onReadyFns.push(fn); },
    afterImport: function (fn) { afterImportFns.push(fn); },

    /* --- test hooks --- */
    _reset: function () {
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
      if (db) { try { db.close(); } catch (e) { /* noop */ } }
      db = null;
      queue.length = 0;
    }
  };
  SCU.db.ready = ready;

  if (typeof window.addEventListener === "function") {
    window.addEventListener("pagehide", persistNow);
    window.addEventListener("beforeunload", persistNow);
  }

  if (typeof document !== "undefined" && typeof initSqlJs === "function") {
    SCU.db.boot().catch(function (e) {
      /* DB layer failed (wasm blocked?) — notes/progress keep working on
         the legacy localStorage path, nothing is lost. */
      if (typeof console !== "undefined") console.warn("SCU.db boot failed:", e && e.message);
    });
  }
})();
