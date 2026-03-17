/* ================================================================
   Emerson Dining — app.js
   ================================================================ */

/* ── Dietary badge definitions ───────────────────────────────────── */
const DIET_MAP = {
  // Matched by id first, then by label substring (lowercase)
  byId: {
    '1':  { label:'Vegetarian',           short:'V',   tc:'#166534', bg:'#dcfce7', bc:'#86efac' },
    '4':  { label:'Vegan',                short:'VE',  tc:'#14532d', bg:'#bbf7d0', bc:'#4ade80' },
    '9':  { label:'Gluten-Free',          short:'GF',  tc:'#1e40af', bg:'#dbeafe', bc:'#93c5fd' },
    '6':  { label:'Farm to Fork',         short:'F2F', tc:'#78350f', bg:'#fef3c7', bc:'#fcd34d' },
    '18': { label:'Humane',               short:'♡',   tc:'#9d174d', bg:'#fce7f3', bc:'#f9a8d4' },
    '13': { label:'Seafood Watch',        short:'SW',  tc:'#0c4a6e', bg:'#e0f2fe', bc:'#7dd3fc' },
    '14': { label:'Halal',                short:'H',   tc:'#4c1d95', bg:'#ede9fe', bc:'#c4b5fd' },
    '33': { label:'Balanced U',           short:'BU',  tc:'#7c3aed', bg:'#ede9fe', bc:'#a78bfa' },
  },
  byLabel(label='') {
    const l = label.toLowerCase();
    if (l.includes('vegan'))       return this.byId['4'];
    if (l.includes('vegetarian'))  return this.byId['1'];
    if (l.includes('gluten'))      return this.byId['9'];
    if (l.includes('halal'))       return this.byId['14'];
    if (l.includes('farm'))        return this.byId['6'];
    if (l.includes('humane'))      return this.byId['18'];
    if (l.includes('seafood'))     return this.byId['13'];
    return { label, short: label.slice(0,3)||'?', tc:'#374151', bg:'#f9fafb', bc:'#d1d5db' };
  },
  get(id, label) {
    return this.byId[id] || this.byLabel(label);
  },
};

/* ── Persistent preferences (localStorage) ───────────────────────── */
const prefs = (() => {
  const load = (key, def) => { try { return JSON.parse(localStorage.getItem(key)) ?? def; } catch { return def; } };
  const save = (key, val)  => { try { localStorage.setItem(key, JSON.stringify(val)); } catch {} };

  const p = {
    favorites:  new Set(load('em_favorites', [])),
    hidden:     new Set(load('em_hidden',    [])),
    dietPrefs:  new Set(load('em_diet',      [])),   // always-on filters
    theme:      load('em_theme', 'dark'),
    favOnly:    load('em_favOnly', false),

    saveFavorites() { save('em_favorites', [...this.favorites]); },
    saveHidden()    { save('em_hidden',    [...this.hidden]);    },
    saveDietPrefs() { save('em_diet',      [...this.dietPrefs]); },
    saveTheme()     { save('em_theme',     this.theme);          },
    saveFavOnly()   { save('em_favOnly',   this.favOnly);        },
  };
  return p;
})();

/* ── App state ───────────────────────────────────────────────────── */
const state = {
  date:        getLocalDate(),
  daypartIdx:  0,
  filters:     new Set([...prefs.dietPrefs]),   // active diet filters
  search:      '',
  favOnly:     prefs.favOnly,
  menuData:    null,   // { dayparts, menuItems, corIcons }
};

/* ── DOM references ──────────────────────────────────────────────── */
const $id = id => document.getElementById(id);
const dom = {
  loading:    $id('loading'),
  errorView:  $id('error-view'),
  errorMsg:   $id('error-msg'),
  content:    $id('content'),
  dateDisp:   $id('date-display'),
  dpTabs:     $id('daypart-tabs'),
  filterBar:  $id('filter-bar'),
  searchInp:  $id('search-input'),
  searchClr:  $id('search-clear'),
  menuGrid:   $id('menu-grid'),
  openHours:  $id('open-hours'),
  modal:      $id('modal'),
  modalSheet: $id('modal-sheet'),
  prefsPanel: $id('prefs-panel'),
  prefsSheet: $id('prefs-sheet'),
  themeBtn:   $id('theme-toggle'),
};

