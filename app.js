'use strict';

/* =========================================================
   Jrewing – recipes, meal calendar, shopping list, stats.
   All data lives on the device (localStorage). Use the menu
   to back up / restore as JSON.
   ========================================================= */

// ---------- small helpers ----------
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

// ---------- storage ----------
const KEY = 'jrewing.v1';
const defaultDb = () => ({
  version: 1,
  tags: ['Main', 'Side', 'Salad'],
  ingredients: [],       // {id, name}
  recipes: [],           // {id, name, tags:[], ingredientIds:[], notes, createdAt}
  plan: [],              // {id, date:'YYYY-MM-DD', recipeId}
  shopping: { range: '7', from: '', to: '', checked: {}, extras: [] },
  settings: { eventTime: '' } // '' = all-day, else 'HH:MM'
});
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && d.version) {
      const base = defaultDb();
      return { ...base, ...d, shopping: { ...base.shopping, ...d.shopping }, settings: { ...base.settings, ...d.settings } };
    }
  } catch { /* fall through */ }
  return defaultDb();
}
let db = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(db));
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});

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
const mealsOn = date => db.plan.filter(p => p.date === date && rec(p.recipeId));
const cookedEntries = () => db.plan.filter(p => p.date <= today() && rec(p.recipeId));
function cookedInfo(recipeId) {
  const e = cookedEntries().filter(p => p.recipeId === recipeId).map(p => p.date).sort();
  return { count: e.length, last: e[e.length - 1] || null };
}
function ingredientUsage() { // how many recipes use each ingredient
  const m = {};
  db.recipes.forEach(r => r.ingredientIds.forEach(id => { m[id] = (m[id] || 0) + 1; }));
  return m;
}
function ingredientsForDates(dates) {
  // -> [{id, name, recipes:[names]}]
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

// ---------- UI state ----------
const ui = {
  tab: localStorage.getItem('jrewing.tab') || 'recipes',
  recipeQuery: '',
  recipeTag: null,
  calMonth: (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); })(),
  selDay: today(),
  statsRange: 'all'
};
const view = $('#view');
const TITLES = { recipes: 'Recipes', calendar: 'Calendar', shopping: 'Shopping list', stats: 'Stats' };

function render() {
  $('#title').textContent = TITLES[ui.tab];
  $$('.tabbar button').forEach(b => b.classList.toggle('active', b.dataset.tab === ui.tab));
  ({ recipes: renderRecipes, calendar: renderCalendar, shopping: renderShopping, stats: renderStats })[ui.tab]();
}
$$('.tabbar button').forEach(b => b.addEventListener('click', () => {
  ui.tab = b.dataset.tab;
  localStorage.setItem('jrewing.tab', ui.tab);
  window.scrollTo(0, 0);
  render();
}));

// ---------- toast ----------
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2400);
}

// ---------- bottom sheet ----------
const sheet = $('#sheet'), backdrop = $('#sheetBackdrop');
let sheetStack = 0;
function openSheet(html) {
  sheet.innerHTML = `<div class="grab"></div>${html}`;
  sheet.hidden = false; backdrop.hidden = false;
  sheet.scrollTop = 0;
  document.body.style.overflow = 'hidden';
  if (!sheetStack++) history.pushState({ sheet: true }, '');
  return sheet;
}
function closeSheet(fromPop = false) {
  if (sheet.hidden) return;
  sheet.hidden = true; backdrop.hidden = true; sheet.innerHTML = '';
  document.body.style.overflow = '';
  if (sheetStack) { sheetStack = 0; if (!fromPop) history.back(); }
}
backdrop.addEventListener('click', () => closeSheet());
window.addEventListener('popstate', () => closeSheet(true)); // Android back button closes sheet

/* =========================================================
   RECIPES
   ========================================================= */
