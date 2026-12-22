// StacherQuick (Firefox): background event page.
const HOST = "com.stacherquick.host";
const FORMATS = { mp4: "MP4 (video)", mp3: "MP3 (audio)", wav: "WAV (audio)" };
const AUDIO = new Set(["mp3", "wav"]);
const YT_PATTERNS = ["*://*.youtube.com/*", "*://youtu.be/*"];
const CTX = ["link", "page", "video", "frame"];

// ---------- settings ----------
async function getSettings() {
  const s = await browser.storage.local.get([
    "mode", "folder", "audioFolder", "audioSame", "lastFolder",
    "cookiesSource", "cookiesFile", "cookiesAlways", "lastFormat",
  ]);
  return {
    mode: s.mode || "folder",
    folder: s.folder || "",
    audioFolder: s.audioFolder || "",
    audioSame: s.audioSame !== false,
    lastFolder: s.lastFolder || "",
    cookies: { source: s.cookiesSource || "none", file: s.cookiesFile || "", always: !!s.cookiesAlways },
    lastFormat: s.lastFormat || "mp4",
  };
}

// ---------- context menu ----------
browser.runtime.onInstalled.addListener(async () => {
  await browser.contextMenus.removeAll();
  const add = (o) => browser.contextMenus.create({ contexts: CTX, documentUrlPatterns: YT_PATTERNS, ...o });
  add({ id: "sq-root", title: "Stash" });
  for (const [id, title] of Object.entries(FORMATS)) add({ id: "sq-" + id, parentId: "sq-root", title });
  add({ id: "sq-sep1", parentId: "sq-root", type: "separator" });
  add({ id: "sq-pl", parentId: "sq-root", title: "Whole playlist" });
  for (const [id, title] of Object.entries(FORMATS)) add({ id: "sq-pl-" + id, parentId: "sq-pl", title });
  add({ id: "sq-clip", parentId: "sq-root", title: "Clip a section…" });
});

browser.contextMenus.onClicked.addListener((info, tab) => {
  const id = String(info.menuItemId);
  if (id === "sq-clip") {
    const url = pickVideoUrl(info.linkUrl) || pickVideoUrl(info.pageUrl);
    if (!url) return notify("No video here", "Right-click a video, thumbnail or video page.");
    if (!tab || tab.id == null) return;
    browser.tabs
      .sendMessage(tab.id, { type: "openClip", url, samePage: !info.linkUrl || pickVideoUrl(info.pageUrl) === url })
      .catch(() => notify("Reload the YouTube tab", "Reload the page once so StacherQuick can clip there, then try again."));
    return;
  }
  const pl = id.match(/^sq-pl-(\w+)$/);
  if (pl) {
    const url = pickPlaylistUrl(info.linkUrl) || pickPlaylistUrl(info.pageUrl);
    if (!url) return notify("No playlist here", "Right-click a playlist link, or open a video that's playing from a playlist.");
    return startDownload({ url, kind: pl[1], playlist: true });
  }
  const kind = id.replace("sq-", "");
  if (!FORMATS[kind]) return;
  const url = pickVideoUrl(info.linkUrl) || pickVideoUrl(info.pageUrl);
  if (!url) return notify("No video here", "Right-click a video, thumbnail or video page.");
  startDownload({ url, kind });
});

// ---------- keyboard shortcut ----------
browser.commands.onCommand.addListener(async (command) => {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  const url = tab && pickVideoUrl(tab.url);
  if (!url) return notify("No video on this tab", "Open a YouTube video, then press the shortcut.");
  const s = await getSettings();
  const kind = command === "download-mp3" ? "mp3" : command === "download-mp4" ? "mp4" : s.lastFormat;
  startDownload({ url, kind });
});

// Single-video URL (drops playlist/radio params).
function pickVideoUrl(raw) {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.hostname === "youtu.be") return "https://www.youtube.com/watch?v=" + u.pathname.slice(1);
    if (!/youtube\.com$/.test(u.hostname)) return null;
    if (u.pathname === "/watch" && u.searchParams.get("v")) return "https://www.youtube.com/watch?v=" + u.searchParams.get("v");
    const m = u.pathname.match(/^\/(shorts|live|embed)\/([\w-]{6,})/);
    if (m) return "https://www.youtube.com/watch?v=" + m[2];
  } catch (_) {}
  return null;
}