/* ── Utilities ───────────────────────────────────────────────────── */
function getLocalDate() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
}

function addDays(dateStr, n) {
  const [y,m,d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m-1, d+n);
  return dt.toLocaleDateString('en-CA');
}

function formatDisplayDate(dateStr) {
  const today    = getLocalDate();
  const tomorrow = addDays(today,  1);
  const yesterday= addDays(today, -1);
  const [y,m,d]  = dateStr.split('-').map(Number);
  const dt       = new Date(y, m-1, d);
  const month    = dt.toLocaleString('en-US', { month:'long' });
  const suffix   = { 1:'st',2:'nd',3:'rd' }[d%10] && d < 11 ? { 1:'st',2:'nd',3:'rd' }[d%10] : 'th';
  const dayLabel = dateStr === today     ? 'Today'
                 : dateStr === tomorrow  ? 'Tomorrow'
                 : dateStr === yesterday ? 'Yesterday'
                 : dt.toLocaleString('en-US', { weekday:'long' });
  return `${dayLabel} · ${month} ${d}`;
}

function fmtTime(t='') {
  if (!t) return '';
  const [h,m] = t.split(':').map(Number);
  const ap = h >= 12 ? 'PM' : 'AM';
  return `${h%12||12}:${String(m).padStart(2,'0')} ${ap}`;
}

function capWords(str='') {
  return str.replace(/\b([a-z])/g, c => c.toUpperCase());
}

function dietBadgeHtml(id, label, large=false) {
  const b  = DIET_MAP.get(id, label);
  const cl = large ? 'diet-badge diet-badge-lg' : 'diet-badge';
  return `<span class="${cl}"
               style="background:${b.bg};color:${b.tc};border-color:${b.bc}"
               title="${b.label}">${large ? b.label : b.short}</span>`;
}

/* ── Theme ───────────────────────────────────────────────────────── */
function applyTheme() {
  document.documentElement.setAttribute('data-theme', prefs.theme);
  dom.themeBtn.textContent = prefs.theme === 'dark' ? '☀' : '🌙';
}

function toggleTheme() {
  prefs.theme = prefs.theme === 'dark' ? 'light' : 'dark';
  prefs.saveTheme();
  applyTheme();
}

applyTheme();

/* ── Toast ───────────────────────────────────────────────────────── */
function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  $id('toasts').prepend(t);
  requestAnimationFrame(() => { requestAnimationFrame(() => { t.classList.add('toast-show'); }); });
  setTimeout(() => {
    t.classList.remove('toast-show');
    setTimeout(() => t.remove(), 250);
  }, 2200);
}

/* ── Fetch menu ──────────────────────────────────────────────────── */
async function fetchMenu(date) {
  dom.loading.classList.remove('hidden');
  dom.errorView.classList.add('hidden');
  dom.content.classList.add('hidden');

  try {
    const res = await fetch(`/api/menu?date=${date}`);
    const data = await res.json();

    if (data.error && !data.dayparts?.length) {
      throw new Error(data.error);
    }

    state.menuData = data;
    state.daypartIdx = guessCurrentDaypart(data.dayparts);
    renderAll();
  } catch (err) {
    dom.errorMsg.textContent = err.message || 'Could not load menu.';
    dom.loading.classList.add('hidden');
    dom.errorView.classList.remove('hidden');
  }
}

