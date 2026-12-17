'use strict';

/* =========================================================
   Jrewing – recipes, meal calendar, shopping list, stats.
   Data lives on the device: recipes/plan in localStorage,
   photos in IndexedDB. Backup/restore via the settings menu.
   ========================================================= */

// ---------- helpers ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const norm = s => s.trim().replace(/\s+/g, ' ');
const cmp = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' });

const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const today = () => ymd(new Date());
const fmtDay = (s, opts = { weekday: 'short', day: 'numeric', month: 'short' }) => parseYmd(s).toLocaleDateString(undefined, opts);
const daysBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 86400000);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// ---------- Material icons ----------
const P = {
  add: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
  close: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  left: 'M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z',
  right: 'M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z',
  search: 'M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z',
  check: 'M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
  heart: 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z',
  heartO: 'M16.5 3c-1.74 0-3.41.81-4.5 2.09C10.91 3.81 9.24 3 7.5 3 4.42 3 2 5.42 2 8.5c0 3.78 3.4 6.86 8.55 11.54L12 21.35l1.45-1.32C18.6 15.36 22 12.28 22 8.5 22 5.42 19.58 3 16.5 3zm-4.4 15.55-.1.1-.1-.1C7.14 14.24 4 11.39 4 8.5 4 6.5 5.5 5 7.5 5c1.54 0 3.04.99 3.57 2.36h1.87C13.46 5.99 14.96 5 16.5 5c2 0 3.5 1.5 3.5 3.5 0 2.89-3.14 5.74-7.9 10.05z',
  star: 'M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z',
  camera: 'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM9 2 7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z',
  upload: 'M5 20h14v-2H5v2zm0-10h4v6h6v-6h4l-7-7-7 7z',
  download: 'M5 20h14v-2H5v2zM19 9h-4V3H9v6H5l7 7 7-7z',
  del: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
  edit: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
  share: 'M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z',
  event: 'M17 12h-5v5h5v-5zM16 1v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2h-1V1h-2zm3 18H5V8h14v11z',
  sort: 'M3 18h6v-2H3v2zM3 6v2h18V6H3zm0 7h12v-2H3v2z',
  cart: 'M7 18c-1.1 0-1.99.9-1.99 2S5.9 22 7 22s2-.9 2-2-.9-2-2-2zM1 2v2h2l3.6 7.59-1.35 2.45c-.16.28-.25.61-.25.96 0 1.1.9 2 2 2h12v-2H7.42c-.14 0-.25-.11-.25-.25l.03-.12.9-1.63h7.45c.75 0 1.41-.41 1.75-1.03l3.58-6.49A1 1 0 0 0 20 4H5.21l-.94-2H1zm16 16c-1.1 0-1.99.9-1.99 2s.89 2 1.99 2 2-.9 2-2-.9-2-2-2z',
  book: 'M8.1 13.34l2.83-2.83L3.91 3.5c-1.56 1.56-1.56 4.09 0 5.66l4.19 4.18zm6.78-1.81c1.53.71 3.68.21 5.27-1.38 1.91-1.91 2.28-4.65.81-6.12-1.46-1.46-4.2-1.1-6.12.81-1.59 1.59-2.09 3.74-1.38 5.27L3.7 19.87l1.41 1.41L12 14.41l6.88 6.88 1.41-1.41L13.41 13l1.47-1.47z',
  chart: 'M5 9.2h3V19H5zM10.6 5h2.8v14h-2.8zm5.6 8H19v6h-2.8z',
  out: 'M11 9H9V2H7v7H5V2H3v7c0 2.12 1.66 3.84 3.75 3.97V22h2.5v-9.03C11.34 12.84 13 11.12 13 9V2h-2v7zm5-3v8h2.5v8H21V2c-2.76 0-5 2.24-5 4z'
};
const icon = (n, cls = '') => `<svg viewBox="0 0 24 24"${cls ? ` class="${cls}"` : ''}><path d="${P[n]}"/></svg>`;

// ---------- storage ----------
const KEY = 'jrewing.v1';
const DEFAULT_SLOTS = [
  { id: 'breakfast', name: 'Breakfast', on: true },
  { id: 'lunch', name: 'Lunch', on: true },
  { id: 'dinner', name: 'Dinner', on: true }
];
const defaultDb = () => ({
  version: 3,
  tags: ['Main', 'Side', 'Salad'],
  ingredients: [],   // {id, name}
  recipes: [],       // {id, name, tags[], ingredientIds[], notes, fav, rating 0-5, createdAt}
  plan: [],          // {id, date:'YYYY-MM-DD', slot, recipeId} or {id, date, slot, out:true, place}
  shopping: { range: '7', from: '', to: '', checked: {}, extras: [] },
  settings: { slots: DEFAULT_SLOTS.map(s => ({ ...s })) }
});
function migrate(d) {
  const base = defaultDb();
  const out = { ...base, ...d, shopping: { ...base.shopping, ...d.shopping }, settings: { ...base.settings, ...d.settings } };
  delete out.settings.eventTime; delete out.settings.gcalTimed; delete out.photos;
  if (!Array.isArray(out.settings.slots) || !out.settings.slots.length) out.settings.slots = base.settings.slots;
  out.recipes.forEach(r => { r.fav = !!r.fav; r.rating = +r.rating || 0; r.tags ||= []; r.ingredientIds ||= []; });
  out.settings.slots.forEach(s => { delete s.time; });
  out.plan.forEach(p => { if (!p.slot) p.slot = 'dinner'; });
  if ((d.version || 1) < 3) { const b = out.settings.slots.find(x => x.id === 'breakfast'); if (b) b.on = true; }
  out.version = 3;
  return out;
}
function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.version) return migrate(d); } catch { /* fresh start */ }
  return defaultDb();
}
let db = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(db));
save();
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});

// ---------- photos (IndexedDB) ----------
const Photos = {
  _db: null,
  open() {
    return this._db ||= new Promise((res, rej) => {
      const r = indexedDB.open('jrewing-photos', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('photos');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  },
  async tx(mode, fn) {
    const d = await this.open();
    return new Promise((res, rej) => {
      const t = d.transaction('photos', mode);
      const req = fn(t.objectStore('photos'));
      t.oncomplete = () => res(req?.result);
      t.onerror = t.onabort = () => rej(t.error);
    });
  },
  get: id => Photos.tx('readonly', s => s.get(id)),      // -> {full: Blob, thumb: Blob}
  put: (id, v) => Photos.tx('readwrite', s => s.put(v, id)),
  del: id => Photos.tx('readwrite', s => s.delete(id)),
  keys: () => Photos.tx('readonly', s => s.getAllKeys()),
  clear: () => Photos.tx('readwrite', s => s.clear())
};
const thumbUrls = new Map(); // recipeId -> object URL of thumbnail
function setThumb(id, blob) {
  if (thumbUrls.has(id)) URL.revokeObjectURL(thumbUrls.get(id));
  if (blob) thumbUrls.set(id, URL.createObjectURL(blob)); else thumbUrls.delete(id);
}
async function loadThumbs() {
  try {
    for (const id of await Photos.keys()) {
      if (!rec(id)) { Photos.del(id); continue; } // orphan
      const p = await Photos.get(id);
      if (p?.thumb) setThumb(id, p.thumb);
    }
  } catch (e) { console.warn('Photos unavailable', e); }
}
async function decodeImage(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* fallback below */ }
  const url = URL.createObjectURL(file);
  const img = new Image(); img.src = url;
  await img.decode();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return img;
}
const canvasBlob = (c, q) => new Promise(r => c.toBlob(r, 'image/jpeg', q));
async function processPhoto(file) {
  const img = await decodeImage(file);
  const w = img.width, h = img.height;
  const s = Math.min(1, 1280 / Math.max(w, h));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(w * s), height: Math.round(h * s) });
  const cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height);
  cx.drawImage(img, 0, 0, c.width, c.height);
  const t = Object.assign(document.createElement('canvas'), { width: 240, height: 240 });
  const m = Math.min(w, h);
  const tx = t.getContext('2d'); tx.fillStyle = '#fff'; tx.fillRect(0, 0, 240, 240);
  tx.drawImage(img, (w - m) / 2, (h - m) / 2, m, m, 0, 0, 240, 240);
  return { full: await canvasBlob(c, 0.82), thumb: await canvasBlob(t, 0.8) };
}
function pickPhotoFile() {
  return new Promise(resolve => {
    const inp = $('#photoFile');
    inp.value = '';
    inp.onchange = () => resolve(inp.files[0] || null);
    inp.click();
  });
}
const blobToDataUrl = b => new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); });

// ---------- data helpers ----------
const ing = id => db.ingredients.find(i => i.id === id);
const rec = id => db.recipes.find(r => r.id === id);
const ingName = id => ing(id)?.name ?? '?';
function getOrCreateIngredient(name) {
  name = norm(name);
  if (!name) return null;
  let i = db.ingredients.find(x => cmp(x.name, name) === 0);
  if (!i) { i = { id: uid(), name }; db.ingredients.push(i); }
  return i;
}
const slotDef = id => db.settings.slots.find(s => s.id === id) || { id, name: id, on: true };
const slotIdx = id => { const i = db.settings.slots.findIndex(s => s.id === id); return i < 0 ? 99 : i; };
const activeSlots = () => db.settings.slots.filter(s => s.on);
const bySlot = (a, b) => slotIdx(a.slot) - slotIdx(b.slot);
const validEntry = p => p.out || rec(p.recipeId);
const entryName = p => p.out ? (p.place ? `Out: ${p.place}` : 'Eating out') : rec(p.recipeId).name;
const mealsOn = (date, slot) => db.plan.filter(p => p.date === date && (!slot || p.slot === slot) && validEntry(p)).sort(bySlot);
const outEntries = () => db.plan.filter(p => p.out && p.date <= today());
const knownPlaces = () => [...new Set(db.plan.filter(p => p.out && p.place).map(p => p.place))].sort(cmp);
const cookedEntries = () => db.plan.filter(p => p.date <= today() && rec(p.recipeId));
function cookedInfo(recipeId) {
  const e = cookedEntries().filter(p => p.recipeId === recipeId).map(p => p.date).sort();
  return { count: e.length, last: e[e.length - 1] || null };
}
function ingredientUsage() {
  const m = {};
  db.recipes.forEach(r => r.ingredientIds.forEach(id => { m[id] = (m[id] || 0) + 1; }));
  return m;
}
function ingredientsForDates(dates) {
  const map = new Map();
  db.plan.filter(p => dates.includes(p.date)).forEach(p => {
    const r = rec(p.recipeId);
    if (!r) return;
    r.ingredientIds.forEach(id => {
      if (!ing(id)) return;
      if (!map.has(id)) map.set(id, { id, name: ingName(id), recipes: new Set() });
      map.get(id).recipes.add(r.name);
    });
  });
  return [...map.values()].map(x => ({ ...x, recipes: [...x.recipes] })).sort((a, b) => cmp(a.name, b.name));
}

