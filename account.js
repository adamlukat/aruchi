// Customer dashboard: follow orders, order again, keep delivery details
import { state, STEPS, SIZES, esc, money, day, units, total, itemText, statusOf, saveProfile, askCancel } from './store.js';

const words = { New: 'Aruchi has your order and will be in touch about payment.', Paid: 'Payment received. Your trouser is next to be packed.', Packed: 'Packed and waiting for delivery.', Sent: 'On its way to you.', Delivered: 'Delivered. Enjoy wearing it.', Cancelled: 'This order was cancelled.' };
document.addEventListener('aruchi:placed', () => { peek = ''; });
let root, peek = '', dirty = false, msg = '';

const view = () => {
  // An admin with no orders of their own can look through a customer's eyes
  if (peek && state.people[peek]) return { ...state.people[peek], st: state.status[peek]?.list || {}, peek: true };
  return { ...state.me, st: state.myStatus };
};
const steps = s => `<ol class="steps">${STEPS.map((x, i) => `<li class="${i <= STEPS.indexOf(s) ? 'on' : ''}"${x === s ? ' aria-current="step"' : ''}>${x === 'New' ? 'Ordered' : x}</li>`).join('')}</ol>`;

export function drawAccount(el) {
  if (!root) { root = el; shell(); }
  const v = view(), p = v.profile || {};
  const list = Object.entries(v.list || {}).map(([id, o]) => { const st = v.st[id] || {}; return { ...o, id, st, status: statusOf(st, o) }; }).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const $ = q => root.querySelector(q);

  $('#hello').textContent = p.name ? `Hello, ${p.name.split(' ')[0]}` : 'Your account';
  const people = Object.entries(state.people).filter(([, x]) => Object.keys(x.list || {}).length);
  $('#peekbox').hidden = !(state.admin && people.length);
  const opts = '<option value="">Your own account</option>' + people.map(([id, x]) => `<option value="${esc(id)}">${esc(x.profile?.name || 'No name')}${x.sample ? ' (sample)' : ''}</option>`).join('');
  if ($('#peek').dataset.o !== opts) { $('#peek').innerHTML = opts; $('#peek').dataset.o = opts; }
  $('#peek').value = peek && state.people[peek] ? peek : '';
  $('#mode').textContent = state.note || (state.mode === 'wait' ? 'Loading your orders' : state.mode === 'device' ? 'Your orders and details are kept in this browser only. Aruchi sees an order once you send it to them.' : '');
  $('#mode').hidden = !$('#mode').textContent;

  const live = list.find(o => !['Delivered', 'Cancelled'].includes(o.status)) || list[0];
  const act = o => `<div class="acts"><button type="button" data-again="${esc(o.id)}">Order again</button>${o.status === 'New' && !o.cancel && !v.peek ? `<button type="button" data-cancel="${esc(o.id)}">Ask to cancel</button>` : ''}</div>`;
  $('#current').innerHTML = live ? `
    <img src="front.webp" alt="Green and white adire trouser">
    <div><p class="sub">Order ${esc(live.id)}, placed ${day(live.at)}</p>
    <h2>${live.status === 'New' ? 'Ordered' : esc(live.status)}</h2>
    <p>${state.mode === 'device' && !v.peek ? 'Saved on this device. Aruchi will only see it once you send it to them.' : live.cancel && live.status === 'New' ? 'You asked to cancel. Aruchi will confirm.' : words[live.status]}</p>
    ${live.status === 'Cancelled' ? '' : steps(live.status)}
    ${live.st.track ? `<p><b>Delivery note:</b> ${esc(live.st.track)}</p>` : ''}
    <p><b>${esc(itemText(live))}</b>, ${money(total(live))}</p>${act(live)}</div>` : `
    <img src="front.webp" alt="Green and white adire trouser">
    <div><h2>${state.mode === 'wait' ? 'Loading' : 'No orders yet'}</h2><p>When you buy a trouser, you can follow it here from payment to delivery.</p><a class="btn" href="#shop">Shop the trouser</a></div>`;

  const rest = list.filter(o => o !== live);
  $('#past').hidden = !rest.length;
  $('#past div').innerHTML = rest.map(o => `<article class="row past"><div><b>${esc(o.id)}</b><span>${day(o.at)}</span></div><div>${esc(itemText(o))}</div><div><b>${money(total(o))}</b></div><div><span class="chip s-${o.status}">${o.status === 'New' ? 'Ordered' : o.status}</span></div>${act(o)}</article>`).join('');

  const f = $('#details').elements;
  if (!dirty) for (const k of ['name', 'phone', 'address', 'city', 'size']) if (document.activeElement !== f[k]) f[k].value = p[k] || '';
  $('#details button').disabled = !!v.peek;
  $('#saved').textContent = v.peek ? 'You are viewing a customer, so their details are locked.' : msg;
}

function shell() {
  root.innerHTML = `
  <div class="band green"><h1 id="hello">Your account</h1></div>
  <div class="in">
    <p id="mode" class="tell" role="status"></p>
    <label id="peekbox" class="peek" for="peek" hidden>Preview as a customer <select id="peek"></select></label>
    <section id="current" class="current"></section>
    <section id="past" hidden><h2>Past orders</h2><div></div></section>
    <section class="split"><div><h2>Delivery details</h2><p>These fill in your next checkout. Aruchi can see them when you order.</p></div>
      <form id="details" class="fields">
        <label for="me-name">Name<input id="me-name" name="name" autocomplete="name" maxlength="80"></label>
        <label for="me-phone">Phone<input id="me-phone" name="phone" type="tel" autocomplete="tel" maxlength="30"></label>
        <label for="me-address" class="all">Delivery address<textarea id="me-address" name="address" rows="2" autocomplete="street-address" maxlength="240"></textarea></label>
        <label for="me-city">City<input id="me-city" name="city" autocomplete="address-level2" maxlength="60"></label>
        <label for="me-size">Your usual size<select id="me-size" name="size"><option value="">Not set</option>${SIZES.map(s => `<option>${s}</option>`).join('')}</select></label>
        <div class="all"><button class="btn" type="submit">Save details</button> <span id="saved" role="status"></span></div>
      </form></section>
  </div>`;
  root.querySelector('#peek').addEventListener('change', e => { peek = e.target.value; dirty = false; msg = ''; drawAccount(root); });
  const form = root.querySelector('#details');
  form.addEventListener('input', () => { dirty = true; msg = ''; root.querySelector('#saved').textContent = ''; });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    try { await saveProfile(Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, v.trim()]))); dirty = false; msg = 'Saved'; }
    catch { msg = 'Not saved. Try again.'; }
    drawAccount(root);
  });
  root.addEventListener('click', async e => {
    const a = e.target.closest('[data-again]'), c = e.target.closest('[data-cancel]');
    if (a) document.dispatchEvent(new CustomEvent('aruchi:again', { detail: view().list[a.dataset.again].items }));
    if (c) { c.disabled = true; try { await askCancel(c.dataset.cancel); } catch { c.disabled = false; c.textContent = 'Not sent. Try again'; } }
  });
}
