// Admin dashboard: orders, stock, customers and shop settings
import { state, STEPS, SIZES, esc, money, day, units, total, itemText, allOrders, setStatus, saveSettings, clearSamples } from './store.js';

const TABS = [['overview', 'Overview'], ['orders', 'Orders'], ['stock', 'Stock'], ['customers', 'Customers'], ['settings', 'Settings']];
let root, tab = 'overview', filter = 'Open', find = '', open = null, dirty = false;
const $ = q => root.querySelector(q);
const chip = o => `<span class="chip s-${o.status}">${o.status}</span>${o.cancel && o.status !== 'Cancelled' ? '<span class="chip ask">Wants to cancel</span>' : ''}`;
const isOpen = o => !['Delivered', 'Cancelled', 'Sent'].includes(o.status);
const PAID = ['Paid', 'Packed', 'Sent', 'Delivered'];
const row = o => `<button type="button" class="row order" data-open="${esc(o.id)}"><span><b>${esc(o.id)}</b><span>${day(o.at, { day: 'numeric', month: 'short' })}</span></span><span>${esc(o.who.name || 'No name')}<span>${esc(o.who.city)}</span></span><span>${esc(itemText(o))}</span><b>${money(total(o))}</b><span>${chip(o)}</span></button>`;
const promised = orders => { const n = {}; for (const o of orders) if (isOpen(o) && !o.sample) for (const i of o.items || []) n[i.size] = (n[i.size] || 0) + +i.qty; return n; };

export function drawAdmin(el) {
  if (!root) { root = el; shell(); }
  $('#gate').hidden = state.admin; $('#desk').hidden = !state.admin;
  if (!state.admin) { $('#gate p').textContent = state.mode === 'wait' ? 'Checking who is signed in' : 'Only the shop owner and editors can open this page.'; return; }
  for (const b of $('#tabs').children) b.setAttribute('aria-pressed', b.dataset.t === tab);
  for (const [t] of TABS) $('#t-' + t).hidden = t !== tab;
  const orders = allOrders(), samples = orders.some(o => o.sample);
  $('#samples').hidden = !samples;
  $('#anote').hidden = !state.note; $('#anote').textContent = state.note;
  overview(orders); list(orders); stock(orders); customers(orders); settings();
  if (open) { const o = orders.find(x => x.id === open); o ? detail(o) : $('#order').close(); }
}