// ---------- shared bits of markup ----------
const initial = r => esc((r.name.trim()[0] || '?').toUpperCase());
const thumbHtml = (r, cls = '') => thumbUrls.has(r.id)
  ? `<img class="thumb ${cls}" src="${thumbUrls.get(r.id)}" alt="">`
  : `<div class="thumb ${cls}" aria-hidden="true">${initial(r)}</div>`;
const starsHtml = n => n ? `<span class="stars" aria-label="${n} of 5 stars">${[1, 2, 3, 4, 5].map(i => icon('star', i <= n ? '' : 'off')).join('')}</span>` : '';
const tagsHtml = tags => tags.length ? `<span class="tags">${tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</span>` : '';
const favBtn = (r, attr = 'data-fav') => `<button type="button" class="icon-btn fav-btn press ${r.fav ? 'on' : ''}" ${attr}="${r.id}" aria-label="${r.fav ? 'Remove from favorites' : 'Add to favorites'}">${icon(r.fav ? 'heart' : 'heartO')}</button>`;
const filterChip = (label, on, attrs) => `<button class="chip press ${on ? 'on' : ''}" ${attrs}>${on ? icon('check') : ''}${label}</button>`;

// ---------- UI state ----------
const ui = {
  tab: localStorage.getItem('jrewing.tab') || 'recipes',
  recipeQuery: '', recipeTag: null, favOnly: false,
  sort: localStorage.getItem('jrewing.sort') || 'name',
  calMonth: (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); })(),
  selDay: today(),
  calView: localStorage.getItem('jrewing.calView') || 'month',
  statsRange: 'all'
};
const view = $('#view');
const TITLES = { recipes: 'Recipes', calendar: 'Calendar', shopping: 'Shopping list', stats: 'Stats' };

function render() {
  $('#title').textContent = TITLES[ui.tab];
  $$('.navbar button').forEach(b => b.classList.toggle('active', b.dataset.tab === ui.tab));
  ({ recipes: renderRecipes, calendar: renderCalendar, shopping: renderShopping, stats: renderStats })[ui.tab]();
}
function goTab(t) { ui.tab = t; localStorage.setItem('jrewing.tab', t); window.scrollTo(0, 0); render(); }
$$('.navbar button').forEach(b => b.addEventListener('click', () => goTab(b.dataset.tab)));
window.addEventListener('scroll', () => $('#topbar').classList.toggle('scrolled', scrollY > 4), { passive: true });

// ---------- snackbar ----------
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}

// ---------- bottom sheet ----------
const sheet = $('#sheet'), scrim = $('#sheetBackdrop');
let sheetOpen = false, sheetUrls = [];
function releaseSheetUrls() { sheetUrls.forEach(u => URL.revokeObjectURL(u)); sheetUrls = []; }
function openSheet(html) {
  releaseSheetUrls();
  sheet.innerHTML = `<div class="handle"></div>${html}`;
  sheet.hidden = false; scrim.hidden = false; sheet.scrollTop = 0;
  document.body.style.overflow = 'hidden';
  if (!sheetOpen) { sheetOpen = true; history.pushState({ sheet: true }, ''); }
  return sheet;
}
function closeSheet(fromPop = false) {
  if (sheet.hidden) return;
  sheet.hidden = true; scrim.hidden = true; sheet.innerHTML = '';
  releaseSheetUrls();
  document.body.style.overflow = '';
  if (sheetOpen) { sheetOpen = false; if (!fromPop) history.back(); }
}
scrim.addEventListener('click', () => closeSheet());
window.addEventListener('popstate', () => closeSheet(true)); // Android back gesture closes the sheet

/* =========================================================
   RECIPES
   ========================================================= */
const SORTS = { name: 'Name', cooked: 'Most cooked', rating: 'Top rated', recent: 'Recently cooked', added: 'Newest' };
function sortRecipes(list, key) {
  const info = new Map(list.map(r => [r.id, cookedInfo(r.id)]));
  const by = {
    name: (a, b) => cmp(a.name, b.name),
    cooked: (a, b) => info.get(b.id).count - info.get(a.id).count || cmp(a.name, b.name),
    rating: (a, b) => b.rating - a.rating || b.fav - a.fav || cmp(a.name, b.name),
    recent: (a, b) => (info.get(b.id).last || '').localeCompare(info.get(a.id).last || '') || cmp(a.name, b.name),
    added: (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
  };
  return list.sort(by[key] || by.name);
}
function filterRecipes(q, tag, favOnly) {
  q = q.trim().toLowerCase();
  return db.recipes.filter(r =>
    (!favOnly || r.fav) && (!tag || r.tags.includes(tag)) &&
    (!q || r.name.toLowerCase().includes(q) || r.ingredientIds.some(id => ingName(id).toLowerCase().includes(q))));
}
function renderRecipes() {
  view.innerHTML = `
    <label class="searchbar">${icon('search')}<input type="search" id="recipeSearch" placeholder="Search recipes or ingredients" value="${esc(ui.recipeQuery)}"></label>
    <div class="chips scroll" id="recipeChips"></div>
    <div id="recipeList"></div>
    <button class="fab press" id="newRecipe">${icon('add')}New recipe</button>`;
  $('#recipeSearch').addEventListener('input', e => { ui.recipeQuery = e.target.value; renderRecipeList(); });
  $('#newRecipe').onclick = () => openRecipeEditor();
  renderRecipeChips();
  renderRecipeList();
}
function renderRecipeChips() {
  const el = $('#recipeChips');
  el.innerHTML = `<button class="chip press" data-sort>${icon('sort')}${SORTS[ui.sort]}</button>`
    + filterChip(`${ui.favOnly ? '' : icon('heartO')}Favorites`, ui.favOnly, 'data-fav-only')
    + db.tags.map(t => filterChip(esc(t), ui.recipeTag === t, `data-tag="${esc(t)}"`)).join('');
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-sort')) return openSortMenu();
    if (b.hasAttribute('data-fav-only')) ui.favOnly = !ui.favOnly;
    else ui.recipeTag = ui.recipeTag === b.dataset.tag ? null : b.dataset.tag;
    renderRecipeChips(); renderRecipeList();
  };
}
function openSortMenu() {
  const s = openSheet(`<h2>Sort recipes</h2><ul class="list">${Object.entries(SORTS).map(([k, l]) => `
    <li class="press" data-k="${k}" style="cursor:pointer"><span class="grow">${l}</span>${ui.sort === k ? `<span class="icon-btn on">${icon('check')}</span>` : ''}</li>`).join('')}</ul>`);
  $('.list', s).onclick = e => {
    const li = e.target.closest('[data-k]'); if (!li) return;
    ui.sort = li.dataset.k; localStorage.setItem('jrewing.sort', ui.sort);
    closeSheet(); renderRecipes();
  };
}
function recipeCard(r) {
  const { count, last } = cookedInfo(r.id);
  const line2 = [r.rating ? starsHtml(r.rating) : '', r.tags.length ? tagsHtml(r.tags) : ''].filter(Boolean).join(' ');
  return `<div class="rcard press" data-id="${r.id}" role="button" tabindex="0">
    ${thumbHtml(r)}
    <div class="body">
      <h3>${esc(r.name)}</h3>
      ${line2 ? `<div class="sub" style="display:flex;gap:8px;align-items:center">${line2}</div>` : ''}
      <div class="sub">${count ? `Cooked ${count}× · last ${esc(fmtDay(last))}` : 'Not cooked yet'}</div>
    </div>
    ${favBtn(r)}
  </div>`;
}
function renderRecipeList() {
  const el = $('#recipeList');
  if (!db.recipes.length) {
    el.innerHTML = `<div class="empty">${icon('book')}<b>No recipes yet</b>Tap “New recipe” to add the first dish you cooked.
      <div style="margin-top:24px"><button class="btn outlined press" id="emptyRestore">${icon('upload')}Restore from backup</button></div>
      <div class="tiny" style="margin-top:8px">Had the app before? Pick your backup file to get everything back.</div></div>`;
    $('#emptyRestore').onclick = () => $('#importFile').click();
    return;
  }
  const list = sortRecipes(filterRecipes(ui.recipeQuery, ui.recipeTag, ui.favOnly), ui.sort);
  el.innerHTML = backupReminderHtml() + (list.length ? list.map(recipeCard).join('') : `<div class="empty">No matching recipes.</div>`);
  $('#remindBackup')?.addEventListener('click', e => { e.stopPropagation(); exportBackup().then(renderRecipeList); });
  $('#remindLater')?.addEventListener('click', e => { e.stopPropagation(); localStorage.setItem(SNOOZE_KEY, Date.now()); renderRecipeList(); });
  el.onclick = e => {
    const f = e.target.closest('[data-fav]');
    if (f) { toggleFav(f.dataset.fav); renderRecipeList(); return; }
    const c = e.target.closest('[data-id]'); if (c) openRecipeDetail(c.dataset.id);
  };
}
function toggleFav(id) {
  const r = rec(id); r.fav = !r.fav; save();
  toast(r.fav ? `“${r.name}” added to favorites` : 'Removed from favorites');
}

function slotSegmented(selected, attr = 'data-slot') {
  const slots = activeSlots();
  return `<div class="segmented">${slots.map(s => `<button type="button" class="${s.id === selected ? 'on' : ''}" ${attr}="${s.id}">${s.id === selected ? icon('check') : ''}${esc(s.name)}</button>`).join('')}</div>`;
}
function defaultSlot() { const a = activeSlots(); return (a.find(s => s.id === 'dinner') || a[a.length - 1] || DEFAULT_SLOTS[2]).id; }

