/* Client Leek Wars local — interface (JavaScript sans framework). */
'use strict'

const LW = 'https://leekwars.com'
const STATS = ['life', 'strength', 'wisdom', 'agility', 'resistance', 'science', 'magic', 'frequency', 'tp', 'mp', 'cores', 'ram']
const STAT_FR = { life: 'Vie', strength: 'Force', wisdom: 'Sagesse', agility: 'Agilité', resistance: 'Résistance', science: 'Science', magic: 'Magie', frequency: 'Fréquence', tp: 'PT', mp: 'PM', cores: 'Cœurs', ram: 'RAM' }
const FIGHT_TYPE = { '-1': 'Libre', 0: 'Solo', 1: 'Éleveur', 2: 'Équipe', 3: 'Battle royale', 4: 'Boss', 5: 'Guerre', 6: 'Chasse', 7: 'Colosse' }
const FIGHT_CTX = { 0: 'Test', 1: 'Défi', 2: 'Potager', 3: 'Tournoi', 5: 'Battle royale' }
const RESULT_FR = { win: 'Victoire', defeat: 'Défaite', draw: 'Nul' }
const EFFECT_FR = { 1: 'Dégâts', 2: 'Soin', 3: 'Force', 4: 'Agilité', 5: 'Bouclier relatif', 6: 'Bouclier absolu', 7: 'PM', 8: 'PT', 9: 'Débuff', 10: 'Téléport', 11: 'Permutation', 12: 'Vie', 13: 'Poison', 14: 'Invocation', 15: 'Résurrection', 16: 'Tuer', 17: 'Ombre', 18: 'Libération', 19: 'Débuff', 20: 'Renvoi', 21: 'Sagesse', 22: 'Antidote', 23: 'Résistance' }

const S = { me: null, gd: null, leeks: {}, tree: null, editor: null, errors: null, histCache: {} }

/* ---------- utilitaires ---------- */
const $ = (sel, root = document) => root.querySelector(sel)
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const fmt = n => (n ?? 0).toLocaleString('fr-FR')
const pct = (a, b) => b ? Math.round(100 * a / b) : 0
const date = t => new Date(t * 1000).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const day = t => new Date(t * 1000).toISOString().slice(0, 10)

function toast(msg, error = false) {
  const el = document.createElement('div')
  el.className = 'toast' + (error ? ' error' : '')
  el.textContent = msg
  $('#toasts').appendChild(el)
  setTimeout(() => el.remove(), error ? 6000 : 3000)
}

async function call(method, path, params) {
  const opt = { method, headers: { 'X-LW-Client': '1' } }
  let url = path
  if (method === 'GET' && params) url += '?' + new URLSearchParams(params)
  else if (params) { opt.body = JSON.stringify(params); opt.headers['Content-Type'] = 'application/json' }
  const r = await fetch(url, opt)
  let data
  try { data = await r.json() } catch { data = {} }
  if (!r.ok || (data && data.error)) {
    const err = new Error((data && (data.error || data.detail)) || ('HTTP ' + r.status))
    err.status = r.status
    err.data = data
    throw err
  }
  return data
}
const api = {
  get: (e, p) => call('GET', '/api/' + e, p),
  post: (e, p) => call('POST', '/api/' + e, p),
  put: (e, p) => call('PUT', '/api/' + e, p),
  del: (e, p) => call('DELETE', '/api/' + e, p),
}

/* ---------- données du jeu ---------- */
function itemName(template) {
  const it = S.gd.items[template]
  if (!it) return '#' + template
  return it.name.replace(/^(weapon_|chip_)/, '')
}
function itemImg(template) {
  const it = S.gd.items[template]
  if (!it) return ''
  const n = itemName(template)
  if (it.type === 1) return `${LW}/image/weapon/${n}.png`
  if (it.type === 2) return `${LW}/image/chip/${n}.png`
  if (it.type === 8) return `${LW}/image/component/${n}.png`
  return `${LW}/image/resource/${n}.png`
}
function weaponDef(template) { return Object.values(S.gd.weapons).find(w => w.item === template) }
function chipDef(item) { return S.gd.chips[item] }  // puces indexées par id d'objet
function describe(template) {
  const it = S.gd.items[template]
  if (!it) return ''
  let d = it.type === 1 ? weaponDef(template) : it.type === 2 ? chipDef(template) : null
  const lines = [`<b>${esc(itemName(template))}</b> <span class="muted">niv. ${it.level}</span>`]
  if (it.type === 8) {
    const c = S.gd.components[template]
    if (c) lines.push(c.stats.map(([s, v]) => `${STAT_FR[s] || s} +${v}`).join(', '))
  }
  if (d) {
    lines.push(`Coût ${d.cost} PT · portée ${d.min_range}-${d.max_range}${d.los ? '' : ' · sans ligne de vue'}${d.cooldown ? ' · recharge ' + d.cooldown : ''}${d.max_uses > 0 ? ' · ' + d.max_uses + ' util./tour' : ''}`)
    for (const e of d.effects || []) {
      const v = e.value2 ? `${e.value1}–${e.value1 + e.value2}` : e.value1
      lines.push(`${EFFECT_FR[e.type] || 'Effet ' + e.type} ${v}${e.turns ? ' (' + e.turns + ' tours)' : ''}`)
    }
  }
  return lines.join('<br>')
}

let tipEl
document.addEventListener('mouseover', e => {
  const t = e.target.closest('[data-tip]')
  if (!t) { tipEl && tipEl.remove(); tipEl = null; return }
  if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tip'; document.body.appendChild(tipEl) }
  tipEl.innerHTML = describe(+t.dataset.tip)
})
document.addEventListener('mousemove', e => {
  if (tipEl) { tipEl.style.left = Math.min(e.clientX + 14, innerWidth - 300) + 'px'; tipEl.style.top = (e.clientY + 14) + 'px' }
})

async function loadMe() {
  S.me = (await api.get('farmer/get-from-token')).farmer
  $('#who').innerHTML = `<span>${esc(S.me.name)} · ${fmt(S.me.habs)} habs · talent ${S.me.talent}</span>`
    + `<button id="logout" title="Oublier le jeton">Déconnexion</button>`
  $('#logout').onclick = async () => { await call('POST', '/local/logout'); location.reload() }
}
async function loadLeek(id) {
  const l = await api.get('leek/get-private/' + id)
  S.leeks[id] = l.leek || l
  return S.leeks[id]
}
async function loadTree(force) {
  if (!S.tree || force) S.tree = await api.get('ai/get-farmer-tree')
  return S.tree
}

