{
const api = window.api;
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let info = {}, tools = [], log = [], sig = '', ready = false, editId = null, actId = null, delArm = false, busy = false;
const canWrite = true;
const st = { view: 'tools', q: '', f: 'all', cat: '', lq: '', lt: '' };
const LBL = { in: 'In shop', out: 'Checked out', repair: 'In repair', retired: 'Retired' };
const CATS = ['Power tools', 'Hand tools', 'Equipment', 'Vehicles', 'Trailers', 'Survey', 'Safety', 'Other'];
const pad = (n) => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const fmtD = (s) => { if (!s) return ''; const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); };
const fmtT = (ms) => ms ? new Date(ms).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
const late = (t) => t.status === 'out' && t.out?.due && t.out.due < today();
const stTag = (t) => late(t) ? '<span class="st late">Overdue</span>' : `<span class="st ${esc(t.status || 'in')}">${esc(LBL[t.status] || 'In shop')}</span>`;
const pic = (t, cls) => t.photo ? `<img class="${cls}" src="photo://p/${encodeURIComponent(t.photo)}" alt="Photo of ${esc(t.name)}" loading="lazy">` : `<div class="${cls} ph"><svg><use href="#wrench"/></svg></div>`;
const who = (n) => n || '';
const byId = (id) => tools.find((t) => t.id === id);
function toast(m) { const e = $('#toast'); e.textContent = m; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (e.hidden = true), 3500); }
function note(m) { $('#note').textContent = m; }
const errMsg = (e) => String(e?.message || e || 'unknown error').replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
function fail(e) { toast('Could not save: ' + errMsg(e)); }

async function refresh(force) {
  if (!info.dataDir || busy) return;
  busy = true;
  try {
    const r = await api.load();
    note('');
    if (force || r.sig !== sig || !ready) { sig = r.sig; tools = r.tools; log = r.log; ready = true; render(); }
  } catch (e) {
    note(errMsg(e) + ' — showing the last data loaded. Check the network drive or sync app.');
  } finally { busy = false; }
}

