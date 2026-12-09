/** Achète (ou améliore) des serveurs perso tant que l'argent le permet.
 *  Usage : run buy-servers.js [ramGo=8]
 *  Relancer deploy.js ensuite pour y lancer hack.js.
 *  @param {NS} ns */
export async function main(ns) {
  const ram = Number(ns.args[0] ?? 8);
  const cost = ns.getPurchasedServerCost(ram);
  const limit = ns.getPurchasedServerLimit();
  let owned = ns.getPurchasedServers();
  // Remplace d'abord les serveurs plus petits que la taille demandée
  for (const s of owned) {
    if (ns.getServerMaxRam(s) >= ram) continue;
    if (ns.getServerMoneyAvailable("home") < cost) break;
    ns.killall(s);
    ns.deleteServer(s);
  }
  owned = ns.getPurchasedServers();
  let i = owned.length;
  while (i < limit && ns.getServerMoneyAvailable("home") >= cost) {
    let name = `pserv-${i}`;
    while (owned.includes(name)) name = `pserv-${++i}`;
    ns.purchaseServer(name, ram);
    owned.push(name);
    i++;
  }
  ns.tprint(`Serveurs perso : ${ns.getPurchasedServers().length}/${limit} (${ram} Go, ${ns.formatNumber(cost)}$ pièce)`);
}
