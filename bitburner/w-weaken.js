/** Worker du chef d'orchestre : un seul weaken, avec un délai pour atterrir au bon moment.
 *  Arguments : cible, délai en ms, étiquette (pour rendre chaque lancement unique).
 *  @param {NS} ns */
export async function main(ns) {
  await ns.weaken(ns.args[0], { additionalMsec: ns.args[1] });
}
