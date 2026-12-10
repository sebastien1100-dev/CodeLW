/** Trouve le chemin depuis home jusqu'à un serveur et affiche la commande
 *  toute prête à copier-coller dans le terminal (connexions + backdoor).
 *  Usage : run path.js avmnite-02h
 *  @param {NS} ns */
export async function main(ns) {
  const goal = String(ns.args[0] ?? "");
  if (!goal) { ns.tprint("Usage : run path.js <serveur>"); return; }
  const parent = { home: null };
  const queue = ["home"];
  while (queue.length && !(goal in parent)) {
    const host = queue.shift();
    for (const next of ns.scan(host)) {
      if (!(next in parent)) { parent[next] = host; queue.push(next); }
    }
  }
  if (!(goal in parent)) { ns.tprint(`Serveur introuvable : ${goal}`); return; }
  const path = [];
  for (let s = goal; s !== "home"; s = parent[s]) path.unshift(s);
  ns.tprint(`Chemin : home > ${path.join(" > ")}`);
  ns.tprint(`À copier : home; ${path.map(s => `connect ${s}`).join("; ")}; backdoor`);
}
