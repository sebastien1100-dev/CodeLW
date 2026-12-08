/**
 * gestion.tours.js — Les tours (débloquées au RCL 3) : attaquer, soigner, puis réparer.
 */
module.exports = {
    run(salle) {
        const tours = salle.find(FIND_MY_STRUCTURES, { filter: { structureType: STRUCTURE_TOWER } });
        for (const tour of tours) {
            const ennemi = tour.pos.findClosestByRange(FIND_HOSTILE_CREEPS);
            if (ennemi) {
                tour.attack(ennemi);
                continue;
            }

            const blesse = tour.pos.findClosestByRange(FIND_MY_CREEPS, { filter: c => c.hits < c.hitsMax });
            if (blesse) {
                tour.heal(blesse);
                continue;
            }

            // Réparer seulement si la tour garde une réserve pour se défendre.
            if (tour.store[RESOURCE_ENERGY] > tour.store.getCapacity(RESOURCE_ENERGY) * 0.5) {
                const abime = tour.pos.findClosestByRange(FIND_STRUCTURES, {
                    filter: s => s.hits < s.hitsMax * 0.5
                        && s.structureType !== STRUCTURE_WALL && s.structureType !== STRUCTURE_RAMPART,
                });
                if (abime) tour.repair(abime);
            }
        }
    },
};
