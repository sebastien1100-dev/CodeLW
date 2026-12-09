/** Chef d'orchestre (batcher HWGW).
 *  Prépare la cible (sécurité au minimum, argent au maximum), puis lance des
 *  "batchs" : hack -> weaken -> grow -> weaken qui atterrissent dans cet ordre,
 *  à 50 ms d'écart. Le serveur revient à l'état préparé après chaque batch,
 *  donc on peut en enchaîner des centaines sans jamais le vider.
 *  Usage : killall, puis run batch.js [--target nom] [--reserve 16] [--share 0.25] [--xp 0.3]
 *    --share : part de la RAM prêtée aux factions (réputation), 0 = rien
 *    --xp    : part de la RAM qui fait des weaken en boucle pour l'expérience, 0 = rien
 *  Suivi : la fenêtre s'ouvre toute seule (sinon : tail <pid>)
 *  @param {NS} ns */
const WORKERS = { hack: "w-hack.js", grow: "w-grow.js", weaken: "w-weaken.js", share: "w-share.js", xp: "w-xp.js" };
const SPACER = 50;                 // ms entre deux atterrissages
const HACK_SEC = 0.002, GROW_SEC = 0.004, WEAKEN_SEC = 0.05;
const MAX_BATCHES = 1000;          // par manche, pour limiter le nombre de processus

export async function main(ns) {
  ns.disableLog("ALL");
  ns.ui.openTail();   // ouvre la fenêtre de suivi automatiquement
  const opts = ns.flags([["target", ""], ["reserve", 16], ["share", 0], ["xp", 0]]);
  const forced = opts.target;
  const reserve = Number(opts.reserve);
  const shareFrac = Math.min(0.9, Math.max(0, Number(opts.share)));
  const xpFrac = Math.min(0.9 - shareFrac, Math.max(0, Number(opts.xp)));
  const ram = {};
  for (const [k, f] of Object.entries(WORKERS)) ram[k] = ns.getScriptRam(f, "home");
  let tag = 0;

  // Au démarrage : on nettoie les anciens scripts (hack.js…) sur les autres machines
  for (const h of rootAll(ns)) ns.killall(h);

  while (true) {
    const rooted = rootAll(ns);
    for (const h of rooted) {
      for (const f of Object.values(WORKERS)) if (!ns.fileExists(f, h)) ns.scp(f, h, "home");
    }
    const target = forced || pickTarget(ns, rooted);
    const pool = makePool(ns, [...rooted, "home"], reserve);
    const tW = ns.getWeakenTime(target);

    // 0. Partage : une part de la RAM pour les factions, pendant la durée de la manche
    const all = pool.reduce((s, p) => s + p.free, 0);   // parts calculées sur la RAM libre totale
    if (shareFrac > 0) {
      const want = Math.floor(all * shareFrac / ram.share);
      run(ns, pool, WORKERS.share, want, tW, null, tag++, ram.share);
      ns.print(`PARTAGE : ${want} threads, puissance x${ns.getSharePower().toFixed(3)}`);
    }

    // 0 bis. Expérience : weaken en boucle sur le serveur le plus rentable en exp/s
    if (xpFrac > 0) {
      const xpTarget = pickXpTarget(ns, rooted, target);
      const want = Math.floor(all * xpFrac / ram.xp);
      run(ns, pool, WORKERS.xp, want, xpTarget, tW, tag++, ram.xp);
      ns.print(`EXPÉRIENCE : ${want} threads de weaken sur ${xpTarget} (${ns.format.time(ns.getWeakenTime(xpTarget))} par weaken)`);
    }

    // 1. Préparation tant que la cible n'est pas au min de sécurité / max d'argent
    if (!isPrepped(ns, target)) {
      const t = prepThreads(ns, target, capacity(pool, ram.weaken));
      const tG = ns.getGrowTime(target);
      run(ns, pool, WORKERS.weaken, t.w1, target, 0, tag++, ram.weaken);
      run(ns, pool, WORKERS.grow, t.g, target, tW - tG + SPACER, tag++, ram.grow);
      run(ns, pool, WORKERS.weaken, t.w2, target, 2 * SPACER, tag++, ram.weaken);
      ns.print(`PRÉPA ${target} : weaken ${t.w1} + grow ${t.g} + weaken ${t.w2} | ${ns.format.time(tW)}`);
      await ns.sleep(tW + 3 * SPACER + 500);
      continue;
    }

    // 2. Manche de batchs
    const tH = ns.getHackTime(target), tG = ns.getGrowTime(target);
    const totalRam = pool.reduce((s, p) => s + p.free, 0);
    const plan = bestPlan(ns, target, totalRam, tW, ram);
    if (!plan) { ns.print("Pas assez de RAM pour un batch"); await ns.sleep(5000); continue; }

    let launched = 0;
    for (let k = 0; k < plan.n; k++) {
      const off = k * 4 * SPACER;
      const jobs = [
        [WORKERS.hack, plan.h, tW - tH + off, ram.hack],
        [WORKERS.weaken, plan.w1, SPACER + off, ram.weaken],
        [WORKERS.grow, plan.g, tW - tG + 2 * SPACER + off, ram.grow],
        [WORKERS.weaken, plan.w2, 3 * SPACER + off, ram.weaken],
      ];
      // Un batch part en entier ou pas du tout
      const trial = pool.map(p => ({ ...p }));
      const allocs = jobs.map(([, t, , r]) => allocate(trial, t, r));
      if (allocs.some(a => !a)) break;
      jobs.forEach(([script, , delay], i) => {
        for (const [host, t] of allocs[i]) ns.exec(script, host, t, target, Math.max(0, Math.round(delay)), tag++);
      });
      pool.splice(0, pool.length, ...trial);
      launched++;
    }
    const duration = tW + launched * 4 * SPACER + 500;
    const gain = launched * plan.frac * ns.getServerMaxMoney(target);
    ns.print(`BATCHS ${target} : ${launched} x ${(plan.frac * 100).toFixed(0)} % ` +
      `(H${plan.h} W${plan.w1} G${plan.g} W${plan.w2}) ≈ ${ns.format.money(gain)} en ${ns.format.time(duration)}`);
    const before = ns.getMoneySources().sinceInstall.hacking;
    await ns.sleep(duration);
    const real = ns.getMoneySources().sinceInstall.hacking - before;
    ns.print(`  réel : ${ns.format.money(real)} (${ns.format.money(real / duration * 1000)}/s)`);
  }
}