function stats() {
  const live = tools.filter((t) => t.status !== 'retired');
  const out = live.filter((t) => t.status === 'out'), lt = out.filter(late);
  $('#stats').innerHTML = [['Tools', live.length], ['In shop', live.filter((t) => (t.status || 'in') === 'in').length], ['Out', out.length], ['Overdue', lt.length, lt.length ? 'hot' : ''], ['In repair', live.filter((t) => t.status === 'repair').length]]
    .map(([l, n, c]) => `<div class="stat ${c || ''}"><b>${n}</b><span>${l}</span></div>`).join('');
}
function lists() {
  const uniq = (a) => [...new Set(a.filter(Boolean).map((s) => String(s).trim()))].sort((a, b) => a.localeCompare(b));
  $('#cats').innerHTML = uniq([...CATS, ...tools.map((t) => t.category)]).map((c) => `<option value="${esc(c)}">`).join('');
  $('#people').innerHTML = uniq(log.map((l) => l.person)).map((c) => `<option value="${esc(c)}">`).join('');
  $('#places').innerHTML = uniq(log.map((l) => l.location).filter((l) => l !== 'Returned to shop')).map((c) => `<option value="${esc(c)}">`).join('');
  const used = uniq(tools.map((t) => t.category));
  $('#cat').innerHTML = '<option value="">All categories</option>' + used.map((c) => `<option ${c === st.cat ? 'selected' : ''} value="${esc(c)}">${esc(c)}</option>`).join('');
}
function actBtns(t) {
  if (t.status === 'out') return `<button class="y" data-act="in" data-id="${esc(t.id)}">Return</button>`;
  if (t.status === 'repair') return `<button data-act="fixed" data-id="${esc(t.id)}">Back in service</button>`;
  if (t.status === 'retired') return '';
  return `<button class="pri" data-act="out" data-id="${esc(t.id)}">Check out</button>`;
}
function grid() {
  $('#chips').innerHTML = [['all', 'All'], ['in', 'In shop'], ['out', 'Checked out'], ['late', 'Overdue'], ['repair', 'In repair'], ['retired', 'Retired']]
    .map(([k, l]) => `<button data-f="${k}" class="${st.f === k ? 'on' : ''}">${l}</button>`).join('');
  if (!ready) { $('#grid').innerHTML = ''; return; }
  const q = st.q.toLowerCase();
  const rows = tools.filter((t) => {
    const s = t.status || 'in';
    if (st.f === 'all' ? s === 'retired' : st.f === 'late' ? !late(t) : s !== st.f) return false;
    if (st.cat && t.category !== st.cat) return false;
    return !q || [t.name, t.assetNo, t.make, t.model, t.serial, t.vin, t.category, t.out?.person, t.out?.location].join(' ').toLowerCase().includes(q);
  }).sort((a, b) => (late(b) - late(a)) || String(a.name).localeCompare(String(b.name)));
  if (!tools.length) { $('#grid').innerHTML = '<div class="empty"><h3>No tools logged yet</h3><p>Add your first tool with its photo, serial or VIN, and purchase date.</p><button class="pri" data-act="add">+ Add tool</button></div>'; return; }
  if (!rows.length) { $('#grid').innerHTML = '<div class="empty"><h3>Nothing matches</h3><p>Try another search or filter.</p></div>'; return; }
  $('#grid').innerHTML = '<div class="grid">' + rows.map((t) => `<article class="card" data-act="view" data-id="${esc(t.id)}">${pic(t, 'pic')}<div class="b">
    ${stTag(t)}<h3>${esc(t.name)}</h3><span class="tagno">${esc([t.assetNo && 'Tag ' + t.assetNo, t.category].filter(Boolean).join(' · '))}</span>
    ${t.status === 'out' && t.out ? `<span class="where">With <b>${esc(t.out.person)}</b> at <b>${esc(t.out.location)}</b><br>since ${esc(fmtT(t.out.at))}${t.out.due ? ' · due ' + esc(fmtD(t.out.due)) : ''}</span>` : ''}
    <div class="acts">${actBtns(t)}</div></div></article>`).join('') + '</div>';
}
function outList() {
  const rows = tools.filter((t) => t.status === 'out').sort((a, b) => (late(b) - late(a)) || ((a.out?.at || 0) - (b.out?.at || 0)));
  if (!rows.length) { $('#outList').innerHTML = '<div class="empty"><h3>Everything is in the shop</h3><p>Checked-out tools show here with who has them and where.</p></div>'; return; }
  $('#outList').innerHTML = `<table class="stack"><thead><tr><th>Tool</th><th>Taken by</th><th>Location</th><th>Out since</th><th>Due back</th><th></th></tr></thead><tbody>${rows.map((t) => `<tr>
    <td><a href="#out" data-act="view" data-id="${esc(t.id)}"><b>${esc(t.name)}</b></a><span class="sub">${esc(t.assetNo || '')}</span></td>
    <td>${esc(t.out?.person)}</td><td>${esc(t.out?.location)}${t.out?.job ? '<span class="sub">Job ' + esc(t.out.job) + '</span>' : ''}</td>
    <td class="t">${esc(fmtT(t.out?.at))}<span class="sub">logged by ${esc(who(t.out?.by))}</span></td>
    <td class="t">${t.out?.due ? esc(fmtD(t.out.due)) : '—'} ${late(t) ? '<span class="st late">Overdue</span>' : ''}</td>
    <td>${actBtns(t)}</td></tr>`).join('')}</tbody></table>`;
}
function logRows() {
  const q = st.lq.toLowerCase();
  return log.filter((l) => (!st.lt || l.type === st.lt) && (!q || [l.toolName, l.assetNo, l.person, l.location, l.job, l.notes, l.condition].join(' ').toLowerCase().includes(q)));
}
function logList() {
  const rows = logRows();
  const shown = rows.slice(0, 1500);
  if (!rows.length) { $('#logList').innerHTML = `<div class="empty"><h3>${log.length ? 'Nothing matches' : 'No activity yet'}</h3><p>Every check-out and return is recorded here with the time and who logged it.</p></div>`; return; }
  $('#logList').innerHTML = `<table class="stack"><thead><tr><th>When</th><th>Tool</th><th>Action</th><th>Person</th><th>Location</th><th>Details</th><th>Logged by</th></tr></thead><tbody>${shown.map((l) => `<tr>
    <td class="t">${esc(fmtT(l.at))}</td><td><b>${esc(l.toolName)}</b><span class="sub">${esc(l.assetNo || '')}</span></td>
    <td>${l.type === 'out' ? '<span class="st out">Checked out</span>' : '<span class="st in">Returned</span>'}</td>
    <td>${esc(l.person)}</td><td>${esc(l.location)}${l.job ? '<span class="sub">Job ' + esc(l.job) + '</span>' : ''}</td>
    <td>${esc([l.condition, l.due && 'due ' + fmtD(l.due), l.notes].filter(Boolean).join(' · '))}</td><td>${esc(who(l.by))}</td></tr>`).join('')}</tbody></table>
    ${rows.length > shown.length ? `<p class="tagno">Showing the newest ${shown.length} of ${rows.length}. Search to narrow, or export to see all.</p>` : ''}`;
}
function render() {
  for (const v of ['tools', 'out', 'log']) $('#v-' + v).hidden = st.view !== v;
  document.querySelectorAll('#tabs a').forEach((a) => a.classList.toggle('on', a.dataset.v === st.view));
  stats(); lists(); grid(); outList(); logList();
  $('#foot').textContent = info.dataDir ? `Data folder: ${info.dataDir} · Logged in as ${info.name} · Version ${info.version}` : '';
}

