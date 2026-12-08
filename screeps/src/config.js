/**
 * config.js — Réglages de la colonie.
 *
 * Tout ce qu'on peut vouloir ajuster sans toucher à la logique est ici.
 */
module.exports = {
    // Nombre de creeps voulus par rôle, dans l'ordre de priorité de fabrication.
    effectifs: [
        { role: 'recolteur',   nombre: 2 },
        { role: 'ameliorateur', nombre: 2 },
        { role: 'batisseur',   nombre: 2 },
    ],

    // Motif de corps répété autant que l'énergie le permet.
    // [WORK, CARRY, MOVE] coûte 200 : un creep polyvalent qui avance à vitesse normale sur la route.
    motifCorps: [WORK, CARRY, MOVE],

    // Plafond de répétitions du motif (évite des creeps énormes qui vident la salle d'énergie).
    repetitionsMax: 5,

    // Les bâtisseurs ne réparent pas les murs et remparts au-delà de ce nombre de points de vie.
    pvMaxMurs: 10000,

    // Afficher un petit résumé dans la console tous les N ticks (0 pour désactiver).
    rapportTousLes: 100,
};
