// Radiant Infernal RTS — Slice 1 data. All numbers are starting values for tuning.
'use strict';
const RTS = window.RTS = window.RTS || {};

RTS.WORLD = { scale: 1.5, w: 1600 * 1.5, h: 1776 * 1.5 };

// Faction-locked banner palettes (from ARMOR_WEAPON_LIBRARY.md palettes; reserved colours #fbf236 #d95763 #3f3f74 excluded)
RTS.FACTIONS = {
  rad: {
    id: 'rad', name: 'The Radiant', side: 'Light Accord', town: 'Dawnhold',
    blurb: "Heaven's host, sent to seal the breach. Round, upward shapes; ivory, white, warm gold and pale sky.",
    fields: ['#f2ead8', '#d9b45a', '#9cc3e6', '#5f86b8', '#ffffff'],
    charges: ['#c99a2e', '#ffffff', '#2f4f7f', '#f6e7b0', '#7a5a1e'],
    ring: '#e9c46a', title: 'assets/title_rad.jpg',
    keepPos: { x: 1230, y: 470 },
  },
  inf: {
    id: 'inf', name: 'The Infernal', side: 'Dark Pact', town: 'Ashkeep',
    blurb: "Hell's legions, rising to widen the breach. Jagged, hanging shapes; soot, iron, ember and deep crimson.",
    fields: ['#1f1a1a', '#5a1414', '#8b1e1e', '#3a3a40', '#c4501b'],
    charges: ['#ff7a2a', '#e6b98a', '#111111', '#a01818', '#ffb347'],
    ring: '#e2552b', title: 'assets/title_inf.jpg',
    keepPos: { x: 1170, y: 2330 },
  },
};

// Unit roles are shared; each faction maps them to its own classes/races (gdd2.md 4.10, 5.1, 5.2)
RTS.UNITS = {
  worker: { hp: 40, spd: 72, r: 11, dmg: 4, range: 4, cd: 1.0, armor: 0, cost: { g: 50, e: 0 }, time: 11, sup: 1, from: 'keep', key: 'W',
    names: { rad: 'Aasimar Acolyte', inf: 'Imp-kin Thrall' }, img: { rad: 'unit_rad_worker', inf: 'unit_inf_worker' },
    desc: 'Gathers gold and ember, builds structures.' },
  melee: { hp: 150, spd: 60, r: 15, dmg: 12, range: 6, cd: 1.0, armor: 2, cost: { g: 80, e: 0 }, time: 13, sup: 2, from: 'barracks', key: 'F',
    names: { rad: 'Radiant Paladin', inf: 'Hellspawn Brute' }, img: { rad: 'unit_rad_paladin', inf: 'unit_inf_brute' },
    desc: 'Frontline. Holds the line.' },
  ranged: { hp: 75, spd: 64, r: 13, dmg: 10, range: 165, cd: 1.3, armor: 0, cost: { g: 70, e: 20 }, time: 14, sup: 2, from: 'sanctum', key: 'R',
    names: { rad: 'Archon', inf: 'Tiefling Hexer' }, img: { rad: 'unit_rad_archon', inf: 'unit_inf_hexer' },
    desc: 'Ranged control. Fragile.' },
  elite: { hp: 120, spd: 96, r: 14, dmg: 18, range: 7, cd: 1.1, armor: 1, cost: { g: 90, e: 45 }, time: 18, sup: 3, from: 'sanctum', key: 'G',
    names: { rad: 'Seraph Blade', inf: 'Shade' }, img: { rad: 'unit_rad_seraph', inf: 'unit_inf_shade' },
    desc: 'Fast flanker. Hunts casters and workers.' },
};