function openRecipeDetail(id) {
  const r = rec(id); if (!r) return;
  const { count, last } = cookedInfo(id);
  const upcoming = db.plan.filter(p => p.recipeId === id && p.date > today()).sort((a, b) => a.date.localeCompare(b.date) || bySlot(a, b));
  let slot = defaultSlot();
  const s = openSheet(`
    ${thumbUrls.has(id) ? `<img class="hero" id="hero" alt="" src="${thumbUrls.get(id)}">` : ''}
    <div class="row"><h2 class="grow">${esc(r.name)}</h2>${favBtn(r, 'data-dfav')}</div>
    <div class="stars big" id="rate">${[1, 2, 3, 4, 5].map(i => `<button type="button" data-v="${i}" aria-label="${i} stars">${icon('star', i <= r.rating ? '' : 'off')}</button>`).join('')}</div>
    ${r.tags.length ? `<div style="margin-top:8px">${tagsHtml(r.tags)}</div>` : ''}
    <p class="muted small" style="margin:8px 0 0">${count ? `Cooked ${count}× · last on ${esc(fmtDay(last))}` : 'Not cooked yet'}${upcoming.length ? `<br>Planned: ${upcoming.map(p => `${esc(fmtDay(p.date))} (${esc(slotDef(p.slot).name)})`).join(', ')}` : ''}</p>
    <span class="label">Ingredients</span>
    ${r.ingredientIds.length ? `<div class="chips">${r.ingredientIds.map(ingName).sort(cmp).map(n => `<span class="chip static">${esc(n)}</span>`).join('')}</div>` : '<p class="muted small">None</p>'}
    ${r.notes ? `<span class="label">Notes</span><p style="white-space:pre-wrap;margin:0">${esc(r.notes)}</p>` : ''}
    <span class="label">Put on the calendar</span>
    <div class="row"><input type="date" class="field grow" id="planDate" value="${today()}"></div>
    <div id="planSlots" style="margin-top:8px">${slotSegmented(slot)}</div>
    <button class="btn filled block press" id="planBtn" style="margin-top:12px">${icon('event')}Add to calendar</button>
    <div class="actions">
      <button class="btn text danger press" id="delBtn">${icon('del')}Delete</button><span class="spacer"></span>
      <button class="btn tonal press" id="editBtn">${icon('edit')}Edit</button>
    </div>`);
  if (thumbUrls.has(id)) Photos.get(id).then(p => {
    if (!p?.full || !$('#hero', s)) return;
    const u = URL.createObjectURL(p.full); sheetUrls.push(u); $('#hero', s).src = u;
  });
  const bindFav = () => {
    $('[data-dfav]', s).onclick = e => {
      toggleFav(id);
      e.currentTarget.outerHTML = favBtn(r, 'data-dfav');
      bindFav(); render();
    };
  };
  bindFav();
  $('#rate', s).onclick = e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    const v = +b.dataset.v;
    r.rating = r.rating === v ? 0 : v; save();
    $$('#rate svg', s).forEach((svg, i) => svg.classList.toggle('off', i >= r.rating));
    render();
  };
  $('#planSlots', s).onclick = e => {
    const b = e.target.closest('[data-slot]'); if (!b) return;
    slot = b.dataset.slot; $('#planSlots', s).innerHTML = slotSegmented(slot);
  };
  $('#planBtn', s).onclick = () => {
    const d = $('#planDate', s).value; if (!d) return;
    db.plan.push({ id: uid(), date: d, slot, recipeId: id }); save();
    toast(`Added to ${slotDef(slot).name}, ${fmtDay(d)}`); closeSheet(); render();
  };
  $('#editBtn', s).onclick = () => openRecipeEditor(id);
  $('#delBtn', s).onclick = () => {
    const n = db.plan.filter(p => p.recipeId === id).length;
    if (!confirm(`Delete “${r.name}”?${n ? `\nIt also disappears from ${plural(n, 'calendar entry')}.` : ''}`)) return;
    db.recipes = db.recipes.filter(x => x.id !== id);
    db.plan = db.plan.filter(p => p.recipeId !== id);
    save(); Photos.del(id).catch(() => {}); setThumb(id, null);
    closeSheet(); render(); toast('Recipe deleted');
  };
}

function openRecipeEditor(id = null, { onSaved, presetName = '' } = {}) {
  const r = id ? rec(id) : null;
  const draft = {
    name: r ? r.name : presetName,
    tags: new Set(r ? r.tags : []),
    ings: r ? r.ingredientIds.map(ingName) : [],
    notes: r ? (r.notes || '') : '',
    fav: r ? r.fav : false,
    rating: r ? r.rating : 0,
    photo: undefined,           // undefined = unchanged, null = removed, {full, thumb} = new
    photoUrl: r && thumbUrls.has(r.id) ? thumbUrls.get(r.id) : null
  };
  const s = openSheet(`
    <h2>${r ? 'Edit recipe' : 'New recipe'}</h2>
    <span class="label">Photo</span>
    <div class="photo-edit" id="photoBox"></div>
    <span class="label">Name</span>
    <input class="field" id="rName" placeholder="e.g. Spaghetti Carbonara" value="${esc(draft.name)}" autocomplete="off">
    <span class="label">Rating</span>
    <div class="row"><div class="stars big grow" id="rRate"></div><span id="rFav"></span></div>
    <span class="label">Tags</span>
    <div class="chips" id="rTags"></div>
    <span class="label">Ingredients</span>
    <div class="chips" id="rIngs"></div>
    <form id="ingForm" class="row">
      <input class="field grow" id="ingInput" placeholder="Type an ingredient…" autocomplete="off" enterkeyhint="done">
      <button class="btn tonal press" type="submit">Add</button>
    </form>
    <div class="chips" id="ingSuggest"></div>
    <span class="label">Notes (optional)</span>
    <textarea class="field" id="rNotes" placeholder="Anything worth remembering">${esc(draft.notes)}</textarea>
    <div class="actions">
      <button class="btn text press" id="cancelBtn">Cancel</button>
      <button class="btn filled press" id="saveBtn">Save</button>
    </div>`);
  const input = $('#ingInput', s);

  // photo
  const renderPhoto = () => {
    const has = !!draft.photoUrl;
    $('#photoBox', s).innerHTML = `${has ? `<img class="thumb" src="${draft.photoUrl}" alt="">` : `<div class="thumb">${icon('camera')}</div>`}
      <div class="row wrap grow">
        <button type="button" class="btn tonal press" data-ph="pick">${icon('camera')}${has ? 'Change' : 'Add photo'}</button>
        ${has ? `<button type="button" class="btn text danger press" data-ph="rm">Remove</button>` : ''}
      </div>`;
  };
  $('#photoBox', s).onclick = async e => {
    const b = e.target.closest('[data-ph]'); if (!b) return;
    if (b.dataset.ph === 'rm') { draft.photo = null; draft.photoUrl = null; renderPhoto(); return; }
    const file = await pickPhotoFile(); if (!file) return;
    try {
      toast('Processing photo…');
      draft.photo = await processPhoto(file);
      draft.photoUrl = URL.createObjectURL(draft.photo.thumb); sheetUrls.push(draft.photoUrl);
      renderPhoto(); $('#toast').hidden = true;
    } catch { toast('Could not read that image'); }
  };

  // rating + favorite
  const renderRate = () => {
    $('#rRate', s).innerHTML = [1, 2, 3, 4, 5].map(i => `<button type="button" data-v="${i}" aria-label="${i} stars">${icon('star', i <= draft.rating ? '' : 'off')}</button>`).join('');
    $('#rFav', s).innerHTML = `<button type="button" class="btn ${draft.fav ? 'tonal' : 'outlined'} press" id="favT">${icon(draft.fav ? 'heart' : 'heartO')}Favorite</button>`;
  };
  $('#rRate', s).onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; draft.rating = draft.rating === +b.dataset.v ? 0 : +b.dataset.v; renderRate(); };
  $('#rFav', s).onclick = () => { draft.fav = !draft.fav; renderRate(); };

  // tags
  const renderTags = () => {
    $('#rTags', s).innerHTML = db.tags.map(t => filterChip(esc(t), draft.tags.has(t), `type="button" data-tag="${esc(t)}"`)).join('')
      + `<button type="button" class="chip dashed press" data-newtag>${icon('add')}Tag</button>`;
  };
  $('#rTags', s).onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-newtag')) {
      const t = norm(prompt('New tag (e.g. Soup, Dessert, Breakfast):') || '');
      if (!t) return;
      const existing = db.tags.find(x => cmp(x, t) === 0);
      if (!existing) { db.tags.push(t); save(); }
      draft.tags.add(existing || t);
    } else {
      const t = b.dataset.tag;
      draft.tags.has(t) ? draft.tags.delete(t) : draft.tags.add(t);
    }
    renderTags();
  };

  // ingredients
  const has = n => draft.ings.some(x => cmp(x, n) === 0);
  const renderIngs = () => {
    $('#rIngs', s).innerHTML = draft.ings.length
      ? draft.ings.map((n, i) => `<span class="chip input">${esc(n)}<button type="button" class="x" data-rm="${i}" aria-label="Remove ${esc(n)}">${icon('close')}</button></span>`).join('')
      : '<span class="muted small">No ingredients yet – pick below or type new ones.</span>';
    renderSuggest();
  };
  $('#rIngs', s).onclick = e => { const b = e.target.closest('[data-rm]'); if (!b) return; draft.ings.splice(+b.dataset.rm, 1); renderIngs(); };
  const addIng = raw => {
    raw.split(',').map(norm).filter(Boolean).forEach(n => {
      const known = db.ingredients.find(i => cmp(i.name, n) === 0);
      const name = known ? known.name : n;
      if (!has(name)) draft.ings.push(name);
    });
    renderIngs();
  };
  const renderSuggest = () => {
    const raw = norm(input.value), q = raw.toLowerCase();
    const usage = ingredientUsage();
    let pool = db.ingredients.filter(i => !has(i.name));
    pool = q
      ? pool.filter(i => i.name.toLowerCase().includes(q)).sort((a, b) => (b.name.toLowerCase().startsWith(q) - a.name.toLowerCase().startsWith(q)) || cmp(a.name, b.name))
      : pool.sort((a, b) => (usage[b.id] || 0) - (usage[a.id] || 0) || cmp(a.name, b.name));
    const exact = q && (db.ingredients.some(i => i.name.toLowerCase() === q) || has(raw));
    const html = pool.slice(0, q ? 20 : 24).map(i => `<button type="button" class="chip assist press" data-add="${esc(i.name)}">${icon('add')}${esc(i.name)}</button>`);
    if (q && !exact) html.unshift(`<button type="button" class="chip new press" data-add="${esc(raw)}">${icon('add')}New: “${esc(raw)}”</button>`);
    $('#ingSuggest', s).innerHTML = html.length ? (q ? '' : '<span class="muted tiny" style="width:100%">Your ingredients – tap to add</span>') + html.join('') : '';
  };
  $('#ingSuggest', s).onclick = e => { const b = e.target.closest('[data-add]'); if (!b) return; addIng(b.dataset.add); input.value = ''; renderSuggest(); };
  input.addEventListener('input', renderSuggest);
  $('#ingForm', s).onsubmit = e => { e.preventDefault(); if (norm(input.value)) { addIng(input.value); input.value = ''; renderSuggest(); input.focus(); } };

  $('#cancelBtn', s).onclick = () => closeSheet();
  $('#saveBtn', s).onclick = async () => {
    const name = norm($('#rName', s).value);
    if (!name) { toast('Give the recipe a name'); $('#rName', s).focus(); return; }
    if (db.recipes.some(x => x.id !== id && cmp(x.name, name) === 0)) { toast('A recipe with that name already exists'); return; }
    if (norm(input.value)) addIng(input.value); // keep a half-typed ingredient
    const ingredientIds = [...new Set(draft.ings.map(n => getOrCreateIngredient(n).id))];
    const data = { name, tags: db.tags.filter(t => draft.tags.has(t)), ingredientIds, notes: $('#rNotes', s).value.trim(), fav: draft.fav, rating: draft.rating };
    let saved;
    if (r) { Object.assign(r, data); saved = r; }
    else { saved = { id: uid(), createdAt: Date.now(), ...data }; db.recipes.push(saved); }
    save();
    let msg = r ? 'Recipe updated' : 'Recipe saved';
    try {
      if (draft.photo) { await Photos.put(saved.id, draft.photo); setThumb(saved.id, draft.photo.thumb); }
      else if (draft.photo === null) { await Photos.del(saved.id); setThumb(saved.id, null); }
    } catch { msg = 'Recipe saved, but the photo could not be stored'; }
    closeSheet();
    toast(msg);
    if (onSaved) onSaved(saved);
    render();
  };

  renderPhoto(); renderRate(); renderTags(); renderIngs();
  if (!r && !presetName) setTimeout(() => $('#rName', s)?.focus(), 200);
}

