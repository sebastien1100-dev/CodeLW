/**
 * gestion.spawn.js — Décide quels creeps fabriquer, et avec quel corps.
 */
const config = require('config');

/** Coût en énergie d'une liste de pièces. */
function coutCorps(corps) {
    return corps.reduce((total, piece) => total + BODYPART_COST[piece], 0);
}

/**
 * Construit le plus gros corps possible en répétant le motif avec `energieDispo`.
 * Les pièces sont regroupées par type (tout le WORK, puis le CARRY, puis le MOVE) :
 * les MOVE en dernier sont détruits en dernier en cas d'attaque.
 */
function construireCorps(energieDispo) {
    const coutMotif = coutCorps(config.motifCorps);
    const repetitions = Math.min(
        Math.floor(energieDispo / coutMotif),
        config.repetitionsMax,
        Math.floor(50 / config.motifCorps.length), // 50 pièces maximum par creep
    );
    if (repetitions < 1) return null;

    const corps = [];
    for (const piece of config.motifCorps) {
        for (let i = 0; i < repetitions; i++) corps.push(piece);
    }
    return corps;
}

/** Compte les creeps vivants par rôle. */
function compterRoles() {
    const compte = {};
    for (const nom in Game.creeps) {
        const role = Game.creeps[nom].memory.role;
        compte[role] = (compte[role] || 0) + 1;
    }
    return compte;
}

module.exports = {
    construireCorps,
    compterRoles,

    run(spawn) {
        if (spawn.spawning) {
            const enCours = Game.creeps[spawn.spawning.name];
            spawn.room.visual.text('🛠️ ' + enCours.memory.role, spawn.pos.x + 1, spawn.pos.y, { align: 'left', opacity: 0.8 });
            return;
        }

        const compte = compterRoles();
        const manquant = config.effectifs.find(e => (compte[e.role] || 0) < e.nombre);
        if (!manquant) return;

        // Urgence : plus aucun récolteur, on fabrique avec ce qu'on a tout de suite
        // (sinon on attendrait une énergie qui n'arrivera jamais).
        const urgence = manquant.role === 'recolteur' && !compte.recolteur;
        const energie = urgence ? spawn.room.energyAvailable : spawn.room.energyCapacityAvailable;

        const corps = construireCorps(energie);
        if (!corps) return;

        // On attend que la salle ait assez d'énergie pour le corps visé.
        if (spawn.room.energyAvailable < coutCorps(corps)) return;

        const nom = manquant.role + Game.time;
        const resultat = spawn.spawnCreep(corps, nom, { memory: { role: manquant.role, travaille: false } });
        if (resultat === OK) {
            console.log(`🐣 ${spawn.name} fabrique ${nom} (${corps.length} pièces, ${coutCorps(corps)} énergie)`);
        }
    },
};