RTS.BUILDINGS = {
  keep: { hp: 1800, r: 58, w: 150, h: 100, sup: 10, cost: { g: 0, e: 0 }, time: 0, armor: 3, trains: ['worker'], drop: true,
    atk: { dmg: 8, range: 210, cd: 1.6 }, names: { rad: 'Dawnhold Keep', inf: 'Ashkeep Hold' } },
  house: { hp: 420, r: 34, w: 86, h: 58, sup: 8, cost: { g: 100, e: 0 }, time: 18, armor: 1, trains: [], key: 'H',
    names: { rad: 'Cottage Row', inf: 'Bone Hovels' }, desc: '+8 supply.' },
  barracks: { hp: 750, r: 46, w: 116, h: 76, sup: 0, cost: { g: 150, e: 0 }, time: 28, armor: 2, trains: ['melee'], key: 'B',
    names: { rad: 'Warden Camp', inf: 'Chain Towers' }, desc: 'Trains frontline troops.' },
  sanctum: { hp: 620, r: 42, w: 108, h: 72, sup: 0, cost: { g: 150, e: 50 }, time: 32, armor: 1, trains: ['ranged', 'elite'], key: 'N', req: 'barracks',
    names: { rad: 'Chapel of Dawn', inf: 'Furnace Shrine' }, desc: 'Trains casters and flankers. Needs a barracks.' },
  tower: { hp: 520, r: 26, w: 70, h: 58, sup: 0, cost: { g: 110, e: 30 }, time: 22, armor: 2, trains: [], key: 'T',
    atk: { dmg: 13, range: 225, cd: 1.2 }, names: { rad: 'Beacon Tower', inf: 'Spire Watch' }, desc: 'Shoots nearby enemies.' },
};
RTS.BUILD_ORDER = ['house', 'barracks', 'sanctum', 'tower'];

// Kingdom abilities: pick 2 at founding (concept doc §7 "Kingdom traits and special abilities")
RTS.ABILITIES = {
  rad: [
    { id: 'beacon', name: 'Beacon of Dawn', kind: 'target', cd: 45, radius: 170, desc: 'Heal your units in an area for 70.' },
    { id: 'smite', name: 'Smite', kind: 'target', cd: 40, radius: 95, desc: 'Holy light deals 110 damage in an area.' },
    { id: 'sunroad', name: 'Sunroad Host', kind: 'passive', desc: 'Train units 25% faster.' },
    { id: 'vow', name: 'Vow of the Breach', kind: 'passive', desc: 'Your units have +20% health.' },
  ],
  inf: [
    { id: 'hellfire', name: 'Hellfire Rain', kind: 'target', cd: 45, radius: 120, desc: 'Burns an area for 5 s (30 damage per second).' },
    { id: 'bloodlust', name: 'Bloodlust', kind: 'instant', cd: 50, desc: 'All your units attack 40% faster and move 20% faster for 10 s.' },
    { id: 'tithe', name: 'Cinder Tithe', kind: 'passive', desc: 'Workers carry 30% more.' },
    { id: 'ashhide', name: 'Ash Hide', kind: 'passive', desc: 'Your units have +2 armor; buildings +25% health.' },
  ],
};

RTS.SIGILS = ['sun', 'star', 'wings', 'crown', 'flame', 'horns', 'eye', 'tower'];
RTS.DIVISIONS = ['plain', 'pale', 'fess', 'chevron', 'saltire'];

RTS.DIFFICULTY = {
  easy: { gather: 0.8, firstWave: 330, wave: 8, waveGrow: 2, maxWorkers: 9 },
  normal: { gather: 1.0, firstWave: 250, wave: 10, waveGrow: 3, maxWorkers: 12 },
  hard: { gather: 1.25, firstWave: 190, wave: 12, waveGrow: 4, maxWorkers: 15 },
};

// Fallback nodes only; live games use RTS.TERR.nodes (biome-tethered, from tools/build_terrain.py).
RTS.NODES = [
  { k: 'gold', x: 1010, y: 360 }, { k: 'gold', x: 1440, y: 330 }, { k: 'ember', x: 1480, y: 640 },
  { k: 'gold', x: 960, y: 2420 }, { k: 'gold', x: 1390, y: 2470 }, { k: 'ember', x: 900, y: 2160 },
  { k: 'gold', x: 650, y: 1350 }, { k: 'gold', x: 1760, y: 1300 }, { k: 'ember', x: 1200, y: 1330 },
  { k: 'gold', x: 1200, y: 1000 }, { k: 'gold', x: 1200, y: 1700 },
];
RTS.NODE_AMT = { gold: 1600, ember: 900 };