function viewTool(id) {
  const t = byId(id); if (!t) return;
  const f = [['Asset tag #', t.assetNo], ['Category', t.category], ['Make', t.make], ['Model', t.model], ['Serial #', t.serial], ['VIN', t.vin], ['Date bought', fmtD(t.bought)], ['Price paid', t.price], ['Bought from', t.vendor], ['Warranty until', fmtD(t.warranty)], ['Added by', t.addedBy]].filter((x) => x[1]);
  const h = log.filter((l) => l.toolId === id);
  $('#viewBody').innerHTML = `${t.photo ? pic(t, 'pic') : ''}<div class="dv">${stTag(t)}<h2 style="margin-top:8px">${esc(t.name)}</h2>
    ${t.status === 'out' && t.out ? `<p class="note">With <b>${esc(t.out.person)}</b> at <b>${esc(t.out.location)}</b> since ${esc(fmtT(t.out.at))}${t.out.due ? ', due back ' + esc(fmtD(t.out.due)) : ''}.</p>` : ''}
    <div class="facts">${f.map(([k, v]) => `<div><span>${k}</span><b>${esc(v)}</b></div>`).join('') || '<div><span>No details yet</span></div>'}</div>
    ${t.notes ? `<p style="white-space:pre-wrap">${esc(t.notes)}</p>` : ''}
    <h3 style="font-size:22px;margin-top:14px">History</h3>
    <ul class="hist">${h.map((l) => `<li><time>${esc(fmtT(l.at))} · logged by ${esc(who(l.by))}</time>${l.type === 'out' ? 'Checked out to' : 'Returned by'} <b>${esc(l.person || '—')}</b>${l.location ? ' · ' + esc(l.location) : ''}${l.condition ? ' · ' + esc(l.condition) : ''}${l.notes ? ' — ' + esc(l.notes) : ''}</li>`).join('') || '<li>No check-outs yet.</li>'}</ul>
    <div class="dfoot" style="margin-top:14px"><button class="sp" data-act="edit" data-id="${esc(id)}">Edit details</button>${t.status === 'retired' ? `<button data-act="fixed" data-id="${esc(id)}">Un-retire</button>` : t.status !== 'out' ? `<button data-act="retire" data-id="${esc(id)}">Retire</button>` : ''}${actBtns(t)}<button data-close>Close</button></div></div>`;
  open('#dView');
}
function open(s) { const d = $(s); if (!d.open) d.showModal(); }
function closeAll() { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); }
const F = { name: 't-name', assetNo: 't-asset', category: 't-cat', make: 't-make', model: 't-model', serial: 't-serial', vin: 't-vin', bought: 't-bought', price: 't-price', vendor: 't-vendor', warranty: 't-warr', notes: 't-notes' };
function editTool(id) {
  const t = id ? byId(id) : {}; editId = id || null; delArm = false;
  for (const [k, el] of Object.entries(F)) $('#' + el).value = t?.[k] || '';
  $('#t-photo').value = ''; $('#tfTitle').textContent = id ? 'Edit tool' : 'Add tool';
  $('#tDel').hidden = !id; $('#tDel').textContent = 'Delete tool';
  $('#photoNote').textContent = t?.photo ? 'Choose a new picture to replace the current one.' : 'Choose a photo from this PC or your phone’s synced pictures.';
  closeAll(); open('#dTool'); setTimeout(() => $('#t-name').focus(), 50);
}
async function shrink(file) {
  try {
    const b = await createImageBitmap(file); const k = Math.min(1, 1600 / Math.max(b.width, b.height));
    const c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
    c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
    return await new Promise((r) => c.toBlob((x) => r(x || file), 'image/jpeg', 0.85));
  } catch { return file; }
}
$('#fTool').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('#tSave'); btn.disabled = true; btn.textContent = 'Saving…';
  try {
    const prev = editId ? byId(editId) : null; const now = Date.now();
    const o = { ...(prev || {}) }; delete o.id;
    for (const [k, el] of Object.entries(F)) o[k] = $('#' + el).value.trim();
    o.vin = o.vin.toUpperCase();
    const file = $('#t-photo').files[0];
    if (file) { btn.textContent = 'Saving photo…'; const b = await shrink(file); o.photo = await api.savePhoto(await b.arrayBuffer(), b.type); }
    o.updated = now; if (!prev) { o.created = now; o.status = 'in'; o.out = null; o.addedBy = info.name; }
    await api.saveTool(editId, o);
    closeAll(); toast(prev ? 'Tool updated' : 'Tool added'); refresh(true);
  } catch (err) { fail(err); } finally { btn.disabled = false; btn.textContent = 'Save tool'; }
});
$('#tDel').addEventListener('click', async () => {
  if (!delArm) { delArm = true; $('#tDel').textContent = 'Click again to delete'; return; }
  try { await api.deleteTool(editId); closeAll(); toast('Tool deleted (its history stays in the log)'); refresh(true); } catch (err) { fail(err); }
});
$('#fOut').addEventListener('submit', async (e) => {
  e.preventDefault(); const t = byId(actId); if (!t) return;
  const at = Date.now(), person = $('#o-person').value.trim(), location = $('#o-place').value.trim(), due = $('#o-due').value, job = $('#o-job').value.trim(), notes = $('#o-notes').value.trim();
  try {
    const o = { ...t }; delete o.id;
    await api.saveTool(t.id, { ...o, status: 'out', out: { person, location, due, job, notes, at, by: info.name }, updated: at });
    await api.addLog({ toolId: t.id, toolName: t.name, assetNo: t.assetNo || '', type: 'out', person, location, due, job, notes, at, by: info.name });
    closeAll(); toast(t.name + ' checked out to ' + person); refresh(true);
  } catch (err) { fail(err); }
});
$('#fIn').addEventListener('submit', async (e) => {
  e.preventDefault(); const t = byId(actId); if (!t) return;
  const at = Date.now(), condition = $('#i-cond').value, notes = $('#i-notes').value.trim(), person = $('#i-person').value.trim();
  try {
    const o = { ...t }; delete o.id;
    await api.saveTool(t.id, { ...o, status: condition === 'Good' ? 'in' : 'repair', out: null, updated: at, lastCondition: condition });
    await api.addLog({ toolId: t.id, toolName: t.name, assetNo: t.assetNo || '', type: 'in', person, location: 'Returned to shop', job: t.out?.job || '', condition, notes, outAt: t.out?.at || null, at, by: info.name });
    closeAll(); toast(t.name + ' returned' + (condition === 'Good' ? '' : ' — marked in repair')); refresh(true);
  } catch (err) { fail(err); }
});
async function setStatus(id, status) {
  const t = byId(id); if (!t) return;
  try { const o = { ...t }; delete o.id; await api.saveTool(id, { ...o, status, updated: Date.now() }); closeAll(); toast(status === 'retired' ? 'Tool retired' : 'Tool back in service'); refresh(true); } catch (e) { fail(e); }
}