function guessCurrentDaypart(dayparts=[]) {
  const now = new Date();
  const mins = now.toLocaleString('en-US', { timeZone:'America/New_York', hour:'2-digit', minute:'2-digit', hour12:false })
    .split(':').reduce((h,m,i) => i===0 ? +h*60 : +h + +m, 0);

  for (let i=0; i<dayparts.length; i++) {
    const dp = dayparts[i];
    if (!dp.starttime || !dp.endtime) continue;
    const [sh,sm] = dp.starttime.split(':').map(Number);
    const [eh,em] = dp.endtime.split(':').map(Number);
    if (mins >= sh*60+sm && mins <= eh*60+em) return i;
  }
  // If no period is active, pick nearest upcoming
  for (let i=0; i<dayparts.length; i++) {
    const dp = dayparts[i];
    if (!dp.starttime) continue;
    const [sh,sm] = dp.starttime.split(':').map(Number);
    if (mins < sh*60+sm) return i;
  }
  return 0;
}

/* ── Render orchestrator ─────────────────────────────────────────── */
function renderAll() {
  dom.loading.classList.add('hidden');
  dom.errorView.classList.add('hidden');
  dom.content.classList.remove('hidden');

  renderDateDisplay();
  renderTabs();
  renderFilterBar();
  renderGrid();
}

/* ── Date display ────────────────────────────────────────────────── */
function renderDateDisplay() {
  dom.dateDisp.textContent = formatDisplayDate(state.date);
}

/* ── Daypart tabs ────────────────────────────────────────────────── */
function renderTabs() {
  if (!state.menuData) return;
  dom.dpTabs.innerHTML = state.menuData.dayparts.map((dp, i) => `
    <button class="tab ${i===state.daypartIdx?'tab-active':''}"
            onclick="selectDaypart(${i})"
            title="${dp.starttime ? `${fmtTime(dp.starttime)} – ${fmtTime(dp.endtime)}` : ''}">
      ${dp.label}
      ${dp.starttime ? `<span class="tab-time">${fmtTime(dp.starttime)}–${fmtTime(dp.endtime)}</span>` : ''}
    </button>
  `).join('');

  // Show hours for current daypart
  const dp = state.menuData.dayparts[state.daypartIdx];
  dom.openHours.textContent = dp?.starttime
    ? `${dp.label}: ${fmtTime(dp.starttime)} – ${fmtTime(dp.endtime)}`
    : '';
}

/* ── Filter bar ──────────────────────────────────────────────────── */
function renderFilterBar() {
  if (!state.menuData) return;

  // Count available icons across all items in this daypart
  const { dayparts, menuItems, corIcons } = state.menuData;
  const dpStations = dayparts[state.daypartIdx]?.stations || [];
  const iconCount = {};

  dpStations.forEach(st => {
    (st.items || []).forEach(id => {
      const item = menuItems[id];
      if (!item) return;
      Object.keys(item.cor_icon || {}).forEach(iconId => {
        iconCount[iconId] = (iconCount[iconId]||0)+1;
      });
    });
  });

  const chips = Object.entries(iconCount)
    .sort((a,b) => b[1]-a[1])
    .map(([id]) => {
      const rawLabel = corIcons[id]?.label
        || Object.values(menuItems).find(it=>it.cor_icon?.[id])?.cor_icon?.[id]
        || id;
      const b = DIET_MAP.get(id, rawLabel);
      const on = state.filters.has(id);
      return `<button class="filter-chip ${on?'active':''}"
                      onclick="toggleFilter('${id}')"
                      style="${on ? `background:${b.bg};color:${b.tc};border-color:${b.bc}` : ''}">
                ${b.short} ${b.label}
              </button>`;
    }).join('');

  const hasFavs = prefs.favorites.size > 0;
  const favOn   = state.favOnly;
  dom.filterBar.innerHTML = chips +
    `<button class="fav-chip ${favOn?'active':''}" onclick="toggleFavOnly()">
       ★ Favorites${hasFavs ? ` (${prefs.favorites.size})` : ''}
     </button>`;
}