/* =========================================================
   CALENDAR
   ========================================================= */
const weekStart = ds => ymd(addDays(parseYmd(ds), -((parseYmd(ds).getDay() + 6) % 7))); // Monday
function setSelDay(ds) {
  ui.selDay = ds;
  const d = parseYmd(ds); ui.calMonth = new Date(d.getFullYear(), d.getMonth(), 1);
}
function calStep(dir) {
  if (ui.calView === 'month') {
    const m = ui.calMonth; ui.calMonth = new Date(m.getFullYear(), m.getMonth() + dir, 1);
    // keep the selected day inside the shown month
    const sel = parseYmd(ui.selDay);
    if (sel.getMonth() !== ui.calMonth.getMonth() || sel.getFullYear() !== ui.calMonth.getFullYear()) {
      const last = new Date(ui.calMonth.getFullYear(), ui.calMonth.getMonth() + 1, 0).getDate();
      ui.selDay = ymd(new Date(ui.calMonth.getFullYear(), ui.calMonth.getMonth(), Math.min(sel.getDate(), last)));
    }
  } else setSelDay(ymd(addDays(parseYmd(ui.selDay), ui.calView === 'week' ? 7 * dir : dir)));
  renderCalendar();
}
function renderCalendar() {
  const v = ui.calView, t = today(), sel = ui.selDay;
  const VIEWS = [['month', 'Month'], ['week', 'Week'], ['day', 'Day']];
  let title, body = '', prevLbl, nextLbl;
  if (v === 'month') {
    const m = ui.calMonth;
    const first = new Date(m.getFullYear(), m.getMonth(), 1);
    const start = addDays(first, -((first.getDay() + 6) % 7)); // weeks start Monday
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = addDays(start, i);
      if (i === 35 && d.getMonth() !== m.getMonth()) break;
      const ds = ymd(d), meals = mealsOn(ds);
      cells.push(`<button class="cell press ${d.getMonth() !== m.getMonth() ? 'other' : ''} ${ds === t ? 'today' : ''} ${ds === sel ? 'sel' : ''}" data-day="${ds}">
        <span class="num">${d.getDate()}</span>
        ${meals.slice(0, 2).map(p => `<span class="meal ${p.out ? 'out' : ''}">${esc(entryName(p))}</span>`).join('')}
        ${meals.length > 2 ? `<span class="more">+${meals.length - 2}</span>` : ''}
      </button>`);
    }
    const dows = [...Array(7)].map((_, i) => addDays(new Date(2024, 0, 1), i).toLocaleDateString(undefined, { weekday: 'narrow' }));
    title = first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    prevLbl = 'Previous month'; nextLbl = 'Next month';
    body = `<div class="calgrid" id="calBody">${dows.map(d => `<div class="dow">${d}</div>`).join('')}${cells.join('')}</div>`;
  } else if (v === 'week') {
    const ws = weekStart(sel), days = [...Array(7)].map((_, i) => ymd(addDays(parseYmd(ws), i)));
    const a = parseYmd(days[0]), b = parseYmd(days[6]);
    title = a.getMonth() === b.getMonth()
      ? `${a.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} – ${b.getDate()}, ${b.getFullYear()}`
      : `${a.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} – ${b.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`;
    prevLbl = 'Previous week'; nextLbl = 'Next week';
    const weekIngs = ingredientsForDates(days);
    body = `<div class="week" id="calBody">${days.map(ds => {
      const meals = mealsOn(ds);
      const slots = [...new Set(meals.map(p => p.slot))].sort((x, y) => slotIdx(x) - slotIdx(y));
      return `<button class="wrow press ${ds === t ? 'today' : ''} ${ds === sel ? 'sel' : ''}" data-day="${ds}">
        <span class="wdate"><span class="wd">${esc(fmtDay(ds, { weekday: 'short' }))}</span><span class="num">${parseYmd(ds).getDate()}</span></span>
        <span class="wmeals">${slots.length ? slots.map(sid => `<span class="wline"><span class="ws">${esc(slotDef(sid).name)}</span>${mealsOn(ds, sid).map(p => `<span class="meal ${p.out ? 'out' : ''}">${esc(entryName(p))}</span>`).join('')}</span>`).join('')
          : '<span class="wempty">Nothing planned</span>'}</span>
      </button>`;
    }).join('')}</div>
    ${weekIngs.length ? `<div class="row wrap" style="margin-top:12px"><button class="btn tonal press" id="shopWeek">${icon('cart')}Shopping list for this week (${weekIngs.length})</button></div>` : ''}`;
  } else {
    title = fmtDay(sel, { weekday: 'long', day: 'numeric', month: 'long', ...(sel.slice(0, 4) !== t.slice(0, 4) && { year: 'numeric' }) });
    prevLbl = 'Previous day'; nextLbl = 'Next day';
  }
  view.innerHTML = `
    <div class="segmented calview" id="calView">${VIEWS.map(([k, l]) => `<button type="button" class="${v === k ? 'on' : ''}" data-v="${k}">${v === k ? icon('check') : ''}${l}</button>`).join('')}</div>
    <div class="calhead">
      <div class="month">${esc(title)}</div>
      <button class="btn text press" id="todayBtn">Today</button>
      <button class="icon-btn press" id="prevM" aria-label="${prevLbl}">${icon('left')}</button>
      <button class="icon-btn press" id="nextM" aria-label="${nextLbl}">${icon('right')}</button>
    </div>
    ${body}
    <div class="day ${v === 'day' ? 'solo' : ''}" id="dayPanel"></div>`;
  $('#calView').onclick = e => {
    const b = e.target.closest('[data-v]'); if (!b || b.dataset.v === v) return;
    ui.calView = b.dataset.v; localStorage.setItem('jrewing.calView', ui.calView);
    setSelDay(ui.selDay); renderCalendar();
  };
  $('#prevM').onclick = () => calStep(-1);
  $('#nextM').onclick = () => calStep(1);
  $('#todayBtn').onclick = () => { setSelDay(today()); renderCalendar(); };
  $('#calBody')?.addEventListener('click', e => {
    const c = e.target.closest('[data-day]'); if (!c) return;
    setSelDay(c.dataset.day);
    renderCalendar();
    $('#dayPanel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  $('#shopWeek')?.addEventListener('click', () => {
    const ws = weekStart(sel);
    Object.assign(db.shopping, { range: 'custom', from: ws, to: ymd(addDays(parseYmd(ws), 6)) }); save(); goTab('shopping');
  });
  renderDayPanel();
}
// Swipe left/right on the calendar to go to the next/previous month, week or day.
(() => {
  let x0 = null, y0 = 0;
  view.addEventListener('touchstart', e => { x0 = ui.tab === 'calendar' && !e.target.closest('input,select,textarea') ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; }, { passive: true });
  view.addEventListener('touchend', e => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) calStep(dx < 0 ? 1 : -1);
  }, { passive: true });
})();