document.addEventListener('click', (e) => {
  const c = e.target.closest('[data-close]'); if (c) { c.closest('dialog').close(); return; }
  const f = e.target.closest('[data-f]'); if (f) { st.f = f.dataset.f; grid(); return; }
  const a = e.target.closest('[data-act]'); if (!a) return;
  const id = a.dataset.id, act = a.dataset.act;
  if (act !== 'view') e.stopPropagation();
  if (act === 'view') { e.preventDefault(); viewTool(id); }
  else if (act === 'add') editTool(null);
  else if (act === 'edit') editTool(id);
  else if (act === 'out') { actId = id; $('#fOut').reset(); $('#outName').textContent = byId(id)?.name || ''; closeAll(); open('#dOut'); setTimeout(() => $('#o-person').focus(), 50); }
  else if (act === 'in') { const t = byId(id); actId = id; $('#fIn').reset(); $('#i-person').value = t?.out?.person || ''; $('#inName').textContent = (t?.name || '') + (t?.out ? ' — out with ' + t.out.person + ' at ' + t.out.location : ''); closeAll(); open('#dIn'); }
  else if (act === 'fixed') setStatus(id, 'in');
  else if (act === 'retire') setStatus(id, 'retired');
}, true);
$('#addBtn').addEventListener('click', () => editTool(null));
document.querySelectorAll('dialog:not(#dSetup)').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));
$('#dSetup').addEventListener('cancel', (e) => { if (!info.dataDir) e.preventDefault(); });
$('#q').addEventListener('input', (e) => { st.q = e.target.value; grid(); });
$('#cat').addEventListener('change', (e) => { st.cat = e.target.value; grid(); });
$('#lq').addEventListener('input', (e) => { st.lq = e.target.value; logList(); });
$('#lt').addEventListener('change', (e) => { st.lt = e.target.value; logList(); });
$('#csv').addEventListener('click', async () => {
  const q = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const rows = [['When', 'Tool', 'Asset tag', 'Action', 'Person', 'Location', 'Job', 'Due back', 'Condition', 'Notes', 'Logged by'], ...logRows().map((l) => [fmtT(l.at), l.toolName, l.assetNo, l.type === 'out' ? 'Checked out' : 'Returned', l.person, l.location, l.job, l.due, l.condition, l.notes, l.by])];
  try { const p = await api.exportCsv(rows.map((r) => r.map(q).join(',')).join('\r\n')); if (p) toast('Saved ' + (rows.length - 1) + ' rows to ' + p); } catch (e) { toast('Export failed: ' + errMsg(e)); }
});