/* ---------- petits graphiques SVG ---------- */
function lineChart(series, { w = 600, h = 160, labels } = {}) {
  const all = series.flatMap(s => s.values)
  if (!all.length) return '<p class="muted">Pas de données.</p>'
  const min = Math.min(...all), max = Math.max(...all), span = max - min || 1, n = Math.max(...series.map(s => s.values.length))
  const x = i => 40 + (w - 50) * (n > 1 ? i / (n - 1) : 0.5), y = v => 10 + (h - 30) * (1 - (v - min) / span)
  let svg = `<svg class="chart" viewBox="0 0 ${w} ${h}">`
  for (const v of [min, (min + max) / 2, max]) svg += `<line x1="40" x2="${w - 10}" y1="${y(v)}" y2="${y(v)}" stroke="#333b44"/><text x="34" y="${y(v) + 4}" text-anchor="end">${Math.round(v)}</text>`
  if (labels) svg += `<text x="40" y="${h - 4}">${esc(labels[0])}</text><text x="${w - 10}" y="${h - 4}" text-anchor="end">${esc(labels[1])}</text>`
  for (const s of series) {
    const pts = s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')
    svg += `<polyline fill="none" stroke="${s.color}" stroke-width="2" points="${pts}"/>`
  }
  return svg + '</svg>'
}
const COLORS = ['#7fd13b', '#4aa3df', '#e0a030', '#c678dd', '#e06c75', '#56b6c2']
function stackedBars(rows, { w = 600, h = 160 } = {}) {
  // rows: [{label, win, draw, defeat}]
  if (!rows.length) return '<p class="muted">Pas de données.</p>'
  const max = Math.max(...rows.map(r => r.win + r.draw + r.defeat)) || 1, bw = (w - 50) / rows.length
  let svg = `<svg class="chart" viewBox="0 0 ${w} ${h}">`
  rows.forEach((r, i) => {
    let y0 = h - 20
    for (const [k, c] of [['win', 'var(--win)'], ['draw', 'var(--draw)'], ['defeat', 'var(--loss)']]) {
      const bh = (h - 35) * r[k] / max
      svg += `<rect x="${40 + i * bw + 1}" y="${y0 - bh}" width="${Math.max(1, bw - 2)}" height="${bh}" fill="${c}"><title>${esc(r.label)} : ${r.win}V ${r.draw}N ${r.defeat}D</title></rect>`
      y0 -= bh
    }
  })
  svg += `<text x="40" y="${h - 4}">${esc(rows[0].label)}</text><text x="${w - 10}" y="${h - 4}" text-anchor="end">${esc(rows[rows.length - 1].label)}</text>`
  svg += `<text x="34" y="18" text-anchor="end">${max}</text>`
  return svg + '</svg>'
}
function wdlBar(s) {
  const n = s.win + s.draw + s.defeat || 1
  return `<div class="bar" title="${s.win}V ${s.draw}N ${s.defeat}D"><div style="width:${100 * s.win / n}%;background:var(--win)"></div><div style="width:${100 * s.draw / n}%;background:var(--draw)"></div><div style="width:${100 * s.defeat / n}%;background:var(--loss)"></div></div>`
}

/* ---------- vues ---------- */
const app = () => $('#app')

async function viewHome() {
  const leeks = Object.values(S.me.leeks)
  let garden = null
  try { garden = (await api.get('garden/get')).garden } catch {}
  const total = S.me.victories + S.me.draws + S.me.defeats
  app().innerHTML = `
    <h1>Bonjour ${esc(S.me.name)}</h1>
    <div class="kpis">
      <div class="kpi"><b>${S.me.talent}</b><span>talent éleveur (max ${S.me.max_talent})</span></div>
      <div class="kpi"><b>${fmt(S.me.habs)}</b><span>habs</span></div>
      <div class="kpi"><b>${garden ? garden.fights + ' / ' + garden.max_fights : '?'}</b><span>combats restants</span></div>
      <div class="kpi"><b>${pct(S.me.victories, total)} %</b><span>${fmt(S.me.victories)} V · ${fmt(S.me.draws)} N · ${fmt(S.me.defeats)} D</span></div>
      <div class="kpi"><b>${S.me.team ? esc(S.me.team.name) : '—'}</b><span>équipe</span></div>
    </div>
    <div class="grid">${leeks.map(l => `
      <a class="card leekcard" href="#/leek/${l.id}">
        <h2>${esc(l.name)}</h2>
        <div class="muted">niveau ${l.level} · talent ${l.talent}${l.capital ? ` · <b style="color:var(--warn)">${l.capital} capital</b>` : ''}</div>
        <div class="muted">IA : ${esc(l.ai_path || '—')}</div>
        <div class="row" style="margin-top:8px;font-size:12px">
          ${['life', 'strength', 'wisdom', 'agility', 'resistance', 'science', 'magic', 'tp', 'mp'].map(s => `<span>${STAT_FR[s]} <b>${l['total_' + s]}</b></span>`).join('')}
        </div>
      </a>`).join('')}
    </div>
    <div class="card" style="margin-top:16px">
      <h2>Talent de l'éleveur</h2>
      ${lineChart([{ values: S.me.talent_history_long || [], color: COLORS[0] }], { labels: ['il y a 30 j', "aujourd'hui"] })}
    </div>`
}

async function viewLeeks() {
  app().innerHTML = `<h1>Poireaux</h1><div class="grid">${Object.values(S.me.leeks).map(l => `
    <a class="card leekcard" href="#/leek/${l.id}"><h2>${esc(l.name)}</h2><div class="muted">niveau ${l.level} · talent ${l.talent} · IA ${esc(l.ai_path || '—')}</div></a>`).join('')}</div>`
}