function renderDayPanel() {
  const d = ui.selDay;
  const dayMeals = mealsOn(d);
  const slotIds = [...new Set([...activeSlots().map(s => s.id), ...dayMeals.map(p => p.slot)])].sort((a, b) => slotIdx(a) - slotIdx(b));
  const ings = ingredientsForDates([d]);
  const el = $('#dayPanel');
  el.innerHTML = `
    ${ui.calView === 'day' ? '' : `<h2>${esc(fmtDay(d, { weekday: 'long', day: 'numeric', month: 'long' }))}</h2>`}
    ${slotIds.map(sid => {
      const sd = slotDef(sid), meals = mealsOn(d, sid);
      return `<div class="slot">
        <div class="slot-head">
          <span class="name">${esc(sd.name)}</span>
          ${meals.length ? `<button class="icon-btn press" data-gcal="${sid}" aria-label="Add ${esc(sd.name)} to Google Calendar">${icon('event')}</button>` : ''}
          <button class="btn tonal press" data-addto="${sid}">${icon('add')}Add</button>
        </div>
        ${meals.length ? meals.map(p => {
          if (p.out) return `<div class="meal-row">
            <div class="thumb sm out">${icon('out')}</div>
            <div class="grow" data-editout="${p.id}"><div class="name">Eating out</div>${p.place ? `<div class="tiny muted">${esc(p.place)}</div>` : ''}</div>
            <button class="icon-btn press" data-rm="${p.id}" aria-label="Remove">${icon('close')}</button>
          </div>`;
          const r = rec(p.recipeId);
          return `<div class="meal-row">
            ${thumbHtml(r, 'sm')}
            <div class="grow" data-open="${r.id}"><div class="name">${esc(r.name)}</div>${r.tags.length || r.rating ? `<div class="row tiny muted">${starsHtml(r.rating)}${tagsHtml(r.tags)}</div>` : ''}</div>
            <button class="icon-btn press" data-rm="${p.id}" aria-label="Remove">${icon('close')}</button>
          </div>`;
        }).join('') : `<div class="slot-empty">Nothing planned</div>`}
      </div>`;
    }).join('')}
    ${ings.length ? `
      <span class="label">Ingredients for this day</span>
      <div class="card"><ul class="list">${ings.map(i => `<li style="min-height:44px">${esc(i.name)}</li>`).join('')}</ul></div>
      <div class="row wrap">
        <button class="btn tonal press" id="shopDay">${icon('cart')}Shopping list</button>
        <button class="btn outlined press" id="shareDay">${icon('share')}Share</button>
      </div>` : ''}
    <span class="label">Export</span>
    <button class="btn outlined press" id="icsMonth">${icon('event')}Download ${ui.calView} as .ics</button>`;

  el.onclick = e => {
    const rm = e.target.closest('[data-rm]'), add = e.target.closest('[data-addto]'), g = e.target.closest('[data-gcal]'), o = e.target.closest('[data-open]'), eo = e.target.closest('[data-editout]');
    if (rm) { db.plan = db.plan.filter(p => p.id !== rm.dataset.rm); save(); renderCalendar(); }
    else if (add) openRecipePicker(d, add.dataset.addto);
    else if (g) window.open(gcalUrl(d, g.dataset.gcal), '_blank');
    else if (o) openRecipeDetail(o.dataset.open);
    else if (eo) { const p = db.plan.find(x => x.id === eo.dataset.editout); openEatingOut(p.date, p.slot, p.id); }
  };
  $('#shopDay') && ($('#shopDay').onclick = () => { Object.assign(db.shopping, { range: 'custom', from: d, to: d }); save(); goTab('shopping'); });
  $('#shareDay') && ($('#shareDay').onclick = () => shareText(`Shopping for ${fmtDay(d)}:\n` + ings.map(i => `• ${i.name}`).join('\n')));
  $('#icsMonth').onclick = () => {
    const m = ui.calMonth, v = ui.calView;
    if (v === 'month') { const from = ymd(m); downloadIcs(from, ymd(new Date(m.getFullYear(), m.getMonth() + 1, 0)), `meals-${from.slice(0, 7)}.ics`); }
    else if (v === 'week') { const ws = weekStart(d); downloadIcs(ws, ymd(addDays(parseYmd(ws), 6)), `meals-week-${ws}.ics`); }
    else downloadIcs(d, d, `meals-${d}.ics`);
  };
}

function openRecipePicker(date, slot) {
  const chosen = new Set();
  let q = '', tag = null, favOnly = false;
  const s = openSheet(`
    <h2>${esc(slotDef(slot).name)}</h2>
    <p class="muted small" style="margin:0">${esc(fmtDay(date, { weekday: 'long', day: 'numeric', month: 'long' }))}</p>
    <div class="rcard press" id="pickOut" role="button" tabindex="0" style="margin-top:16px">
      <div class="thumb sm out">${icon('out')}</div>
      <div class="body"><h3>Eating out</h3><div class="sub">Restaurant, friends, takeaway… – no cooking</div></div>
    </div>
    <label class="searchbar" style="margin-top:12px">${icon('search')}<input type="search" id="pickSearch" placeholder="Search recipes or ingredients"></label>
    <div class="chips scroll" id="pickChips"></div>
    <div id="pickList"></div>
    <div class="actions">
      <button class="btn text press" id="pickNew">${icon('add')}New recipe</button><span class="spacer"></span>
      <button class="btn filled press" id="pickAdd" disabled>Add</button>
    </div>`);
  const renderChips = () => {
    $('#pickChips', s).innerHTML = filterChip(`${favOnly ? '' : icon('heartO')}Favorites`, favOnly, 'data-fav-only')
      + db.tags.map(t => filterChip(esc(t), tag === t, `data-tag="${esc(t)}"`)).join('');
  };
  const renderList = () => {
    const list = filterRecipes(q, tag, favOnly).map(r => ({ r, c: cookedInfo(r.id) }))
      .sort((a, b) => b.r.fav - a.r.fav || b.c.count - a.c.count || cmp(a.r.name, b.r.name));
    $('#pickList', s).innerHTML = list.length ? list.map(({ r, c }) => `
      <label class="pick-item">
        ${thumbHtml(r, 'sm')}
        <div class="grow"><div>${esc(r.name)}${r.fav ? ` <span class="stars" style="color:var(--primary)">${icon('heart')}</span>` : ''}</div>
          <div class="tiny muted">${[...r.tags, c.count ? `${c.count}× cooked` : ''].filter(Boolean).map(esc).join(' · ')}</div></div>
        <input type="checkbox" value="${r.id}" ${chosen.has(r.id) ? 'checked' : ''}>
      </label>`).join('') : `<div class="empty">${db.recipes.length ? 'No matching recipes.' : 'No recipes yet.'}</div>`;
    const b = $('#pickAdd', s);
    b.disabled = !chosen.size; b.textContent = chosen.size ? `Add ${chosen.size}` : 'Add';
  };
  $('#pickSearch', s).addEventListener('input', e => { q = e.target.value; renderList(); });
  $('#pickChips', s).onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-fav-only')) favOnly = !favOnly; else tag = tag === b.dataset.tag ? null : b.dataset.tag;
    renderChips(); renderList();
  };
  $('#pickList', s).onchange = e => { e.target.checked ? chosen.add(e.target.value) : chosen.delete(e.target.value); renderList(); };
  $('#pickAdd', s).onclick = () => {
    chosen.forEach(recipeId => db.plan.push({ id: uid(), date, slot, recipeId }));
    save(); closeSheet(); render(); toast(`${plural(chosen.size, 'recipe')} added to ${slotDef(slot).name}`);
  };
  $('#pickOut', s).onclick = () => openEatingOut(date, slot);
  $('#pickNew', s).onclick = () => openRecipeEditor(null, {
    presetName: norm($('#pickSearch', s).value),
    onSaved: r => { db.plan.push({ id: uid(), date, slot, recipeId: r.id }); save(); }
  });
  renderChips(); renderList();
}

function openEatingOut(date, slot, entryId = null) {
  const e = entryId ? db.plan.find(p => p.id === entryId) : null;
  const places = knownPlaces();
  const s = openSheet(`
    <h2>Eating out</h2>
    <p class="muted small" style="margin:0">${esc(slotDef(slot).name)} · ${esc(fmtDay(date, { weekday: 'long', day: 'numeric', month: 'long' }))}</p>
    <span class="label">Where? (optional)</span>
    <input class="field" id="place" placeholder="e.g. Pizzeria Roma, at friends, canteen" value="${esc(e?.place || '')}" autocomplete="off" enterkeyhint="done">
    ${places.length ? `<div class="chips" id="placeChips">${places.map(pl => `<button type="button" class="chip assist press" data-p="${esc(pl)}">${esc(pl)}</button>`).join('')}</div>` : ''}
    <div class="actions">
      ${e ? `<button class="btn text danger press" id="rmOut">${icon('del')}Remove</button>` : ''}<span class="spacer"></span>
      <button class="btn text press" id="cancelOut">Cancel</button>
      <button class="btn filled press" id="saveOut">Save</button>
    </div>`);
  const input = $('#place', s);
  $('#placeChips', s) && ($('#placeChips', s).onclick = ev => { const b = ev.target.closest('[data-p]'); if (b) input.value = b.dataset.p; });
  const commit = () => {
    const place = norm(input.value);
    if (e) e.place = place; else db.plan.push({ id: uid(), date, slot, out: true, place });
    save(); closeSheet(); render();
    toast(e ? 'Updated' : `Eating out added to ${slotDef(slot).name}`);
  };
  $('#saveOut', s).onclick = commit;
  input.addEventListener('keydown', ev => { if (ev.key === 'Enter') commit(); });
  $('#cancelOut', s).onclick = () => closeSheet();
  $('#rmOut', s) && ($('#rmOut', s).onclick = () => { db.plan = db.plan.filter(p => p.id !== e.id); save(); closeSheet(); render(); });
}

