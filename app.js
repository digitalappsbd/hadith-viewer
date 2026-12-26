'use strict';
const $ = id => document.getElementById(id);
const store = localStorage;
const BN = '০১২৩৪৫৬৭৮৯';
const bn = x => String(x).replace(/\d/g, d => BN[d]);
const en = x => x.replace(/[০-৯]/g, d => BN.indexOf(d));
const esc = x => String(x ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
// The data spells some chapters two ways (তাফসীর / তাফসির), so compare without vowel length.
const fold = x => x.normalize().toLowerCase().replaceAll('ী','ি').replaceAll('ূ','ু');
const web = url => /^https?:\/\//.test(url) ? esc(url) : '';
const icon = name => `<svg><use href="#i-${name}"/></svg>`;
const out = (url, label) => web(url) ? `<a class="out" target="_blank" rel="noopener" href="${web(url)}">${esc(label)}${icon('out')}</a>` : '';

// "বই (আরবি নাম) — লেখক · অধ্যায় · খণ্ড, পৃষ্ঠা"
function sourceCard(l) {
  const [head, ...details] = bn(l.source || '').split(' · ');
  const [title, author = ''] = head.split(' — ');
  const [, name, arabic] = title.match(/^(.*?)\s*\(([^)]*[\u0600-\u06ff][^)]*)\)$/) || [, title, ''];
  return `<section class="source"><span class="tag">${icon('open')}উৎস</span><div><b>${esc(name)}</b>` +
    (arabic && ` <bdi lang="ar">${esc(arabic)}</bdi>`) + (author && `<p>${esc(author)}</p>`) +
    (details.length ? `<p class="where">${details.map(d => `<span>${esc(d)}</span>`).join('')}</p>` : '') +
    `<p class="links">${out(l.url, 'মূল উৎস দেখুন')}${l.related ? out(l.related.url, 'সম্পর্কিত: ' + bn(l.related.label)) : ''}</p></div></section>`;
}
const arabicCard = l => `<section class="arabic"><header><span class="tag">আরবি</span>${esc(l.quoteLabel)}</header><blockquote lang="ar" dir="rtl">${esc(l.arabic)}</blockquote></section>`;

let books = [], book = null, view = 0, current = '', clicked = false;
const cache = new Map(), scrolls = new Map();

async function get(path) {
  const r = await fetch('data/' + path + '.json');
  if (!r.ok) throw Error(r.status);
  return r.json();
}

function read(id) {
  const key = book.id + '/' + id;
  if (!cache.has(key)) {
    if (cache.size >= 12) cache.delete(cache.keys().next().value);
    const load = get(book.id + '/' + id);
    load.catch(() => cache.delete(key));
    cache.set(key, load);
  }
  return cache.get(key);
}

/* ---------- left: chapters and books ---------- */

async function openBook(id) {
  const rows = await get(id + '/list');
  const chapters = [];
  let key;
  rows.forEach((r, i) => {
    const k = fold(r.book || '');
    if (!chapters.length || k !== key) chapters.push({name: r.book || '—', from: i, to: i});
    key = k;
    chapters.at(-1).to = i;
    r.chapter = chapters.length - 1;
  });
  return {id, name: books.find(b => b.id === id).name, rows, chapters, index: new Map(rows.map((r, i) => [String(r.id), i]))};
}

const range = c => `${bn(book.rows[c.from].id)} - ${bn(book.rows[c.to].id)}`;

function drawLeft() {
  $('cq').value = '';
  $('chapters').innerHTML = book.chapters.map((c, n) =>
    `<a class="item" href="#${book.id}/c/${n + 1}" title="${esc(c.name)}"><i>${bn(n + 1)}</i><span><b>${esc(c.name)}</b><small>হাদিস নম্বর: ${range(c)}</small></span></a>`).join('');
  $('books').innerHTML = books.map((b, n) =>
    `<a class="item${b.id === book.id ? ' on' : ''}" href="#${b.id}/1"><i>${bn(n + 1)}</i><span><b>${esc(b.name)}</b><small>মোট হাদিস: ${bn(b.count)}</small></span></a>`).join('');
}

function markChapter(n) {
  const box = $('chapters'), next = box.children[n], old = box.querySelector('.on');
  if (next === old) return;
  old?.classList.remove('on');
  if (!next) return;
  next.classList.add('on');
  const a = next.getBoundingClientRect(), b = box.getBoundingClientRect();
  if (a.top < b.top || a.bottom > b.bottom) box.scrollTop += a.top - b.top - b.height / 3;
}

/* ---------- middle: pages ---------- */

