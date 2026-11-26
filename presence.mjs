// Unofficial Discord Rich Presence for T3 Code.
// Not affiliated with, endorsed by, or supported by T3 Code, its developers, or Discord.
//
// Watches the T3 Code desktop window title ("<project> / <thread>") and mirrors it
// to Discord over the local RPC pipe. No dependencies; Windows only.

import net from "node:net";
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = path.join(DIR, "config.json");
const PID_PATH = path.join(DIR, ".presence.pid");

// Shared Discord application for this project. Application IDs are public; set
// "clientId" in config.json to use your own application instead.
const SHARED_CLIENT_ID = "1575441007443447818";

const DEFAULTS = {
  clientId: SHARED_CLIENT_ID,
  exeName: "T3 Code (Beta).exe",
  pollSeconds: 5,
  showProject: true,
  showThreadTitle: false, // thread titles can be sensitive; opt in
  idleText: "Idle",
  noProjectText: "Chatting with agents", // fallback when the thread can't be looked up
  projectHiddenText: "Working on a project", // used when showProject is false
  showScratchTitle: true, // "No project" threads: show the thread title as the project
  verbSeconds: 20, // how often the word on the second line changes
  verbs: [
    // long synonyms for "thinking"
    "Ratiocinating", "Excogitating", "Intellectualizing", "Conceptualizing",
    "Philosophizing", "Hypothesizing", "Contemplating", "Deliberating", "Cogitating",
    "Cerebrating", "Ruminating", "Speculating", "Introspecting", "Theorizing",
    "Brainstorming", "Extrapolating", "Rationalizing", "Syllogizing", "Overanalyzing",
    "Conjecturing", "Postulating", "Strategizing", "Scrutinizing", "Deciphering",
    "Synthesizing", "Mulling things over",
  ],
  largeImageKey: "", // optional: Rich Presence asset key uploaded in the Developer Portal
  largeImageText: "T3 Code",
  buttons: [], // e.g. [{ "label": "Get T3 Code", "url": "https://t3.codes" }]
};

const log = (...a) => console.log(new Date().toISOString(), ...a);

function loadConfig() {
  let user = {};
  try {
    user = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
  } catch (err) {
    if (err.code !== "ENOENT") log("config.json unreadable:", err.message);
  }
  const cfg = { ...DEFAULTS, ...user };
  if (!/^\d{17,20}$/.test(String(cfg.clientId ?? ""))) cfg.clientId = SHARED_CLIENT_ID;
  return cfg;
}

// ---------- single instance ----------
function claimSingleInstance() {
  try {
    const old = Number(fs.readFileSync(PID_PATH, "utf8"));
    if (old && old !== process.pid) {
      try {
        process.kill(old, 0);
        log(`already running (pid ${old}); exiting`);
        process.exit(0);
      } catch {
        /* stale pid file */
      }
    }
  } catch {
    /* no pid file */
  }
  fs.writeFileSync(PID_PATH, String(process.pid));
  const cleanup = () => {
    try {
      if (fs.readFileSync(PID_PATH, "utf8") === String(process.pid)) fs.unlinkSync(PID_PATH);
    } catch {}
  };
  process.on("exit", cleanup);
}

// ---------- T3 Code window detection ----------
const JUNK_TITLES = new Set(["N/A", "OleMainThreadWndName", "Default IME", "MSCTFIME UI", ""]);