// ---------- Google Calendar / ICS ----------
const compact = s => s.replace(/-/g, '');
function eventFor(date, slot) {
  const entries = mealsOn(date, slot);
  const meals = entries.filter(p => !p.out).map(p => rec(p.recipeId));
  const title = `🍽 ${slotDef(slot).name}: ${entries.map(entryName).join(' + ')}`;
  const ingNames = [...new Set(meals.flatMap(r => r.ingredientIds.map(ingName)))].sort(cmp);
  const details = entries.map(p => p.out ? `Eating out${p.place ? ` at ${p.place}` : ''}` : `${rec(p.recipeId).name}${rec(p.recipeId).tags.length ? ` (${rec(p.recipeId).tags.join(', ')})` : ''}`).join('\n')
    + (ingNames.length ? `\n\nIngredients: ${ingNames.join(', ')}` : '');
  return { title, details };
}
// Events are all-day: meals have no fixed times, only a slot name in the title.
const eventTimes = date => ({ start: compact(date), end: compact(ymd(addDays(parseYmd(date), 1))) });
function gcalUrl(date, slot) {
  const { title, details } = eventFor(date, slot);
  const { start, end } = eventTimes(date);
  const p = new URLSearchParams({ action: 'TEMPLATE', text: title, details, dates: `${start}/${end}` });
  return `https://calendar.google.com/calendar/render?${p}`;
}
const icsEsc = s => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const fold = line => {
  const enc = new TextEncoder(), out = []; let cur = '';
  for (const ch of line) { if (enc.encode(cur + ch).length > 74) { out.push(cur); cur = ' ' + ch; } else cur += ch; }
  out.push(cur); return out.join('\r\n');
};
function downloadIcs(from, to, filename) {
  const groups = [...new Set(db.plan.filter(p => p.date >= from && p.date <= to && validEntry(p)).map(p => `${p.date}|${p.slot}`))].sort();
  if (!groups.length) { toast('No meals planned in that range'); return; }
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Jrewing//Meal plan//EN', 'CALSCALE:GREGORIAN'];
  groups.forEach(g => {
    const [d, slot] = g.split('|');
    const { title, details } = eventFor(d, slot), t = eventTimes(d);
    lines.push('BEGIN:VEVENT', `UID:meal-${d}-${slot}@jrewing`, `DTSTAMP:${now}`,
      `DTSTART;VALUE=DATE:${t.start}`, `DTEND;VALUE=DATE:${t.end}`,
      `SUMMARY:${icsEsc(title)}`, `DESCRIPTION:${icsEsc(details)}`, 'TRANSP:TRANSPARENT', 'END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  downloadFile(lines.map(fold).join('\r\n'), filename, 'text/calendar');
  toast(`${plural(groups.length, 'meal')} exported`);
}
function downloadFile(content, filename, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
async function shareText(text) {
  try { if (navigator.share) { await navigator.share({ text }); return; } }
  catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast('Copied to clipboard'); }
  catch { prompt('Copy this:', text); }
}

/* =========================================================
   SHOPPING LIST
   ========================================================= */
function shoppingRange() {
  const sh = db.shopping, t = today();
  if (sh.range === 'custom' && sh.from && sh.to) return sh.from <= sh.to ? [sh.from, sh.to] : [sh.to, sh.from];
  return [t, ymd(addDays(parseYmd(t), (Number(sh.range) || 7) - 1))];
}
function datesIn(from, to) { const out = []; for (let d = parseYmd(from); ymd(d) <= to; d = addDays(d, 1)) out.push(ymd(d)); return out; }
function renderShopping() {
  const sh = db.shopping;
  const cutoff = ymd(addDays(new Date(), -14)); // ticks expire so next week's list starts fresh
  Object.keys(sh.checked).forEach(k => { if (sh.checked[k] < cutoff) delete sh.checked[k]; });

  const [from, to] = shoppingRange();
  const dates = datesIn(from, to);
  const meals = db.plan.filter(p => dates.includes(p.date) && rec(p.recipeId));
  const isOn = k => !!sh.checked[k];
  const rows = ingredientsForDates(dates).map(i => ({ key: i.id, name: i.name, src: i.recipes.join(', ') }))
    .concat(sh.extras.map(x => ({ key: 'x:' + x.id, name: x.name, src: 'Extra', extra: x.id })));
  rows.sort((a, b) => isOn(a.key) - isOn(b.key) || cmp(a.name, b.name));
  const open = rows.filter(r => !isOn(r.key)).length;
  const ranges = [['1', 'Today'], ['3', '3 days'], ['7', '7 days'], ['14', '14 days'], ['custom', 'Custom']];

  view.innerHTML = `
    <div class="chips scroll" id="rangeChips">${ranges.map(([v, l]) => filterChip(l, sh.range === v, `data-r="${v}"`)).join('')}</div>
    ${sh.range === 'custom' ? `<div class="range-custom">
      <input type="date" class="field" id="rFrom" value="${esc(sh.from || from)}">
      <input type="date" class="field" id="rTo" value="${esc(sh.to || to)}"></div>` : ''}
    <p class="summary">${from === to ? esc(fmtDay(from)) : `${esc(fmtDay(from))} – ${esc(fmtDay(to))}`} · ${plural(meals.length, 'meal')} planned · <b>${open} to buy</b></p>
    ${rows.length ? `<div class="card shop"><ul class="list">${rows.map(r => `
      <li class="${isOn(r.key) ? 'done' : ''}">
        <label><input type="checkbox" data-k="${esc(r.key)}" ${isOn(r.key) ? 'checked' : ''}>
          <span class="grow"><span class="name">${esc(r.name)}</span><div class="src">${esc(r.src)}</div></span></label>
        ${r.extra ? `<button class="icon-btn press" data-delx="${r.extra}" aria-label="Remove">${icon('close')}</button>` : ''}
      </li>`).join('')}</ul></div>`
      : `<div class="empty">${icon('cart')}<b>Nothing to buy</b>Plan recipes in the Calendar tab and their ingredients show up here.</div>`}
    <form class="row" id="extraForm" style="margin-top:12px">
      <input class="field grow" id="extraInput" placeholder="Add something else (e.g. coffee)" autocomplete="off" enterkeyhint="done">
      <button class="btn tonal press" type="submit">Add</button>
    </form>
    <div class="row wrap" style="margin-top:16px">
      <button class="btn filled press" id="shareList" ${open ? '' : 'disabled'}>${icon('share')}Share list</button>
      <button class="btn outlined press" id="resetList">Untick all</button>
      ${sh.extras.length ? '<button class="btn text danger press" id="clearExtras">Clear extras</button>' : ''}
    </div>`;

  $('#rangeChips').onclick = e => {
    const b = e.target.closest('[data-r]'); if (!b) return;
    sh.range = b.dataset.r;
    if (sh.range === 'custom' && !sh.from) { sh.from = from; sh.to = to; }
    save(); renderShopping();
  };
  if ($('#rFrom')) {
    $('#rFrom').onchange = e => { sh.from = e.target.value; save(); renderShopping(); };
    $('#rTo').onchange = e => { sh.to = e.target.value; save(); renderShopping(); };
  }
  const shop = $('.shop');
  if (shop) {
    shop.addEventListener('change', e => {
      const k = e.target.dataset.k; if (!k) return;
      if (e.target.checked) sh.checked[k] = today(); else delete sh.checked[k];
      save(); renderShopping();
    });
    shop.addEventListener('click', e => {
      const b = e.target.closest('[data-delx]'); if (!b) return;
      sh.extras = sh.extras.filter(x => x.id !== b.dataset.delx); delete sh.checked['x:' + b.dataset.delx];
      save(); renderShopping();
    });
  }
  $('#extraForm').onsubmit = e => {
    e.preventDefault();
    const v = norm($('#extraInput').value); if (!v) return;
    sh.extras.push({ id: uid(), name: v }); save(); renderShopping();
    $('#extraInput').focus();
  };
  $('#shareList').onclick = () => shareText('Shopping list:\n' + rows.filter(r => !isOn(r.key)).map(r => `• ${r.name}`).join('\n'));
  $('#resetList').onclick = () => { sh.checked = {}; save(); renderShopping(); };
  $('#clearExtras') && ($('#clearExtras').onclick = () => { sh.extras.forEach(x => delete sh.checked['x:' + x.id]); sh.extras = []; save(); renderShopping(); });
}

/* =========================================================
   STATS
   ========================================================= */
function barList(rows, max) {
  if (!rows.length) return '<p class="muted small">Nothing yet.</p>';
  const m = max ?? Math.max(...rows.map(r => r.v));
  return `<div class="bars">${rows.map(r => `
    <div class="bar-row"><span class="n" title="${esc(r.k)}">${esc(r.k)}</span>
      <div class="track"><div class="fill" style="width:${m ? (r.v / m) * 100 : 0}%"></div></div>
      <span class="c">${r.v}</span></div>`).join('')}</div>`;
}
// Two-part bars: home-cooked (primary) vs eating out (tertiary), scaled to the largest total.
function splitBars(rows) {
  if (!rows.some(r => r.a + r.b)) return '<p class="muted small">Nothing yet.</p>';
  const m = Math.max(...rows.map(r => r.a + r.b));
  return `<div class="legend"><span><i class="sw home"></i>Home-cooked</span><span><i class="sw out"></i>Eating out</span></div>
    <div class="bars">${rows.map(r => `
    <div class="bar-row" title="${esc(r.k)}: ${r.a} home-cooked, ${r.b} eating out"><span class="n">${esc(r.k)}</span>
      <div class="track split">${r.a ? `<div class="fill" style="width:${(r.a / m) * 100}%"></div>` : ''}${r.b ? `<div class="fill out" style="width:${(r.b / m) * 100}%"></div>` : ''}</div>
      <span class="c">${r.a} · ${r.b}</span></div>`).join('')}</div>`;
}
function renderStats() {
  const t = today();
  const ranges = [['all', 'All time'], ['365', '12 months'], ['90', '90 days'], ['30', '30 days']];
  const since = ui.statsRange === 'all' ? '0000-00-00' : ymd(addDays(new Date(), -Number(ui.statsRange) + 1));
  const entries = cookedEntries().filter(p => p.date >= since);
  const days = [...new Set(entries.map(p => p.date))].sort();

  const byRecipe = {}, byIng = {}, byTag = {}, bySlotCount = {}, byDow = [0, 0, 0, 0, 0, 0, 0];
  entries.forEach(p => {
    const r = rec(p.recipeId);
    byRecipe[r.id] = (byRecipe[r.id] || 0) + 1;
    r.ingredientIds.forEach(id => { if (ing(id)) byIng[id] = (byIng[id] || 0) + 1; });
    (r.tags.length ? r.tags : ['Untagged']).forEach(tg => { byTag[tg] = (byTag[tg] || 0) + 1; });
    bySlotCount[p.slot] = (bySlotCount[p.slot] || 0) + 1;
  });
  days.forEach(d => { byDow[(parseYmd(d).getDay() + 6) % 7]++; });
  const top = (obj, name, n = 10) => Object.entries(obj).map(([k, v]) => ({ k: name(k), v })).sort((a, b) => b.v - a.v || cmp(a.k, b.k)).slice(0, n);

  let longest = 0, run = 0, prev = null;
  days.forEach(d => { run = prev && daysBetween(prev, d) === 1 ? run + 1 : 1; longest = Math.max(longest, run); prev = d; });
  let current = 0;
  const allDays = new Set(cookedEntries().map(p => p.date));
  for (let d = allDays.has(t) ? parseYmd(t) : addDays(new Date(), -1); allDays.has(ymd(d)); d = addDays(d, -1)) current++;

  const lastByRecipe = {};
  cookedEntries().forEach(p => { if (!lastByRecipe[p.recipeId] || p.date > lastByRecipe[p.recipeId]) lastByRecipe[p.recipeId] = p.date; });
  const longAgo = Object.entries(lastByRecipe).map(([id, d]) => ({ r: rec(id), ago: daysBetween(d, t) }))
    .filter(x => x.ago >= 14).sort((a, b) => b.ago - a.ago).slice(0, 8);
  const never = db.recipes.filter(r => !lastByRecipe[r.id]).sort((a, b) => cmp(a.name, b.name));
  const rated = db.recipes.filter(r => r.rating).sort((a, b) => b.rating - a.rating || cmp(a.name, b.name)).slice(0, 10);
  const favs = db.recipes.filter(r => r.fav);

  const outs = outEntries().filter(p => p.date >= since);
  const byPlace = {}, lastAtPlace = {}, outSlot = {}, outDow = [0, 0, 0, 0, 0, 0, 0];
  outs.forEach(p => {
    const k = p.place || 'Unspecified';
    byPlace[k] = (byPlace[k] || 0) + 1;
    if (!lastAtPlace[k] || p.date > lastAtPlace[k]) lastAtPlace[k] = p.date;
    outSlot[p.slot] = (outSlot[p.slot] || 0) + 1;
    outDow[(parseYmd(p.date).getDay() + 6) % 7]++;
  });
  const places = Object.keys(byPlace).sort((a, b) => byPlace[b] - byPlace[a] || cmp(a, b));
  const namedPlaces = places.filter(k => k !== 'Unspecified').length;
  const lastOut = outEntries().reduce((m, p) => p.date > m ? p.date : m, '');
  const sinceOut = lastOut ? daysBetween(lastOut, t) : null;
  const homeShare = entries.length + outs.length ? Math.round(entries.length / (entries.length + outs.length) * 100) : 0;
  // last up to 6 months inside the chosen range
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i);
    const key = ymd(d).slice(0, 7);
    if (key + '-31' < since) continue;
    months.push({ key, k: d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' }),
      a: entries.filter(p => p.date.startsWith(key)).length, b: outs.filter(p => p.date.startsWith(key)).length });
  }
  const slotRows = [...new Set([...Object.keys(bySlotCount), ...Object.keys(outSlot)])].sort((a, b) => slotIdx(a) - slotIdx(b))
    .map(k => ({ k: slotDef(k).name, a: bySlotCount[k] || 0, b: outSlot[k] || 0 }));
  const maxOutDow = Math.max(...outDow);
  const thisMonth = cookedEntries().filter(p => p.date >= t.slice(0, 8) + '01').length;
  const variety = entries.length ? Math.round((Object.keys(byRecipe).length / entries.length) * 100) : 0;
  const dowNames = [...Array(7)].map((_, i) => addDays(new Date(2024, 0, 1), i).toLocaleDateString(undefined, { weekday: 'short' }));
  const maxDow = Math.max(...byDow);

  view.innerHTML = `
    <div class="chips scroll" id="statRange">${ranges.map(([v, l]) => filterChip(l, ui.statsRange === v, `data-r="${v}"`)).join('')}</div>
    ${!db.plan.length ? `<div class="empty">${icon('chart')}<b>No stats yet</b>Put recipes on calendar days. Meals on today or earlier count as cooked.</div>` : ''}
    <div class="tiles">
      <div class="tile hl"><div class="v">${entries.length}</div><div class="k">Dishes cooked</div></div>
      <div class="tile"><div class="v">${days.length}</div><div class="k">Cooking days</div></div>
      <div class="tile"><div class="v">${db.recipes.length}</div><div class="k">Recipes · ${plural(favs.length, 'favorite')}</div></div>
      <div class="tile"><div class="v">${db.ingredients.length}</div><div class="k">Known ingredients</div></div>
      <div class="tile"><div class="v">${thisMonth}</div><div class="k">Dishes this month</div></div>
      <div class="tile"><div class="v">${current}<span class="small muted"> / ${longest}</span></div><div class="k">Day streak (now / best)</div></div>
    </div>
    ${entries.length ? `<p class="muted small">Variety: ${variety}% of cooked dishes were different recipes.</p>` : ''}

    <h2 class="stats-h">${icon('book')}Cooking</h2>
    <div class="section-title">Most cooked dishes</div>
    ${barList(top(byRecipe, id => rec(id).name))}

    <div class="section-title">Top rated</div>
    ${rated.length ? `<div class="card"><ul class="list">${rated.map(r => `<li><span class="grow">${esc(r.name)}${r.fav ? ` <span class="stars" style="color:var(--primary)">${icon('heart')}</span>` : ''}</span>${starsHtml(r.rating)}</li>`).join('')}</ul></div>`
      : '<p class="muted small">Rate recipes with stars to see them here.</p>'}

    <div class="section-title">Most used ingredients</div>
    ${barList(top(byIng, ingName))}


    <div class="section-title">By tag</div>
    ${barList(top(byTag, k => k, 20))}

    <div class="section-title">Cooking days by weekday</div>
    ${days.length ? `<div class="week-bars">${byDow.map((v, i) => `
      <div class="col"><span class="val">${v}</span><div class="vbar" style="height:${maxDow ? (v / maxDow) * 80 : 0}%"></div><span class="lbl">${dowNames[i]}</span></div>`).join('')}</div>`
      : '<p class="muted small">Nothing yet.</p>'}

    <div class="section-title">Haven’t had in a while</div>
    ${longAgo.length ? `<div class="card"><ul class="list">${longAgo.map(x => `<li><span class="grow">${esc(x.r.name)}</span><span class="muted small">${x.ago} days ago</span></li>`).join('')}</ul></div>`
      : '<p class="muted small">Everything was cooked in the last two weeks.</p>'}

    ${never.length ? `<div class="section-title">Never cooked yet</div>
      <div class="chips">${never.map(r => `<span class="chip static">${esc(r.name)}</span>`).join('')}</div>` : ''}

    <h2 class="stats-h">${icon('out')}Eating out</h2>
    <div class="tiles">
      <div class="tile out"><div class="v">${outs.length}</div><div class="k">Meals eaten out</div></div>
      <div class="tile"><div class="v">${homeShare}%</div><div class="k">Home-cooked share</div></div>
      <div class="tile"><div class="v">${namedPlaces}</div><div class="k">Different places</div></div>
      <div class="tile"><div class="v">${sinceOut == null ? '–' : sinceOut}</div><div class="k">${sinceOut == null ? 'Never eaten out yet' : sinceOut === 0 ? 'Days since – today!' : 'Days since last time'}</div></div>
    </div>

    <div class="section-title">Home vs. out by month</div>
    ${splitBars(months)}

    <div class="section-title">Home vs. out by meal</div>
    ${splitBars(slotRows)}

    <div class="section-title">Eating out by weekday</div>
    ${outs.length ? `<div class="week-bars">${outDow.map((v, i) => `
      <div class="col" title="${dowNames[i]}: ${v}"><span class="val">${v}</span><div class="vbar out" style="height:${maxOutDow ? (v / maxOutDow) * 80 : 0}%"></div><span class="lbl">${dowNames[i]}</span></div>`).join('')}</div>`
      : '<p class="muted small">Nothing yet.</p>'}

    <div class="section-title">Where you ate out</div>
    ${places.length ? `<div class="card"><ul class="list">${places.map(k => `<li><span class="grow">${k === 'Unspecified' ? '<span class="muted">No place given</span>' : esc(k)}<div class="tiny muted">last ${esc(fmtDay(lastAtPlace[k]))}</div></span><span class="small">${byPlace[k]}×</span></li>`).join('')}</ul></div>`
      : '<p class="muted small">Plan “Eating out” in the calendar to track restaurants here.</p>'}`;
  $('#statRange').onclick = e => { const b = e.target.closest('[data-r]'); if (!b) return; ui.statsRange = b.dataset.r; renderStats(); };
}

/* =========================================================
   SETTINGS: meal slots, calendar, data, backup
   ========================================================= */
$('#menuBtn').addEventListener('click', openMenu);
function openMenu() {
  const s = openSheet(`
    <h2>Settings</h2>
    <span class="label">Meals of the day</span>
    <div class="card" style="padding:4px 16px"><ul class="list" id="slotList">${db.settings.slots.map((sl, i) => `
      <li><label class="row grow" style="gap:16px"><input type="checkbox" data-on="${i}" ${sl.on ? 'checked' : ''}>${esc(sl.name)}</label></li>`).join('')}</ul></div>
    <span class="label">Google Calendar</span>
    <button class="btn outlined block press" id="icsUpcoming">${icon('event')}Download upcoming meals (.ics)</button>
    <span class="label">Your data</span>
    <div class="row wrap">
      <button class="btn tonal press" id="manageIngs">Ingredients</button>
      <button class="btn tonal press" id="manageTags">Tags</button>
    </div>
    <span class="label">Backup</span>
    <p class="small muted" style="margin:0 0 8px">Everything is stored only in this browser. Clearing Chrome's site data deletes it, so keep a backup somewhere safe, e.g. Google Drive. It contains recipes, ingredients, tags, calendar, shopping list, settings and photos.</p>
    <p class="small" style="margin:0 0 12px"><b>Last backup:</b> ${esc(lastBackupText())}</p>
    <button class="btn filled block press" id="exportJson">${icon('download')}${canShareFiles() ? 'Back up (save to Drive / Files)' : 'Back up (download file)'}</button>
    <div class="row wrap" style="margin-top:8px">
      ${canShareFiles() ? `<button class="btn outlined press" id="exportDl">${icon('download')}Download file</button>` : ''}
      <button class="btn outlined press" id="importJson">${icon('upload')}Restore from backup</button>
    </div>
    <p class="tiny muted" id="storageInfo"></p>
    <div class="actions"><span class="spacer"></span><button class="btn text press" id="closeMenu">Done</button></div>`);
  $('#slotList', s).onchange = e => {
    const on = e.target.dataset.on;
    if (on !== undefined) {
      if (!e.target.checked && activeSlots().length === 1) { e.target.checked = true; toast('Keep at least one meal'); return; }
      db.settings.slots[on].on = e.target.checked;
    }
    save();
  };
  $('#icsUpcoming', s).onclick = () => downloadIcs(today(), '9999-12-31', 'meals-upcoming.ics');
  $('#manageIngs', s).onclick = openIngredientManager;
  $('#manageTags', s).onclick = openTagManager;
  $('#exportJson', s).onclick = () => exportBackup().then(openMenu);
  $('#exportDl', s)?.addEventListener('click', () => exportBackup({ download: true }).then(openMenu));
  $('#importJson', s).onclick = () => $('#importFile').click();
  $('#closeMenu', s).onclick = () => { closeSheet(); render(); };
  navigator.storage?.estimate?.().then(({ usage }) => {
    const el = $('#storageInfo', s); if (el && usage != null) el.textContent = `Using ${(usage / 1048576).toFixed(1)} MB on this device · ${thumbUrls.size} photos`;
  });
}
// ---------- backup ----------
const BACKUP_KEY = 'jrewing.lastBackup', SNOOZE_KEY = 'jrewing.backupSnooze';
const lastBackupAt = () => +localStorage.getItem(BACKUP_KEY) || 0;
function lastBackupText() {
  const t = lastBackupAt(); if (!t) return 'never';
  const days = Math.floor((Date.now() - t) / 864e5);
  const when = new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  return days === 0 ? `today (${when})` : days === 1 ? `yesterday (${when})` : `${days} days ago (${when})`;
}
function backupReminderHtml() {
  if (db.recipes.length < 3) return '';
  const now = Date.now(), last = lastBackupAt(), snooze = +localStorage.getItem(SNOOZE_KEY) || 0;
  if (now - last < 14 * 864e5 || now - snooze < 7 * 864e5) return '';
  return `<div class="card" style="background:var(--tertiary-container);color:var(--on-tertiary-container)">
    <div class="small"><b>${last ? `Last backup ${Math.floor((now - last) / 864e5)} days ago` : 'No backup yet'}</b><br>Your recipes live only in this browser. Save a backup so you can restore them anytime.</div>
    <div class="row" style="margin-top:8px;justify-content:flex-end"><button class="btn text press" id="remindLater">Later</button><button class="btn tonal press" id="remindBackup">Back up now</button></div></div>`;
}
const backupFile = (text, type, ext) => new File([text], `jrewing-backup-${today()}.${ext}`, { type });
const canShareFiles = () => {
  try { return !!navigator.canShare && (navigator.canShare({ files: [backupFile('{}', 'application/json', 'json')] }) || navigator.canShare({ files: [backupFile('{}', 'text/plain', 'txt')] })); } catch { return false; }
};
async function exportBackup({ download = false } = {}) {
  toast('Preparing backup…');
  const photos = {};
  try {
    for (const id of await Photos.keys()) {
      const p = await Photos.get(id);
      if (p) photos[id] = { full: await blobToDataUrl(p.full), thumb: await blobToDataUrl(p.thumb) };
    }
  } catch { /* export without photos */ }
  const text = JSON.stringify({ ...db, photos, app: 'jrewing', exportedAt: new Date().toISOString() });
  if (!download && canShareFiles()) {
    // Android share sheet: lets you save straight to Google Drive or Files. Some browsers only share .txt files.
    let file = backupFile(text, 'application/json', 'json');
    if (!navigator.canShare({ files: [file] })) file = backupFile(text, 'text/plain', 'txt');
    try {
      await navigator.share({ files: [file], title: 'Jrewing backup' });
      localStorage.setItem(BACKUP_KEY, Date.now()); toast('Backup saved');
    } catch (err) { if (err.name !== 'AbortError') { downloadFile(text, `jrewing-backup-${today()}.json`, 'application/json'); localStorage.setItem(BACKUP_KEY, Date.now()); toast('Backup downloaded'); } }
    return;
  }
  downloadFile(text, `jrewing-backup-${today()}.json`, 'application/json');
  localStorage.setItem(BACKUP_KEY, Date.now());
  toast('Backup downloaded to your Downloads folder');
}
$('#importFile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!d || !Array.isArray(d.recipes) || !Array.isArray(d.ingredients) || !Array.isArray(d.plan)) throw new Error('bad file');
    if (!confirm(`Replace all current data with this backup?\n(${plural(d.recipes.length, 'recipe')}, ${plural(d.plan.length, 'calendar entry')}, ${plural(Object.keys(d.photos || {}).length, 'photo')})`)) return;
    const photos = d.photos || {};
    db = migrate(d); save();
    await Photos.clear();
    [...thumbUrls.keys()].forEach(id => setThumb(id, null));
    for (const [id, p] of Object.entries(photos)) {
      const v = { full: await (await fetch(p.full)).blob(), thumb: await (await fetch(p.thumb)).blob() };
      await Photos.put(id, v); setThumb(id, v.thumb);
    }
    localStorage.setItem(BACKUP_KEY, Date.now());
    closeSheet(); render(); toast(`Backup restored: ${plural(db.recipes.length, 'recipe')}`);
  } catch { toast('That file is not a Jrewing backup'); }
});