// Setup and settings
async function afterDir(i) {
  if (!i) return;
  info = i; sig = ''; ready = false; closeAll(); await refresh(true);
}
$('#suShared').addEventListener('click', async () => {
  try { await api.setName($('#su-name').value); await afterDir(await api.chooseDir()); } catch (e) { $('#suErr').textContent = errMsg(e); }
});
$('#suLocal').addEventListener('click', async () => {
  try { await api.setName($('#su-name').value); await afterDir(await api.useDefaultDir()); } catch (e) { $('#suErr').textContent = errMsg(e); }
});
$('#setBtn').addEventListener('click', () => {
  $('#s-name').value = info.name || ''; $('#s-dir').textContent = info.dataDir || 'Not set'; $('#setVer').textContent = 'Version ' + info.version;
  open('#dSet');
});
$('#sChange').addEventListener('click', async () => {
  try { const i = await api.chooseDir(); if (i) { await afterDir(i); toast('Now using ' + i.dataDir); } } catch (e) { toast(errMsg(e)); }
});
$('#sOpen').addEventListener('click', () => api.openDir());
$('#sSave').addEventListener('click', async () => { info = await api.setName($('#s-name').value); closeAll(); render(); });

const route = () => { const h = location.hash.slice(1); st.view = ['tools', 'out', 'log'].includes(h) ? h : 'tools'; render(); };
addEventListener('hashchange', route);

(async () => {
  info = await api.init();
  route();
  if (!info.dataDir) {
    note('');
    $('#su-name').value = info.name || '';
    $('#suLocalPath').textContent = info.defaultDir;
    open('#dSetup');
  } else {
    await refresh(true);
  }
  setInterval(() => { if (!document.hidden && !document.querySelector('dialog[open]')) refresh(); }, 4000);
  addEventListener('focus', () => refresh());
})();
}