/* ── Menu grid ───────────────────────────────────────────────────── */
function renderGrid() {
  if (!state.menuData) return;

  const { dayparts, menuItems } = state.menuData;
  const dp = dayparts[state.daypartIdx];
  if (!dp) { dom.menuGrid.innerHTML = emptyHtml('No menu data'); return; }

  const query = state.search.trim().toLowerCase();

  const stations = (dp.stations || []).map(st => {
    const items = (st.items || [])
      .map(id => menuItems[id])
      .filter(Boolean)
      .filter(item => {
        if (prefs.hidden.has(item.id)) return false;
        if (state.favOnly && !prefs.favorites.has(item.id)) return false;
        if (state.filters.size) {
          const keys = Object.keys(item.cor_icon || {});
          if (![...state.filters].every(f => keys.includes(f))) return false;
        }
        if (query) {
          const haystack = `${item.label} ${item.description||''}`.toLowerCase();
          if (!haystack.includes(query)) return false;
        }
        return true;
      });
    return { ...st, items };
  }).filter(st => st.items.length);

  if (!stations.length) {
    dom.menuGrid.innerHTML = emptyHtml(
      state.filters.size || query || state.favOnly
        ? 'No items match your filters'
        : 'No menu available for this period'
    );
    return;
  }

  dom.menuGrid.innerHTML = stations.map(st => {
    const name = st.label.replace(/^@/,'').trim();
    return `
      <div class="station-card">
        <div class="station-header">
          <span class="station-name">${name}</span>
          <span class="station-count">${st.items.length}</span>
        </div>
        <ul class="items-list">
          ${st.items.map(item => itemHtml(item)).join('')}
        </ul>
      </div>`;
  }).join('');
}

function itemHtml(item) {
  const fav  = prefs.favorites.has(item.id);
  const badges = Object.entries(item.cor_icon||{})
    .map(([id,lbl]) => dietBadgeHtml(id, lbl)).join('');
  const cal  = item.nutrition?.kcal ? `<span class="calories">${item.nutrition.kcal} cal</span>` : '';

  return `
    <li class="item ${fav?'item-fav':''}" onclick="openItem('${item.id}')">
      <div class="item-body">
        <span class="item-name">${capWords(item.label)}</span>
        <div class="item-meta">${badges}${cal}</div>
      </div>
      <button class="fav-btn ${fav?'fav-on':''}"
              onclick="event.stopPropagation();toggleFavorite('${item.id}')"
              title="${fav?'Remove favorite':'Add to favorites'}">
        ${fav ? '★' : '☆'}
      </button>
    </li>`;
}

function emptyHtml(msg) {
  return `<div class="empty-state">
    <div class="empty-icon">🍽</div>
    <p>${msg}</p>
  </div>`;
}

/* ── Actions ─────────────────────────────────────────────────────── */
function selectDaypart(i) {
  state.daypartIdx = i;
  renderTabs();
  renderFilterBar();
  renderGrid();
}

function toggleFilter(id) {
  if (state.filters.has(id)) state.filters.delete(id); else state.filters.add(id);
  renderFilterBar();
  renderGrid();
}

function toggleFavOnly() {
  state.favOnly = !state.favOnly;
  prefs.favOnly  = state.favOnly;
  prefs.saveFavOnly();
  renderFilterBar();
  renderGrid();
}

function toggleFavorite(id) {
  if (prefs.favorites.has(id)) {
    prefs.favorites.delete(id);
    toast('Removed from favorites');
  } else {
    prefs.favorites.add(id);
    toast('★ Added to favorites');
  }
  prefs.saveFavorites();
  renderGrid();
  // Refresh fav btn in modal if open
  const btn = document.querySelector('.modal-fav-btn');
  if (btn && btn.dataset.id === id) {
    const on = prefs.favorites.has(id);
    btn.className = `btn btn-fav ${on?'btn-on':''}`;
    btn.textContent = on ? '★ Favorited' : '☆ Favorite';
  }
}

function changeDate(delta) {
  state.date      = addDays(state.date, delta);
  state.daypartIdx= 0;
  state.filters   = new Set([...prefs.dietPrefs]);
  state.search    = '';
  dom.searchInp.value = '';
  dom.searchClr.classList.add('hidden');
  fetchMenu(state.date);
}

function clearSearch() {
  state.search = '';
  dom.searchInp.value = '';
  dom.searchClr.classList.add('hidden');
  renderGrid();
  dom.searchInp.focus();
}

