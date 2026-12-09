/** Worker du chef d'orchestre : prête sa RAM aux factions (plus de réputation)
 *  pendant une durée donnée. Arguments : durée en ms, étiquette.
 *  @param {NS} ns */
export async function main(ns) {
  const end = Date.now() + ns.args[0];
  while (Date.now() < end) await ns.share();
}
