const ROOT_FOLDER_NAME = "GroupTab";
const SEARCH_MIN_GROUPS = 5; // kolom cari baru muncul bila group sebanyak ini atau lebih
const tabsText = (n) => `${n} tab${n === 1 ? "" : "s"}`;
const $ = (id) => document.getElementById(id);

// ---------- utilitas tampilan
// Semua teks dari bookmark/tab masuk lewat textContent (bukan innerHTML), jadi aman dari HTML berbahaya.
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, val] of Object.entries(props)) {
    if (val === false || val == null) continue;
    if (key === "class") node.className = val;
    else if (key === "text") node.textContent = val;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), val);
    else node.setAttribute(key, val === true ? "" : val);
  }
  for (const child of children.flat()) if (child != null) node.append(child);
  return node;
}

// Ikon statis (bukan data pengguna), aman disisipkan sebagai SVG.
const ICONS = {
  open: '<path d="M7 17L17 7M9 7h8v8"/>',
  more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  add: '<path d="M12 5v14M5 12h14"/>',
  overwrite: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  rename: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  stack: '<rect x="3" y="7" width="14" height="13" rx="2"/><path d="M7 4h12a2 2 0 0 1 2 2v11"/>'
};
function icon(name) {
  const span = document.createElement("span");
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
  return span.firstChild;
}