function overview(orders) {
  const paid = orders.filter(o => PAID.includes(o.status)), todo = orders.filter(isOpen);
  const sum = paid.reduce((a, o) => a + total(o), 0);
  $('#figures').innerHTML = [[money(sum), 'paid sales'], [todo.length, 'orders to finish'], [paid.reduce((a, o) => a + units(o), 0), 'trousers sold'], [money(paid.length ? sum / paid.length : 0), 'average order']].map(([n, t]) => `<div><b>${n}</b><span>${t}</span></div>`).join('');
  $('#todo').innerHTML = todo.length ? [...todo].reverse().slice(0, 6).map(row).join('') : `<p class="none">${state.adminLoaded ? 'Nothing waiting. New orders appear here as they come in.' : 'Loading orders'}</p>`;
  // Paid sales for the last 14 days
  const key = d => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`, now = new Date();
  const days = Array.from({ length: 14 }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - 13 + i));
  const by = {}; for (const o of paid) { const k = key(new Date(o.at)); by[k] = (by[k] || 0) + total(o); }
  const max = Math.max(1, ...days.map(d => by[key(d)] || 0)), any = days.some(d => by[key(d)]);
  $('#days').innerHTML = any ? days.map(d => { const v = by[key(d)] || 0, l = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); return `<div title="${l}: ${money(v)}"><span class="v">${v ? Math.round(v / 1000) + 'k' : ''}</span><i style="height:${v / max * 150}px"></i><span class="l">${d.getDate()}</span><span class="sr">${l}: ${money(v)}</span></div>`; }).join('') : '<p class="none">No paid orders in the last 14 days.</p>';
  const sold = Object.fromEntries(SIZES.map(s => [s, 0])); for (const o of paid) for (const i of o.items || []) if (i.size in sold) sold[i.size] += +i.qty;
  const m = Math.max(1, ...Object.values(sold));
  $('#bysize').innerHTML = SIZES.map(s => `<div><b>${s}</b><span><i style="width:${sold[s] / m * 100}%"></i></span><b>${sold[s]}</b></div>`).join('');
}

function list(orders) {
  const n = { Open: orders.filter(isOpen).length, All: orders.length };
  for (const s of [...STEPS, 'Cancelled']) n[s] = orders.filter(o => o.status === s).length;
  $('#filters').innerHTML = Object.entries(n).map(([k, v]) => `<button type="button" data-f="${k}" aria-pressed="${k === filter}">${k} ${v}</button>`).join('');
  const q = find.toLowerCase();
  const hit = orders.filter(o => (filter === 'All' || (filter === 'Open' ? isOpen(o) : o.status === filter)) && (!q || [o.id, o.who.name, o.who.phone, o.who.city].join(' ').toLowerCase().includes(q)));
  $('#list').innerHTML = hit.map(row).join('') || '<p class="none">No orders match.</p>';
  $('#list').dataset.n = hit.length; shown = hit;
}
let shown = [];

function stock(orders) {
  const p = promised(orders);
  for (const s of SIZES) {
    const have = +state.settings.stock[s] || 0, free = have - (p[s] || 0), r = $('#stock-' + s);
    if (document.activeElement !== r.querySelector('input')) r.querySelector('input').value = have;
    r.querySelector('.p').textContent = `${p[s] || 0} in open orders`;
    r.querySelector('.f').textContent = free <= 0 ? 'None free' : free <= 3 ? `Low: ${free} free` : `${free} free`;
    r.querySelector('.f').classList.toggle('low', free <= 3);
  }
}

function customers(orders) {
  const who = Object.entries(state.people).map(([id, p]) => { const mine = orders.filter(o => o.person === id); return { p: p.profile || {}, sample: p.sample, n: mine.length, spent: mine.filter(o => PAID.includes(o.status)).reduce((a, o) => a + total(o), 0), last: mine[0]?.at }; }).filter(c => c.n || c.p.name).sort((a, b) => b.spent - a.spent);
  $('#people').innerHTML = who.map(c => `<div class="row person"><span><b>${esc(c.p.name || 'No name')}</b>${c.sample ? '<span>Sample</span>' : ''}</span><span>${esc(c.p.phone)}<span>${esc(c.p.city)}</span></span><span>${c.n} ${c.n === 1 ? 'order' : 'orders'}<span>${c.last ? 'Last ' + day(c.last, { day: 'numeric', month: 'short' }) : ''}</span></span><b>${money(c.spent)}</b></div>`).join('') || '<p class="none">Customers appear here after their first order.</p>';
}

function settings() {
  if (dirty) return;
  const f = $('#set').elements, s = state.settings;
  for (const k of ['name', 'price', 'whatsapp', 'payNote']) if (document.activeElement !== f[k]) f[k].value = s[k] ?? '';
  f.confirmed.checked = !!s.confirmed;
}

function detail(o) {
  const d = $('#order'), addr = [o.who.name, o.who.phone, o.who.address, o.who.city].filter(Boolean).join('\n');
  $('#oid').textContent = o.id;
  $('#obody').innerHTML = `<p>${chip(o)} Placed ${day(o.at)}${o.sample ? ', sample order' : ''}</p>
    <div class="lines">${(o.items || []).map(i => `<div><span>${esc(i.qty)} x size ${esc(i.size)}</span><b>${money(i.qty * i.price)}</b></div>`).join('')}<div class="sum"><span>Total</span><b>${money(total(o))}</b></div></div>
    ${(o.items || []).some(i => +i.price !== +state.settings.price) ? '<p class="note">The price on this order differs from today’s shop price.</p>' : ''}
    ${o.note ? `<p><b>Customer note:</b> ${esc(o.note)}</p>` : ''}
    <h3>Deliver to</h3><p class="addr">${esc(addr)}</p><button type="button" class="link" id="oaddr">Copy address</button>`;
  $('#osteps').innerHTML = [...STEPS, 'Cancelled'].map(s => `<button type="button" data-set="${s}" aria-pressed="${o.status === s}">${s}</button>`).join('');
  if (document.activeElement !== $('#track')) $('#track').value = o.st.track || '';
  $('#oaddr').onclick = async e => { try { await navigator.clipboard.writeText(addr); e.target.textContent = 'Copied'; } catch { e.target.textContent = 'Copying was blocked. Select the address instead'; } };
  d.dataset.person = o.person;
}

function shell() {
  root.innerHTML = `
  <div class="band black"><h1>Shop admin</h1></div>
  <div class="in" id="gate"><p class="none">Checking who is signed in</p></div>
  <div class="in" id="desk" hidden>
    <div id="tabs" class="tabs" role="group" aria-label="Admin sections">${TABS.map(([k, t]) => `<button type="button" data-t="${k}">${t}</button>`).join('')}</div>
    <p id="anote" class="tell" role="status" hidden></p>
    <p id="samples" class="tell" hidden>Sample orders are showing so you can try things out. They do not change your stock. <button type="button" class="link" id="wipe">Remove sample orders</button></p>

    <div id="t-overview"><div id="figures" class="figures"></div>
      <section><h2>To finish next</h2><div id="todo" class="rows"></div></section>
      <div class="two"><section><h2>Paid sales, last 14 days</h2><div id="days" class="days"></div></section>
      <section><h2>Trousers sold by size</h2><div id="bysize" class="bysize"></div></section></div></div>

    <div id="t-orders"><div class="tools"><label for="find" class="sr">Search orders</label><input id="find" type="search" placeholder="Search name, phone or order number"><button type="button" class="btn plain" id="sheet">Copy for a spreadsheet</button></div>
      <div id="filters" class="tabs small" role="group" aria-label="Filter orders"></div><div id="list" class="rows"></div></div>

    <div id="t-stock"><h2>Stock on the shelf</h2><p>Sizes at zero show as sold out in the shop. Stock drops by itself when you mark an order as sent.</p>
      <div class="rows">${SIZES.map(s => `<div class="row stock" id="stock-${s}"><b>${s}</b><div class="qty"><button type="button" data-s="${s}" data-d="-1" aria-label="One fewer ${s}">−</button><input id="have-${s}" inputmode="numeric" aria-label="Stock of size ${s}" data-have="${s}"><button type="button" data-s="${s}" data-d="1" aria-label="One more ${s}">+</button></div><span class="p"></span><span class="f"></span></div>`).join('')}</div><p id="stockmsg" role="status"></p></div>

    <div id="t-customers"><h2>Customers</h2><div id="people" class="rows"></div></div>

    <div id="t-settings"><section class="split"><div><h2>Shop settings</h2><p>Changes show in the shop as soon as you save.</p></div>
      <form id="set" class="fields">
        <label for="set-name" class="all">Trouser name<input id="set-name" name="name" required maxlength="80"></label>
        <label for="set-price">Price in naira<input id="set-price" name="price" inputmode="numeric" required></label>
        <label for="set-whatsapp">WhatsApp number for orders<input id="set-whatsapp" name="whatsapp" type="tel" placeholder="With country code" maxlength="24"></label>
        <label for="set-payNote" class="all">How to pay, shown at checkout<textarea id="set-payNote" name="payNote" rows="3" maxlength="400" placeholder="For example, your bank transfer steps"></textarea></label>
        <label for="set-confirmed" class="all tick"><input id="set-confirmed" name="confirmed" type="checkbox"> The price and sizes are final. Hide the sample label in the shop</label>
        <div class="all"><button class="btn" type="submit">Save settings</button> <span id="setmsg" role="status"></span></div>
      </form></section></div>
  </div>
  <dialog id="order" aria-labelledby="oid"><div class="bag"><header><h2 id="oid"></h2><button type="button" id="oclose">Close</button></header>
    <div id="obody"></div><h3>Status</h3><div id="osteps" class="tabs small" role="group" aria-label="Order status"></div>
    <form id="otrack" class="fields"><label for="track" class="all">Delivery note for the customer<input id="track" maxlength="160" placeholder="Rider, tracking number or date"></label><div class="all"><button class="btn" type="submit">Save note</button></div></form>
    <p id="omsg" class="note" role="status"></p></div></dialog>`;

  const act = async (box, job, ok) => { const m = $(box); m.textContent = 'Saving'; try { await job(); m.textContent = ok; } catch (e) { console.error(e); m.textContent = 'Not saved. Check your connection and try again.'; } };
  root.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
    if (d.t) { tab = d.t; drawAdmin(root); }
    if (d.f) { filter = d.f; drawAdmin(root); $(`[data-f="${d.f}"]`).focus(); }
    if (d.open) { open = d.open; $('#omsg').textContent = ''; drawAdmin(root); $('#order').showModal(); }
    if (d.set) act('#omsg', () => setStatus($('#order').dataset.person, open, { status: d.set }), `Marked as ${d.set.toLowerCase()}`);
    if (d.s) act('#stockmsg', () => saveSettings({ stock: { [d.s]: Math.max(0, (+state.settings.stock[d.s] || 0) + +d.d) } }), 'Stock saved');
    if (t.id === 'wipe') { if (t.dataset.sure) { t.disabled = true; clearSamples().catch(() => { t.textContent = 'Not removed. Try again'; }).finally(() => { t.disabled = false; }); } else { t.dataset.sure = 1; t.textContent = 'Press again to remove them for good'; } }
    if (t.id === 'oclose') $('#order').close();
    if (t.id === 'sheet') {
      const cell = v => { const x = String(v ?? '').replace(/[\t\r\n]+/g, ' '); return /^[=+\-@]/.test(x) ? "'" + x : x; };
      const text = [['Order', 'Date', 'Status', 'Name', 'Phone', 'Address', 'City', 'Items', 'Total'], ...shown.map(o => [o.id, String(o.at).slice(0, 10), o.status, o.who.name, o.who.phone, o.who.address, o.who.city, itemText(o), total(o)])].map(r => r.map(cell).join('\t')).join('\n');
      navigator.clipboard.writeText(text).then(() => { t.textContent = `Copied ${shown.length} orders`; }, () => { t.textContent = 'Copying was blocked'; });
      setTimeout(() => { t.textContent = 'Copy for a spreadsheet'; }, 2500);
    }
  });
  $('#order').addEventListener('click', e => { if (e.target === $('#order')) $('#order').close(); });
  $('#order').addEventListener('close', () => { open = null; });
  $('#find').addEventListener('input', e => { find = e.target.value.trim(); list(allOrders()); });
  root.addEventListener('change', e => { const s = e.target.dataset.have; if (s) { const n = parseInt(e.target.value, 10); if (n >= 0) act('#stockmsg', () => saveSettings({ stock: { [s]: Math.min(99999, n) } }), 'Stock saved'); else $('#stockmsg').textContent = 'Enter a whole number.'; } });
  $('#otrack').addEventListener('submit', e => { e.preventDefault(); act('#omsg', () => setStatus($('#order').dataset.person, open, { track: $('#track').value.trim() }), 'Note saved'); });
  $('#set').addEventListener('input', () => { dirty = true; $('#setmsg').textContent = ''; });
  $('#set').addEventListener('submit', e => {
    e.preventDefault(); const f = e.target.elements, price = Number(f.price.value.replace(/[^\d.]/g, ''));
    if (!(price > 0)) { $('#setmsg').textContent = 'Enter a price above zero.'; return; }
    act('#setmsg', async () => { await saveSettings({ name: f.name.value.trim(), price, whatsapp: f.whatsapp.value.trim(), payNote: f.payNote.value.trim(), confirmed: f.confirmed.checked }); dirty = false; }, 'Saved. The shop is up to date.');
  });
}
