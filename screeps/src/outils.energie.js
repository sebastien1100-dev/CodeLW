/**
 * outils.energie.js — Où un creep va chercher de l'énergie.
 *
 * Ordre de préférence :
 *   1. énergie tombée par terre à proximité (sinon elle se perd) ;
 *   2. conteneurs et stockage ;
 *   3. récolte directe sur une source (chaque creep garde « sa » source pour répartir le monde).
 */

/** Choisit une source pour le creep, en répartissant les creeps entre les sources de la salle. */
function attribuerSource(creep) {
    const sources = creep.room.find(FIND_SOURCES);
    if (sources.length === 0) return null;

    // Compter combien de creeps sont déjà attribués à chaque source.
    const compte = {};
    for (const nom in Game.creeps) {
        const id = Game.creeps[nom].memory.source;
        if (id) compte[id] = (compte[id] || 0) + 1;
    }

    let meilleure = sources[0];
    for (const source of sources) {
        if ((compte[source.id] || 0) < (compte[meilleure.id] || 0)) meilleure = source;
    }
    creep.memory.source = meilleure.id;
    return meilleure;
}

/** Fait avancer le creep vers une source d'énergie et l'y remplit. */
function recupererEnergie(creep, { recolteSeulement = false } = {}) {
    if (!recolteSeulement) {
        // 1. Énergie au sol, à 5 cases maximum.
        const auSol = creep.pos.findInRange(FIND_DROPPED_RESOURCES, 5, {
            filter: r => r.resourceType === RESOURCE_ENERGY && r.amount >= 50,
        })[0];
        if (auSol) {
            if (creep.pickup(auSol) === ERR_NOT_IN_RANGE) creep.moveTo(auSol, styleTrajet('#ffaa00'));
            return;
        }

        // 2. Conteneurs ou stockage qui ont de quoi nous remplir.
        const reserve = creep.pos.findClosestByPath(FIND_STRUCTURES, {
            filter: s => (s.structureType === STRUCTURE_CONTAINER || s.structureType === STRUCTURE_STORAGE)
                && s.store[RESOURCE_ENERGY] >= creep.store.getFreeCapacity(RESOURCE_ENERGY),
        });
        if (reserve) {
            if (creep.withdraw(reserve, RESOURCE_ENERGY) === ERR_NOT_IN_RANGE) creep.moveTo(reserve, styleTrajet('#ffaa00'));
            return;
        }
    }

    // 3. Récolte directe.
    let source = Game.getObjectById(creep.memory.source);
    if (!source || source.room.name !== creep.room.name) source = attribuerSource(creep);
    if (!source) return;

    // Source vide : on attend à côté plutôt que de repartir.
    const resultat = creep.harvest(source);
    if (resultat === ERR_NOT_IN_RANGE) creep.moveTo(source, styleTrajet('#ffaa00'));
}

/**
 * Bascule entre « je remplis mon sac » et « je travaille ».
 * Renvoie true si le creep doit travailler ce tick.
 */
function doitTravailler(creep, verbeTravail) {
    if (creep.memory.travaille && creep.store[RESOURCE_ENERGY] === 0) {
        creep.memory.travaille = false;
        creep.say('🔄 énergie');
    }
    if (!creep.memory.travaille && creep.store.getFreeCapacity(RESOURCE_ENERGY) === 0) {
        creep.memory.travaille = true;
        creep.say(verbeTravail);
    }
    return creep.memory.travaille;
}

/** Style de trajet affiché dans la salle (pratique pour voir qui va où). */
function styleTrajet(couleur) {
    return { visualizePathStyle: { stroke: couleur, opacity: 0.4 }, reusePath: 10 };
}

module.exports = { recupererEnergie, doitTravailler, styleTrajet };