let toastTimer;
function toast(text, kind = "") {
  const t = $("toast");
  t.textContent = text;
  t.className = `toast show ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 3500);
}

// Jalankan aksi dengan tombol terkunci (mencegah klik ganda) dan tampilkan galat bila gagal.
async function run(task, ...buttons) {
  buttons.forEach(b => { if (b) b.disabled = true; });
  try {
    await task();
  } catch (err) {
    console.error(err);
    toast(`Something went wrong: ${err && err.message ? err.message : err}`, "error");
  } finally {
    buttons.forEach(b => { if (b) b.disabled = false; });
  }
}

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
function relativeTime(ms) {
  const diffSec = (ms - Date.now()) / 1000;
  const steps = [["year", 31536000], ["month", 2592000], ["week", 604800], ["day", 86400], ["hour", 3600], ["minute", 60]];
  for (const [unit, sec] of steps) {
    if (Math.abs(diffSec) >= sec) return rtf.format(Math.round(diffSec / sec), unit);
  }
  return "just now";
}

function faviconUrl(pageUrl) {
  const url = new URL(chrome.runtime.getURL("/_favicon/"));
  url.searchParams.set("pageUrl", pageUrl);
  url.searchParams.set("size", "32");
  return url.toString();
}

// ---------- data (bookmark)
async function getRootFolder() {
  const results = await chrome.bookmarks.search({ title: ROOT_FOLDER_NAME });
  const existing = results.find(n => !n.url);
  if (existing) return existing;

  const tree = await chrome.bookmarks.getTree();
  const topLevel = tree[0].children || [];
  const otherBookmarks = topLevel.find(n => !n.url) || topLevel[0];
  return chrome.bookmarks.create({ parentId: otherBookmarks.id, title: ROOT_FOLDER_NAME });
}

// Jika ada beberapa tab yang dipilih (Ctrl/Shift+klik), hanya tab itu yang diambil.
// Tab aktif selalu ter-highlight, jadi 1 tab highlight berarti tidak ada pilihan -> ambil semua tab.
async function getOpenTabsForSaving() {
  const tabs = (await chrome.tabs.query({ currentWindow: true }))
    .filter(t => t.url && t.id !== undefined);
  const selected = tabs.filter(t => t.highlighted);
  const usingSelection = selected.length > 1;
  const result = usingSelection ? selected : tabs;
  result.usingSelection = usingSelection;
  return result;
}

function tabsLabel(tabs) {
  return tabs.usingSelection
    ? `${tabs.length} selected tab${tabs.length === 1 ? "" : "s"}`
    : tabsText(tabs.length);
}

async function updateSaveState() {
  const tabs = await getOpenTabsForSaving();
  $("saveLabel").textContent = tabs.length ? `Save ${tabsLabel(tabs)}` : "No tabs to save";
  $("saveBtn").disabled = tabs.length === 0;
  $("saveHint").textContent = tabs.usingSelection
    ? "Only the tabs you selected will be saved."
    : "Ctrl- or Shift-click tabs to save only some of them.";
}

async function saveCurrentTabsAsGroup() {
  const nameInput = $("groupName");
  const name = nameInput.value.trim() || `Group ${new Date().toLocaleString()}`;

  const validTabs = await getOpenTabsForSaving();
  if (validTabs.length === 0) {
    toast("There are no tabs to save.");
    return;
  }

  const root = await getRootFolder();
  const groupFolder = await chrome.bookmarks.create({ parentId: root.id, title: name });

  for (const tab of validTabs) {
    await chrome.bookmarks.create({
      parentId: groupFolder.id,
      title: tab.title || tab.url,
      url: tab.url
    });
  }

  nameInput.value = "";
  toast(`Saved "${name}" (${tabsLabel(validTabs)}).`);
  await loadSavedGroups();
}

async function addTabsToGroup(folderId, groupTitle) {
  const validTabs = await getOpenTabsForSaving();
  if (validTabs.length === 0) {
    toast("There are no tabs to add.");
    return;
  }

  const existing = await chrome.bookmarks.getChildren(folderId);
  const knownUrls = new Set(existing.filter(bm => bm.url).map(bm => bm.url));
  let added = 0;

  for (const tab of validTabs) {
    if (knownUrls.has(tab.url)) continue;
    knownUrls.add(tab.url);
    await chrome.bookmarks.create({
      parentId: folderId,
      title: tab.title || tab.url,
      url: tab.url
    });
    added++;
  }

  const skipped = validTabs.length - added;
  if (added === 0) {
    toast(`All these tabs are already in "${groupTitle}".`);
  } else {
    toast(`Added ${tabsText(added)} to "${groupTitle}"` +
      (skipped > 0 ? `. Skipped ${skipped} already there.` : "."));
  }
  await loadSavedGroups();
}

async function overwriteGroup(folderId, groupTitle) {
  const validTabs = await getOpenTabsForSaving();
  if (validTabs.length === 0) {
    toast("There are no tabs to save.");
    return;
  }

  const oldBookmarks = await chrome.bookmarks.getChildren(folderId);

  // Buat bookmark baru dulu, baru hapus yang lama, supaya isi group tidak hilang jika gagal di tengah jalan.
  for (const tab of validTabs) {
    await chrome.bookmarks.create({
      parentId: folderId,
      title: tab.title || tab.url,
      url: tab.url
    });
  }

  for (const bm of oldBookmarks) {
    await chrome.bookmarks.removeTree(bm.id);
  }

  toast(`Replaced "${groupTitle}" with ${tabsLabel(validTabs)}.`);
  await loadSavedGroups();
}

async function openGroup(folderId, groupTitle) {
  const bookmarks = await chrome.bookmarks.getChildren(folderId);
  const createdTabIds = [];

  for (const bm of bookmarks) {
    if (!bm.url) continue;
    const tab = await chrome.tabs.create({ url: bm.url, active: false });
    createdTabIds.push(tab.id);
  }

  if (createdTabIds.length > 1) {
    const groupId = await chrome.tabs.group({ tabIds: createdTabIds });
    await chrome.tabGroups.update(groupId, { title: groupTitle, color: "blue" });
  }

  if (createdTabIds.length > 0) {
    chrome.tabs.update(createdTabIds[0], { active: true });
  } else {
    toast(`"${groupTitle}" has no tabs.`);
  }
}

async function deleteGroup(folderId, groupTitle) {
  await chrome.bookmarks.removeTree(folderId);
  toast(`Deleted "${groupTitle}".`);
  await loadSavedGroups();
}

// ---------- tampilan daftar group
// Petak pratinjau seperti folder: favicon hingga 4 situs berbeda (2x2), satu situs tampil lebih besar.
function favStack(links) {
  const hosts = new Map();
  for (const bm of links) {
    let host;
    try { host = new URL(bm.url).host; } catch { continue; }
    if (!hosts.has(host)) hosts.set(host, bm.url);
    if (hosts.size === 4) break;
  }
  const wrap = el("span", { class: `favs${hosts.size === 1 ? " solo" : ""}`, "aria-hidden": "true" });
  for (const url of hosts.values()) {
    const img = el("img", { class: "fav", src: faviconUrl(url), alt: "" });
    img.addEventListener("error", () => img.replaceWith(el("span", { class: "fav fav-empty" })));
    wrap.append(img);
  }
  if (hosts.size === 0) wrap.append(el("span", { class: "fav fav-empty" }));
  return wrap;
}

function closeOtherPanels(except) {
  for (const li of document.querySelectorAll(".item")) {
    if (li === except) continue;
    li.querySelector(".panel").hidden = true;
    li.querySelector(".more").setAttribute("aria-expanded", "false");
  }
}

function showActions(li, folder, linkCount) {
  const panel = li.querySelector(".panel");
  const action = (name, label, onclick, cls = "", title = null) =>
    el("button", { class: `act ${cls}`, type: "button", onclick, title }, icon(name), el("span", { text: label }));

  const addBtn = action("add", "Add open tabs", () => run(() => addTabsToGroup(folder.id, folder.title), addBtn));
  panel.replaceChildren(el("div", { class: "actions" },
    addBtn,
    action("overwrite", "Replace tabs", () => showConfirm(li, folder, linkCount,
      `Replace the ${tabsText(linkCount)} in "${folder.title}" with the tabs open now?`, "Replace",
      () => overwriteGroup(folder.id, folder.title)), "", "Replace this group's tabs with the tabs open now"),
    action("rename", "Rename", () => startRename(li, folder)),
    action("trash", "Delete group", () => showConfirm(li, folder, linkCount,
      `Delete "${folder.title}" and its ${tabsText(linkCount)}? You can't undo this.`, "Delete",
      () => deleteGroup(folder.id, folder.title)), "danger")
  ));
}