function pickPlaylistUrl(raw) {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (!/youtube\.com$|youtu\.be$/.test(u.hostname)) return null;
    const list = u.searchParams.get("list");
    if (list) return "https://www.youtube.com/playlist?list=" + list;
  } catch (_) {}
  return null;
}

// ---------- messages from page script / popup ----------
// In Firefox, returning a Promise from runtime.onMessage sends its resolved value as the reply.
browser.runtime.onMessage.addListener((msg) => handleMessage(msg));

async function handleMessage(msg) {
  switch (msg.type) {
    case "download": {
      const url = msg.playlist ? pickPlaylistUrl(msg.url) : pickVideoUrl(msg.url);
      if (url) startDownload({ url, kind: msg.format, playlist: !!msg.playlist, section: msg.section || null });
      return { ok: !!url };
    }
    case "cancel":
      cancelJob(msg.id);
      return { ok: true };
    case "retry":
      await retryJob(msg.id);
      return { ok: true };
    case "pickFolder":
      return oneShot({ action: "pickFolder", initial: msg.initial, title: msg.title });
    case "pickFile":
      return oneShot({ action: "pickFile", initial: msg.initial });
    case "reveal":
      return oneShot({ action: "reveal", path: msg.path, folder: msg.folder });
    case "open":
      return oneShot({ action: "open", path: msg.path });
    case "ping":
      return oneShot({ action: "ping" });
    case "ytdlpStatus":
      return ytdlpStatus(msg.force);
    case "ytdlpUpdate": {
      const r = await oneShot({ action: "ytdlpUpdate" });
      if (r && r.current) await browser.storage.local.set({ ytdlp: { ...r, ts: Date.now() } });
      return r;
    }
    case "openShortcuts":
      try {
        await browser.commands.openShortcutSettings();
        return { ok: true };
      } catch (e) {
        return { ok: false, error: String((e && e.message) || e) };
      }
  }
}

async function oneShot(payload) {
  try {
    return await browser.runtime.sendNativeMessage(HOST, payload);
  } catch (e) {
    return { type: "error", error: (e && e.message) || String(e) };
  }
}

// yt-dlp version check, cached for 12 hours.
async function ytdlpStatus(force) {
  const { ytdlp } = await browser.storage.local.get("ytdlp");
  if (!force && ytdlp && Date.now() - ytdlp.ts < 12 * 3600 * 1000) return ytdlp;
  const r = await oneShot({ action: "ytdlpStatus" });
  if (r && r.current) {
    const val = { ...r, ts: Date.now() };
    await browser.storage.local.set({ ytdlp: val });
    if (r.updateAvailable) browser.action.setBadgeText({ text: "↑" }).catch(() => {});
    return val;
  }
  return r;
}

// ---------- download jobs (shown in popup) ----------
const ports = new Map(); // job id -> native port
// An open native port keeps Firefox's event page alive while a download runs.
// Job writes are chained so progress from two downloads can't overwrite each other.
let jobWrites = Promise.resolve();

function updateJob(id, patch) {
  jobWrites = jobWrites
    .then(async () => {
      const { jobs = [] } = await browser.storage.local.get("jobs");
      const i = jobs.findIndex((j) => j.id === id);
      if (i >= 0) Object.assign(jobs[i], patch);
      else jobs.unshift({ id, ...patch });
      const trimmed = jobs.slice(0, 25);
      await browser.storage.local.set({ jobs: trimmed });
      updateBadge(trimmed);
    })
    .catch(() => {});
  return jobWrites;
}

async function getJob(id) {
  const { jobs = [] } = await browser.storage.local.get("jobs");
  return jobs.find((j) => j.id === id);
}

function updateBadge(jobs) {
  const active = jobs.filter((j) => j.status === "downloading" || j.status === "waiting").length;
  browser.action.setBadgeBackgroundColor({ color: "#e53935" }).catch(() => {});
  browser.action.setBadgeText({ text: active ? String(active) : "" }).catch(() => {});
}

function folderFor(s, kind) {
  if (s.mode !== "folder") return { folder: null, saveAs: null };
  if (AUDIO.has(kind) && !s.audioSame) return { folder: s.audioFolder || null, saveAs: s.audioFolder ? null : "audioFolder" };
  return { folder: s.folder || null, saveAs: s.folder ? null : "folder" };
}

