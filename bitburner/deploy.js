/** Scanne tout le réseau, prend le root partout où c'est possible,
 *  choisit la meilleure cible et lance hack.js au maximum de threads
 *  sur chaque machine rootée, puis sur home une fois terminé.
 *  Usage : killall puis run deploy.js [cible] [réserveHomeGo=16 si home ≥ 64 Go, sinon 0]
 *  @param {NS} ns */
export async function main(ns) {
  const WORKER = "hack.js";
  const homeReserve = Number(ns.args[1] ?? (ns.getServerMaxRam("home") >= 64 ? 16 : 0));

  // 1. Parcours du réseau
  const servers = [];
  const seen = new Set(["home"]);
  const queue = ["home"];
  while (queue.length) {
    const host = queue.shift();
    for (const next of ns.scan(host)) {
      if (!seen.has(next)) { seen.add(next); servers.push(next); queue.push(next); }
    }
  }

  // 2. Root : ouvre les ports avec les programmes possédés puis NUKE
  const openers = [
    ["BruteSSH.exe", ns.brutessh], ["FTPCrack.exe", ns.ftpcrack],
    ["relaySMTP.exe", ns.relaysmtp], ["HTTPWorm.exe", ns.httpworm],
    ["SQLInject.exe", ns.sqlinject],
  ].filter(([file]) => ns.fileExists(file, "home"));
  const level = ns.getHackingLevel();
  const rooted = [];
  for (const s of servers) {
    if (!ns.hasRootAccess(s) && ns.getServerNumPortsRequired(s) <= openers.length) {
      for (const [, open] of openers) open(s);
      ns.nuke(s);
    }
    if (ns.hasRootAccess(s)) rooted.push(s);
  }

  // 3. Cible : la plus rentable parmi celles piratables facilement
  let target = ns.args[0];
  if (!target) {
    let best = 0;
    target = "n00dles";
    for (const s of rooted) {
      const money = ns.getServerMaxMoney(s);
      if (money <= 0 || ns.getServerRequiredHackingLevel(s) > Math.max(1, level / 2)) continue;
      // croissance plafonnée : écarte les serveurs très lents à remplir sans tout donner à n00dles
      const score = money * Math.min(ns.getServerGrowth(s), 50) / ns.getServerMinSecurityLevel(s);
      if (score > best) { best = score; target = s; }
    }
  }

  // 4. Déploiement sur les serveurs rootés
  const ram = ns.getScriptRam(WORKER, "home");
  let total = 0;
  for (const s of rooted) {
    ns.scp(WORKER, s, "home");
    ns.killall(s);
    const threads = Math.floor(ns.getServerMaxRam(s) / ram);
    if (threads > 0) { ns.exec(WORKER, s, threads, target); total += threads; }
  }

  // 5. Home : deploy.js s'arrête puis hack.js démarre sur la RAM libérée
  //    (faire "killall" avant "run deploy.js" pour libérer home)
  const homeFree = ns.getServerMaxRam("home") - ns.getServerUsedRam("home")
    + ns.getScriptRam(ns.getScriptName(), "home") - homeReserve;
  const homeThreads = Math.floor(homeFree / ram);
  ns.tprint(`Rootés : ${rooted.length}/${servers.length} | cible : ${target} | threads : ${total} + ${homeThreads} sur home (dans 10 s)`);
  if (homeThreads > 0) ns.spawn(WORKER, homeThreads, target);
}
