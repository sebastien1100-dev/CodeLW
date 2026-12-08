/**
 * test-fumee.js — Test « de fumée » hors jeu : simule une salle très simplifiée et fait tourner
 * la boucle principale pendant quelques centaines de ticks pour vérifier qu'aucune erreur ne sort.
 *
 * Ce n'est PAS une simulation fidèle du jeu (déplacements instantanés au 2e essai, pas de
 * chemins, pas de fatigue…). Ça sert seulement à attraper fautes de frappe et erreurs de logique
 * grossières avant d'envoyer le code.
 *
 *   node screeps/outils/test-fumee.js
 */
const path = require('path');
const Module = require('module');
const fs = require('fs');

// Dans Screeps, require('role.recolteur') désigne src/role.recolteur.js.
const SRC = path.join(__dirname, '..', 'src');
const resolutionOrigine = Module._resolveFilename;
Module._resolveFilename = function (demande, ...reste) {
    if (!demande.startsWith('.') && !demande.startsWith('/') && fs.existsSync(path.join(SRC, demande + '.js'))) {
        return path.join(SRC, demande + '.js');
    }
    return resolutionOrigine.call(this, demande, ...reste);
};

// ---- Constantes du jeu (sous-ensemble) ----
Object.assign(global, {
    OK: 0, ERR_NOT_IN_RANGE: -9, ERR_NOT_ENOUGH_ENERGY: -6,
    WORK: 'work', CARRY: 'carry', MOVE: 'move', ATTACK: 'attack', TOUGH: 'tough',
    BODYPART_COST: { work: 100, carry: 50, move: 50, attack: 80, tough: 10 },
    RESOURCE_ENERGY: 'energy',
    FIND_SOURCES: 'sources', FIND_DROPPED_RESOURCES: 'dropped', FIND_STRUCTURES: 'structures',
    FIND_MY_STRUCTURES: 'mystructures', FIND_MY_CONSTRUCTION_SITES: 'sites',
    FIND_HOSTILE_CREEPS: 'hostiles', FIND_MY_CREEPS: 'mycreeps',
    STRUCTURE_SPAWN: 'spawn', STRUCTURE_EXTENSION: 'extension', STRUCTURE_TOWER: 'tower',
    STRUCTURE_CONTAINER: 'container', STRUCTURE_STORAGE: 'storage',
    STRUCTURE_WALL: 'constructedWall', STRUCTURE_RAMPART: 'rampart',
});

// ---- Monde factice ----
function stock(capacite, energie = 0) {
    const s = { energy: energie };
    return {
        get [RESOURCE_ENERGY]() { return s.energy; },
        set [RESOURCE_ENERGY](v) { s.energy = v; },
        getCapacity: () => capacite,
        getFreeCapacity: () => capacite - s.energy,
    };
}
function filtrer(liste, opts) {
    if (!opts || !opts.filter) return liste;
    if (typeof opts.filter === 'function') return liste.filter(opts.filter);
    return liste.filter(o => Object.entries(opts.filter).every(([k, v]) => o[k] === v));
}
const pos = obj => ({
    x: 25, y: 25,
    findClosestByPath: (type, opts) => filtrer(salle.find(type), opts)[0] || null,
    findClosestByRange: (type, opts) => filtrer(salle.find(type), opts)[0] || null,
    findInRange: (type, r, opts) => filtrer(salle.find(type), opts),
});

const stats = { fabriques: 0, recolte: 0, livre: 0, ameliore: 0, construit: 0, erreursConsole: 0 };
const salle = {
    name: 'W1N1',
    get energyAvailable() { return spawn.store[RESOURCE_ENERGY]; },
    energyCapacityAvailable: 300,
    visual: { text() {} },
    controller: { my: true, level: 1, progress: 0, progressTotal: 200 },
    sources: [], structures: [], sites: [],
    find(type) {
        switch (type) {
            case FIND_SOURCES: return this.sources;
            case FIND_STRUCTURES: case FIND_MY_STRUCTURES: return this.structures;
            case FIND_MY_CONSTRUCTION_SITES: return this.sites;
            case FIND_MY_CREEPS: return Object.values(Game.creeps);
            default: return [];
        }
    },
};
salle.sources = [
    { id: 'source1', energy: 3000, room: salle },
    { id: 'source2', energy: 3000, room: salle },
];
salle.sites = [{ id: 'chantier1', progress: 0, progressTotal: 3000 }];

