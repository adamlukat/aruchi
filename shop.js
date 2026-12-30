// The shop front: views, bag and checkout
import { state, SIZES, onChange, ready, money, esc, placeOrder } from './store.js';
import { drawAccount } from './account.js';
import { drawAdmin } from './admin.js';

const $ = id => document.getElementById(id);

// Views: the store, #account and #admin
const dash = () => ({ '#account': 'account', '#admin': 'admin' })[location.hash] || 'store';
let last = null;
function route() {
  const v = dash();
  for (const id of ['store', 'account', 'admin']) $(id).hidden = id !== v;
  document.querySelectorAll('header nav a').forEach(a => a.getAttribute('href') === '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (v !== 'store' && v !== last) scrollTo(0, 0);
  if (v === 'store' && last && last !== 'store') document.getElementById(location.hash.slice(1) || 'top')?.scrollIntoView();
  last = v;
}
addEventListener('hashchange', route); route();

// Bag
let bag = {};
try { const b = JSON.parse(localStorage.getItem('aruchi-bag')); for (const s of SIZES) if (b?.[s] > 0) bag[s] = Math.min(20, b[s] | 0); } catch {}
const keep = () => { try { localStorage.setItem('aruchi-bag', JSON.stringify(bag)); } catch {} };
const rows = () => SIZES.filter(s => bag[s] > 0);
const count = () => rows().reduce((a, s) => a + bag[s], 0);
const stock = s => Math.max(0, +state.settings.stock[s] || 0);
const most = s => Math.min(20, stock(s));

function drawBag() {
  const r = rows(), p = state.settings;
  $('count').textContent = count();
  $('items').innerHTML = r.map(s => `<div class="item"><img src="front.webp" alt=""><div><b>${esc(p.name)}</b><br>Size ${s}</div><b>${money(p.price * bag[s])}</b><div class="qty"><button type="button" data-s="${s}" data-d="-1" aria-label="One fewer, size ${s}">−</button><output>${bag[s]}</output><button type="button" data-s="${s}" data-d="1" aria-label="One more, size ${s}"${bag[s] >= most(s) ? ' disabled' : ''}>+</button></div></div>`).join('')
    || ($('done').hidden ? '<p>Your bag is empty. Pick a size and add the trouser to start an order.</p>' : '');
  $('pay').hidden = !r.length;
  $('total').textContent = money(count() * p.price);
  $('paynote').textContent = p.payNote || 'You are not charged now. Aruchi will contact you about payment and delivery.';
}
function drawProduct() {
  const p = state.settings;
  $('pname').textContent = p.name; $('price').textContent = money(p.price); $('sample').hidden = !!p.confirmed;
  if (!$('sizes').children.length) $('sizes').innerHTML = SIZES.map(s => `<label><input type="radio" name="size" id="size-${s}" value="${s}"><span>${s}</span></label>`).join('');
  for (const s of SIZES) { const i = $('size-' + s); i.disabled = !stock(s); i.setAttribute('aria-label', s + (stock(s) ? '' : ', sold out')); if (i.disabled) i.checked = false; }
  if (!SIZES.some(s => $('size-' + s).checked)) { const f = ['M', ...SIZES].find(s => stock(s)); if (f) $('size-' + f).checked = true; }
  const add = $('buy').querySelector('.main'), none = !SIZES.some(stock);
  add.disabled = none; add.textContent = none ? 'Sold out' : 'Add to bag';
}
const openBag = () => { $('done').hidden = true; $('payerr').textContent = ''; fill(); drawBag(); if (!$('bag').open) $('bag').showModal(); };

// Fill the checkout from saved details, without touching anything being typed
const touched = new Set();
$('pay').addEventListener('input', e => touched.add(e.target.name));
function fill() { const f = $('pay').elements; for (const k of ['name', 'phone', 'address', 'city']) if (!touched.has(k) && state.me.profile[k]) f[k].value = state.me.profile[k]; }

$('buy').addEventListener('submit', e => {
  e.preventDefault(); const s = new FormData(e.target).get('size'); if (!s) return;
  bag[s] = Math.min(most(s), (bag[s] || 0) + 1); keep(); openBag();
});
$('openBag').addEventListener('click', openBag);
$('closeBag').addEventListener('click', () => $('bag').close());
$('bag').addEventListener('click', e => { if (e.target === $('bag')) $('bag').close(); });
$('items').addEventListener('click', e => {
  const b = e.target.closest('button[data-s]'); if (!b) return;
  const { s, d } = b.dataset;
  bag[s] = Math.max(0, Math.min(most(s), (bag[s] || 0) + +d)); keep(); drawBag();
  ($('items').querySelector(`[data-s="${s}"][data-d="${d}"]:not(:disabled)`) || $('closeBag')).focus();
});

$('pay').addEventListener('submit', async e => {
  e.preventDefault();
  const f = Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, v.trim()]));
  const over = rows().find(s => bag[s] > stock(s));
  if (over) { $('payerr').textContent = `Only ${stock(over)} left in size ${over}. Please lower the number.`; return; }
  const items = rows().map(s => ({ size: s, qty: bag[s], price: state.settings.price }));
  $('place').disabled = true; $('place').textContent = 'Placing order'; $('payerr').textContent = '';
  try {
    const { note, ...profile } = f, id = await placeOrder(items, profile, note);
    const text = [`Aruchi order ${id}`, ...items.map(i => `${i.qty} x ${state.settings.name}, size ${i.size}`), `Total: ${money(items.reduce((a, i) => a + i.qty * i.price, 0))}`, `${f.name}, ${f.phone}`, `${f.address}, ${f.city}`, note].filter(Boolean).join('\n');
    document.dispatchEvent(new Event('aruchi:placed'));
    bag = {}; keep(); touched.clear(); e.target.reset(); $('done').hidden = false; drawBag();
    const wa = String(state.settings.whatsapp || '').replace(/\D/g, ''), saved = state.mode === 'shop';
    $('done').innerHTML = `<h3>${saved ? 'Order placed' : 'Order saved on this device'}</h3><p>Your order number is <b>${id}</b>.</p>
      ${saved ? '' : `<p>It has not reached Aruchi yet. ${wa ? 'Send it on WhatsApp' : 'Copy it and send it to Aruchi'} to finish.</p>`}
      ${wa ? `<a class="main" target="_blank" rel="noopener" href="https://wa.me/${wa}?text=${encodeURIComponent(text)}">Send on WhatsApp</a>` : ''}
      ${saved ? '' : '<button class="main" type="button" id="copy">Copy order</button><p role="status" id="copied"></p>'}
      <a href="#account" id="toAccount">See it in your account</a>`;
    $('toAccount').addEventListener('click', () => { $('bag').close(); drawAccount($('account')); });
    $('copy')?.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(text); $('copied').textContent = 'Copied. Paste it into a message to Aruchi.'; }
      catch { $('copied').style.whiteSpace = 'pre-line'; $('copied').textContent = text; }
    });
  } catch (err) { console.error(err); $('payerr').textContent = 'The order was not saved. Check your connection and try again.'; }
  $('place').disabled = false; $('place').textContent = 'Place order';
});

document.addEventListener('aruchi:again', e => { bag = {}; for (const i of e.detail) if (SIZES.includes(i.size)) bag[i.size] = Math.min(most(i.size), i.qty); keep(); openBag(); });

onChange(() => {
  $('adminLink').hidden = !state.admin;
  drawProduct(); drawBag(); drawAccount($('account')); drawAdmin($('admin'));
});
