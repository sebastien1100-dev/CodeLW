/**
 * role.batisseur.js — Le bâtisseur : il construit les chantiers posés dans la salle.
 *
 * Sans chantier, il répare ce qui est abîmé ; sans rien à réparer, il améliore le contrôleur.
 * Pour poser un chantier : bouton « Construct » dans l'interface, ou par le code avec
 * room.createConstructionSite(x, y, STRUCTURE_EXTENSION).
 */
const config = require('config');
const energie = require('outils.energie');
const ameliorateur = require('role.ameliorateur');

/** Structure abîmée la plus urgente (murs et remparts plafonnés, sinon ils absorbent tout). */
function trouverReparation(creep) {
    return creep.pos.findClosestByPath(FIND_STRUCTURES, {
        filter: s => {
            const mur = s.structureType === STRUCTURE_WALL || s.structureType === STRUCTURE_RAMPART;
            if (mur) return s.hits < config.pvMaxMurs;
            return s.hits < s.hitsMax * 0.75;
        },
    });
}

module.exports = {
    run(creep) {
        if (!energie.doitTravailler(creep, '🚧 construit')) {
            energie.recupererEnergie(creep);
            return;
        }

        const chantier = creep.pos.findClosestByPath(FIND_MY_CONSTRUCTION_SITES);
        if (chantier) {
            if (creep.build(chantier) === ERR_NOT_IN_RANGE) {
                creep.moveTo(chantier, energie.styleTrajet('#ffffff'));
            }
            return;
        }

        const abime = trouverReparation(creep);
        if (abime) {
            if (creep.repair(abime) === ERR_NOT_IN_RANGE) {
                creep.moveTo(abime, energie.styleTrajet('#00ff88'));
            }
            return;
        }

        ameliorateur.ameliorer(creep);
    },
};