const spawn = {
    name: 'Spawn1', structureType: STRUCTURE_SPAWN, my: true, room: salle,
    store: stock(300, 300), spawning: null, hits: 5000, hitsMax: 5000,
    spawnCreep(corps, nom, opts) {
        const cout = corps.reduce((t, p) => t + BODYPART_COST[p], 0);
        if (cout > this.store[RESOURCE_ENERGY]) return ERR_NOT_ENOUGH_ENERGY;
        this.store[RESOURCE_ENERGY] -= cout;
        Memory.creeps[nom] = opts.memory;
        Game.creeps[nom] = creerCreep(nom, corps);
        stats.fabriques++;
        return OK;
    },
};
spawn.pos = pos(spawn);
salle.structures = [spawn];

// Un creep est « à portée » d'une cible s'il a appelé moveTo dessus au tick précédent.
function creerCreep(nom, corps) {
    const travail = corps.filter(p => p === WORK).length;
    const c = {
        name: nom, body: corps, room: salle, spawning: false, ticks: 0, hits: 100, hitsMax: 100,
        get memory() { return Memory.creeps[nom]; },
        store: stock(50 * corps.filter(p => p === CARRY).length),
        cible: null,
        say() {},
        moveTo(cible) { this.cible = cible; return OK; },
        aPortee(cible) { return this.cible === cible; },
        harvest(source) {
            if (!this.aPortee(source)) return ERR_NOT_IN_RANGE;
            const q = Math.min(2 * travail, this.store.getFreeCapacity());
            this.store[RESOURCE_ENERGY] += q; stats.recolte += q; return OK;
        },
        transfer(cible) {
            if (!this.aPortee(cible)) return ERR_NOT_IN_RANGE;
            const q = Math.min(this.store[RESOURCE_ENERGY], cible.store.getFreeCapacity());
            this.store[RESOURCE_ENERGY] -= q; cible.store[RESOURCE_ENERGY] += q; stats.livre += q; return OK;
        },
        upgradeController(ctrl) {
            if (!this.aPortee(ctrl)) return ERR_NOT_IN_RANGE;
            const q = Math.min(travail, this.store[RESOURCE_ENERGY]);
            this.store[RESOURCE_ENERGY] -= q; ctrl.progress += q; stats.ameliore += q; return OK;
        },
        build(site) {
            if (!this.aPortee(site)) return ERR_NOT_IN_RANGE;
            const q = Math.min(5 * travail, this.store[RESOURCE_ENERGY]);
            this.store[RESOURCE_ENERGY] -= q; site.progress += q; stats.construit += q;
            if (site.progress >= site.progressTotal) salle.sites = salle.sites.filter(s => s !== site);
            return OK;
        },
        repair() { return ERR_NOT_IN_RANGE; },
        pickup() { return ERR_NOT_IN_RANGE; },
        withdraw() { return ERR_NOT_IN_RANGE; },
    };
    c.pos = pos(c);
    return c;
}

global.Memory = { creeps: {} };
global.Game = {
    time: 0, rooms: { W1N1: salle }, spawns: { Spawn1: spawn }, creeps: {},
    cpu: { limit: 20, getUsed: () => 1.2 },
    getObjectById: id => salle.sources.find(s => s.id === id) || null,
};
const logOrigine = console.log;
const journal = [];
console.log = (...a) => { journal.push(a.join(' ')); if (a.join(' ').startsWith('❌')) stats.erreursConsole++; };

// ---- Boucle ----
const main = require('main');
const TICKS = 600;
for (Game.time = 1; Game.time <= TICKS; Game.time++) {
    // Le spawn se recharge d'1 énergie par tick sous 300, comme en jeu.
    if (spawn.store[RESOURCE_ENERGY] < 300) spawn.store[RESOURCE_ENERGY]++;
    main.loop();
}

console.log = logOrigine;
const parRole = {};
for (const n in Game.creeps) parRole[Game.creeps[n].memory.role] = (parRole[Game.creeps[n].memory.role] || 0) + 1;
console.log(`Après ${TICKS} ticks :`, JSON.stringify({ ...stats, creeps: parRole }));
console.log('Extrait du journal :\n  ' + journal.slice(0, 8).join('\n  '));

const echecs = [];
if (stats.erreursConsole) echecs.push(`${stats.erreursConsole} erreur(s) dans les rôles`);
for (const r of ['recolteur', 'ameliorateur', 'batisseur']) if (!parRole[r]) echecs.push(`aucun ${r}`);
if (!stats.livre) echecs.push('aucune énergie livrée au spawn');
if (!stats.ameliore) echecs.push('contrôleur jamais amélioré');
if (!stats.construit) echecs.push('rien construit');
if (Object.keys(Memory.creeps).some(n => !Game.creeps[n])) echecs.push('mémoire de creeps morts non nettoyée');

if (echecs.length) {
    console.log('❌ ÉCHEC : ' + echecs.join(', '));
    process.exit(1);
}
console.log('✅ OK');