function openIngredientManager() {
  const usage = ingredientUsage();
  const s = openSheet(`
    <h2>Ingredients</h2>
    <p class="small muted">Tap a name to rename it. Renaming to an existing name merges the two.</p>
    <label class="searchbar">${icon('search')}<input type="search" id="ingSearch" placeholder="Search"></label>
    <ul class="list" id="ingList"></ul>
    <div class="actions"><button class="btn text press" id="backBtn">${icon('left')}Back</button></div>`);
  const draw = q => {
    q = (q || '').toLowerCase();
    const list = db.ingredients.filter(i => i.name.toLowerCase().includes(q)).sort((a, b) => cmp(a.name, b.name));
    $('#ingList', s).innerHTML = list.length ? list.map(i => `<li>
      <button class="grow" style="border:0;background:none;text-align:left;padding:8px 0" data-ren="${i.id}">${esc(i.name)}</button>
      <span class="muted small">${plural(usage[i.id] || 0, 'recipe')}</span>
      <button class="icon-btn press" data-del="${i.id}" aria-label="Delete">${icon('del')}</button></li>`).join('') : '<li class="muted">No ingredients.</li>';
  };
  $('#ingSearch', s).addEventListener('input', e => draw(e.target.value));
  $('#ingList', s).onclick = e => {
    const ren = e.target.closest('[data-ren]'), del = e.target.closest('[data-del]');
    if (ren) {
      const i = ing(ren.dataset.ren);
      const n = norm(prompt('Rename ingredient:', i.name) || '');
      if (!n || n === i.name) return;
      const other = db.ingredients.find(x => x.id !== i.id && cmp(x.name, n) === 0);
      if (other) {
        db.recipes.forEach(r => { r.ingredientIds = [...new Set(r.ingredientIds.map(id => id === i.id ? other.id : id))]; });
        db.ingredients = db.ingredients.filter(x => x.id !== i.id);
        toast(`Merged into “${other.name}”`);
      } else i.name = n;
      save(); openIngredientManager();
    } else if (del) {
      const i = ing(del.dataset.del), n = usage[i.id] || 0;
      if (!confirm(`Delete “${i.name}”?${n ? `\nIt will be removed from ${plural(n, 'recipe')}.` : ''}`)) return;
      db.recipes.forEach(r => { r.ingredientIds = r.ingredientIds.filter(id => id !== i.id); });
      db.ingredients = db.ingredients.filter(x => x.id !== i.id);
      save(); openIngredientManager();
    }
  };
  $('#backBtn', s).onclick = openMenu;
  draw('');
}

