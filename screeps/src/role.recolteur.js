/**
 * role.recolteur.js — Le récolteur : il remplit le spawn, les extensions et les tours.
 *
 * C'est le rôle vital : sans lui, plus d'énergie, donc plus de nouveaux creeps.
 * Quand tout est plein, il aide à améliorer le contrôleur au lieu de rester les bras croisés.
 */
const energie = require('outils.energie');
const ameliorateur = require('role.ameliorateur');

module.exports = {
    run(creep) {
        if (!energie.doitTravailler(creep, '📦 livre')) {
            // Le récolteur récolte lui-même : il ne doit pas vider les réserves qu'il remplit.
            energie.recupererEnergie(creep, { recolteSeulement: true });
            return;
        }

        // Priorité aux spawns et extensions (pour fabriquer), puis aux tours (pour défendre).
        const cible = creep.pos.findClosestByPath(FIND_MY_STRUCTURES, {
            filter: s => (s.structureType === STRUCTURE_SPAWN || s.structureType === STRUCTURE_EXTENSION)
                && s.store.getFreeCapacity(RESOURCE_ENERGY) > 0,
        }) || creep.pos.findClosestByPath(FIND_MY_STRUCTURES, {
            filter: s => s.structureType === STRUCTURE_TOWER
                && s.store.getFreeCapacity(RESOURCE_ENERGY) > 200,
        });

        if (cible) {
            if (creep.transfer(cible, RESOURCE_ENERGY) === ERR_NOT_IN_RANGE) {
                creep.moveTo(cible, energie.styleTrajet('#ffffff'));
            }
        } else {
            // Tout est plein : on améliore le contrôleur.
            ameliorateur.ameliorer(creep);
        }
    },
};