function parseCsvLine(line) {
  const out = [];
  let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

/** Resolves to the main window title, or null when T3 Code isn't running. */
function getT3Window(exeName) {
  return new Promise((resolve) => {
    execFile(
      "tasklist",
      ["/v", "/fo", "csv", "/nh", "/fi", `IMAGENAME eq ${exeName}`],
      { windowsHide: true, timeout: 10_000 },
      (err, stdout) => {
        if (err) return resolve(null);
        const rows = stdout.split(/\r?\n/).filter((l) => l.startsWith('"')).map(parseCsvLine);
        if (rows.length === 0) return resolve(null);
        const titled = rows.map((r) => r[8]).find((t) => !JUNK_TITLES.has(t));
        resolve({ title: titled ?? "" });
      },
    );
  });
}

function parseTitle(title) {
  // Observed format: "<project> / <thread title>", with "No project" outside a project.
  const i = title.indexOf(" / ");
  let project = i >= 0 ? title.slice(0, i).trim() : title.trim();
  const thread = i >= 0 ? title.slice(i + 3).trim() : "";
  if (/^(no project|t3 code.*)$/i.test(project)) project = "";
  return { project, thread };
}

// ---------- T3 Code local state (read-only) ----------
// T3 Code keeps its threads/projects/runs in a SQLite file. We only read it; if the
// schema changes or the file is busy, we fall back to the window title alone.
const STATE_DB = path.join(process.env.USERPROFILE ?? "", ".t3", "userdata", "statev2.sqlite");
let DatabaseSync = null;
try {
  ({ DatabaseSync } = await import("node:sqlite"));
} catch {
  log("node:sqlite unavailable; using window title only");
}

const isScratchProject = (title, root) =>
  /^no project$/i.test(title ?? "") || /[\\/]\.t3[\\/]scratch[\\/]?$/i.test(root ?? "");

/** Looks up the focused thread by title, plus whether any agent is running. */
function readT3State(threadTitle) {
  if (!DatabaseSync || !fs.existsSync(STATE_DB)) return null;
  let db;
  try {
    db = new DatabaseSync(STATE_DB, { readOnly: true });
    const thread = threadTitle
      ? db.prepare(`
          SELECT t.thread_id AS id, t.title, p.title AS project, p.workspace_root AS root,
                 EXISTS (SELECT 1 FROM orchestration_v2_projection_runs r
                         WHERE r.thread_id = t.thread_id AND r.status = 'running') AS running
          FROM orchestration_v2_projection_threads t
          LEFT JOIN projection_projects p ON p.project_id = t.project_id
          WHERE t.title = ? AND t.deleted_at IS NULL
          ORDER BY t.updated_at DESC LIMIT 1`).get(threadTitle)
      : undefined;
    // Ignore runs stuck in "running" for more than 6h (e.g. after a crash).
    const since = new Date(Date.now() - 6 * 3600_000).toISOString();
    const { n } = db.prepare(`
      SELECT COUNT(*) AS n FROM orchestration_v2_projection_runs
      WHERE status = 'running' AND requested_at > ?`).get(since);
    return { thread: thread ?? null, anyRunning: n > 0 };
  } catch (e) {
    log("state db read failed:", e.message);
    return null;
  } finally {
    try { db?.close(); } catch {}
  }
}

let currentVerb = null;
let verbChangedAt = 0;
function pickVerb(cfg) {
  const verbs = (Array.isArray(cfg.verbs) && cfg.verbs.length ? cfg.verbs : DEFAULTS.verbs)
    .filter((v) => !/^vibing$/i.test(v));
  if (!currentVerb || Date.now() - verbChangedAt >= (Number(cfg.verbSeconds) || 20) * 1000) {
    let next;
    do next = verbs[Math.floor(Math.random() * verbs.length)];
    while (verbs.length > 1 && next === currentVerb);
    currentVerb = next;
    verbChangedAt = Date.now();
  }
  return currentVerb;
}

const clip = (s, n = 128) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const pad = (s) => (s && s.length < 2 ? s + " " : s); // Discord rejects 1-char fields

function buildActivity(cfg, win, startedAt) {
  let { project, thread } = parseTitle(win.title);
  const st = readT3State(thread);
  const scratch = st?.thread ? isScratchProject(st.thread.project, st.thread.root) : !project;
  if (st?.thread && !scratch) project = st.thread.project || project;

  let details;
  if (!win.title) details = cfg.idleText; // no readable window title (e.g. still starting up)
  else if (!cfg.showProject) details = cfg.projectHiddenText;
  else if (!scratch && project) details = `Working on ${project}`;
  else if (scratch && thread && cfg.showScratchTitle) details = `Scratch: ${thread}`;
  else details = cfg.noProjectText;

  let state = win.title ? `${pickVerb(cfg)}…` : undefined;
  if (state && cfg.showThreadTitle && thread && !scratch) state = `${state} · ${thread}`;
  const activity = {
    type: 0,
    details: pad(clip(details)),
    timestamps: { start: startedAt },
    instance: false,
  };
  if (state) activity.state = pad(clip(state));
  if (cfg.largeImageKey) {
    activity.assets = { large_image: cfg.largeImageKey, large_text: clip(cfg.largeImageText) };
  }
  if (Array.isArray(cfg.buttons) && cfg.buttons.length) activity.buttons = cfg.buttons.slice(0, 2);
  return activity;
}

// ---------- Discord IPC ----------
const OP = { HANDSHAKE: 0, FRAME: 1, CLOSE: 2, PING: 3, PONG: 4 };

class DiscordIpc {
  constructor(clientId) {
    this.clientId = clientId;
    this.sock = null;
    this.ready = false;
    this.buf = Buffer.alloc(0);
    this.nonce = 0;
  }

  async connect() {
    for (let i = 0; i < 10; i++) {
      try {
        this.sock = await new Promise((resolve, reject) => {
          const s = net.createConnection(`\\\\?\\pipe\\discord-ipc-${i}`);
          s.once("connect", () => resolve(s));
          s.once("error", reject);
        });
        break;
      } catch {
        this.sock = null;
      }
    }
    if (!this.sock) throw new Error("Discord is not running (no IPC pipe)");

    return new Promise((resolve, reject) => {
      const fail = (e) => { this.close(); reject(e); };
      this.sock.on("data", (d) => this.onData(d, resolve, fail));
      this.sock.on("error", (e) => fail(e));
      this.sock.on("close", () => { this.ready = false; this.sock = null; fail(new Error("pipe closed")); });
      this.send(OP.HANDSHAKE, { v: 1, client_id: this.clientId });
    });
  }

  onData(chunk, onReady, onFail) {
    this.buf = Buffer.concat([this.buf, chunk]);
    while (this.buf.length >= 8) {
      const op = this.buf.readInt32LE(0);
      const len = this.buf.readInt32LE(4);
      if (this.buf.length < 8 + len) return;
      let msg = {};
      try { msg = JSON.parse(this.buf.subarray(8, 8 + len).toString("utf8")); } catch {}
      this.buf = this.buf.subarray(8 + len);

      if (op === OP.PING) this.send(OP.PONG, msg);
      else if (op === OP.CLOSE) onFail(new Error(`Discord closed connection: ${msg.message ?? msg.code}`));
      else if (op === OP.FRAME) {
        if (msg.evt === "READY") {
          this.ready = true;
          log(`connected to Discord as ${msg.data?.user?.username ?? "unknown user"}`);
          onReady();
        } else if (msg.evt === "ERROR") {
          log("Discord error:", msg.data?.message ?? JSON.stringify(msg.data));
        }
      }
    }
  }

  send(op, payload) {
    if (!this.sock) return;
    const json = Buffer.from(JSON.stringify(payload), "utf8");
    const header = Buffer.alloc(8);
    header.writeInt32LE(op, 0);
    header.writeInt32LE(json.length, 4);
    this.sock.write(Buffer.concat([header, json]));
  }

  setActivity(activity) {
    if (!this.ready) return;
    const args = { pid: process.pid };
    if (activity) args.activity = activity;
    this.send(OP.FRAME, { cmd: "SET_ACTIVITY", args, nonce: String(++this.nonce) });
  }

  close() {
    this.ready = false;
    try { this.sock?.destroy(); } catch {}
    this.sock = null;
  }
}

// ---------- main loop ----------
async function main() {
  claimSingleInstance();
  let cfg = loadConfig();
  log("Unofficial Discord presence for T3 Code. Not affiliated with T3 Code or Discord.");

  let ipc = null;
  let connecting = false;
  let lastSent = null; // JSON of last activity sent (or "null" for cleared)
  let startedAt = null;
  let retryAt = 0;

  const ensureConnected = async () => {
    if (ipc?.ready || connecting || Date.now() < retryAt) return;
    connecting = true;
    const next = new DiscordIpc(cfg.clientId);
    try {
      await next.connect();
      ipc = next;
      lastSent = null; // re-send after reconnect
    } catch (e) {
      log("discord:", e.message);
      ipc = null;
      retryAt = Date.now() + 15_000;
    } finally {
      connecting = false;
    }
  };

  const tick = async () => {
    cfg = loadConfig(); // pick up edits without a restart
    const win = await getT3Window(cfg.exeName);

    if (!win) {
      startedAt = null;
      if (ipc?.ready && lastSent !== "null") {
        ipc.setActivity(null);
        lastSent = "null";
        log("T3 Code closed; presence cleared");
      }
      return;
    }

    startedAt ??= Date.now();
    await ensureConnected();
    if (!ipc?.ready) return;

    const activity = buildActivity(cfg, win, startedAt);
    const key = JSON.stringify(activity);
    if (key !== lastSent) {
      ipc.setActivity(activity);
      lastSent = key;
      log("presence:", activity.details, activity.state ? `| ${activity.state}` : "");
    }
  };

  const shutdown = () => {
    try { ipc?.setActivity(null); } catch {}
    setTimeout(() => process.exit(0), 200);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  log("watching for", cfg.exeName);
  const loop = async () => {
    try { await tick(); } catch (e) { log("tick failed:", e.message); }
    setTimeout(loop, Math.max(2, Number(cfg.pollSeconds) || 5) * 1000);
  };
  loop();
}

main();