function renderRecipes() {
  view.innerHTML = `
    <input type="search" class="search" id="recipeSearch" placeholder="Search recipes or ingredients" value="${esc(ui.recipeQuery)}">
    <div class="chips scroll" id="tagFilter"></div>
    <div id="recipeList"></div>
    <button class="fab" id="newRecipe"><svg viewBox="0 0 24 24"><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/></svg>Recipe</button>`;
  $('#recipeSearch').addEventListener('input', e => { ui.recipeQuery = e.target.value; renderRecipeList(); });
  $('#newRecipe').addEventListener('click', () => openRecipeEditor());
  renderTagFilter();
  renderRecipeList();
}
function renderTagFilter() {
  const el = $('#tagFilter');
  el.innerHTML = [`<button class="chip ${!ui.recipeTag ? 'on' : ''}" data-tag="">All</button>`]
    .concat(db.tags.map(t => `<button class="chip ${ui.recipeTag === t ? 'on' : ''}" data-tag="${esc(t)}">${esc(t)}</button>`)).join('');
  el.onclick = e => {
    const b = e.target.closest('[data-tag]'); if (!b) return;
    ui.recipeTag = b.dataset.tag || null;
    renderTagFilter(); renderRecipeList();
  };
}
function filterRecipes(q, tag) {
  q = q.trim().toLowerCase();
  return db.recipes.filter(r =>
    (!tag || r.tags.includes(tag)) &&
    (!q || r.name.toLowerCase().includes(q) || r.ingredientIds.some(id => ingName(id).toLowerCase().includes(q))));
}
function recipeCard(r) {
  const { count, last } = cookedInfo(r.id);
  const names = r.ingredientIds.map(ingName).sort(cmp);
  return `<button class="card" data-id="${r.id}">
    <h3>${esc(r.name)}</h3>
    ${r.tags.length ? `<div class="tags">${r.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
    ${names.length ? `<div class="ing-preview">${esc(names.join(' · '))}</div>` : ''}
    <div class="meta">${count ? `Cooked ${count}× · last ${esc(fmtDay(last))}` : 'Not cooked yet'}</div>
  </button>`;
}
function renderRecipeList() {
  const el = $('#recipeList');
  if (!db.recipes.length) {
    el.innerHTML = `<div class="empty"><b>No recipes yet</b>Tap “Recipe” to add the first dish you cooked.</div>`;
    return;
  }
  const list = filterRecipes(ui.recipeQuery, ui.recipeTag).sort((a, b) => cmp(a.name, b.name));
  el.innerHTML = list.length ? list.map(recipeCard).join('') : `<div class="empty">No matching recipes.</div>`;
  el.onclick = e => { const c = e.target.closest('[data-id]'); if (c) openRecipeDetail(c.dataset.id); };
}

function openRecipeDetail(id) {
  const r = rec(id); if (!r) return;
  const { count, last } = cookedInfo(id);
  const upcoming = db.plan.filter(p => p.recipeId === id && p.date > today()).map(p => p.date).sort();
  const s = openSheet(`
    <h2>${esc(r.name)}</h2>
    ${r.tags.length ? `<div class="tags">${r.tags.map(t => `<span class="tag">${esc(t)}</span>`).join(' ')}</div>` : ''}
    <p class="muted small">${count ? `Cooked ${count}× · last on ${esc(fmtDay(last))}` : 'Not cooked yet'}${upcoming.length ? ` · planned ${esc(upcoming.map(d => fmtDay(d)).join(', '))}` : ''}</p>
    <span class="label">Ingredients</span>
    ${r.ingredientIds.length ? `<div class="chips">${r.ingredientIds.map(ingName).sort(cmp).map(n => `<span class="chip">${esc(n)}</span>`).join('')}</div>` : '<p class="muted">None</p>'}
    ${r.notes ? `<span class="label">Notes</span><p style="white-space:pre-wrap;margin:0">${esc(r.notes)}</p>` : ''}
    <span class="label">Put on the calendar</span>
    <div class="row"><input type="date" class="field grow" id="planDate" value="${today()}"><button class="btn primary" id="planBtn">Add</button></div>
    <div class="actions">
      <button class="btn danger" id="delBtn">Delete</button><span class="spacer"></span>
      <button class="btn" id="editBtn">Edit</button>
    </div>`);
  $('#planBtn', s).onclick = () => {
    const d = $('#planDate', s).value; if (!d) return;
    db.plan.push({ id: uid(), date: d, recipeId: id }); save();
    toast(`Added to ${fmtDay(d)}`); closeSheet(); render();
  };
  $('#editBtn', s).onclick = () => openRecipeEditor(id);
  $('#delBtn', s).onclick = () => {
    const n = db.plan.filter(p => p.recipeId === id).length;
    if (!confirm(`Delete “${r.name}”?${n ? `\nIt also disappears from ${plural(n, 'calendar day')}.` : ''}`)) return;
    db.recipes = db.recipes.filter(x => x.id !== id);
    db.plan = db.plan.filter(p => p.recipeId !== id);
    save(); closeSheet(); render(); toast('Recipe deleted');
  };
}

function openRecipeEditor(id = null, { onSaved, presetName = '' } = {}) {
  const r = id ? rec(id) : null;
  const draft = {
    name: r ? r.name : presetName,
    tags: new Set(r ? r.tags : []),
    ings: r ? r.ingredientIds.map(ingName) : [], // names, new ones created on save
    notes: r ? (r.notes || '') : ''
  };
  const s = openSheet(`
    <h2>${r ? 'Edit recipe' : 'New recipe'}</h2>
    <span class="label">Name</span>
    <input class="field" id="rName" placeholder="e.g. Spaghetti Carbonara" value="${esc(draft.name)}" autocomplete="off">
    <span class="label">Tags</span>
    <div class="chips" id="rTags"></div>
    <span class="label">Ingredients</span>
    <div class="chips" id="rIngs"></div>
    <form id="ingForm" class="row">
      <input class="field grow" id="ingInput" placeholder="Type an ingredient…" autocomplete="off" enterkeyhint="done">
      <button class="btn" type="submit">Add</button>
    </form>
    <div class="suggest" id="ingSuggest"></div>
    <span class="label">Notes (optional)</span>
    <textarea class="field" id="rNotes" placeholder="Anything worth remembering">${esc(draft.notes)}</textarea>
    <div class="actions">
      <button class="btn" id="cancelBtn">Cancel</button>
      <button class="btn primary" id="saveBtn">Save</button>
    </div>`);
  const input = $('#ingInput', s);

  const renderTags = () => {
    $('#rTags', s).innerHTML = db.tags.map(t => `<button type="button" class="chip ${draft.tags.has(t) ? 'on' : ''}" data-tag="${esc(t)}">${esc(t)}</button>`).join('')
      + `<button type="button" class="chip dashed" data-newtag>+ Tag</button>`;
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

  const renderIngs = () => {
    $('#rIngs', s).innerHTML = draft.ings.length
      ? draft.ings.map((n, i) => `<span class="chip sel">${esc(n)}<button type="button" class="x" data-rm="${i}" aria-label="Remove">×</button></span>`).join('')
      : '<span class="muted small">No ingredients yet – pick below or type new ones.</span>';
    renderSuggest();
  };
  $('#rIngs', s).onclick = e => {
    const b = e.target.closest('[data-rm]'); if (!b) return;
    draft.ings.splice(+b.dataset.rm, 1); renderIngs();
  };
  const has = n => draft.ings.some(x => cmp(x, n) === 0);
  const addIng = raw => {
    raw.split(',').map(norm).filter(Boolean).forEach(n => {
      const known = db.ingredients.find(i => cmp(i.name, n) === 0);
      const name = known ? known.name : n;
      if (!has(name)) draft.ings.push(name);
    });
    renderIngs();
  };
  const renderSuggest = () => {
    const q = norm(input.value).toLowerCase();
    const usage = ingredientUsage();
    let pool = db.ingredients.filter(i => !has(i.name));
    if (q) {
      pool = pool.filter(i => i.name.toLowerCase().includes(q))
        .sort((a, b) => (b.name.toLowerCase().startsWith(q) - a.name.toLowerCase().startsWith(q)) || cmp(a.name, b.name));
    } else {
      pool = pool.sort((a, b) => (usage[b.id] || 0) - (usage[a.id] || 0) || cmp(a.name, b.name));
    }
    const exact = q && (db.ingredients.some(i => i.name.toLowerCase() === q) || has(q));
    const html = pool.slice(0, q ? 20 : 24).map(i => `<button type="button" class="chip" data-add="${esc(i.name)}">+ ${esc(i.name)}</button>`);
    if (q && !exact) html.unshift(`<button type="button" class="chip new" data-add="${esc(norm(input.value))}">+ New: “${esc(norm(input.value))}”</button>`);
    $('#ingSuggest', s).innerHTML = html.length
      ? (q ? '' : '<span class="muted small" style="width:100%">Tap to add from your ingredients:</span>') + html.join('')
      : '';
  };
  $('#ingSuggest', s).onclick = e => {
    const b = e.target.closest('[data-add]'); if (!b) return;
    addIng(b.dataset.add); input.value = ''; renderSuggest();
  };
  input.addEventListener('input', renderSuggest);
  $('#ingForm', s).onsubmit = e => {
    e.preventDefault();
    if (norm(input.value)) { addIng(input.value); input.value = ''; renderSuggest(); input.focus(); }
  };

  $('#cancelBtn', s).onclick = () => closeSheet();
  $('#saveBtn', s).onclick = () => {
    const name = norm($('#rName', s).value);
    if (!name) { toast('Give the recipe a name'); $('#rName', s).focus(); return; }
    if (db.recipes.some(x => x.id !== id && cmp(x.name, name) === 0)) { toast('A recipe with that name already exists'); return; }
    if (norm(input.value)) addIng(input.value); // don't lose a half-typed ingredient
    const ingredientIds = [...new Set(draft.ings.map(n => getOrCreateIngredient(n).id))];
    const data = { name, tags: db.tags.filter(t => draft.tags.has(t)), ingredientIds, notes: $('#rNotes', s).value.trim() };
    let saved;
    if (r) { Object.assign(r, data); saved = r; }
    else { saved = { id: uid(), createdAt: Date.now(), ...data }; db.recipes.push(saved); }
    save(); closeSheet();
    toast(r ? 'Recipe updated' : 'Recipe saved');
    if (onSaved) onSaved(saved);
    render();
  };

  renderTags(); renderIngs();
  if (!r) setTimeout(() => $('#rName', s)?.focus(), 150);
}

/* =========================================================
   CALENDAR
   ========================================================= */
function renderCalendar() {
  const m = ui.calMonth;
  const first = new Date(m.getFullYear(), m.getMonth(), 1);
  const start = addDays(first, -((first.getDay() + 6) % 7)); // Monday-first grid
  const t = today();
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i);
    if (i === 35 && d.getMonth() !== m.getMonth()) break; // drop empty 6th row
    const ds = ymd(d);
    const meals = mealsOn(ds);
    cells.push(`<button class="cell ${d.getMonth() !== m.getMonth() ? 'other' : ''} ${ds === t ? 'today' : ''} ${ds === ui.selDay ? 'sel' : ''}" data-day="${ds}">
      <span class="num">${d.getDate()}</span>
      ${meals.slice(0, 2).map(p => `<span class="meal">${esc(rec(p.recipeId).name)}</span>`).join('')}
      ${meals.length > 2 ? `<span class="more">+${meals.length - 2}</span>` : ''}
    </button>`);
  }
  const dows = [...Array(7)].map((_, i) => addDays(new Date(2024, 0, 1), i).toLocaleDateString(undefined, { weekday: 'narrow' }));
  view.innerHTML = `
    <div class="calhead">
      <button class="icon-btn" id="prevM" aria-label="Previous month"><svg viewBox="0 0 24 24"><path d="M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12z"/></svg></button>
      <div class="month">${first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</div>
      <button class="icon-btn" id="nextM" aria-label="Next month"><svg viewBox="0 0 24 24"><path d="M8.6 16.6 10 18l6-6-6-6-1.4 1.4 4.6 4.6z"/></svg></button>
      <button class="btn small" id="todayBtn">Today</button>
    </div>
    <div class="calgrid">${dows.map(d => `<div class="dow">${d}</div>`).join('')}${cells.join('')}</div>
    <div class="day" id="dayPanel"></div>`;
  $('#prevM').onclick = () => { ui.calMonth = new Date(m.getFullYear(), m.getMonth() - 1, 1); renderCalendar(); };
  $('#nextM').onclick = () => { ui.calMonth = new Date(m.getFullYear(), m.getMonth() + 1, 1); renderCalendar(); };
  $('#todayBtn').onclick = () => { ui.selDay = today(); const n = new Date(); ui.calMonth = new Date(n.getFullYear(), n.getMonth(), 1); renderCalendar(); };
  $('.calgrid').onclick = e => {
    const c = e.target.closest('[data-day]'); if (!c) return;
    ui.selDay = c.dataset.day;
    const d = parseYmd(ui.selDay);
    if (d.getMonth() !== m.getMonth()) ui.calMonth = new Date(d.getFullYear(), d.getMonth(), 1);
    renderCalendar();
    $('#dayPanel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  renderDayPanel();
}

function renderDayPanel() {
  const d = ui.selDay;
  const meals = mealsOn(d);
  const ings = ingredientsForDates([d]);
  const el = $('#dayPanel');
  el.innerHTML = `
    <h2>${esc(fmtDay(d, { weekday: 'long', day: 'numeric', month: 'long' }))}</h2>
    ${meals.length ? meals.map(p => {
      const r = rec(p.recipeId);
      return `<div class="card meal-row">
        <div class="grow"><h3>${esc(r.name)}</h3>${r.tags.length ? `<div class="tags">${r.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}</div>
        <button class="icon-btn" data-rm="${p.id}" aria-label="Remove from day"><svg viewBox="0 0 24 24"><path d="M18.3 5.7 12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7l-1.4-1.4L9.2 12 2.9 5.7l1.4-1.4 6.3 6.3 6.3-6.3z" transform="translate(1.5 0)"/></svg></button>
      </div>`;
    }).join('') : '<p class="muted">Nothing planned.</p>'}
    <div class="row wrap" style="margin-top:8px">
      <button class="btn primary" id="addMeal">+ Add recipes</button>
      ${meals.length ? `<button class="btn" id="gcalDay">Add to Google Calendar</button>` : ''}
    </div>
    ${ings.length ? `
      <span class="label">Ingredients for this day</span>
      <div class="card"><ul class="list">${ings.map(i => `<li>${esc(i.name)}</li>`).join('')}</ul></div>
      <div class="row wrap">
        <button class="btn" id="shopDay">Open as shopping list</button>
        <button class="btn" id="shareDay">Share</button>
      </div>` : ''}
    <span class="label">Export</span>
    <button class="btn" id="icsMonth">Download this month as .ics</button>`;

  el.onclick = e => {
    const b = e.target.closest('[data-rm]'); if (!b) return;
    db.plan = db.plan.filter(p => p.id !== b.dataset.rm); save(); renderCalendar();
  };
  $('#addMeal').onclick = () => openRecipePicker(d);
  $('#gcalDay') && ($('#gcalDay').onclick = () => window.open(gcalUrl(d), '_blank'));
  $('#shopDay') && ($('#shopDay').onclick = () => {
    Object.assign(db.shopping, { range: 'custom', from: d, to: d }); save();
    ui.tab = 'shopping'; localStorage.setItem('jrewing.tab', ui.tab); render();
  });
  $('#shareDay') && ($('#shareDay').onclick = () => shareText(`Shopping for ${fmtDay(d)}:\n` + ings.map(i => `• ${i.name}`).join('\n')));
  $('#icsMonth').onclick = () => {
    const m = ui.calMonth;
    const from = ymd(m), to = ymd(new Date(m.getFullYear(), m.getMonth() + 1, 0));
    downloadIcs(from, to, `meals-${from.slice(0, 7)}.ics`);
  };
}

function openRecipePicker(date) {
  const chosen = new Set();
  let q = '', tag = null;
  const s = openSheet(`
    <h2>Add to ${esc(fmtDay(date))}</h2>
    <input type="search" class="search" id="pickSearch" placeholder="Search recipes or ingredients" style="margin-top:8px">
    <div class="chips scroll" id="pickTags"></div>
    <div id="pickList"></div>
    <div class="actions">
      <button class="btn" id="pickNew">+ New recipe</button><span class="spacer"></span>
      <button class="btn primary" id="pickAdd" disabled>Add</button>
    </div>`);
  const renderTags = () => {
    $('#pickTags', s).innerHTML = [`<button class="chip ${!tag ? 'on' : ''}" data-tag="">All</button>`]
      .concat(db.tags.map(t => `<button class="chip ${tag === t ? 'on' : ''}" data-tag="${esc(t)}">${esc(t)}</button>`)).join('');
  };
  const renderList = () => {
    // most-cooked first, so favourites are at the top
    const list = filterRecipes(q, tag).map(r => ({ r, c: cookedInfo(r.id) }))
      .sort((a, b) => b.c.count - a.c.count || cmp(a.r.name, b.r.name));
    $('#pickList', s).innerHTML = list.length ? list.map(({ r, c }) => `
      <label class="pick-item">
        <input type="checkbox" value="${r.id}" ${chosen.has(r.id) ? 'checked' : ''}>
        <div class="grow"><div>${esc(r.name)}</div>
          <div class="small muted">${[...r.tags, c.count ? `${c.count}×` : ''].filter(Boolean).map(esc).join(' · ')}</div></div>
      </label>`).join('') : `<div class="empty">${db.recipes.length ? 'No matching recipes.' : 'No recipes yet.'}</div>`;
    const b = $('#pickAdd', s);
    b.disabled = !chosen.size;
    b.textContent = chosen.size ? `Add ${chosen.size}` : 'Add';
  };
  $('#pickSearch', s).addEventListener('input', e => { q = e.target.value; renderList(); });
  $('#pickTags', s).onclick = e => { const b = e.target.closest('[data-tag]'); if (!b) return; tag = b.dataset.tag || null; renderTags(); renderList(); };
  $('#pickList', s).onchange = e => { e.target.checked ? chosen.add(e.target.value) : chosen.delete(e.target.value); renderList(); };
  $('#pickAdd', s).onclick = () => {
    chosen.forEach(recipeId => db.plan.push({ id: uid(), date, recipeId }));
    save(); closeSheet(); render(); toast(`${plural(chosen.size, 'recipe')} added`);
  };
  $('#pickNew', s).onclick = () => {
    const name = norm($('#pickSearch', s).value);
    openRecipeEditor(null, { // replaces the picker in the same sheet
      presetName: name,
      onSaved: r => { db.plan.push({ id: uid(), date, recipeId: r.id }); save(); }
    });
  };
  renderTags(); renderList();
}

// ---------- Google Calendar / ICS ----------
const compact = s => s.replace(/-/g, '');
function eventFor(date) {
  const meals = mealsOn(date).map(p => rec(p.recipeId));
  const title = '🍳 ' + meals.map(r => r.name).join(' + ');
  const ings = ingredientsForDates([date]).map(i => i.name);
  const details = meals.map(r => `${r.name}${r.tags.length ? ` (${r.tags.join(', ')})` : ''}`).join('\n')
    + (ings.length ? `\n\nIngredients: ${ings.join(', ')}` : '');
  return { title, details };
}
function eventTimes(date) {
  const t = db.settings.eventTime;
  if (!t) return { allDay: true, start: compact(date), end: compact(ymd(addDays(parseYmd(date), 1))) };
  const [h, mi] = t.split(':').map(Number);
  const s = parseYmd(date); s.setHours(h, mi);
  const e = new Date(s.getTime() + 60 * 60000);
  const f = d => `${compact(ymd(d))}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
  return { allDay: false, start: f(s), end: f(e) };
}
function gcalUrl(date) {
  const { title, details } = eventFor(date);
  const { start, end, allDay } = eventTimes(date);
  const p = new URLSearchParams({ action: 'TEMPLATE', text: title, details, dates: `${start}/${end}` });
  if (!allDay) p.set('ctz', Intl.DateTimeFormat().resolvedOptions().timeZone);
  return `https://calendar.google.com/calendar/render?${p}`;
}
const icsEsc = s => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const fold = line => { // RFC 5545 line folding (75 octets, roughly)
  const out = []; let cur = '';
  for (const ch of line) { if (new TextEncoder().encode(cur + ch).length > 74) { out.push(cur); cur = ' ' + ch; } else cur += ch; }
  out.push(cur); return out.join('\r\n');
};
function downloadIcs(from, to, filename) {
  const dates = [...new Set(db.plan.filter(p => p.date >= from && p.date <= to && rec(p.recipeId)).map(p => p.date))].sort();
  if (!dates.length) { toast('No meals planned in that range'); return; }
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Jrewing//Meal plan//EN', 'CALSCALE:GREGORIAN'];
  dates.forEach(d => {
    const { title, details } = eventFor(d);
    const t = eventTimes(d);
    lines.push('BEGIN:VEVENT', `UID:meal-${d}@jrewing`, `DTSTAMP:${now}`,
      t.allDay ? `DTSTART;VALUE=DATE:${t.start}` : `DTSTART;TZID=${tz}:${t.start}`,
      t.allDay ? `DTEND;VALUE=DATE:${t.end}` : `DTEND;TZID=${tz}:${t.end}`,
      `SUMMARY:${icsEsc(title)}`, `DESCRIPTION:${icsEsc(details)}`, 'TRANSP:TRANSPARENT', 'END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  downloadFile(lines.map(fold).join('\r\n'), filename, 'text/calendar');
  toast(`${plural(dates.length, 'day')} exported`);
}
function downloadFile(content, filename, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
async function shareText(text) {
  try {
    if (navigator.share) { await navigator.share({ text }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast('Copied to clipboard'); }
  catch { prompt('Copy this:', text); }
}

/* =========================================================
   SHOPPING LIST
   ========================================================= */
function shoppingRange() {
  const sh = db.shopping, t = today();
  if (sh.range === 'custom' && sh.from && sh.to) return sh.from <= sh.to ? [sh.from, sh.to] : [sh.to, sh.from];
  const n = Number(sh.range) || 7;
  return [t, ymd(addDays(parseYmd(t), n - 1))];
}
function datesIn(from, to) {
  const out = []; for (let d = parseYmd(from); ymd(d) <= to; d = addDays(d, 1)) out.push(ymd(d)); return out;
}
function renderShopping() {
  const sh = db.shopping;
  // forget ticks older than 14 days so next week's list starts fresh
  const cutoff = ymd(addDays(new Date(), -14));
  Object.keys(sh.checked).forEach(k => { if (sh.checked[k] < cutoff) delete sh.checked[k]; });

  const [from, to] = shoppingRange();
  const dates = datesIn(from, to);
  const meals = db.plan.filter(p => dates.includes(p.date) && rec(p.recipeId));
  const items = ingredientsForDates(dates);
  const isOn = k => !!sh.checked[k];
  const rows = items.map(i => ({ key: i.id, name: i.name, src: i.recipes.join(', ') }))
    .concat(sh.extras.map(x => ({ key: 'x:' + x.id, name: x.name, src: 'Extra', extra: x.id })));
  rows.sort((a, b) => isOn(a.key) - isOn(b.key) || cmp(a.name, b.name));
  const open = rows.filter(r => !isOn(r.key)).length;
  const ranges = [['1', 'Today'], ['3', '3 days'], ['7', '7 days'], ['14', '14 days'], ['custom', 'Custom']];

  view.innerHTML = `
    <div class="chips scroll" id="rangeChips">${ranges.map(([v, l]) => `<button class="chip ${sh.range === v ? 'on' : ''}" data-r="${v}">${l}</button>`).join('')}</div>
    ${sh.range === 'custom' ? `<div class="range-custom">
      <input type="date" class="field" id="rFrom" value="${esc(sh.from || from)}">
      <input type="date" class="field" id="rTo" value="${esc(sh.to || to)}"></div>` : ''}
    <p class="muted small" style="margin:4px 0 8px">${from === to ? esc(fmtDay(from)) : `${esc(fmtDay(from))} – ${esc(fmtDay(to))}`} · ${plural(meals.length, 'meal')} planned · ${open} to buy</p>
    ${rows.length ? `<div class="card shop"><ul class="list">${rows.map(r => `
      <li class="${isOn(r.key) ? 'done' : ''}">
        <label><input type="checkbox" data-k="${esc(r.key)}" ${isOn(r.key) ? 'checked' : ''}>
          <span class="grow"><span class="name">${esc(r.name)}</span><div class="src">${esc(r.src)}</div></span></label>
        ${r.extra ? `<button class="icon-btn" data-delx="${r.extra}" aria-label="Remove">×</button>` : ''}
      </li>`).join('')}</ul></div>`
      : `<div class="empty"><b>Nothing to buy</b>Plan recipes in the Calendar tab and their ingredients show up here.</div>`}
    <form class="row" id="extraForm" style="margin-top:10px">
      <input class="field grow" id="extraInput" placeholder="Add something else (e.g. coffee)" autocomplete="off" enterkeyhint="done">
      <button class="btn" type="submit">Add</button>
    </form>
    <div class="row wrap" style="margin-top:14px">
      <button class="btn" id="shareList" ${open ? '' : 'disabled'}>Share list</button>
      <button class="btn" id="resetList">Untick all</button>
      ${sh.extras.length ? '<button class="btn danger" id="clearExtras">Clear extras</button>' : ''}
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
  view.querySelector('.shop')?.addEventListener('change', e => {
    const k = e.target.dataset.k; if (!k) return;
    if (e.target.checked) sh.checked[k] = today(); else delete sh.checked[k];
    save(); renderShopping();
  });
  view.querySelector('.shop')?.addEventListener('click', e => {
    const b = e.target.closest('[data-delx]'); if (!b) return;
    sh.extras = sh.extras.filter(x => x.id !== b.dataset.delx); delete sh.checked['x:' + b.dataset.delx];
    save(); renderShopping();
  });
  $('#extraForm').onsubmit = e => {
    e.preventDefault();
    const v = norm($('#extraInput').value); if (!v) return;
    sh.extras.push({ id: uid(), name: v }); save(); renderShopping();
    $('#extraInput').focus();
  };
  $('#shareList').onclick = () => shareText('Shopping list:\n' + rows.filter(r => !isOn(r.key)).map(r => `• ${r.name}`).join('\n'));
  $('#resetList').onclick = () => { sh.checked = {}; save(); renderShopping(); };
  $('#clearExtras') && ($('#clearExtras').onclick = () => {
    sh.extras.forEach(x => delete sh.checked['x:' + x.id]); sh.extras = []; save(); renderShopping();
  });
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
function renderStats() {
  const t = today();
  const ranges = [['all', 'All time'], ['365', '12 months'], ['90', '90 days'], ['30', '30 days']];
  const since = ui.statsRange === 'all' ? '0000-00-00' : ymd(addDays(new Date(), -Number(ui.statsRange) + 1));
  const entries = cookedEntries().filter(p => p.date >= since);
  const days = [...new Set(entries.map(p => p.date))].sort();

  // counts
  const byRecipe = {}, byIng = {}, byTag = {}, byDow = [0, 0, 0, 0, 0, 0, 0];
  entries.forEach(p => {
    const r = rec(p.recipeId);
    byRecipe[r.id] = (byRecipe[r.id] || 0) + 1;
    r.ingredientIds.forEach(id => { if (ing(id)) byIng[id] = (byIng[id] || 0) + 1; });
    (r.tags.length ? r.tags : ['Untagged']).forEach(tg => { byTag[tg] = (byTag[tg] || 0) + 1; });
  });
  days.forEach(d => { byDow[(parseYmd(d).getDay() + 6) % 7]++; });
  const top = (obj, name, n = 10) => Object.entries(obj).map(([k, v]) => ({ k: name(k), v })).sort((a, b) => b.v - a.v || cmp(a.k, b.k)).slice(0, n);

  // streaks (consecutive days with at least one meal)
  let longest = 0, run = 0, prev = null;
  days.forEach(d => { run = prev && daysBetween(prev, d) === 1 ? run + 1 : 1; longest = Math.max(longest, run); prev = d; });
  let current = 0;
  const allDays = new Set(cookedEntries().map(p => p.date));
  for (let d = allDays.has(t) ? parseYmd(t) : addDays(new Date(), -1); allDays.has(ymd(d)); d = addDays(d, -1)) current++;

  // a while ago / never
  const lastByRecipe = {};
  cookedEntries().forEach(p => { if (!lastByRecipe[p.recipeId] || p.date > lastByRecipe[p.recipeId]) lastByRecipe[p.recipeId] = p.date; });
  const longAgo = Object.entries(lastByRecipe).map(([id, d]) => ({ r: rec(id), d, ago: daysBetween(d, t) }))
    .filter(x => x.ago >= 14).sort((a, b) => b.ago - a.ago).slice(0, 8);
  const never = db.recipes.filter(r => !lastByRecipe[r.id]).sort((a, b) => cmp(a.name, b.name));

  const monthStart = t.slice(0, 8) + '01';
  const thisMonth = cookedEntries().filter(p => p.date >= monthStart).length;
  const variety = entries.length ? Math.round((Object.keys(byRecipe).length / entries.length) * 100) : 0;
  const dowNames = [...Array(7)].map((_, i) => addDays(new Date(2024, 0, 1), i).toLocaleDateString(undefined, { weekday: 'short' }));
  const maxDow = Math.max(...byDow);

  view.innerHTML = `
    <div class="chips scroll" id="statRange">${ranges.map(([v, l]) => `<button class="chip ${ui.statsRange === v ? 'on' : ''}" data-r="${v}">${l}</button>`).join('')}</div>
    ${!db.plan.length ? `<div class="empty"><b>No stats yet</b>Put recipes on calendar days. Meals on today or earlier count as cooked.</div>` : ''}
    <div class="tiles">
      <div class="tile"><div class="v">${entries.length}</div><div class="k">Dishes cooked</div></div>
      <div class="tile"><div class="v">${days.length}</div><div class="k">Cooking days</div></div>
      <div class="tile"><div class="v">${db.recipes.length}</div><div class="k">Recipes in collection</div></div>
      <div class="tile"><div class="v">${db.ingredients.length}</div><div class="k">Known ingredients</div></div>
      <div class="tile"><div class="v">${thisMonth}</div><div class="k">Dishes this month</div></div>
      <div class="tile"><div class="v">${current}<span class="small muted"> / ${longest}</span></div><div class="k">Day streak (now / best)</div></div>
    </div>
    ${entries.length ? `<p class="muted small">Variety: ${variety}% of cooked dishes were different recipes.</p>` : ''}

    <div class="section-title">Most cooked dishes</div>
    ${barList(top(byRecipe, id => rec(id).name))}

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
      <div class="chips">${never.map(r => `<span class="chip">${esc(r.name)}</span>`).join('')}</div>` : ''}`;
  $('#statRange').onclick = e => { const b = e.target.closest('[data-r]'); if (!b) return; ui.statsRange = b.dataset.r; renderStats(); };
}

/* =========================================================
   MENU: backup, ingredients, tags, calendar settings
   ========================================================= */
$('#menuBtn').addEventListener('click', openMenu);
function openMenu() {
  const s = openSheet(`
    <h2>Settings</h2>
    <span class="label">Google Calendar</span>
    <p class="small muted" style="margin:0 0 8px">Event time for exported meals</p>
    <div class="row"><select class="field grow" id="evTime">
      <option value="">All-day event</option>
      ${['12:00', '12:30', '13:00', '18:00', '18:30', '19:00', '19:30', '20:00'].map(t => `<option ${db.settings.eventTime === t ? 'selected' : ''}>${t}</option>`).join('')}
    </select></div>
    <button class="btn block" id="icsUpcoming" style="margin-top:10px">Download all upcoming meals (.ics)</button>
    <span class="label">Your data</span>
    <div class="row wrap">
      <button class="btn" id="manageIngs">Ingredients</button>
      <button class="btn" id="manageTags">Tags</button>
    </div>
    <span class="label">Backup</span>
    <p class="small muted" style="margin:0 0 8px">Everything is stored only on this phone. Export a backup now and then.</p>
    <div class="row wrap">
      <button class="btn" id="exportJson">Export backup</button>
      <button class="btn" id="importJson">Import backup</button>
    </div>
    <div class="actions"><button class="btn" id="closeMenu">Close</button></div>`);
  $('#evTime', s).onchange = e => { db.settings.eventTime = e.target.value; save(); toast('Saved'); };
  $('#icsUpcoming', s).onclick = () => downloadIcs(today(), '9999-12-31', 'meals-upcoming.ics');
  $('#manageIngs', s).onclick = openIngredientManager;
  $('#manageTags', s).onclick = openTagManager;
  $('#exportJson', s).onclick = () => downloadFile(JSON.stringify(db, null, 2), `jrewing-backup-${today()}.json`, 'application/json');
  $('#importJson', s).onclick = () => $('#importFile').click();
  $('#closeMenu', s).onclick = () => closeSheet();
}
$('#importFile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!d || !Array.isArray(d.recipes) || !Array.isArray(d.ingredients) || !Array.isArray(d.plan)) throw new Error('bad file');
    if (!confirm(`Replace all current data with this backup?\n(${plural(d.recipes.length, 'recipe')}, ${plural(d.plan.length, 'calendar entry')})`)) return;
    localStorage.setItem(KEY, JSON.stringify(d)); db = load(); save();
    closeSheet(); render(); toast('Backup restored');
  } catch { toast('That file is not a Jrewing backup'); }
});

function openIngredientManager() {
  const usage = ingredientUsage();
  const s = openSheet(`
    <h2>Ingredients</h2>
    <p class="small muted">Tap a name to rename it. Renaming to an existing name merges the two.</p>
    <input type="search" class="search" id="ingSearch" placeholder="Search">
    <div class="card"><ul class="list" id="ingList"></ul></div>
    <div class="actions"><button class="btn" id="backBtn">Back</button></div>`);
  const draw = q => {
    q = (q || '').toLowerCase();
    const list = db.ingredients.filter(i => i.name.toLowerCase().includes(q)).sort((a, b) => cmp(a.name, b.name));
    $('#ingList', s).innerHTML = list.length ? list.map(i => `<li>
      <button class="grow" style="border:0;background:none;text-align:left;padding:0" data-ren="${i.id}">${esc(i.name)}</button>
      <span class="muted small">${plural(usage[i.id] || 0, 'recipe')}</span>
      <button class="icon-btn" data-del="${i.id}" aria-label="Delete">×</button></li>`).join('') : '<li class="muted">No ingredients.</li>';
  };
  $('#ingSearch', s).addEventListener('input', e => draw(e.target.value));
  $('#ingList', s).onclick = e => {
    const ren = e.target.closest('[data-ren]'), del = e.target.closest('[data-del]');
    if (ren) {
      const i = ing(ren.dataset.ren);
      const n = norm(prompt('Rename ingredient:', i.name) || '');
      if (!n || n === i.name) return;
      const other = db.ingredients.find(x => x.id !== i.id && cmp(x.name, n) === 0);
      if (other) { // merge i into other
        db.recipes.forEach(r => { r.ingredientIds = [...new Set(r.ingredientIds.map(id => id === i.id ? other.id : id))]; });
        db.ingredients = db.ingredients.filter(x => x.id !== i.id);
        toast(`Merged into “${other.name}”`);
      } else { i.name = n; }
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
    <div class="card"><ul class="list" id="tagList"></ul></div>
    <form class="row" id="tagForm"><input class="field grow" id="tagInput" placeholder="New tag"><button class="btn" type="submit">Add</button></form>
    <div class="actions"><button class="btn" id="backBtn">Back</button></div>`);
  const draw = () => {
    $('#tagList', s).innerHTML = db.tags.map((t, i) => `<li><span class="grow">${esc(t)}</span>
      <span class="muted small">${plural(db.recipes.filter(r => r.tags.includes(t)).length, 'recipe')}</span>
      <button class="icon-btn" data-del="${i}" aria-label="Delete">×</button></li>`).join('') || '<li class="muted">No tags.</li>';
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
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