async function startDownload(job, existingId) {
  const s = await getSettings();
  const { folder, saveAs } = folderFor(s, job.kind);
  const id = existingId || Date.now() + "-" + Math.random().toString(36).slice(2, 6);
  browser.storage.local.set({ lastFormat: job.kind });
  const title = job.title || (await fetchTitle(job.url, job.playlist));
  await updateJob(id, {
    url: job.url, kind: job.kind, playlist: !!job.playlist, section: job.section || null, title,
    status: folder ? "downloading" : "waiting", percent: 0, item: 0, total: 0, stage: "",
    error: "", detail: "", file: "", ts: Date.now(),
  });

  let port;
  try {
    port = browser.runtime.connectNative(HOST);
  } catch (e) {
    return fail(id, String((e && e.message) || e));
  }
  ports.set(id, port);
  let finished = false;
  const finish = () => {
    finished = true;
    ports.delete(id);
    try { port.disconnect(); } catch (_) {}
  };
  port.onMessage.addListener((m) => {
    if (m.type === "started") {
      updateJob(id, { status: "downloading", folder: m.folder });
      if (!folder) browser.storage.local.set({ lastFolder: m.folder });
      // "Set folders" mode but this kind had no folder yet: the first pick becomes it.
      if (saveAs) browser.storage.local.set({ [saveAs]: m.folder });
    } else if (m.type === "progress") {
      updateJob(id, { percent: m.percent, stage: m.stage || "", item: m.item || 0, total: m.total || 0 });
    } else if (m.type === "done") {
      finish();
      const patch = { status: "done", percent: 100, stage: "", file: m.file || "", folder: m.folder };
      if (job.playlist) Object.assign(patch, { count: m.count, failed: m.failed, total: m.total });
      updateJob(id, patch);
      const what = job.playlist ? `Playlist: ${m.count} file${m.count === 1 ? "" : "s"}${m.failed ? `, ${m.failed} failed` : ""}` : m.name || title || job.url;
      notify(`Downloaded ${job.kind.toUpperCase()}${job.section ? " clip" : ""}`, what);
    } else if (m.type === "cancelled") {
      finish();
      updateJob(id, { status: "cancelled", stage: "" });
    } else if (m.type === "error") {
      finish();
      fail(id, m.error, m.detail);
    }
  });
  port.onDisconnect.addListener(() => {
    ports.delete(id);
    if (!finished) {
      const msg =
        (port.error && port.error.message) ||
        (browser.runtime.lastError && browser.runtime.lastError.message) ||
        "The helper closed unexpectedly.";
      fail(id, msg);
    }
  });
  try {
    port.postMessage({
      action: "download",
      url: job.url,
      format: job.kind,
      playlist: !!job.playlist,
      section: job.section || null,
      folder,
      lastFolder: s.lastFolder || s.folder,
      cookies: s.cookies,
    });
  } catch (e) {
    ports.delete(id);
    fail(id, (e && e.message) || String(e));
  }
}

function cancelJob(id) {
  const port = ports.get(id);
  if (port) {
    try { port.postMessage({ action: "cancel" }); } catch (_) { updateJob(id, { status: "cancelled" }); }
  } else updateJob(id, { status: "cancelled" });
}

async function retryJob(id) {
  const j = await getJob(id);
  if (!j) return;
  await startDownload({ url: j.url, kind: j.kind, playlist: j.playlist, section: j.section, title: j.title }, id);
}

async function fail(id, error, detail) {
  await updateJob(id, { status: "error", error: error || "Download failed.", detail: detail || "", stage: "" });
  notify("Download failed", (error || "").slice(0, 200));
}

async function fetchTitle(url, playlist) {
  try {
    const r = await fetch("https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent(url));
    if (r.ok) return (await r.json()).title;
  } catch (_) {}
  return playlist ? "Playlist" : "";
}

function notify(title, message) {
  browser.notifications
    .create({
      type: "basic",
      iconUrl: browser.runtime.getURL("icons/128.png"),
      title,
      message: message || "",
    })
    .catch(() => {});
}

// Check yt-dlp once when the browser starts.
browser.runtime.onStartup.addListener(() => ytdlpStatus(false));
