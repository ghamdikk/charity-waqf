'use strict';

/* مصدر البيانات الوحيد: data.json — أضف/عدّل البطاقات هناك فقط. */
const CATEGORIES = {
  general: 'عام وبر',
  education: 'تعليم ودعوة',
  mosque: 'مساجد',
  health: 'صحة وإعاقة',
  orphans: 'أيتام',
  food: 'غذاء وسقيا',
  housing: 'إسكان',
  relief: 'إغاثة',
  waqf: 'أوقاف',
  debt: 'تفريج كربة',
  zakat: 'زكاة'
};
const PAGE_SIZE = 24;
const FAV_KEY = 'charity-favorites-v1';

const state = {
  cards: [],
  query: '',
  category: 'all',
  status: 'all',
  sort: 'newest',
  favOnly: false,
  shown: PAGE_SIZE,
  favorites: loadFavorites()
};

const $ = (s) => document.querySelector(s);
const grid = $('#grid');

function loadFavorites() {
  try {
    const raw = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
    return new Set(Array.isArray(raw) ? raw.map(String) : []);
  } catch { return new Set(); }
}
function saveFavorites() {
  try { localStorage.setItem(FAV_KEY, JSON.stringify([...state.favorites])); } catch {}
}

/* تطبيع عربي للبحث: إزالة التشكيل وتوحيد الحروف المتشابهة */
function normalize(text) {
  return String(text || '')
    .replace(/[ً-ٰٟ]/g, '')
    .replace(/[إأآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .toLowerCase()
    .trim();
}

function esc(text) {
  return String(text ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}
function safeUrl(url) {
  try {
    const u = new URL(String(url || ''));
    return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : '';
  } catch { return ''; }
}
const fmtNum = (n) => Number(n).toLocaleString('ar-SA');

function isFav(card) {
  return state.favorites.has(String(card.id)) || card.favorite === true;
}

function filtered() {
  const q = normalize(state.query);
  let list = state.cards.filter((c) => {
    if (state.category !== 'all' && c.category !== state.category) return false;
    if (state.status !== 'all' && c.status !== state.status) return false;
    if (state.favOnly && !isFav(c)) return false;
    if (q) {
      const hay = normalize(`${c.name} ${c.organization} ${c.description} ${CATEGORIES[c.category] || ''}`);
      if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    return true;
  });
  if (state.sort === 'alpha') {
    list.sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar'));
  } else {
    list.sort((a, b) => (Date.parse(b.created_at || b.updated_at || 0) || b.id || 0)
                      - (Date.parse(a.created_at || a.updated_at || 0) || a.id || 0));
  }
  return list;
}

function cardHtml(card) {
  const fav = isFav(card);
  const donate = safeUrl(card.url);
  const verify = safeUrl(card.verificationUrl);
  const pending = card.status !== 'verified';
  return `<article class="card">
    <div class="card-top">
      <span class="cat-tag">${esc(CATEGORIES[card.category] || card.category || 'عام')}</span>
      <button type="button" class="fav-btn${fav ? ' on' : ''}" data-fav="${esc(card.id)}"
        aria-pressed="${fav}" aria-label="${fav ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}" title="المفضلة">${fav ? '★' : '☆'}</button>
    </div>
    <h2>${esc(card.name)}</h2>
    ${card.organization ? `<p class="org">${esc(card.organization)}</p>` : ''}
    <span class="badge ${pending ? 'pending' : 'verified'}">${pending ? '⚠ بانتظار التحقق' : '✓ موثّق الترخيص'}</span>
    ${card.description ? `<p class="desc">${esc(card.description)}</p>` : ''}
    ${card.licenseNote ? `<p class="license"><strong>الترخيص:</strong> ${esc(card.licenseNote)}</p>` : ''}
    ${card.alert ? `<p class="alert">⚠ ${esc(card.alert)}</p>` : ''}
    <div class="card-actions">
      ${donate ? `<a class="btn btn-donate" href="${esc(donate)}" target="_blank" rel="noopener noreferrer">تبرع الآن ↗</a>` : ''}
      ${verify ? `<a class="btn btn-verify" href="${esc(verify)}" target="_blank" rel="noopener noreferrer">التحقق من الترخيص</a>` : ''}
      <button type="button" class="btn btn-share" data-share="${esc(card.id)}">مشاركة / نسخ الرابط</button>
    </div>
  </article>`;
}

function render() {
  const list = filtered();
  const visible = list.slice(0, state.shown);
  grid.innerHTML = visible.map(cardHtml).join('');
  $('#empty').hidden = list.length > 0;
  const more = $('#load-more');
  more.hidden = list.length <= state.shown;
  if (!more.hidden) more.textContent = `عرض المزيد (${fmtNum(list.length - state.shown)} بطاقة متبقية)`;
  $('#results-line').textContent = list.length
    ? `عرض ${fmtNum(visible.length)} من ${fmtNum(list.length)} بطاقة`
    : 'لا نتائج مطابقة لبحثك أو فلاترك الحالية.';
  $('#fav-count').textContent = fmtNum(state.cards.filter(isFav).length);
}

function renderChips() {
  const counts = {};
  for (const c of state.cards) counts[c.category] = (counts[c.category] || 0) + 1;
  const chips = [`<button type="button" class="chip${state.category === 'all' ? ' active' : ''}" data-cat="all">الكل <span class="count">${fmtNum(state.cards.length)}</span></button>`];
  for (const [key, label] of Object.entries(CATEGORIES)) {
    if (!counts[key]) continue;
    chips.push(`<button type="button" class="chip${state.category === key ? ' active' : ''}" data-cat="${key}">${label} <span class="count">${fmtNum(counts[key])}</span></button>`);
  }
  $('#category-chips').innerHTML = chips.join('');
}

function renderStats() {
  const verified = state.cards.filter((c) => c.status === 'verified').length;
  $('#stat-total').textContent = fmtNum(state.cards.length);
  $('#stat-verified').textContent = fmtNum(verified);
  $('#stat-pending').textContent = fmtNum(state.cards.length - verified);
  $('#stat-cats').textContent = fmtNum(new Set(state.cards.map((c) => c.category)).size);
  const latest = state.cards.reduce((max, c) => {
    const t = Date.parse(c.updated_at || c.created_at || '');
    return Number.isFinite(t) && t > max ? t : max;
  }, 0);
  const label = latest
    ? new Intl.DateTimeFormat('ar-SA-u-ca-gregory', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(latest))
    : '—';
  $('#last-updated').textContent = label;
  $('#last-updated-foot').textContent = label;
}

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

async function shareCard(card) {
  const url = safeUrl(card.url) || location.href;
  const text = `${card.name} — ${card.organization || ''}\n${url}`;
  if (navigator.share) {
    try { await navigator.share({ title: card.name, text, url }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(text);
    toast('تم نسخ رابط التبرع ✓');
  } catch {
    toast(url);
  }
}

/* أحداث */
let searchTimer;
$('#search').addEventListener('input', (e) => {
  $('#clear-search').hidden = !e.target.value;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.query = e.target.value;
    state.shown = PAGE_SIZE;
    render();
  }, 120);
});
$('#clear-search').addEventListener('click', () => {
  $('#search').value = '';
  $('#clear-search').hidden = true;
  state.query = ''; state.shown = PAGE_SIZE; render();
  $('#search').focus();
});
$('#sort').addEventListener('change', (e) => {
  state.sort = e.target.value; state.shown = PAGE_SIZE; render();
});
$('#category-chips').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-cat]');
  if (!btn) return;
  state.category = btn.dataset.cat; state.shown = PAGE_SIZE;
  renderChips(); render();
});
$('#status-filter').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-status]');
  if (!btn) return;
  state.status = btn.dataset.status; state.shown = PAGE_SIZE;
  document.querySelectorAll('#status-filter button').forEach((b) => b.classList.toggle('active', b === btn));
  render();
});
$('#fav-filter').addEventListener('click', (e) => {
  state.favOnly = !state.favOnly; state.shown = PAGE_SIZE;
  e.currentTarget.classList.toggle('active', state.favOnly);
  e.currentTarget.setAttribute('aria-pressed', String(state.favOnly));
  render();
});
$('#load-more').addEventListener('click', () => {
  state.shown += PAGE_SIZE; render();
});
$('#reset-filters').addEventListener('click', () => {
  state.query = ''; state.category = 'all'; state.status = 'all';
  state.favOnly = false; state.shown = PAGE_SIZE;
  $('#search').value = ''; $('#clear-search').hidden = true;
  document.querySelectorAll('#status-filter button').forEach((b) => b.classList.toggle('active', b.dataset.status === 'all'));
  const favBtn = $('#fav-filter');
  favBtn.classList.remove('active'); favBtn.setAttribute('aria-pressed', 'false');
  renderChips(); render();
});
grid.addEventListener('click', (e) => {
  const favBtn = e.target.closest('[data-fav]');
  if (favBtn) {
    const id = String(favBtn.dataset.fav);
    const card = state.cards.find((c) => String(c.id) === id);
    if (state.favorites.has(id) || (card && card.favorite)) {
      state.favorites.delete(id);
      if (card) card.favorite = false;
      toast('أُزيلت من المفضلة');
    } else {
      state.favorites.add(id);
      toast('أُضيفت إلى المفضلة ★');
    }
    saveFavorites(); render();
    return;
  }
  const shareBtn = e.target.closest('[data-share]');
  if (shareBtn) {
    const card = state.cards.find((c) => String(c.id) === String(shareBtn.dataset.share));
    if (card) shareCard(card);
  }
});

/* تحميل البيانات */
fetch('data.json', { cache: 'no-cache' })
  .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then((data) => {
    state.cards = Array.isArray(data) ? data : (data.links || data.cards || data.items || []);
    renderStats(); renderChips(); render();
  })
  .catch(() => {
    $('#results-line').textContent = 'تعذر تحميل البيانات. حدّث الصفحة أو حاول لاحقًا.';
  });