const crumb = (c, last = '', step = '') => `<nav class="crumb"><a href="#${book.id}/1">${esc(book.name)}</a>` +
  (c == null ? '' : `<a href="#${book.id}/c/${c + 1}">${esc(book.chapters[c].name)}</a>`) + (last && `<span>${last}</span>`) + step + '</nav>';
const hero = (small, title, below) => `<div class="hero">${icon('book')}<div><p>${small}</p><h1>${title}</h1><p>${below}</p></div></div>`;
const line = (r, withChapter) => `<a class="hadith" href="#${book.id}/${r.id}"><i>${bn(r.id)}</i><span>${esc(r.title)}` +
  (withChapter ? `<small>${esc(book.chapters[r.chapter].name)}</small>` : '') + '</span></a>';

function show(html, title, chapter) {
  $('main').innerHTML = html;
  document.title = title + ' | আল হাদিস';
  markChapter(chapter);
  $('r-list').classList.remove('on');
  $('toc').hidden = true;
  $('r-list').href = `#${book.id}/c/${(chapter ?? 0) + 1}`;
  document.body.classList.remove('show');
}

function chapterPage(n) {
  const c = book.chapters[n];
  if (!c) return show('<p class="empty">এই অধ্যায় পাওয়া যায়নি।</p>', 'অধ্যায়');
  const rows = book.rows.slice(c.from, c.to + 1);
  show(crumb(n) + hero(`অধ্যায় ${bn(n + 1)}`, esc(c.name), `হাদিস নম্বর: ${range(c)} · মোট ${bn(rows.length)}টি`) +
    '<h2 class="band">এই অধ্যায়ের হাদিস</h2>' + rows.map(r => line(r)).join(''), c.name, n);
  $('r-list').classList.add('on');
  $('r-out').href = 'https://ihadis.com/' + book.id;
}

function searchPage(text) {
  const q = fold(en(text)), max = 200;
  const found = book.rows.filter(r => String(r.id).startsWith(q) || fold(en(r.title)).includes(q));
  show(crumb(null, 'সার্চ') + hero('সার্চের ফল', esc(text), `${bn(found.length)}টি হাদিস পাওয়া গেছে` + (found.length > max ? `, প্রথম ${bn(max)}টি দেখানো হচ্ছে` : '')) +
    found.slice(0, max).map(r => line(r, true)).join(''), text);
}

async function hadithPage(id, token) {
  const i = book.index.get(id);
  if (i == null) return show(`<p class="empty">${esc(bn(id))} নম্বরের হাদিস পাওয়া যায়নি।</p>`, 'হাদিস');
  const h = await read(id);
  if (token !== view) return;
  const c = book.rows[i].chapter, prev = book.rows[i - 1], next = book.rows[i + 1], open = $('openAll').checked ? ' open' : '';
  const step = `<span class="step">${prev ? `<a href="#${book.id}/${prev.id}" title="আগের হাদিস (←)">‹ আগের</a>` : ''}${next ? `<a href="#${book.id}/${next.id}" title="পরের হাদিস (→)">পরের ›</a>` : ''}</span>`;
  show(crumb(c, 'হাদিস ' + bn(h.id), step) +
    hero(`অধ্যায় ${bn(c + 1)}: ${esc(book.chapters[c].name)}`, `${esc(book.name)} ${bn(h.id)}: ${esc(h.title)}`,
      `${bn(h.lessons.length)}টি শিক্ষা` + (web(h.url) ? ` · <a target="_blank" rel="noopener" href="${web(h.url)}">মূল হাদিস পড়ুন ↗</a>` : '')) +
    '<h2 class="band">হাদিসের শিক্ষা ও ব্যাখ্যা</h2>' +
    h.lessons.map((l, n) => `<article><h2><span class="num">${icon('star')}${bn(n + 1)}</span>${esc(l.title)}</h2><p>${esc(l.explanation)}</p><details${open}><summary>${icon('open')}আরবি ও উৎস${icon('down')}</summary>${arabicCard(l)}${sourceCard(l)}</details></article>`).join('') +
    '<nav class="pager">' + (prev ? `<a href="#${book.id}/${prev.id}"><small>‹ আগের হাদিস ${bn(prev.id)}</small>${esc(prev.title)}</a>` : '') +
    (next ? `<a href="#${book.id}/${next.id}"><small>পরের হাদিস ${bn(next.id)} ›</small>${esc(next.title)}</a>` : '') + '</nav>',
    h.reference, c);
  $('toc').innerHTML = '<strong>এই হাদিসের শিক্ষা</strong>' + h.lessons.map((l, n) => `<button data-n="${n}"><span>${bn(n + 1)}</span>${esc(l.title)}</button>`).join('');
  $('toc').hidden = false;
  $('r-out').href = web(h.url) ? h.url : 'https://ihadis.com';
  store.last = '#' + book.id + '/' + h.id;
  if (next) read(next.id).catch(() => {});
}