/** Scanne le réseau, ouvre les ports et NUKE ; renvoie les serveurs rootés (hors home). */
function rootAll(ns) {
  const seen = new Set(["home"]), queue = ["home"], rooted = [];
  const openers = [
    ["BruteSSH.exe", ns.brutessh], ["FTPCrack.exe", ns.ftpcrack],
    ["relaySMTP.exe", ns.relaysmtp], ["HTTPWorm.exe", ns.httpworm],
    ["SQLInject.exe", ns.sqlinject],
  ].filter(([file]) => ns.fileExists(file, "home"));
  while (queue.length) {
    for (const s of ns.scan(queue.shift())) {
      if (seen.has(s)) continue;
      seen.add(s); queue.push(s);
      if (!ns.hasRootAccess(s) && ns.getServerNumPortsRequired(s) <= openers.length) {
        for (const [, open] of openers) open(s);
        ns.nuke(s);
      }
      if (ns.hasRootAccess(s)) rooted.push(s);
    }
  }
  return rooted;
}

function pickTarget(ns, rooted) {
  const level = ns.getHackingLevel();
  let best = 0, target = "n00dles";
  for (const s of rooted) {
    const money = ns.getServerMaxMoney(s);
    if (money <= 0 || ns.getServerRequiredHackingLevel(s) > Math.max(1, level / 2)) continue;
    const score = money * Math.min(ns.getServerGrowth(s), 50) / ns.getServerMinSecurityLevel(s);
    if (score > best) { best = score; target = s; }
  }
  return target;
}