function showConfirm(li, folder, linkCount, message, yesLabel, onYes) {
  const panel = li.querySelector(".panel");
  const cancel = el("button", { class: "btn btn-sm btn-ghost", type: "button", text: "Cancel",
    onclick: () => showActions(li, folder, linkCount) });
  const yes = el("button", { class: "btn btn-sm btn-danger", type: "button", text: yesLabel,
    onclick: () => run(onYes, yes, cancel) });
  panel.replaceChildren(el("div", { class: "confirm", role: "alertdialog", "aria-label": message },
    el("p", { text: message }),
    el("div", { class: "confirm-btns" }, cancel, yes)));
  cancel.focus(); // aman: fokus awal di Cancel
}

function startRename(li, folder) {
  const row = li.querySelector(".item-row");
  li.querySelector(".panel").hidden = true;
  const input = el("input", { class: "field", value: folder.title, "aria-label": "New group name" });
  const saveBtn = el("button", { class: "btn btn-sm btn-accent", type: "button", text: "Save" });
  row.replaceChildren(el("div", { class: "rename" }, input, saveBtn));
  input.focus();
  input.select();

  let done = false;
  const finish = (save) => run(async () => {
    if (done) return;
    done = true;
    const newTitle = input.value.trim();
    if (save && newTitle && newTitle !== folder.title) {
      await chrome.bookmarks.update(folder.id, { title: newTitle });
      toast(`Renamed to "${newTitle}".`);
    }
    await loadSavedGroups();
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") finish(true);
    if (e.key === "Escape") {
      e.preventDefault(); // jangan sampai popup tertutup
      finish(false);
    }
  });
  saveBtn.addEventListener("mousedown", (e) => e.preventDefault()); // cegah blur menyimpan dua kali
  saveBtn.addEventListener("click", () => finish(true));
  input.addEventListener("blur", () => finish(true));
}