/* ---------- routes: #book/12, #book/c/3, #book/s/text ---------- */

async function route() {
  const token = ++view, back = !clicked;
  clicked = false;
  const hash = location.hash || store.last || '';
  let [id, a, ...rest] = hash.slice(1).split('/');
  if (!books.some(b => b.id === id)) { id = books[0].id; a = '1'; }
  try {
    if (book?.id !== id) {
      const loaded = await openBook(id);
      if (token !== view) return;
      book = loaded;
      drawLeft();
      $('r-home').href = $('r-logo').href = `#${id}/1`;
    }
    if (a !== 's') $('q').value = '';
    if (a === 'c') chapterPage(rest[0] - 1);
    else if (a === 's') searchPage(decodeURIComponent(rest.join('/')));
    else await hadithPage(a || String(book.rows[0].id), token);
    if (token !== view) return;
    current = location.hash;
    scrollTo(0, back && scrolls.get(current) || 0);
  } catch (e) {
    if (token !== view) return;
    console.error(e);
    $('main').innerHTML = '<p class="empty">লোড করা যায়নি। পেজ রিফ্রেশ করে আবার চেষ্টা করুন।</p>';
  }
}

function go(hash) {
  clicked = true;
  if (location.hash === hash) route(); else location.hash = hash;
}

/* ---------- events ---------- */

history.scrollRestoration = 'manual';
addEventListener('hashchange', route);
addEventListener('scrollend', () => scrolls.set(current, scrollY));
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || e.ctrlKey || e.shiftKey || e.metaKey) return;
  e.preventDefault();
  scrolls.set(current, scrollY);
  go(a.getAttribute('href'));
});
$('find').onsubmit = e => {
  e.preventDefault();
  const text = $('q').value.trim(), n = en(text);
  if (!text) return;
  go(`#${book.id}/` + (/^\d+$/.test(n) ? Number(n) : 's/' + encodeURIComponent(text)));
  $('q').select();
};
$('cq').oninput = e => {
  const q = fold(en(e.target.value.trim()));
  book?.chapters.forEach((c, n) => $('chapters').children[n].hidden = !(fold(c.name).includes(q) || String(n + 1) === q));
};
document.querySelector('.tabs').onclick = e => {
  const tab = e.target.dataset.tab;
  if (!tab) return;
  for (const b of e.currentTarget.children) b.classList.toggle('on', b === e.target);
  $('books').hidden = tab !== 'books';
  $('chapters').hidden = $('chap-search').hidden = tab === 'books';
};
$('toc').onclick = e => {
  const b = e.target.closest('button');
  if (b) document.querySelectorAll('article')[b.dataset.n].scrollIntoView();
};
$('menu').onclick = () => document.body.classList.toggle('show');
$('r-search').onclick = () => $('q').focus();
$('theme').onclick = () => store.dark = +document.documentElement.classList.toggle('dark');
document.onkeydown = e => {
  if (e.altKey || e.ctrlKey || e.metaKey || /INPUT|SELECT/.test(e.target.tagName)) return;
  if (e.key === '/') { e.preventDefault(); $('q').focus(); }
  const links = {ArrowLeft: 'আগের', ArrowRight: 'পরের'};
  if (links[e.key]) [...document.querySelectorAll('.step a')].find(a => a.textContent.includes(links[e.key]))?.click();
};

/* ---------- settings ---------- */

function setting(id, prop, fallback, unit) {
  const input = $(id), out = document.querySelector(`[for=${id}] output`);
  input.value = store[id] || fallback;
  const apply = () => {
    document.documentElement.style.setProperty(prop, unit ? input.value + unit : `"${input.value}"`);
    if (out) out.textContent = bn(input.value);
  };
  input.oninput = () => { store[id] = input.value; apply(); };
  apply();
}
// The three Microsoft fonts exist only on Windows.
const windows = /Windows/.test(navigator.userAgent);
if (!windows) [...$('arFace').options].filter(o => o.dataset.windows != null).forEach(o => o.remove());
setting('arFace', '--face', windows ? 'Traditional Arabic' : 'Amiri');
setting('arSize', '--ar', 28, 'px');
setting('bnSize', '--bn', 18, 'px');
$('openAll').checked = store.openAll === '1';
$('openAll').onchange = e => {
  store.openAll = +e.target.checked;
  document.querySelectorAll('details').forEach(d => d.open = e.target.checked);
};

get('books').then(list => { books = list; return route(); }).catch(() => {
  $('main').innerHTML = '<p class="empty">লোড করা যায়নি। পেজ রিফ্রেশ করে আবার চেষ্টা করুন।</p>';
});
