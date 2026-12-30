// All shop data lives here.
//   shop/settings   price, sizes and stock, WhatsApp number   (everyone reads, admins write)
//   orders/<person> their details and their orders            (that person and admins)
//   status/<person> where each of those orders has got to     (that person reads, admins write)
// If this visitor cannot save to the shop, their orders stay in this browser instead.

export const STEPS = ['New', 'Paid', 'Packed', 'Sent', 'Delivered'];
export const DEFAULTS = {
  name: 'Brushed adire trouser', price: 65000, currency: 'NGN', confirmed: false, whatsapp: '', payNote: '',
  stock: { S: 10, M: 10, L: 10, XL: 10, XXL: 10 }
};
export const SIZES = ['S', 'M', 'L', 'XL', 'XXL'];

export const state = {
  mode: 'wait',            // wait, shop (saved to the shop) or device (saved in this browser)
  admin: false, id: null, note: '',
  settings: DEFAULTS,
  me: { profile: {}, list: {} }, myStatus: {},
  people: {}, status: {}, adminLoaded: false
};

const subs = new Set();
export const onChange = f => { subs.add(f); f(); };
const tell = () => subs.forEach(f => f());

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const money = n => new Intl.NumberFormat('en-NG', { style: 'currency', currency: state.settings.currency || 'NGN', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 }).format(Number(n) || 0);
export const day = (iso, opt = { day: 'numeric', month: 'short', year: 'numeric' }) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-GB', opt); };
export const units = o => (o.items || []).reduce((a, i) => a + (+i.qty || 0), 0);
export const total = o => (o.items || []).reduce((a, i) => a + (+i.qty || 0) * (+i.price || 0), 0);
export const itemText = o => (o.items || []).map(i => `${i.qty} x ${i.size}`).join(', ');
export const statusOf = (st, o) => st?.status === 'Cancelled' ? 'Cancelled' : STEPS.includes(st?.status) ? st.status : 'New';

const LOCAL = 'aruchi-me';
const readLocal = () => { try { const v = JSON.parse(localStorage.getItem(LOCAL)); if (v && typeof v === 'object') return { profile: v.profile || {}, list: v.list || {} }; } catch {} return { profile: {}, list: {} }; };
const writeLocal = () => { try { localStorage.setItem(LOCAL, JSON.stringify(state.me)); return true; } catch { return false; } };

let db = null;
const toDevice = () => { state.mode = 'device'; state.me = readLocal(); state.myStatus = {}; tell(); };

export const ready = (async () => {
  const slow = setTimeout(() => { if (state.mode === 'wait') toDevice(); }, 10000);
  try {
    const use = n => window.claude?.use ? window.claude.use(n) : null;
    const [d, user] = await Promise.all([use('db'), use('user')]);
    if (d) {
      db = d;
      db.doc('shop/settings').onSnapshot(s => {
        if (s.exists) { const v = s.data(); state.settings = { ...DEFAULTS, ...v, stock: { ...DEFAULTS.stock, ...v.stock } }; tell(); }
      }, () => {});
    }
    const id = user ? await user.id() : null;
    const admin = user ? await user.canEdit() : false;
    // Someone whose save was refused before keeps the orders already in this browser
    if (!db || !id || (!admin && Object.keys(readLocal().list).length)) { clearTimeout(slow); toDevice(); return; }
    clearTimeout(slow);
    Object.assign(state, { mode: 'shop', id, admin, me: { profile: {}, list: {} } });
    tell();
    const gone = () => { state.note = 'The shop cannot be reached right now, so this may be out of date.'; tell(); };
    db.doc('orders/' + id).onSnapshot(s => { const v = s.data() || {}; state.me = { profile: v.profile || {}, list: v.list || {} }; tell(); }, gone);
    db.doc('status/' + id).onSnapshot(s => { state.myStatus = s.data()?.list || {}; tell(); }, () => {});
    if (admin) {
      const all = (path, key) => db.collection(path).limit(1000).onSnapshot(q => {
        state[key] = Object.fromEntries(q.docs.map(x => [x.id, x.data()]));
        if (key === 'people') state.adminLoaded = true;
        tell();
      }, gone);
      all('orders', 'people'); all('status', 'status');
    }
  } catch (e) { console.error(e); clearTimeout(slow); toDevice(); }
})();

const saveMine = async part => {
  if (state.mode === 'shop') {
    try {
      const ref = db.doc('orders/' + state.id), s = await ref.get();
      if (s.exists) await ref.update(part); else await ref.set({ profile: {}, list: {}, ...part });
      return;
    } catch (e) {
      // View-only visitors are refused: keep the order in this browser
      if (state.admin || e?.code !== 'invalid_argument') throw e;
      toDevice();
    }
  }
  state.me = { profile: { ...state.me.profile, ...part.profile }, list: { ...state.me.list } };
  for (const [k, v] of Object.entries(part.list || {})) state.me.list[k] = { ...state.me.list[k], ...v };
  if (!writeLocal()) throw new Error('This browser is not allowing the page to save.');
  tell();
};

const wait = ms => new Promise(r => setTimeout(r, ms));
export async function placeOrder(items, profile, note) {
  if (state.mode === 'wait') await Promise.race([ready, wait(10500)]);
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const id = 'AR-' + Array.from(crypto.getRandomValues(new Uint8Array(6)), b => abc[b % abc.length]).join('');
  await saveMine({ profile, list: { [id]: { at: new Date().toISOString(), items, note } } });
  return id;
}
export const saveProfile = profile => saveMine({ profile });
export const askCancel = id => saveMine({ list: { [id]: { cancel: true } } });

// Admin actions
export async function setStatus(person, id, patch) {
  const ref = db.doc('status/' + person), s = await ref.get(), old = s.data()?.list?.[id] || {};
  const order = state.people[person]?.list?.[id]; if (!order) return;
  const next = { ...old, ...patch, at: new Date().toISOString() };
  const left = ['Sent', 'Delivered'].includes(next.status);
  // Stock leaves the shelf when an order is sent, and comes back if that is undone
  if (left !== !!old.left && !state.people[person].sample) {
    const stock = {};
    for (const i of order.items) stock[i.size] = Math.max(0, (stock[i.size] ?? (+state.settings.stock[i.size] || 0)) + (left ? -1 : 1) * i.qty);
    await saveSettings({ stock });
  }
  next.left = left;
  if (s.exists) await ref.update({ list: { [id]: next } }); else await ref.set({ list: { [id]: next } });
}
export async function saveSettings(part) {
  const ref = db.doc('shop/settings'), s = await ref.get();
  if (s.exists) await ref.update(part); else await ref.set({ ...DEFAULTS, ...part, stock: { ...DEFAULTS.stock, ...part.stock } });
}
export async function clearSamples() {
  for (const [id, p] of Object.entries(state.people)) if (p.sample) { await db.doc('orders/' + id).delete(); await db.doc('status/' + id).delete(); }
}
export const allOrders = () => Object.entries(state.people).flatMap(([person, p]) => Object.entries(p.list || {}).map(([id, o]) => {
  const st = state.status[person]?.list?.[id] || {};
  return { ...o, id, person, who: p.profile || {}, sample: !!p.sample, st, status: statusOf(st, o) };
})).sort((a, b) => String(b.at).localeCompare(String(a.at)));