function renderItem(folder, children) {
  const links = children.filter(c => c.url);
  const when = relativeTime(folder.dateGroupModified || folder.dateAdded);

  const main = el("button", { class: "item-main", type: "button", title: `Open ${tabsText(links.length)} in a tab group` },
    favStack(links),
    el("span", { class: "item-text" },
      el("span", { class: "item-name", text: folder.title }),
      el("span", { class: "item-meta", text: `${tabsText(links.length)} · ${when}` })),
    el("span", { class: "go" }, icon("open")));
  main.addEventListener("click", () => run(() => openGroup(folder.id, folder.title), main));

  const more = el("button", { class: "icon-btn more", type: "button", "aria-expanded": "false",
    "aria-label": `More actions for ${folder.title}`, title: "More actions" }, icon("more"));
  const panel = el("div", { class: "panel", hidden: true });
  const li = el("li", { class: "item", "data-name": folder.title.toLowerCase() },
    el("div", { class: "item-row" }, main, more), panel);

  more.addEventListener("click", () => {
    const opening = panel.hidden;
    closeOtherPanels(li);
    panel.hidden = !opening;
    more.setAttribute("aria-expanded", String(opening));
    if (opening) showActions(li, folder, links.length);
  });
  return li;
}

function emptyState() {
  return el("li", { class: "empty" }, icon("stack"),
    el("strong", { text: "No groups yet" }),
    el("span", { text: "Save the tabs you have open to get started." }));
}

function applySearch() {
  const q = $("search").value.trim().toLowerCase();
  let shown = 0;
  for (const li of document.querySelectorAll(".item")) {
    const match = !q || li.dataset.name.includes(q);
    li.hidden = !match;
    if (match) shown++;
  }
  const none = $("noMatch");
  if (none) none.hidden = shown > 0;
}

async function loadSavedGroups() {
  const listEl = $("groupList");
  const root = await getRootFolder();
  const folders = (await chrome.bookmarks.getChildren(root.id)).filter(n => !n.url);

  const items = [];
  for (const folder of folders) {
    items.push(renderItem(folder, await chrome.bookmarks.getChildren(folder.id)));
  }

  if (items.length === 0) {
    listEl.replaceChildren(emptyState());
  } else {
    listEl.replaceChildren(...items, el("li", { id: "noMatch", class: "empty", hidden: true, text: "No groups match your search." }));
  }

  $("groupCount").hidden = folders.length === 0;
  $("groupCount").textContent = folders.length;
  $("summary").textContent = folders.length
    ? `${folders.length} group${folders.length === 1 ? "" : "s"} saved in your "${ROOT_FOLDER_NAME}" bookmarks folder.`
    : "Save your open tabs as a group and reopen them anytime.";
  $("searchWrap").hidden = folders.length < SEARCH_MIN_GROUPS;
  if (!$("searchWrap").hidden) applySearch();
}

function renderFooter() {
  $("footer").replaceChildren(
    "Made by Fandi Presly Simamora · ",
    el("a", { href: "https://github.com/fandipres", target: "_blank", rel: "noopener", text: "github.com/fandipres" }));
}

// ---------- mulai
async function save() {
  if ($("saveBtn").disabled) return;
  $("saveLabel").textContent = "Saving...";
  $("saveBtn").setAttribute("aria-busy", "true");
  await run(saveCurrentTabsAsGroup, $("saveBtn"));
  $("saveBtn").removeAttribute("aria-busy");
  await run(updateSaveState);
}
$("saveBtn").addEventListener("click", save);
$("groupName").addEventListener("keydown", (e) => { if (e.key === "Enter") save(); });
$("search").addEventListener("input", applySearch);

renderFooter();
run(updateSaveState);
run(loadSavedGroups);
