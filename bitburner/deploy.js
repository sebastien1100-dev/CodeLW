/** Scanne tout le réseau, prend le root partout où c'est possible,
 *  choisit la meilleure cible et lance hack.js au maximum de threads
 *  sur chaque machine rootée (home comprise, avec une réserve).
 *  Usage : run deploy.js [cible] [réserveHomeGo]
 *  @param {NS} ns */
export async function main(ns) {
  const WORKER = "hack.js";
  const homeReserve = Number(ns.args[1] ?? 4);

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
      const score = money / ns.getServerMinSecurityLevel(s);
      if (score > best) { best = score; target = s; }
    }
  }

  // 4. Déploiement
  const ram = ns.getScriptRam(WORKER, "home");
  let total = 0;
  for (const s of [...rooted, "home"]) {
    if (s !== "home") { ns.scp(WORKER, s, "home"); ns.killall(s); }
    else ns.scriptKill(WORKER, "home");
    const free = ns.getServerMaxRam(s) - ns.getServerUsedRam(s) - (s === "home" ? homeReserve : 0);
    const threads = Math.floor(free / ram);
    if (threads > 0) { ns.exec(WORKER, s, threads, target); total += threads; }
  }
  ns.tprint(`Rootés : ${rooted.length}/${servers.length} | cible : ${target} | threads : ${total}`);
}
