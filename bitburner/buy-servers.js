/** Serveurs perso (API v3 : ns.cloud) : achète des serveurs de N Go
 *  tant qu'il reste des places, puis améliore à N Go ceux qui sont plus petits.
 *  Ne dépense jamais plus que l'argent disponible.
 *  Usage : run buy-servers.js [ramGo=64]   (puissance de 2)
 *  Relancer deploy.js ensuite pour y lancer hack.js.
 *  @param {NS} ns */
export async function main(ns) {
  const ram = Number(ns.args[0] ?? 64);
  const money = () => ns.getServerMoneyAvailable("home");
  const limit = ns.cloud.getServerLimit();
  const cost = ns.cloud.getServerCost(ram);
  let bought = 0, upgraded = 0;

  // 1. Nouvelles machines tant qu'il y a des places libres
  let owned = ns.cloud.getServerNames();
  while (owned.length < limit && money() >= cost) {
    let i = 0;
    while (owned.includes(`pserv-${i}`)) i++;
    ns.cloud.purchaseServer(`pserv-${i}`, ram);
    owned = ns.cloud.getServerNames();
    bought++;
  }

  // 2. Amélioration des plus petites, une par une
  const small = owned.filter(s => ns.getServerMaxRam(s) < ram)
    .sort((a, b) => ns.getServerMaxRam(a) - ns.getServerMaxRam(b));
  for (const s of small) {
    if (money() < ns.cloud.getServerUpgradeCost(s, ram)) break;
    if (ns.cloud.upgradeServer(s, ram)) upgraded++;
  }

  ns.tprint(`Achetés : ${bought}, améliorés : ${upgraded} | ` +
    `${ns.cloud.getServerNames().length}/${limit} serveurs | ${ns.format.ram(ram)} = ${ns.format.money(cost)} pièce`);
}