/* ── Item detail modal ───────────────────────────────────────────── */
function openItem(id) {
  const item = state.menuData?.menuItems[id];
  if (!item) return;

  const fav     = prefs.favorites.has(id);
  const hidden  = prefs.hidden.has(id);

  const badges = Object.entries(item.cor_icon||{})
    .map(([iid,lbl]) => dietBadgeHtml(iid, lbl, true)).join('');

  const n = item.nutrition || {};
  const nutRows = [
    ['Calories',       n.kcal,          ''],
    ['Serving',        n.serving_size,   n.serving_unit||''],
    ['Total Fat',      n.fat,            'g'],
    ['– Saturated',    n.sat_fat,        'g'],
    ['– Trans Fat',    n.trans_fat,      'g'],
    ['Cholesterol',    n.cholesterol,    'mg'],
    ['Sodium',         n.sodium,         'mg'],
    ['Total Carbs',    n.total_carb,     'g'],
    ['– Fiber',        n.dietary_fiber,  'g'],
    ['– Sugars',       n.sugars,         'g'],
    ['Protein',        n.protein,        'g'],
  ].filter(([,v]) => v !== undefined && v !== null && v !== '');

  const nutHtml = nutRows.length ? `
    <div class="nutrition-panel">
      <h3>Nutrition Facts</h3>
      ${nutRows.map(([label,val,unit],i) => `
        <div class="nut-row ${i===0?'nut-calories':''}">
          <span class="nut-label">${label}</span>
          <span class="nut-val">${val}${unit}</span>
        </div>`).join('')}
    </div>` : '';

  const stationName = (item.station||'').replace(/^@/,'').trim();

  dom.modalSheet.innerHTML = `
    <div class="modal-header">
      <h2 class="modal-title">${capWords(item.label)}</h2>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>
    ${stationName ? `<p class="modal-station">📍 ${stationName}</p>` : ''}
    ${item.description ? `<p class="modal-desc">${item.description}</p>` : ''}
    ${badges ? `<div class="modal-badges">${badges}</div>` : ''}
    ${nutHtml}
    <div class="modal-actions">
      <button class="btn btn-fav modal-fav-btn ${fav?'btn-on':''}"
              data-id="${id}"
              onclick="toggleFavorite('${id}')">
        ${fav ? '★ Favorited' : '☆ Favorite'}
      </button>
      <button class="btn btn-hide" onclick="hideItemFromModal('${id}')">
        ${hidden ? '👁 Un-hide' : '🚫 Hide item'}
      </button>
    </div>`;

  dom.modal.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function hideItemFromModal(id) {
  if (prefs.hidden.has(id)) {
    prefs.hidden.delete(id);
    toast('Item shown again');
  } else {
    prefs.hidden.add(id);
    toast('Item hidden');
    closeModal();
  }
  prefs.saveHidden();
  renderGrid();
}

function closeModal() {
  dom.modal.classList.add('hidden');
  document.body.style.overflow = '';
}

/* ── Preferences panel ───────────────────────────────────────────── */
function openPrefs() {
  renderPrefsPanel();
  dom.prefsPanel.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closePrefs() {
  dom.prefsPanel.classList.add('hidden');
  document.body.style.overflow = '';
}

function renderPrefsPanel() {
  // Diet prefs chips
  const { menuItems, corIcons } = state.menuData || { menuItems:{}, corIcons:{} };
  const allIcons = {};
  Object.values(menuItems).forEach(item => {
    Object.entries(item.cor_icon||{}).forEach(([id,lbl]) => { allIcons[id]=lbl; });
  });

  const dietHtml = Object.entries(allIcons).map(([id,lbl]) => {
    const b  = DIET_MAP.get(id, lbl);
    const on = prefs.dietPrefs.has(id);
    return `<button class="filter-chip ${on?'active':''}"
                    onclick="toggleDietPref('${id}')"
                    style="${on ? `background:${b.bg};color:${b.tc};border-color:${b.bc}` : ''}">
              ${b.short} ${b.label}
            </button>`;
  }).join('') || '<p style="font-size:.8rem;color:var(--text-3)">Load a menu first.</p>';

  $id('pref-diet-chips').innerHTML = dietHtml;

  // Hidden items
  const hiddenList = [...prefs.hidden];
  $id('pref-hidden-list').innerHTML = hiddenList.length
    ? hiddenList.map(id => {
        const name = capWords(state.menuData?.menuItems[id]?.label || `Item #${id}`);
        return `<div class="pref-item-row">
          <span>${name}</span>
          <button onclick="unhideItem('${id}')">Un-hide</button>
        </div>`;
      }).join('')
    : '<p style="font-size:.8rem;color:var(--text-3)">No hidden items.</p>';

  // Favorites list
  const favList = [...prefs.favorites];
  $id('pref-fav-list').innerHTML = favList.length
    ? favList.map(id => {
        const name = capWords(state.menuData?.menuItems[id]?.label || `Item #${id}`);
        return `<div class="pref-item-row">
          <span>${name}</span>
          <button onclick="unfavItem('${id}')">Remove</button>
        </div>`;
      }).join('')
    : '<p style="font-size:.8rem;color:var(--text-3)">No favorites yet.</p>';
}

function toggleDietPref(id) {
  if (prefs.dietPrefs.has(id)) {
    prefs.dietPrefs.delete(id);
    state.filters.delete(id);
  } else {
    prefs.dietPrefs.add(id);
    state.filters.add(id);
  }
  prefs.saveDietPrefs();
  renderPrefsPanel();
  renderFilterBar();
  renderGrid();
}

function unhideItem(id) {
  prefs.hidden.delete(id);
  prefs.saveHidden();
  renderPrefsPanel();
  renderGrid();
}

function unfavItem(id) {
  prefs.favorites.delete(id);
  prefs.saveFavorites();
  renderPrefsPanel();
  renderGrid();
}

function clearAllHidden() {
  prefs.hidden.clear();
  prefs.saveHidden();
  toast('Hidden items cleared');
  renderPrefsPanel();
  renderGrid();
}

function resetAll() {
  if (!confirm('Clear all favorites, hidden items, and dietary preferences?')) return;
  prefs.favorites.clear();  prefs.saveFavorites();
  prefs.hidden.clear();     prefs.saveHidden();
  prefs.dietPrefs.clear();  prefs.saveDietPrefs();
  state.filters = new Set();
  state.favOnly = false;    prefs.favOnly = false; prefs.saveFavOnly();
  toast('All preferences cleared');
  closePrefs();
  renderAll();
}

/* ── Keyboard shortcuts ──────────────────────────────────────────── */
document.addEventListener('keydown', e => {
  // Don't intercept when typing in search
  if (document.activeElement === dom.searchInp) {
    if (e.key === 'Escape') { clearSearch(); dom.searchInp.blur(); }
    return;
  }
  switch (e.key) {
    case 'Escape':
      if (!dom.modal.classList.contains('hidden'))      { closeModal();  break; }
      if (!dom.prefsPanel.classList.contains('hidden')) { closePrefs(); break; }
      break;
    case 'ArrowLeft':  if (!e.altKey) changeDate(-1); break;
    case 'ArrowRight': if (!e.altKey) changeDate(1);  break;
    case '/':
      e.preventDefault();
      dom.searchInp.focus();
      break;
    default: {
      // b/l/d to jump to breakfast/lunch/dinner
      const key = e.key.toLowerCase();
      if (!state.menuData) break;
      const match = state.menuData.dayparts.findIndex(dp =>
        dp.label.toLowerCase().startsWith(key)
      );
      if (match !== -1) selectDaypart(match);
    }
  }
});

/* ── Search handler ──────────────────────────────────────────────── */
dom.searchInp.addEventListener('input', e => {
  state.search = e.target.value;
  dom.searchClr.classList.toggle('hidden', !state.search);
  renderGrid();
});

/* ── Bootstrap ───────────────────────────────────────────────────── */
fetchMenu(state.date);