/** Exp d'un thread = 3 + 0,3 x sécurité de base ; on maximise exp / durée du weaken. */
function pickXpTarget(ns, rooted, avoid) {
  let best = -1, xpTarget = "n00dles";
  for (const s of rooted) {
    if (s === avoid || ns.getServerMaxMoney(s) <= 0) continue;
    const score = (3 + 0.3 * ns.getServerBaseSecurityLevel(s)) / ns.getWeakenTime(s);
    if (score > best) { best = score; xpTarget = s; }
  }
  return xpTarget;
}

function isPrepped(ns, t) {
  return ns.getServerSecurityLevel(t) <= ns.getServerMinSecurityLevel(t) + 0.05 &&
    ns.getServerMoneyAvailable(t) >= ns.getServerMaxMoney(t) * 0.99;
}

/** Threads de préparation, réduits si la RAM ne suffit pas (weaken d'abord). */
function prepThreads(ns, target, cap) {
  const max = ns.getServerMaxMoney(target), money = ns.getServerMoneyAvailable(target);
  let w1 = Math.ceil((ns.getServerSecurityLevel(target) - ns.getServerMinSecurityLevel(target)) / WEAKEN_SEC);
  let g = money < max * 0.99 ? Math.ceil(ns.growthAnalyze(target, max / Math.max(money, 1))) : 0;
  let w2 = Math.ceil(g * GROW_SEC / WEAKEN_SEC);
  if (w1 >= cap) return { w1: cap, g: 0, w2: 0 };
  const rest = cap - w1;
  if (g + w2 > rest) {
    g = Math.max(0, Math.floor((rest - 1) / (1 + GROW_SEC / WEAKEN_SEC)));
    w2 = Math.ceil(g * GROW_SEC / WEAKEN_SEC);
  }
  return { w1, g, w2 };
}

/** Teste plusieurs pourcentages de hack et garde celui qui rapporte le plus par seconde. */
function bestPlan(ns, target, totalRam, tW, ram) {
  const max = ns.getServerMaxMoney(target);
  let best = null;
  for (let pct = 2; pct <= 90; pct += 2) {
    const want = pct / 100;
    const exact = ns.hackAnalyzeThreads(target, max * want);
    if (!(exact > 0)) continue;
    const h = Math.max(1, Math.floor(exact));
    const frac = Math.min(0.95, h * want / exact);
    const g = Math.ceil(ns.growthAnalyze(target, 1 / (1 - frac)) * 1.1);
    const w1 = Math.ceil(h * HACK_SEC / WEAKEN_SEC * 1.1);
    const w2 = Math.ceil(g * GROW_SEC / WEAKEN_SEC * 1.1);
    const batchRam = h * ram.hack + (w1 + w2) * ram.weaken + g * ram.grow;
    const n = Math.min(MAX_BATCHES, Math.floor(totalRam * 0.95 / batchRam));
    if (n < 1) continue;
    const rate = n * frac / (tW + n * 4 * SPACER);
    if (!best || rate > best.rate) best = { h, w1, g, w2, n, frac, rate };
  }
  return best;
}

function makePool(ns, hosts, reserve) {
  return hosts.map(h => ({
    h, free: ns.getServerMaxRam(h) - ns.getServerUsedRam(h) - (h === "home" ? reserve : 0),
  })).filter(p => p.free > 0).sort((a, b) => b.free - a.free);
}

function capacity(pool, r) {
  return pool.reduce((s, p) => s + Math.floor(p.free / r), 0);
}

/** Répartit des threads sur le pool (modifié) ; null si ça ne rentre pas. */
function allocate(pool, threads, r) {
  if (threads <= 0) return [];
  if (capacity(pool, r) < threads) return null;
  const out = [];
  for (const p of pool) {
    const t = Math.min(threads, Math.floor(p.free / r));
    if (t <= 0) continue;
    out.push([p.h, t]); p.free -= t * r; threads -= t;
    if (threads <= 0) break;
  }
  return out;
}

/** Lance un job de préparation sur le pool (sans exigence de tout-ou-rien). */
function run(ns, pool, script, threads, target, delay, tag, r) {
  const a = allocate(pool, Math.min(threads, capacity(pool, r)), r) || [];
  const args = delay === null ? [target, tag] : [target, Math.max(0, Math.round(delay)), tag];
  for (const [host, t] of a) ns.exec(script, host, t, ...args);
}