function openTagManager() {
  const s = openSheet(`
    <h2>Tags</h2>
    <ul class="list" id="tagList"></ul>
    <form class="row" id="tagForm" style="margin-top:8px"><input class="field grow" id="tagInput" placeholder="New tag"><button class="btn tonal press" type="submit">Add</button></form>
    <div class="actions"><button class="btn text press" id="backBtn">${icon('left')}Back</button></div>`);
  const draw = () => {
    $('#tagList', s).innerHTML = db.tags.map((t, i) => `<li><span class="grow">${esc(t)}</span>
      <span class="muted small">${plural(db.recipes.filter(r => r.tags.includes(t)).length, 'recipe')}</span>
      <button class="icon-btn press" data-del="${i}" aria-label="Delete">${icon('del')}</button></li>`).join('') || '<li class="muted">No tags.</li>';
  };
  $('#tagList', s).onclick = e => {
    const b = e.target.closest('[data-del]'); if (!b) return;
    const t = db.tags[+b.dataset.del];
    if (!confirm(`Delete tag “${t}”? Recipes keep everything else.`)) return;
    db.tags.splice(+b.dataset.del, 1);
    db.recipes.forEach(r => { r.tags = r.tags.filter(x => x !== t); });
    if (ui.recipeTag === t) ui.recipeTag = null;
    save(); draw();
  };
  $('#tagForm', s).onsubmit = e => {
    e.preventDefault();
    const t = norm($('#tagInput', s).value);
    if (t && !db.tags.some(x => cmp(x, t) === 0)) { db.tags.push(t); save(); }
    $('#tagInput', s).value = ''; draw();
  };
  $('#backBtn', s).onclick = openMenu;
  draw();
}

// ---------- boot ----------
render();
loadThumbs().then(() => { if (thumbUrls.size && sheet.hidden) render(); });
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
