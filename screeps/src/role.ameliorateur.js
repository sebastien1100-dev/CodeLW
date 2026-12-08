/**
 * role.ameliorateur.js — L'améliorateur : il fait monter le niveau du contrôleur (RCL).
 *
 * Chaque niveau débloque de nouveaux bâtiments, et un contrôleur délaissé finit par redescendre.
 */
const energie = require('outils.energie');

/** Dépose l'énergie du creep dans le contrôleur de sa salle. */
function ameliorer(creep) {
    const controleur = creep.room.controller;
    if (!controleur || !controleur.my) return;
    if (creep.upgradeController(controleur) === ERR_NOT_IN_RANGE) {
        creep.moveTo(controleur, energie.styleTrajet('#66ccff'));
    }
}

module.exports = {
    ameliorer,

    run(creep) {
        if (energie.doitTravailler(creep, '⚡ améliore')) {
            ameliorer(creep);
        } else {
            energie.recupererEnergie(creep);
        }
    },
};
