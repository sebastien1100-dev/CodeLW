/** Worker du chef d'orchestre : weaken en boucle pour l'expérience de hacking.
 *  Arguments : cible, durée en ms, étiquette.
 *  @param {NS} ns */
export async function main(ns) {
  const end = Date.now() + ns.args[1];
  while (Date.now() < end) await ns.weaken(ns.args[0]);
}