async function viewLeek(id) {
  app().innerHTML = '<p class="muted">Chargement du poireau…</p>'
  const [l] = await Promise.all([loadLeek(id), loadTree(), S.me ? null : loadMe()])
  const files = (S.tree.files || []).filter(f => !f.scenario).map(f => f.path).sort()
  const weapons = l.weapons || [], chips = l.chips || [], comps = l.components || []
  const equippedWeapon = new Set(weapons.map(w => w.template)), equippedChip = new Set(chips.map(c => c.template))
  const inv = (list, equipped) => (list || []).filter(x => x.quantity > 0)
    .sort((a, b) => (S.gd.items[a.template]?.level || 0) - (S.gd.items[b.template]?.level || 0))
    .map(x => ({ ...x, dup: equipped && equipped.has(x.template), tooHigh: (S.gd.items[x.template]?.level || 0) > l.level }))
  const card = (x, kind, cls, action) => `<div class="item ${kind} ${cls}" data-tip="${x.template}" data-act="${action}" data-id="${x.id}" data-tpl="${x.template}">
      ${x.quantity > 1 ? `<span class="q">×${x.quantity}</span>` : ''}<img src="${itemImg(x.template)}" alt="" loading="lazy"><div class="n">${esc(itemName(x.template))}</div></div>`
  const invCard = (x, kind, action) => card(x, kind, (x.dup || x.tooHigh) ? 'locked' : '', (x.dup || x.tooHigh) ? '' : action)
  const statRows = STATS.map(s => `<tr><td>${STAT_FR[s]}</td><td class="num">${l[s]}</td><td class="num">${l['total_' + s] !== l[s] ? (l['total_' + s] > l[s] ? '+' : '') + (l['total_' + s] - l[s]) : ''}</td><td class="num"><b>${l['total_' + s]}</b></td></tr>`).join('')
  const freeSlots = comps.map((c, i) => c ? null : i).filter(i => i !== null)

  app().innerHTML = `
    <div class="row"><h1 style="margin:0">${esc(l.name)}</h1><span class="muted">niveau ${l.level} · talent ${l.talent} · ${l.victories}V ${l.draws}N ${l.defeats}D</span>
      <span class="spacer"></span><a href="${LW}/leek/${l.id}" target="_blank" rel="noopener">voir sur leekwars.com ↗</a></div>
    <div class="cols" style="margin-top:16px">
      <div class="card">
        <h2>Caractéristiques</h2>
        <table class="stats-table"><tr><th></th><th class="num">base</th><th class="num">bonus</th><th class="num">total</th></tr>${statRows}</table>
        ${l.capital ? `<p style="color:var(--warn)">${l.capital} points de capital à dépenser — <a href="${LW}/leek/${l.id}" target="_blank" rel="noopener">répartir sur le site</a></p>` : ''}
      </div>
      <div class="card">
        <h2>Intelligence artificielle</h2>
        <div class="row"><select id="ai-select">${files.map(p => `<option ${l.ai && l.ai.path === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>
          <button class="primary" id="ai-set">Assigner</button>
          ${l.ai ? `<a href="#/ai/${encodeURIComponent(l.ai.path)}">ouvrir ${esc(l.ai.path)}</a>` : '<span class="muted">aucune IA</span>'}</div>
        ${l.ai ? `<p class="muted">${l.ai.total_lines || '?'} lignes · ${l.ai.valid ? 'valide' : '<span style="color:var(--loss)">invalide</span>'}</p>` : ''}
        <h3>Talent</h3>
        ${lineChart([{ values: l.talent_history_long || [], color: COLORS[1] }], { h: 120, labels: ['il y a 30 j', "aujourd'hui"] })}
      </div>
    </div>
    <div class="card" style="margin-top:16px">
      <h2>Kits <span class="muted">tools/kits.json</span></h2>
      <div class="row"><select id="kit-select"><option value="">— choisir un kit —</option></select>
        <button id="kit-apply" class="primary" disabled>Appliquer le kit</button>
        <button id="kit-save" title="Ajoute les armes et puces actuelles de ce poireau à tools/kits.json">Enregistrer l'équipement actuel comme kit</button>
        <label class="row muted" title="Retirer aussi les objets hors kit quand le kit ne peut pas être complété (emplacements laissés vides)"><input type="checkbox" id="kit-exact" style="width:auto;margin:0"> kit exact</label></div>
      <div id="kit-preview" style="margin-top:10px"></div>
    </div>
    <div class="card" style="margin-top:16px">
      <h2>Armes équipées <span class="muted">${weapons.length} / ${l.max_weapons}</span></h2>
      <div class="slot-hint">Cliquer sur un objet équipé pour le retirer, sur un objet de l'inventaire pour l'équiper.</div>
      <div class="items">${weapons.map(w => card(w, 'weapon', 'equipped', 'rm-weapon')).join('') || '<span class="muted">aucune</span>'}</div>
      <h3>Inventaire</h3><div class="items">${inv(S.me.weapons, equippedWeapon).map(w => invCard(w, 'weapon', 'add-weapon')).join('') || '<span class="muted">vide</span>'}</div>
    </div>
    <div class="card" style="margin-top:16px">
      <h2>Puces équipées <span class="muted">${chips.length} / ${l.max_chips}</span></h2>
      <div class="items">${chips.map(c => card(c, 'chip', 'equipped', 'rm-chip')).join('') || '<span class="muted">aucune</span>'}</div>
      <h3>Inventaire</h3><div class="items">${inv(S.me.chips, equippedChip).map(c => invCard(c, 'chip', 'add-chip')).join('') || '<span class="muted">vide</span>'}</div>
    </div>
    <div class="card" style="margin-top:16px">
      <h2>Composants</h2>
      <div class="slot-hint">Les composants de récupération (cœurs / RAM) occupent 2 emplacements. Un composant ajouté va dans le premier emplacement libre.</div>
      <div class="items">${comps.map((c, i) => c ? card(c, 'component', 'equipped', 'rm-comp') : `<div class="item empty">emplacement ${i + 1}</div>`).join('')}</div>
      <h3>Inventaire</h3><div class="items">${inv(S.me.components).map(c => card(c, 'component', freeSlots.length ? '' : 'locked', freeSlots.length ? 'add-comp' : '')).join('') || '<span class="muted">vide</span>'}</div>
    </div>`

  setupKits(l, () => viewLeek(id))
  $('#ai-set').onclick = async () => {
    const path = $('#ai-select').value
    try { await api.post('leek/set-ai', { leek_id: l.id, ai_path: path }); toast(`IA ${path} assignée à ${l.name}`); await loadMe(); viewLeek(id) } catch (e) { toast('Échec : ' + e.message, true) }
  }
  app().querySelectorAll('[data-act]').forEach(el => el.addEventListener('click', async () => {
    const act = el.dataset.act, oid = +el.dataset.id, name = itemName(+el.dataset.tpl)
    if (!act) return
    const ops = {
      'add-weapon': () => api.post('leek/add-weapon', { leek_id: l.id, weapon_id: oid }),
      'rm-weapon': () => api.del('leek/remove-weapon', { weapon_id: oid }),
      'add-chip': () => api.post('leek/add-chip', { leek_id: l.id, chip_id: oid }),
      'rm-chip': () => api.del('leek/remove-chip', { chip_id: oid }),
      'add-comp': () => api.post('leek/add-component', { leek_id: l.id, component_id: oid, index: freeSlots[0] }),
      'rm-comp': () => api.del('leek/remove-component', { component_id: oid }),
    }
    const verb = act.startsWith('rm') ? 'Retirer' : 'Équiper'
    if (!confirm(`${verb} ${name} ${act.startsWith('rm') ? 'de' : 'sur'} ${l.name} ?`)) return
    el.style.opacity = .4
    try { await ops[act](); toast(`${name} : ${verb.toLowerCase()} ✓`); await loadMe(); viewLeek(id) } catch (e) { el.style.opacity = 1; toast(`${verb} ${name} : ${e.message}`, true) }
  }))
}

/* ----- kits : appliquer un équipement complet en un clic ----- */
const kitKey = (type, template) => itemName(template)  // nom sans préfixe, comme dans kits.json
async function loadKits(force) {
  if (!S.kits || force) S.kits = await call('GET', '/local/kits')
  return S.kits
}
// Où sont équipés les objets absents de l'inventaire : { 'w:laser': ['sebo', …] }
async function equippedElsewhere(exceptId) {
  const where = {}
  for (const lid of Object.keys(S.me.leeks).map(Number).filter(i => i !== exceptId)) {
    const o = await loadLeek(lid)  // relu à chaque fois : l'équipement a pu changer
    for (const w of o.weapons || []) (where['w:' + kitKey(1, w.template)] ||= []).push(o.name)
    for (const c of o.chips || []) (where['c:' + kitKey(2, c.template)] ||= []).push(o.name)
  }
  return where
}
// Différence entre l'équipement du poireau et le kit.
// exact = false : si le kit ne peut pas être complété pour un type (objet absent, niveau, place),
// on ne retire que ce qu'il faut pour faire de la place aux ajouts, pour ne pas laisser d'emplacement vide.
function kitPlan(l, kit, exact) {
  const plan = { rm: [], add: [], missing: [], tooHigh: [], keep: 0, over: [], kept: [] }
  for (const [type, eq, want, inv, max] of [
    ['w', l.weapons || [], kit.weapons || [], S.me.weapons || [], l.max_weapons],
    ['c', l.chips || [], kit.chips || [], S.me.chips || [], l.max_chips],
  ]) {
    const wantSet = new Set(want)
    const have = new Set(eq.map(x => kitKey(type, x.template)))
    const extras = eq.filter(x => !wantSet.has(kitKey(type, x.template)))
      .map(x => ({ type, id: x.id, template: x.template, name: kitKey(type, x.template) }))
    let count = eq.length - extras.length, adds = 0, incomplete = false
    for (const name of want) {
      if (have.has(name)) { plan.keep++; continue }
      const it = inv.find(x => x.quantity > 0 && kitKey(type, x.template) === name)
      const lvl = it ? (S.gd.items[it.template] || {}).level : 0
      if (!it) { plan.missing.push({ type, name }); incomplete = true }
      else if (lvl > l.level) { plan.tooHigh.push({ type, name, lvl }); incomplete = true }
      else if (count >= max) { plan.over.push({ type, name }); incomplete = true }
      else { plan.add.push({ type, template: it.template, name }); count++; adds++ }
    }
    const nRm = exact || !incomplete ? extras.length : Math.max(0, adds - (max - eq.length))
    plan.rm.push(...extras.slice(0, nRm))
    plan.kept.push(...extras.slice(nRm))
  }
  return plan
}
async function saveKit(l, kits) {
  const name = prompt(`Nom du kit (lettres, chiffres, _ et -) :\nIl contiendra les ${(l.weapons || []).length} armes et ${(l.chips || []).length} puces actuelles de ${l.name}.`, 'kit_' + l.name)
  if (!name) return false
  const kit = { weapons: (l.weapons || []).map(w => kitKey('w', w.template)), chips: (l.chips || []).map(c => kitKey('c', c.template)) }
  const send = overwrite => call('POST', '/local/kits', { name: name.trim(), kit, overwrite })
  try { await send(false) } catch (e) {
    if (e.status !== 409) { toast('Enregistrement du kit : ' + e.message, true); return false }
    if (!confirm(`Le kit « ${name} » existe déjà dans kits.json. Le remplacer ?`)) return false
    try { await send(true) } catch (e2) { toast('Enregistrement du kit : ' + e2.message, true); return false }
  }
  toast(`Kit « ${name.trim()} » enregistré dans tools/kits.json`)
  await loadKits(true)
  return true
}
async function setupKits(l, refresh) {
  const sel = $('#kit-select'), btn = $('#kit-apply'), box = $('#kit-preview')
  $('#kit-save').onclick = async () => { if (await saveKit(l)) refresh() }
  let kits
  try { kits = await loadKits() } catch (e) { box.innerHTML = `<span class="muted">kits.json illisible : ${esc(e.message)}</span>`; return }
  if (!Object.keys(kits).length) { box.innerHTML = '<span class="muted">Aucun kit dans tools/kits.json.</span>'; return }
  sel.innerHTML += Object.keys(kits).map(k => `<option>${esc(k)}</option>`).join('')
  const typeFr = t => t === 'w' ? 'arme' : 'puce'
  const chipsOf = (list, cls) => list.map(x => `<span class="badge ${cls}" style="margin:2px">${esc(x.name)}${x.lvl ? ' (niv. ' + x.lvl + ')' : ''}${x.where ? ' — sur ' + esc(x.where) : ''}</span>`).join('')
  let plan = null
  $('#kit-exact').onchange = () => sel.onchange()
  sel.onchange = async () => {
    btn.disabled = true; box.innerHTML = ''
    if (!sel.value) return
    box.innerHTML = '<span class="muted">Calcul…</span>'
    plan = kitPlan(l, kits[sel.value], $('#kit-exact').checked)
    if (plan.missing.length) {
      const where = await equippedElsewhere(l.id)
      for (const m of plan.missing) m.where = (where[m.type + ':' + m.name] || []).join(', ')
    }
    const nothing = !plan.rm.length && !plan.add.length
    box.innerHTML = `
      ${nothing ? `<p style="color:var(--win)">${esc(l.name)} porte déjà ce kit${plan.missing.length ? ' (au mieux)' : ''}.</p>` : ''}
      ${plan.rm.length ? `<div><b>À retirer (${plan.rm.length})</b> ${chipsOf(plan.rm, 'defeat')}</div>` : ''}
      ${plan.add.length ? `<div style="margin-top:6px"><b>À équiper (${plan.add.length})</b> ${chipsOf(plan.add, 'win')}</div>` : ''}
      ${plan.missing.length ? `<div style="margin-top:6px"><b>Absents de l'inventaire (${plan.missing.length})</b> ${chipsOf(plan.missing, 'draw')}
        <div class="muted">Retire-les d'abord de l'autre poireau, ou achète-les.</div></div>` : ''}
      ${plan.kept.length ? `<div style="margin-top:6px"><b>Gardés faute de remplaçant (${plan.kept.length})</b> ${chipsOf(plan.kept, 'draw')}
        <div class="muted">Coche « kit exact » pour les retirer quand même.</div></div>` : ''}
      ${plan.tooHigh.length ? `<div style="margin-top:6px"><b>Niveau trop élevé</b> ${chipsOf(plan.tooHigh, 'draw')}</div>` : ''}
      ${plan.over.length ? `<div style="margin-top:6px"><b>Plus de place</b> ${chipsOf(plan.over, 'draw')}</div>` : ''}
      <div class="muted" style="margin-top:6px">${plan.keep} objet(s) déjà en place.</div>`
    btn.disabled = nothing
  }
  btn.onclick = async () => {
    if (!plan) return
    const warn = plan.missing.length + plan.tooHigh.length + plan.over.length
    if (!confirm(`Appliquer le kit ${sel.value} à ${l.name} ?\n\n${plan.rm.length} retrait(s), ${plan.add.length} ajout(s)` +
      (warn ? `\n${warn} objet(s) du kit ne pourront pas être équipés.` : ''))) return
    btn.disabled = true; sel.disabled = true
    const errors = []
    let done = 0
    const step = () => { box.innerHTML = `<span class="muted">Application… ${done} / ${plan.rm.length + plan.add.length}</span>` }
    step()
    // 1) retraits : libèrent les emplacements et remettent les objets dans l'inventaire
    for (const r of plan.rm) {
      try { await (r.type === 'w' ? api.del('leek/remove-weapon', { weapon_id: r.id }) : api.del('leek/remove-chip', { chip_id: r.id })) } catch (e) { errors.push(`retrait ${r.name} : ${e.message}`) }
      done++; step()
    }
    // 2) ajouts : identifiants d'inventaire relus après les retraits
    await loadMe()
    for (const a of plan.add) {
      const inv = (a.type === 'w' ? S.me.weapons : S.me.chips) || []
      const it = inv.find(x => x.quantity > 0 && x.template === a.template)
      try {
        if (!it) throw new Error('plus dans l\'inventaire')
        await (a.type === 'w' ? api.post('leek/add-weapon', { leek_id: l.id, weapon_id: it.id }) : api.post('leek/add-chip', { leek_id: l.id, chip_id: it.id }))
        it.quantity--
      } catch (e) { errors.push(`ajout ${a.name} : ${e.message}`) }
      done++; step()
    }
    await loadMe()
    if (errors.length) toast(`Kit ${sel.value} appliqué avec ${errors.length} erreur(s) :\n` + errors.join('\n'), true)
    else toast(`Kit ${sel.value} appliqué à ${l.name} ✓`)
    refresh()
  }
}

/* ----- éditeur d'IA ----- */
async function loadErrors() {
  if (!S.errors) { try { S.errors = await call('GET', '/local/errors') } catch { S.errors = {} } }
  return S.errors
}
function problemText(p) {
  const code = p[6], params = p[7] || []
  let msg = S.errors && S.errors[code]
  if (!msg) return 'erreur ' + code + (params.length ? ' (' + params.join(', ') + ')' : '')
  return msg.replace(/\{(\d+)\}/g, (_, i) => params[i] ?? '')
}

async function viewAI(path) {
  const tree = await loadTree(true)
  const files = (tree.files || []).slice().sort((a, b) => a.path.localeCompare(b.path))
  const usedBy = p => Object.values(S.me.leeks).filter(l => l.ai_path === p).map(l => l.name)
  app().innerHTML = `
    <div class="editor-wrap">
      <div class="card filelist"><h2>Fichiers</h2>
        ${files.map(f => `<a href="#/ai/${encodeURIComponent(f.path)}" class="${f.path === path ? 'active' : ''} ${f.valid === false ? 'invalid' : ''}" title="${f.total_lines || '?'} lignes">${esc(f.path)}${usedBy(f.path).length ? ' <span class="muted">●</span>' : ''}</a>`).join('')}
        <div style="margin-top:10px"><button id="ai-new">+ Nouveau fichier</button></div>
      </div>
      <div>${path ? `
        <div class="row" style="margin-bottom:10px"><h2 style="margin:0">${esc(path)}</h2>
          <span class="muted">${usedBy(path).length ? 'utilisée par ' + usedBy(path).map(esc).join(', ') : ''}</span>
          <span class="spacer"></span><span id="ai-state" class="muted"></span>
          <button class="primary" id="ai-save">Sauvegarder (Ctrl+S)</button></div>
        <div id="ai-editor"></div><div class="problems" id="ai-problems"></div>` : '<div class="card muted">Choisis un fichier à gauche.</div>'}
      </div>
    </div>`
  $('#ai-new').onclick = async () => {
    const p = prompt('Chemin du nouveau fichier (ex. Tests/MonIA) :')
    if (!p) return
    try { await api.post('ai/write', { path: p, code: '// ' + p + '\n' }); location.hash = '#/ai/' + encodeURIComponent(p) } catch (e) { toast(e.message, true) }
  }
  if (!path) return
  loadErrors()
  const data = await api.post('ai/read', { path })
  const code = data.code ?? (data.ai && data.ai.code) ?? ''
  const host = $('#ai-editor')
  let getCode, markLines
  if (window.CodeMirror) {
    const cm = CodeMirror(host, { value: code, mode: 'javascript', theme: 'material-darker', lineNumbers: true, matchBrackets: true, indentUnit: 4, tabSize: 4, indentWithTabs: true })
    getCode = () => cm.getValue()
    let marked = []
    markLines = lines => { marked.forEach(n => cm.removeLineClass(n, 'background', 'cm-err-line')); marked = lines.map(n => cm.addLineClass(n - 1, 'background', 'cm-err-line')) }
    cm.on('change', () => { $('#ai-state').textContent = 'modifié' })
    S.editor = cm
    S.gotoLine = n => { cm.setCursor(n - 1, 0); cm.scrollIntoView(null, 200); cm.focus() }
  } else {
    host.innerHTML = '<textarea class="code" spellcheck="false"></textarea>'
    const ta = $('textarea', host); ta.value = code
    getCode = () => ta.value; markLines = () => {}
    S.gotoLine = () => {}
  }
  const save = async () => {
    $('#ai-state').textContent = 'sauvegarde…'
    try {
      const r = await api.post('ai/write', { path, code: getCode() })
      const res = r.result || {}
      const problems = Object.values(res).flatMap(e => e.problems || [])
      await loadErrors()
      const own = problems.filter(p => !p[1] || p[1] === path || String(path).endsWith(p[1]))
      markLines(own.filter(p => p[0] === 0).map(p => p[2]))
      $('#ai-problems').innerHTML = problems.map(p => `<div class="${p[0] === 0 ? 'err' : 'warn'}"><a href="javascript:void 0" data-line="${p[2]}">${esc(p[1] || path)}:${p[2]}</a> — ${esc(problemText(p))}</div>`).join('')
      $('#ai-problems').querySelectorAll('[data-line]').forEach(a => a.onclick = () => S.gotoLine(+a.dataset.line))
      const errs = problems.filter(p => p[0] === 0).length, warns = problems.filter(p => p[0] === 1).length
      $('#ai-state').textContent = errs ? `${errs} erreur(s)` : `sauvegardé ✓${warns ? ' · ' + warns + ' avertissement(s)' : ''}`
      toast(errs ? `${path} sauvegardé avec ${errs} erreur(s)` : `${path} sauvegardé`, !!errs)
    } catch (e) { $('#ai-state').textContent = 'échec'; toast('Sauvegarde : ' + e.message, true) }
  }
  $('#ai-save').onclick = save
  S.saveAI = save
}
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key === 's' && location.hash.startsWith('#/ai/') && S.saveAI) { e.preventDefault(); S.saveAI() }
})

/* ----- historique et statistiques ----- */
async function history(kind, id) {
  const key = kind + id
  if (!S.histCache[key]) S.histCache[key] = (await api.get(`history/get-${kind}-history/${id}`)).fights || []
  return S.histCache[key]
}
function opponentOf(f, kind, id) {
  if (f.type === 1) return f.farmer1 === S.me.id ? f.farmer2_name : f.farmer1_name
  const ids = l => l && typeof l === 'object' ? l.id : l
  const mineIds = kind === 'leek' ? [+id] : Object.keys(S.me.leeks).map(Number)
  const mine1 = (f.leeks1 || []).some(l => mineIds.includes(ids(l)))
  if (f.type === 2 && f.team1_name) return mine1 ? f.team2_name : f.team1_name
  const other = (mine1 ? f.leeks2 : f.leeks1) || []
  const names = other.map(l => (l && l.name) || null).filter(Boolean)
  return names.length ? names.join(', ') : (FIGHT_TYPE[f.type] || '?')
}
function agg(list, keyFn) {
  const m = {}
  for (const f of list) {
    const k = keyFn(f)
    const s = m[k] || (m[k] = { key: k, win: 0, draw: 0, defeat: 0, n: 0 })
    s[f.result] = (s[f.result] || 0) + 1
    s.n++
  }
  return Object.values(m)
}

async function viewFights(q) {
  const who = q.get('who') || 'farmer'
  const type = q.get('type') || 'all'
  const page = +(q.get('page') || 0)
  const [kind, id] = who === 'farmer' ? ['farmer', S.me.id] : ['leek', who]
  app().innerHTML = '<p class="muted">Chargement de l\'historique…</p>'
  let fights = await history(kind, id)
  if (type !== 'all') fights = fights.filter(f => String(f.type) === type)
  const tot = agg(fights, () => 'all')[0] || { win: 0, draw: 0, defeat: 0, n: 0 }
  const byDay = agg(fights, f => day(f.date)).sort((a, b) => a.key.localeCompare(b.key)).map(r => ({ ...r, label: r.key.slice(5) }))
  const byType = agg(fights, f => FIGHT_TYPE[f.type] + ' · ' + FIGHT_CTX[f.context]).sort((a, b) => b.n - a.n)
  const byOpp = agg(fights, f => opponentOf(f, kind, id)).sort((a, b) => b.n - a.n).slice(0, 15)
  const avgDur = fights.length ? (fights.reduce((s, f) => s + (f.duration || 0), 0) / fights.length).toFixed(1) : 0
  const long = fights.filter(f => f.duration >= 60).length
  const per = 30, shown = fights.slice(page * per, page * per + per)
  const link = (o) => '#/fights?' + new URLSearchParams({ who, type, page, ...o })
  const tbl = rows => `<table><tr><th></th><th class="num">combats</th><th class="num">V</th><th class="num">N</th><th class="num">D</th><th class="num">%V</th><th style="width:30%"></th></tr>
    ${rows.map(r => `<tr><td>${esc(r.key)}</td><td class="num">${r.n}</td><td class="num">${r.win}</td><td class="num">${r.draw}</td><td class="num">${r.defeat}</td><td class="num">${pct(r.win, r.n)}</td><td>${wdlBar(r)}</td></tr>`).join('')}</table>`

  app().innerHTML = `
    <h1>Combats</h1>
    <div class="filters">
      <select id="f-who"><option value="farmer">Éleveur (tous)</option>${Object.values(S.me.leeks).map(l => `<option value="${l.id}" ${who == l.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select>
      <select id="f-type"><option value="all">Tous les types</option>${Object.entries(FIGHT_TYPE).map(([k, v]) => `<option value="${k}" ${type === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <span class="muted">${fights.length} combats récents (l'historique du site est limité)</span>
    </div>
    <div class="kpis">
      <div class="kpi"><b>${pct(tot.win, tot.n)} %</b><span>victoires</span></div>
      <div class="kpi"><b>${tot.win} / ${tot.draw} / ${tot.defeat}</b><span>V / N / D</span></div>
      <div class="kpi"><b>${avgDur}</b><span>tours en moyenne</span></div>
      <div class="kpi"><b>${long}</b><span>combats ≥ 60 tours</span></div>
    </div>
    <div class="card"><h2>Par jour</h2>${stackedBars(byDay)}
      <div class="legend"><span><i style="background:var(--win)"></i>victoire</span><span><i style="background:var(--draw)"></i>nul</span><span><i style="background:var(--loss)"></i>défaite</span></div></div>
    <div class="cols" style="margin-top:16px">
      <div class="card"><h2>Par type</h2>${tbl(byType)}</div>
      <div class="card"><h2>Adversaires les plus fréquents</h2>${tbl(byOpp)}</div>
    </div>
    <div class="card" style="margin-top:16px"><h2>Derniers combats</h2>
      <table><tr><th>date</th><th>type</th><th>adversaire</th><th class="num">tours</th><th>résultat</th><th></th></tr>
      ${shown.map(f => `<tr><td>${date(f.date)}</td><td>${FIGHT_TYPE[f.type]} <span class="muted">${FIGHT_CTX[f.context] || ''}</span></td><td>${esc(opponentOf(f, kind, id))}</td><td class="num">${f.duration}</td>
        <td><span class="badge ${f.result}">${RESULT_FR[f.result] || f.result}</span></td>
        <td><a href="#/fight/${f.id}">analyse</a> · <a href="${LW}/fight/${f.id}" target="_blank" rel="noopener">revoir ↗</a></td></tr>`).join('')}</table>
      <div class="pager">${page > 0 ? `<a href="${link({ page: page - 1 })}">← plus récents</a>` : ''}<span class="muted">page ${page + 1} / ${Math.max(1, Math.ceil(fights.length / per))}</span>${(page + 1) * per < fights.length ? `<a href="${link({ page: page + 1 })}">plus anciens →</a>` : ''}</div>
    </div>`
  $('#f-who').onchange = e => location.hash = '#/fights?' + new URLSearchParams({ who: e.target.value, type })
  $('#f-type').onchange = e => location.hash = '#/fights?' + new URLSearchParams({ who, type: e.target.value })
}

/* ----- analyse d'un combat (à partir des actions du replay) ----- */
function analyseFight(data) {
  const ents = {}
  for (const l of data.leeks) ents[l.id] = { id: l.id, name: l.name, team: l.team, summon: l.summon, farmer: l.farmer, life: l.life, dealt: 0, taken: 0, healed: 0, uses: {}, byItem: {}, turns: 0, moves: 0, dead: false }
  let cur = null, weapon = {}, lastItem = null, turn = 0
  const add = (o, k, v) => { o[k] = (o[k] || 0) + v }
  for (const a of data.actions) {
    const t = a[0]
    if (t === 6) { turn = a[1]; lastItem = null }
    else if (t === 7) { cur = a[1]; lastItem = null; if (ents[cur]) ents[cur].turns++ }
    else if (t === 8) { lastItem = null }
    else if (t === 13) { weapon[cur] = a[1] }
    else if (t === 3) { weapon[cur] = a[2] }
    else if (t === 16 || t === 1) { lastItem = 'w' + (weapon[cur] ?? '?'); if (ents[cur]) add(ents[cur].uses, lastItem, 1) }
    else if (t === 12) { lastItem = 'c' + a[1]; if (ents[cur]) add(ents[cur].uses, lastItem, 1) }
    else if (t === 2) { lastItem = 'c' + a[3]; if (ents[cur]) add(ents[cur].uses, lastItem, 1) }
    else if (t === 10) { if (ents[a[1]]) ents[a[1]].moves += (a[3] || []).length }
    else if (t === 101 || t === 108 || t === 109 || t === 110 || t === 111) {
      const target = ents[a[1]], v = a[2] || 0
      if (target) target.taken += v
      // attribution : dégâts directs au lanceur courant ; poison / effets à part
      const src = ents[cur]
      if (src && target && src.team !== target.team) {
        src.dealt += v
        add(src.byItem, t === 110 ? 'poison' : t === 108 ? 'renvoi' : (lastItem || 'effets'), v)
      }
    }
    else if (t === 103) { const src = ents[cur]; if (src) src.healed += a[2] || 0 }
    else if (t === 5) { if (ents[a[1]]) ents[a[1]].dead = true }
  }
  return { ents: Object.values(ents), turns: turn }
}
function itemLabel(k) {
  if (k[0] === 'w') { const w = S.gd.weapons[k.slice(1)]; return w ? w.name : 'arme ' + k.slice(1) }  // id d'arme (≠ id d'objet)
  if (k[0] === 'c') { const c = Object.values(S.gd.chips).find(c => c.template === +k.slice(1)); return c ? c.name : 'puce ' + k.slice(1) }  // modèle de puce (≠ id d'objet)
  return k
}

async function viewFight(id) {
  app().innerHTML = '<p class="muted">Chargement du combat…</p>'
  const r = await api.get('fight/get/' + id)
  const f = r.fight || r
  if (!f.data) { app().innerHTML = '<p class="muted">Combat pas encore terminé.</p>'; return }
  const { ents, turns } = analyseFight(f.data)
  const myTeam = (ents.find(e => e.farmer === S.me.id) || {}).team
  const win = f.winner === 0 ? 'draw' : f.winner === myTeam ? 'win' : 'defeat'
  const teams = [myTeam, myTeam === 1 ? 2 : 1]
  const rows = ents.filter(e => !e.summon || e.dealt || e.healed)
  const maxDealt = Math.max(1, ...rows.map(e => e.dealt))
  app().innerHTML = `
    <div class="row"><h1 style="margin:0">Combat ${id}</h1><span class="badge ${win}">${RESULT_FR[win]}</span>
      <span class="muted">${FIGHT_TYPE[f.type]} · ${turns} tours · ${date(f.date)}</span><span class="spacer"></span>
      <a href="${LW}/fight/${id}" target="_blank" rel="noopener">revoir le combat ↗</a></div>
    <p class="muted">Chiffres reconstruits à partir des actions du replay : les dégâts d'un tour sont attribués au poireau qui joue et au dernier objet utilisé (le poison et les renvois sont comptés à part).</p>
    ${teams.map(tm => `<div class="card" style="margin-top:16px"><h2>${tm === myTeam ? 'Mon équipe' : 'Adversaires'}</h2>
      <table><tr><th>entité</th><th class="num">vie</th><th class="num">dégâts infligés</th><th style="width:22%"></th><th class="num">dégâts reçus</th><th class="num">soins</th><th class="num">tours</th><th class="num">cases</th><th>détail par objet</th></tr>
      ${rows.filter(e => e.team === tm).map(e => `<tr><td>${esc(e.name)}${e.summon ? ' <span class="muted">(bulbe)</span>' : ''}${e.dead ? ' 💀' : ''}</td><td class="num">${fmt(e.life)}</td><td class="num">${fmt(e.dealt)}</td>
        <td><div class="bar"><div style="width:${100 * e.dealt / maxDealt}%;background:${tm === myTeam ? 'var(--win)' : 'var(--loss)'}"></div></div></td>
        <td class="num">${fmt(e.taken)}</td><td class="num">${fmt(e.healed)}</td><td class="num">${e.turns}</td><td class="num">${e.moves}</td>
        <td style="font-size:12px">${Object.entries(e.byItem).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(itemLabel(k))} ${fmt(v)}`).join(' · ')}
          <div class="muted">${Object.entries(e.uses).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(itemLabel(k))}×${v}`).join(' ')}</div></td></tr>`).join('')}
      </table></div>`).join('')}`
}

/* ----- potager ----- */
async function waitFight(id) {
  for (let i = 0; i < 40; i++) {
    const r = await api.get('fight/get/' + id)
    const f = r.fight || r
    if (f.status === 2) return f
    await new Promise(res => setTimeout(res, 2000))
  }
  return null
}

async function viewGarden() {
  const g = (await api.get('garden/get')).garden
  app().innerHTML = `
    <h1>Potager</h1>
    <div class="kpis"><div class="kpi"><b id="g-left">${g.fights} / ${g.max_fights}</b><span>combats restants aujourd'hui</span></div></div>
    <p class="muted">Ces combats sont de vrais combats classés : ils consomment les combats du jour et font varier le talent.</p>
    <div class="cols">
      <div class="card"><h2>Combat solo</h2>
        <div class="row"><select id="g-leek">${Object.values(S.me.leeks).map(l => `<option value="${l.id}">${esc(l.name)} (talent ${l.talent})</option>`).join('')}</select>
          <button id="g-solo-load">Voir les adversaires</button></div>
        <div id="g-solo-opps" style="margin-top:10px"></div></div>
      <div class="card"><h2>Combat d'éleveur</h2>
        <button id="g-farmer-load">Voir les adversaires</button>
        <div id="g-farmer-opps" style="margin-top:10px"></div></div>
    </div>
    <div class="card" style="margin-top:16px"><h2>Combats lancés depuis cette page</h2><table id="g-log"><tr><th>combat</th><th>adversaire</th><th>résultat</th></tr></table></div>`
  const launched = async (fightId, opp) => {
    const tr = document.createElement('tr')
    tr.innerHTML = `<td><a href="#/fight/${fightId}">${fightId}</a></td><td>${esc(opp)}</td><td class="muted">en cours…</td>`
    $('#g-log').appendChild(tr)
    const g2 = (await api.get('garden/get')).garden; $('#g-left').textContent = `${g2.fights} / ${g2.max_fights}`
    const f = await waitFight(fightId)
    if (!f) return
    const myTeam = (f.leeks1 || []).some(l => l.farmer === S.me.id) ? 1 : 2
    const res = f.winner === 0 ? 'draw' : f.winner === myTeam ? 'win' : 'defeat'
    tr.lastElementChild.innerHTML = `<span class="badge ${res}">${RESULT_FR[res]}</span>`
    S.histCache = {}
  }
  const oppTable = (opps, onFight) => {
    const div = document.createElement('div')
    div.innerHTML = `<table>${opps.map((o, i) => `<tr><td>${esc(o.name)}</td><td class="muted">niv. ${o.level ?? o.total_level ?? '?'}</td><td class="num">talent ${o.talent}</td><td><button data-i="${i}" class="primary">Combattre</button></td></tr>`).join('')}</table>`
    div.querySelectorAll('button').forEach(b => b.onclick = async () => {
      b.disabled = true
      try { const r = await onFight(opps[+b.dataset.i]); launched(r.fight, opps[+b.dataset.i].name) } catch (e) { toast(e.message, true); b.disabled = false }
    })
    return div
  }
  $('#g-solo-load').onclick = async () => {
    const lid = +$('#g-leek').value
    const opps = (await api.get('garden/get-leek-opponents/' + lid)).opponents || []
    const box = $('#g-solo-opps'); box.innerHTML = ''
    box.appendChild(oppTable(opps, o => api.post('garden/start-solo-fight', { leek_id: lid, target_id: o.id })))
  }
  $('#g-farmer-load').onclick = async () => {
    const opps = (await api.get('garden/get-farmer-opponents')).opponents || []
    const box = $('#g-farmer-opps'); box.innerHTML = ''
    box.appendChild(oppTable(opps, o => api.post('garden/start-farmer-fight', { target_id: o.id })))
  }
}

/* ---------- connexion ---------- */
function viewLogin(msg) {
  $('#who').innerHTML = ''
  app().innerHTML = `
    <div class="card login"><h2>Connexion à Leek Wars</h2>
      <p class="muted">Le mot de passe est envoyé une seule fois à leekwars.com pour obtenir un jeton ; seul le jeton est conservé.</p>
      ${msg ? `<p style="color:var(--loss)">${esc(msg)}</p>` : ''}
      <form id="login-form"><input name="login" placeholder="Identifiant ou e-mail" autocomplete="username" required>
      <input name="password" type="password" placeholder="Mot de passe" autocomplete="current-password" required>
      <label class="row" style="margin-bottom:10px"><input type="checkbox" name="remember" style="width:auto;margin:0"> Se souvenir de moi sur cet ordinateur</label>
      <button class="primary" style="width:100%">Se connecter</button></form></div>`
  $('#login-form').onsubmit = async e => {
    e.preventDefault()
    const fd = new FormData(e.target)
    try {
      await call('POST', '/local/login', { login: fd.get('login'), password: fd.get('password'), remember: !!fd.get('remember') })
      start()
    } catch (err) { viewLogin(err.message === 'wrong_password' || err.status === 401 ? 'Identifiants refusés (' + err.message + ')' : err.message) }
  }
}

/* ---------- routeur ---------- */
async function route() {
  const [path, qs] = (location.hash.slice(1) || '/').split('?')
  const q = new URLSearchParams(qs || '')
  const parts = path.split('/').filter(Boolean)
  document.querySelectorAll('#nav a').forEach(a => {
    const p = a.getAttribute('href').slice(2)
    a.classList.toggle('active', p ? parts[0] && (parts[0] === p || parts[0] === p.replace(/s$/, '')) : !parts.length)
  })
  S.saveAI = null
  try {
    if (!parts.length) await viewHome()
    else if (parts[0] === 'leeks') await viewLeeks()
    else if (parts[0] === 'leek') await viewLeek(+parts[1])
    else if (parts[0] === 'ai') await viewAI(parts[1] ? decodeURIComponent(parts.slice(1).join('/')) : null)
    else if (parts[0] === 'fights') await viewFights(q)
    else if (parts[0] === 'fight') await viewFight(+parts[1])
    else if (parts[0] === 'garden') await viewGarden()
    else app().innerHTML = '<p>Page inconnue.</p>'
  } catch (e) {
    if (e.status === 401 || e.message === 'not_connected' || e.message === 'wrong_token') return viewLogin('Session expirée, reconnecte-toi.')
    app().innerHTML = `<div class="card"><h2>Erreur</h2><p>${esc(e.message)}</p></div>`
  }
}

async function start() {
  try {
    S.gd = S.gd || await call('GET', '/local/gamedata')
    await loadMe()
  } catch (e) {
    if (e.status === 401 || /connect|token/.test(e.message)) return viewLogin()
    app().innerHTML = `<div class="card"><h2>Impossible de joindre Leek Wars</h2><p>${esc(e.message)}</p></div>`
    return
  }
  route()
}
window.addEventListener('hashchange', route)
start()
