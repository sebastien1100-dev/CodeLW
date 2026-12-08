/**
 * main.js — Point d'entrée : le serveur appelle module.exports.loop une fois par tick.
 *
 * Déroulé d'un tick :
 *   1. ménage dans Memory (creeps morts) ;
 *   2. défense et réparations par les tours ;
 *   3. fabrication des creeps manquants ;
 *   4. chaque creep exécute son rôle.
 */
const config = require('config');
const gestionSpawn = require('gestion.spawn');
const gestionTours = require('gestion.tours');

const roles = {
    recolteur: require('role.recolteur'),
    ameliorateur: require('role.ameliorateur'),
    batisseur: require('role.batisseur'),
};

/** Supprime la mémoire des creeps morts (elle n'est pas effacée automatiquement). */
function nettoyerMemoire() {
    for (const nom in Memory.creeps) {
        if (!Game.creeps[nom]) delete Memory.creeps[nom];
    }
}

/** Petit résumé périodique dans la console. */
function rapport() {
    if (!config.rapportTousLes || Game.time % config.rapportTousLes !== 0) return;
    const compte = gestionSpawn.compterRoles();
    for (const nom in Game.rooms) {
        const salle = Game.rooms[nom];
        if (!salle.controller || !salle.controller.my) continue;
        const c = salle.controller;
        const progres = c.progressTotal ? Math.floor(100 * c.progress / c.progressTotal) + ' %' : 'max';
        console.log(`📊 ${nom} — RCL ${c.level} (${progres}) — énergie ${salle.energyAvailable}/${salle.energyCapacityAvailable}`
            + ` — creeps ${JSON.stringify(compte)} — CPU ${Game.cpu.getUsed().toFixed(1)}/${Game.cpu.limit}`);
    }
}

module.exports.loop = function () {
    nettoyerMemoire();

    for (const nom in Game.rooms) {
        const salle = Game.rooms[nom];
        if (salle.controller && salle.controller.my) gestionTours.run(salle);
    }

    for (const nom in Game.spawns) {
        gestionSpawn.run(Game.spawns[nom]);
    }

    for (const nom in Game.creeps) {
        const creep = Game.creeps[nom];
        if (creep.spawning) continue;
        const role = roles[creep.memory.role];
        if (!role) {
            creep.say('❓ rôle');
            continue;
        }
        try {
            role.run(creep);
        } catch (erreur) {
            // Une erreur sur un creep ne doit pas bloquer tous les autres.
            console.log(`❌ ${nom} (${creep.memory.role}) : ${erreur.stack || erreur}`);
        }
    }

    rapport();
};
