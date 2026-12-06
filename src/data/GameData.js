export const RARITY_COLORS = {
  common: '#c8d6cd',
  uncommon: '#6ef29b',
  rare: '#66d9ff',
  epic: '#d18bff',
  legendary: '#ffb84d',
};

export const RARITY_ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

export const CLASSES = {
  vanguard: {
    id: 'vanguard',
    name: 'Aegis Vanguard',
    role: 'Heavy Bruiser & Shield Tank',
    color: '#68fff0',
    desc: '+25% Max HP, +25% DEF, wider melee cleave, and reinforced Bio-Overdrive barrier.',
    mods: { hpMult: 1.25, defMult: 1.25, atkMult: 1.0, skillMult: 1.0, critBonus: 0, cdr: 0, radResBonus: 8 },
  },
  striker: {
    id: 'striker',
    name: 'Isotope Striker',
    role: 'High-Speed Assassin & Crit DPS',
    color: '#ffe066',
    desc: '+20% ATK, +12% Crit Chance, +15% Cooldown Reduction, and longer Plasma Dash Slash.',
    mods: { hpMult: 0.96, defMult: 0.95, atkMult: 1.2, skillMult: 1.08, critBonus: 12, cdr: 0.15, radResBonus: 0 },
  },
  weaver: {
    id: 'weaver',
    name: 'Rad-Weaver',
    role: 'Fallout Caster & Isotope Channeler',
    color: '#9cff57',
    desc: '+32% Ability & Railgun Damage, +20% Rad Resistance, and amplified Rad-Nova Overcharges.',
    mods: { hpMult: 1.02, defMult: 1.0, atkMult: 0.96, skillMult: 1.32, critBonus: 6, cdr: 0.1, radResBonus: 20 },
  },
};

export const TALENTS = [
  // Combat Branch
  {
    id: 't_brutality',
    branch: 'COMBAT',
    name: 'Razor Edge',
    maxRank: 5,
    desc: '+8% Melee & Ranged Attack Power per rank.',
    effect: (r) => `+${r * 8}% ATK`,
  },
  {
    id: 't_precision',
    branch: 'COMBAT',
    name: 'Lethal Optics',
    maxRank: 4,
    desc: '+4% Crit Chance & +12% Crit Damage per rank.',
    effect: (r) => `+${r * 4}% Crit · +${r * 12}% Crit DMG`,
  },
  {
    id: 't_vampiric',
    branch: 'COMBAT',
    name: 'Bio-Siphon',
    maxRank: 4,
    desc: 'Heal for 3% of melee & ability damage dealt per rank.',
    effect: (r) => `${r * 3}% Lifesteal`,
  },
  // Isotope Branch
  {
    id: 't_overcharge',
    branch: 'ISOTOPE',
    name: 'Critical Mass',
    maxRank: 5,
    desc: '+12% Ability Damage & Rad-Overcharge potency per rank.',
    effect: (r) => `+${r * 12}% Skill DMG`,
  },
  {
    id: 't_haste',
    branch: 'ISOTOPE',
    name: 'Reactor Cooling',
    maxRank: 4,
    desc: '-7% Ability Cooldowns per rank.',
    effect: (r) => `-${r * 7}% Cooldowns`,
  },
  {
    id: 't_drone',
    branch: 'ISOTOPE',
    name: 'BIT-07 Overclock',
    maxRank: 4,
    desc: '+35% Companion Drone damage & faster laser fire per rank.',
    effect: (r) => `+${r * 35}% Drone Power`,
  },
  // Survival Branch
  {
    id: 't_fortitude',
    branch: 'SURVIVAL',
    name: 'Lead-Lined Frame',
    maxRank: 5,
    desc: '+28 Max HP & +5% Radiation Resistance per rank.',
    effect: (r) => `+${r * 28} HP · +${r * 5}% Rad Res`,
  },
  {
    id: 't_stride',
    branch: 'SURVIVAL',
    name: 'Wasteland Stride',
    maxRank: 3,
    desc: '+8% Foot & Hover-Skiff Speed per rank.',
    effect: (r) => `+${r * 8}% Move Speed`,
  },
  {
    id: 't_scavenger',
    branch: 'SURVIVAL',
    name: 'Relic Hunter',
    maxRank: 4,
    desc: '+15% Shards, XP & Rare Loot Luck per rank.',
    effect: (r) => `+${r * 15}% Loot & XP`,
  },
];

export const LOOT_AFFIXES = [
  { id: 'vampiric', prefix: 'Siphoning', stat: 'lifesteal', min: 3, max: 7, label: (v) => `+${v}% Lifesteal` },
  { id: 'keen', prefix: 'Keen', stat: 'crit', min: 4, max: 11, label: (v) => `+${v}% Crit` },
  { id: 'swift', prefix: 'Kinetic', stat: 'moveSpeed', min: 5, max: 12, label: (v) => `+${v}% Speed` },
  { id: 'isotope', prefix: 'Isotope', stat: 'skillPower', min: 8, max: 22, label: (v) => `+${v}% Skill DMG` },
  { id: 'fortified', prefix: 'Titan', stat: 'maxHp', min: 22, max: 65, label: (v) => `+${v} HP` },
  { id: 'shielded', prefix: 'Lead-Lined', stat: 'radRes', min: 6, max: 16, label: (v) => `+${v}% Rad Res` },
  { id: 'brutal', prefix: 'Rending', stat: 'atk', min: 5, max: 18, label: (v) => `+${v} ATK` },
  { id: 'haste', prefix: 'Overclocked', stat: 'cdr', min: 4, max: 10, label: (v) => `-${v}% Cooldowns` },
];

export const ITEMS = {
  // Harvested & Looted Materials
  moss: {
    id: 'moss',
    name: 'Cherenkov Moss',
    type: 'material',
    rarity: 'common',
    sellValue: 5,
    desc: 'Bioluminescent basin flora used to brew chelation tonics and weave rad-lining.',
  },
  quartz: {
    id: 'quartz',
    name: 'Fissile Quartz',
    type: 'material',
    rarity: 'uncommon',
    sellValue: 10,
    desc: 'Crystallized mineral charged with ambient isotopes; essential for weapon edges.',
  },
  gland: {
    id: 'gland',
    name: 'Irradiated Gland',
    type: 'material',
    rarity: 'uncommon',
    sellValue: 12,
    desc: 'Volatile biological organ harvested from wasteland fauna.',
  },
  chitin: {
    id: 'chitin',
    name: 'Dense Chitin Plate',
    type: 'material',
    rarity: 'rare',
    sellValue: 18,
    desc: 'Hardened biological armor shed by larger mutated beasts.',
  },
  reactor_cell: {
    id: 'reactor_cell',
    name: 'Meltdown Fuel Cell',
    type: 'material',
    rarity: 'epic',
    sellValue: 38,
    desc: 'Volatile isotope fuel rod recovered from the northern Meltdown Reactor.',
  },
  apex_core: {
    id: 'apex_core',
    name: 'Apex Reactor Core',
    type: 'material',
    rarity: 'legendary',
    sellValue: 75,
    desc: 'Pulsing biological isotope core from the basin apex world bosses.',
  },
  scrap_alloy: {
    id: 'scrap_alloy',
    name: 'Refined Alloy Scrap',
    type: 'material',
    rarity: 'common',
    sellValue: 7,
    desc: 'Salvaged gear metal used to reinforce weapons and armor (+1 to +5) at the Forge.',
  },

  // Consumables
  bio_suture: {
    id: 'bio_suture',
    name: 'Bio-Suture Kit',
    type: 'consumable',
    rarity: 'common',
    buyValue: 18,
    sellValue: 6,
    heal: 85,
    radDelta: 0,
    desc: 'Seals trauma rapidly, restoring 85 HP.',
  },
  chelation_tonic: {
    id: 'chelation_tonic',
    name: 'Chelation Tonic',
    type: 'consumable',
    rarity: 'uncommon',
    buyValue: 22,
    sellValue: 8,
    heal: 30,
    radDelta: -65,
    desc: 'Binds heavy isotopes, purging 65% Radiation and restoring 30 HP.',
  },
  mutagen_vial: {
    id: 'mutagen_vial',
    name: 'Stabilized Mutagen Vial',
    type: 'consumable',
    rarity: 'rare',
    buyValue: 28,
    sellValue: 10,
    heal: 0,
    radDelta: 45,
    desc: 'Injects +45% Radiation on demand to trigger Rad-Overcharged skills.',
  },

  // Weapons
  scrap_cleaver: {
    id: 'scrap_cleaver',
    name: 'Scrap Cleaver',
    type: 'weapon',
    slot: 'weapon',
    rarity: 'common',
    sellValue: 12,
    atk: 16,
    crit: 5,
    rangedAtk: 13,
    bladeColor: 0xc2ccd1,
    desc: 'Reliable salvaged steel blade issued to new Basin runners.',
  },
  quartz_blade: {
    id: 'quartz_blade',
    name: 'Quartz-Edged Saber',
    type: 'weapon',
    slot: 'weapon',
    rarity: 'uncommon',
    buyValue: 75,
    sellValue: 30,
    atk: 28,
    crit: 10,
    rangedAtk: 21,
    bladeColor: 0x7ef2ff,
    desc: 'Honed with fissile quartz crystals for crisp kinetic slices.',
  },
  isotope_glaive: {
    id: 'isotope_glaive',
    name: 'Isotope Arc Blade',
    type: 'weapon',
    slot: 'weapon',
    rarity: 'rare',
    sellValue: 55,
    atk: 42,
    crit: 16,
    rangedAtk: 31,
    bladeColor: 0x9bff4d,
    desc: 'Channels harvested bio-glands into searing emerald plasma.',
  },
  meltdown_reaver: {
    id: 'meltdown_reaver',
    name: 'Meltdown Plasma Reaver',
    type: 'weapon',
    slot: 'weapon',
    rarity: 'epic',
    sellValue: 95,
    atk: 58,
    crit: 22,
    rangedAtk: 42,
    bladeColor: 0xff9e44,
    desc: 'Superheated industrial cutter forged from Meltdown Reactor fuel cells.',
  },
  behemoth_greatsword: {
    id: 'behemoth_greatsword',
    name: 'Behemoth Spine Greatsword',
    type: 'weapon',
    slot: 'weapon',
    rarity: 'legendary',
    sellValue: 160,
    atk: 78,
    crit: 28,
    rangedAtk: 56,
    bladeColor: 0xd387ff,
    desc: 'Legendary apex relic forged from a Reactor Core and dense carapace.',
  },

  // Armor
  drifter_coat: {
    id: 'drifter_coat',
    name: 'Drifter Field Coat',
    type: 'armor',
    slot: 'armor',
    rarity: 'common',
    sellValue: 12,
    def: 5,
    maxHp: 0,
    radRes: 5,
    coatColor: 0x3b4d44,
    desc: 'Standard weatherproof coat offering basic protection.',
  },
  moss_vest: {
    id: 'moss_vest',
    name: 'Moss-Weave Brigandine',
    type: 'armor',
    slot: 'armor',
    rarity: 'uncommon',
    buyValue: 70,
    sellValue: 26,
    def: 12,
    maxHp: 45,
    radRes: 22,
    coatColor: 0x2e614a,
    desc: 'Layered with Cherenkov Moss fibers to absorb 22% radiation.',
  },
  carapace_plate: {
    id: 'carapace_plate',
    name: 'Lead-Lined Carapace',
    type: 'armor',
    slot: 'armor',
    rarity: 'rare',
    sellValue: 58,
    def: 21,
    maxHp: 95,
    radRes: 42,
    coatColor: 0x455866,
    desc: 'Reinforced with mutant chitin plates for deep crater runs.',
  },
  reactor_hazmat: {
    id: 'reactor_hazmat',
    name: 'Reactor Hazmat Exo-Rig',
    type: 'armor',
    slot: 'armor',
    rarity: 'epic',
    sellValue: 105,
    def: 31,
    maxHp: 155,
    radRes: 62,
    coatColor: 0x6b5c28,
    desc: 'Heavy yellow-lead containment suit rated for Meltdown Core operations.',
  },
  aegis_plate: {
    id: 'aegis_plate',
    name: 'Aegis Reactor Plate',
    type: 'armor',
    slot: 'armor',
    rarity: 'legendary',
    sellValue: 170,
    def: 42,
    maxHp: 230,
    radRes: 75,
    coatColor: 0x5c3e75,
    desc: 'Masterwork sanctuary harness infused with an Apex Core.',
  },

  // Respirators / Accessories
  cloth_filter: {
    id: 'cloth_filter',
    name: 'Dust Cloth Mask',
    type: 'respirator',
    slot: 'respirator',
    rarity: 'common',
    sellValue: 10,
    def: 2,
    radRes: 8,
    visorColor: 0x7effc8,
    desc: 'Basic particulate cloth filter.',
  },
  carbon_rebreather: {
    id: 'carbon_rebreather',
    name: 'Carbon Rebreather',
    type: 'respirator',
    slot: 'respirator',
    rarity: 'uncommon',
    buyValue: 55,
    sellValue: 22,
    def: 6,
    radRes: 20,
    visorColor: 0x6ce5ff,
    desc: 'Pressurized canister respirator cutting rad intake by 20%.',
  },
  cherenkov_mask: {
    id: 'cherenkov_mask',
    name: 'Cherenkov Seal Visor',
    type: 'respirator',
    slot: 'respirator',
    rarity: 'rare',
    sellValue: 52,
    def: 11,
    radRes: 34,
    crit: 8,
    visorColor: 0xd9ff57,
    desc: 'Hermetic visor with optical threat targeting (+8% Crit, 34% Rad Res).',
  },
  apex_halo_helm: {
    id: 'apex_halo_helm',
    name: 'Apex Isotope Helm',
    type: 'respirator',
    slot: 'respirator',
    rarity: 'legendary',
    sellValue: 135,
    def: 18,
    radRes: 48,
    crit: 14,
    visorColor: 0xffb84d,
    desc: 'Full tactical radiation visor synced to BIT-07 targeting telemetry.',
  },
};

export const CRAFT_RECIPES = [
  { id: 'craft_suture', output: 'bio_suture', qty: 2, shards: 10, ingredients: { moss: 2, gland: 1 } },
  { id: 'craft_tonic', output: 'chelation_tonic', qty: 2, shards: 12, ingredients: { moss: 3, quartz: 1 } },
  { id: 'craft_mutagen', output: 'mutagen_vial', qty: 1, shards: 12, ingredients: { gland: 2 } },
  { id: 'craft_quartz_blade', output: 'quartz_blade', qty: 1, shards: 28, ingredients: { quartz: 4, gland: 2 } },
  { id: 'craft_moss_vest', output: 'moss_vest', qty: 1, shards: 24, ingredients: { moss: 6, gland: 2 } },
  { id: 'craft_rebreather', output: 'carbon_rebreather', qty: 1, shards: 22, ingredients: { moss: 4, quartz: 2 } },
  { id: 'craft_isotope_glaive', output: 'isotope_glaive', qty: 1, shards: 60, ingredients: { quartz: 6, gland: 4, chitin: 3 } },
  { id: 'craft_carapace_plate', output: 'carapace_plate', qty: 1, shards: 55, ingredients: { moss: 6, chitin: 4 } },
  { id: 'craft_cherenkov_mask', output: 'cherenkov_mask', qty: 1, shards: 50, ingredients: { quartz: 5, chitin: 2, gland: 2 } },
  { id: 'craft_meltdown_reaver', output: 'meltdown_reaver', qty: 1, shards: 95, ingredients: { reactor_cell: 2, quartz: 6, chitin: 4 } },
  { id: 'craft_reactor_hazmat', output: 'reactor_hazmat', qty: 1, shards: 90, ingredients: { reactor_cell: 2, chitin: 5, moss: 8 } },
  { id: 'craft_behemoth_sword', output: 'behemoth_greatsword', qty: 1, shards: 160, ingredients: { apex_core: 1, reactor_cell: 2, chitin: 6 } },
  { id: 'craft_aegis_plate', output: 'aegis_plate', qty: 1, shards: 160, ingredients: { apex_core: 1, reactor_cell: 2, moss: 10 } },
  { id: 'craft_apex_helm', output: 'apex_halo_helm', qty: 1, shards: 140, ingredients: { apex_core: 1, quartz: 8, chitin: 4 } },
];

export const SHOP_STOCK = [
  'bio_suture',
  'chelation_tonic',
  'mutagen_vial',
  'scrap_alloy',
  'carbon_rebreather',
  'moss_vest',
  'quartz_blade',
];

export const QUESTS = [
  {
    id: 'q_recon',
    title: '1. Fallout Perimeter Sweep',
    giver: 'Commander Sera',
    summary: 'Venture into the Fallout Outskirts east of Sanctuary. Harvest Cherenkov Moss and cull 3 Spore Hounds.',
    objectives: [
      { id: 'harvest_moss', label: 'Harvest Cherenkov Moss', type: 'harvest', target: 'moss', required: 4 },
      { id: 'kill_hound', label: 'Defeat Spore Hounds', type: 'kill', target: 'spore_hound', required: 3 },
    ],
    rewards: { xp: 160, shards: 55, rep: 80, items: { bio_suture: 2, chelation_tonic: 1 } },
  },
  {
    id: 'q_ruins',
    title: '2. Highway Relay Recovery',
    giver: 'Commander Sera',
    summary: 'Ride your Hover-Skiff (V) west to the Sunken Highway Ruins. Discover a Fast-Travel Beacon and defeat 3 Ash Scavengers.',
    objectives: [
      { id: 'discover_wp', label: 'Discover Wasteland Beacons', type: 'waypoint', target: 'any', required: 2 },
      { id: 'kill_scav', label: 'Defeat Ash Scavengers', type: 'kill', target: 'scavenger', required: 3 },
    ],
    rewards: { xp: 260, shards: 95, rep: 120, items: { scrap_alloy: 4, bio_suture: 2 } },
  },
  {
    id: 'q_crater',
    title: '3. Matriarch of the Isotope Crater',
    giver: 'Commander Sera',
    summary: 'Head northeast to the glowing Isotope Crater. Mine Fissile Quartz and slay the Lv.4 Crater Matriarch.',
    objectives: [
      { id: 'harvest_quartz', label: 'Mine Fissile Quartz', type: 'harvest', target: 'quartz', required: 5 },
      { id: 'kill_matriarch', label: 'Defeat Crater Matriarch', type: 'kill', target: 'crater_matriarch', required: 1 },
    ],
    rewards: { xp: 420, shards: 160, rep: 180, items: { chelation_tonic: 3, mutagen_vial: 2 } },
  },
  {
    id: 'q_mire',
    title: '4. Purge the Toxic Mire',
    giver: 'Commander Sera',
    summary: 'Push northwest into the Toxic Mire. Defeat Rad-Spitters and topple the Lv.6 Mire Leviathan.',
    objectives: [
      { id: 'kill_spitter', label: 'Defeat Rad-Spitters', type: 'kill', target: 'rad_spitter', required: 3 },
      { id: 'kill_leviathan', label: 'Defeat Mire Leviathan', type: 'kill', target: 'mire_leviathan', required: 1 },
    ],
    rewards: { xp: 620, shards: 240, rep: 240, items: { reactor_cell: 1, scrap_alloy: 6 } },
  },
  {
    id: 'q_reactor',
    title: '5. Meltdown Core Shutdown',
    giver: 'Commander Sera',
    summary: 'Infiltrate the Meltdown Reactor Complex in the far northeast beneath the cooling towers and destroy the Lv.8 Reactor Warden.',
    objectives: [
      { id: 'kill_brute', label: 'Defeat Meltdown Brutes', type: 'kill', target: 'meltdown_brute', required: 2 },
      { id: 'kill_warden', label: 'Defeat Reactor Warden', type: 'kill', target: 'reactor_warden', required: 1 },
    ],
    rewards: { xp: 900, shards: 360, rep: 320, items: { reactor_cell: 2, chelation_tonic: 4 } },
  },
  {
    id: 'q_behemoth',
    title: '6. Apex of the Caldera',
    giver: 'Commander Sera',
    summary: 'Upgrade your gear at the Forge, stock tonics at Bunker 09, and challenge the Lv.10 Apex Chitin Behemoth in the northern caldera.',
    objectives: [
      { id: 'kill_boss', label: 'Defeat Apex Chitin Behemoth', type: 'kill', target: 'apex_behemoth', required: 1 },
    ],
    rewards: { xp: 1500, shards: 650, rep: 500, items: { apex_core: 1, bio_suture: 5, chelation_tonic: 5 } },
  },
];

export const BOUNTIES = [
  {
    id: 'b_hounds',
    title: 'Bounty: Cull Wasteland Pack',
    desc: 'Eliminate 5 any mutated creatures across the basin.',
    type: 'kill',
    target: 'any',
    required: 5,
    rewards: { xp: 180, shards: 75, rep: 70 },
  },
  {
    id: 'b_chests',
    title: 'Bounty: Salvage Raider Caches',
    desc: 'Open 2 Supply Chests hidden in ruins & enemy camps.',
    type: 'chest',
    target: 'any',
    required: 2,
    rewards: { xp: 210, shards: 110, rep: 90 },
  },
  {
    id: 'b_event',
    title: 'Bounty: Crisis Responder',
    desc: 'Complete 1 Live World Event anywhere in the basin.',
    type: 'event',
    target: 'any',
    required: 1,
    rewards: { xp: 340, shards: 175, rep: 140 },
  },
  {
    id: 'b_barrels',
    title: 'Bounty: Volatile Demolition',
    desc: 'Detonate 3 radioactive hazard barrels.',
    type: 'barrel',
    target: 'any',
    required: 3,
    rewards: { xp: 150, shards: 65, rep: 60 },
  },
];

export const FACTION_RANKS = [
  { rank: 1, name: 'Drifter', minRep: 0, perk: 'Starter Sanctuary clearance' },
  { rank: 2, name: 'Basin Runner', minRep: 180, perk: '+5% Max HP & +5% Shard drops' },
  { rank: 3, name: 'Fallout Ranger', minRep: 480, perk: '+10% ATK & +10% Shard drops' },
  { rank: 4, name: 'Isotope Warden', minRep: 950, perk: '+12% Rad Res & +15% Loot Luck' },
  { rank: 5, name: 'Apex Legend', minRep: 1650, perk: '+15% All Stats & Legendary Drop Bonus' },
];

export const ACHIEVEMENTS = [
  { id: 'ach_first_blood', title: 'First Fallout Kill', desc: 'Defeat your first mutated wasteland creature.', type: 'kill', target: 'any', required: 1, rewardShards: 30 },
  { id: 'ach_slayer25', title: 'Wasteland Exterminator', desc: 'Defeat 25 enemies across the basin.', type: 'kill', target: 'any', required: 25, rewardShards: 120 },
  { id: 'ach_explorer', title: 'Signal Network', desc: 'Discover 4 Fast-Travel Waypoint Beacons.', type: 'waypoint', target: 'any', required: 4, rewardShards: 110 },
  { id: 'ach_treasure', title: 'Cache Raider', desc: 'Loot 5 hidden Supply Chests.', type: 'chest', target: 'any', required: 5, rewardShards: 120 },
  { id: 'ach_events', title: 'Storm Chaser', desc: 'Complete 3 Live World Events.', type: 'event', target: 'any', required: 3, rewardShards: 180 },
  { id: 'ach_bosses', title: 'Titanslayer', desc: 'Defeat 2 Regional World Bosses.', type: 'boss', target: 'any', required: 2, rewardShards: 220 },
];

export const LORE_LOGS = [
  {
    title: 'Log 01 — The Meltdown Cascade',
    body: 'Sixty years after Reactor Sector 4 cracked its containment dome, the Isotope Basin drowned in amber ash and Cherenkov runoff. Only Aegis Sanctuary and Northern Bunker 09 maintain active magnetic shields against the fallout.',
  },
  {
    title: 'Log 02 — Rad-Overcharge Combat',
    body: 'Modern Basin suits turn ambient radiation into fuel. Holding 35%+ Radiation supercharges your Plasma Dash, Rad-Nova, and Railgun abilities with devastating fallout bursts—just flush with Chelation Tonics or Bio-Overdrive before hitting 100% meltdown!',
  },
  {
    title: 'Log 03 — Fallout Storms',
    body: 'Periodically, wind shears sweep hot isotope ash from the Meltdown Cooling Towers across the entire basin. Fighting outdoors during a Fallout Storm ramps Geiger radiation—but grants +50% XP and +50% Shards.',
  },
  {
    title: 'Log 04 — The Four Basin Titans',
    body: 'Four apex mutants dominate the outer sectors: the Crater Matriarch, the Mire Leviathan, the corrupted Reactor Warden Mech, and the colossal Apex Chitin Behemoth of the northern caldera.',
  },
];

// 10× expanded ~540×540 single-player MMORPG world (radius 260)
export const WORLD_RADIUS = 260;

export const ZONES = [
  { id: 'sanctuary', name: 'AEGIS SANCTUARY', subtitle: 'Central Safe Town · Forge, Shop, Healer & Beacons', x: 0, z: 0, radius: 24, safe: true, levelRange: 'Safe', color: '#68fff0', baseRad: 0 },
  { id: 'bunker_09', name: 'BUNKER 09 OUTPOST', subtitle: 'Northern Forward Safe Outpost · Auto-Heal & Fast Travel', x: -16, z: -138, radius: 22, safe: true, levelRange: 'Safe', color: '#68fff0', baseRad: 0 },
  { id: 'ashwood', name: 'FALLOUT OUTSKIRTS', subtitle: 'Lv. 1–2 · Irradiated Scrubland & Spore Hounds', x: 72, z: 42, radius: 58, safe: false, levelRange: 'Lv. 1–2', color: '#c4e86b', baseRad: 1.4 },
  { id: 'ruins', name: 'SUNKEN HIGHWAY RUINS', subtitle: 'Lv. 2–4 · Collapsed Overpass & Scavenger Camps', x: -98, z: 28, radius: 66, safe: false, levelRange: 'Lv. 2–4', color: '#e5b869', baseRad: 2.2 },
  { id: 'ash_wastes', name: 'ASH WASTES SOUTH', subtitle: 'Lv. 3–5 · Crashed Orbital Array & Rad-Chargers', x: 14, z: 145, radius: 68, safe: false, levelRange: 'Lv. 3–5', color: '#f0a657', baseRad: 2.6 },
  { id: 'crater', name: 'ISOTOPE CRATER', subtitle: 'Lv. 4–5 · Glowing Acid Lake · Boss: Crater Matriarch', x: 108, z: -68, radius: 58, safe: false, levelRange: 'Lv. 4–5', color: '#8eff4a', baseRad: 4.5 },
  { id: 'mire', name: 'TOXIC MIRE', subtitle: 'Lv. 5–6 · Bubbling Fallout Bog · Boss: Mire Leviathan', x: -108, z: -92, radius: 62, safe: false, levelRange: 'Lv. 5–6', color: '#7dff78', baseRad: 4.8 },
  { id: 'meltdown', name: 'MELTDOWN REACTOR', subtitle: 'Lv. 7–8 · Cracked Cooling Towers · Boss: Reactor Warden', x: 145, z: -158, radius: 66, safe: false, levelRange: 'Lv. 7–8', color: '#d4ff3d', baseRad: 6.5 },
  { id: 'boss_lair', name: 'CRYSTALLINE CALDERA', subtitle: 'Lv. 9–10 · Endgame Lair · Boss: Apex Chitin Behemoth', x: 0, z: -212, radius: 52, safe: false, levelRange: 'Lv. 9–10', color: '#df87ff', baseRad: 5.5 },
];

export const WAYPOINTS = [
  { id: 'wp_sanctuary', name: 'Aegis Sanctuary', x: -5.5, z: 14.5, unlockedByDefault: true },
  { id: 'wp_outskirts', name: 'Fallout Ridge', x: 76, z: 48, unlockedByDefault: false },
  { id: 'wp_ruins', name: 'Sunken Highway', x: -84, z: 24, unlockedByDefault: false },
  { id: 'wp_ash_south', name: 'Crashed Array', x: 16, z: 128, unlockedByDefault: false },
  { id: 'wp_bunker09', name: 'Bunker 09 North', x: -16, z: -130, unlockedByDefault: false },
  { id: 'wp_meltdown', name: 'Reactor Perimeter', x: 118, z: -124, unlockedByDefault: false },
];

export const WEAPON_STYLES = {
  greatsword: {
    id: 'greatsword',
    name: 'Titan Greatsword',
    tagline: 'Heavy wide cleave · Big stagger & knockback',
    color: '#ffb84d',
    atkMult: 1.18,
    speedMult: 0.92,
    critBonus: 0,
    reachBonus: 0.75,
    comboHits: 3,
  },
  twin_blades: {
    id: 'twin_blades',
    name: 'Twin Plasma Blades',
    tagline: 'Ultra-fast 4-hit flurry · +14% Crit & nimble movement',
    color: '#68fff0',
    atkMult: 0.86,
    speedMult: 1.42,
    critBonus: 14,
    reachBonus: 0.0,
    comboHits: 4,
  },
  plasma_rifle: {
    id: 'plasma_rifle',
    name: 'Isotope Pulse Rifle',
    tagline: 'Rapid 3-round plasma bursts from range · Auto-aimed',
    color: '#a8ff4a',
    atkMult: 0.92,
    speedMult: 1.15,
    critBonus: 8,
    reachBonus: 0,
    comboHits: 3,
    isRangedPrimary: true,
  },
};

export const ISOTOPE_GEMS = {
  gem_ruby: {
    id: 'gem_ruby',
    name: 'Ruby Bio-Siphon Core',
    rarity: 'rare',
    color: '#ff5e78',
    stat: 'lifesteal',
    value: 5,
    desc: '+5% Lifesteal on all melee, rifle, and ability hits.',
  },
  gem_volt: {
    id: 'gem_volt',
    name: 'Volt Chain Prism',
    rarity: 'epic',
    color: '#66e3ff',
    stat: 'chainLightning',
    value: 1,
    desc: 'Attacks have a 30% chance to arc chain-lightning to nearby enemies!',
  },
  gem_cherenkov: {
    id: 'gem_cherenkov',
    name: 'Cherenkov Crit Crystal',
    rarity: 'rare',
    color: '#ffe066',
    stat: 'crit',
    value: 9,
    desc: '+9% Crit Chance and +15% Crit Damage.',
  },
  gem_radcore: {
    id: 'gem_radcore',
    name: 'Emerald Meltdown Gem',
    rarity: 'epic',
    color: '#9eff4a',
    stat: 'skillPower',
    value: 18,
    desc: '+18% Ability & Rad-Overcharge Damage.',
  },
  gem_onyx: {
    id: 'gem_onyx',
    name: 'Lead-Core Onyx',
    rarity: 'uncommon',
    color: '#b4c7d6',
    stat: 'maxHp',
    value: 65,
    desc: '+65 Max HP and +10% Radiation Resistance.',
  },
  gem_chrono: {
    id: 'gem_chrono',
    name: 'Chrono Isotope Shard',
    rarity: 'legendary',
    color: '#df87ff',
    stat: 'cdr',
    value: 10,
    desc: '-10% Ability Cooldowns & +10% Move Speed.',
  },
};

export const GEAR_SETS = [
  {
    id: 'set_moss',
    name: 'Moss-Weave Runner Set',
    color: '#6ef29b',
    pieces: ['quartz_blade', 'moss_vest', 'carbon_rebreather'],
    bonus2: '+12% Move Speed & +15% Rad Resistance',
    bonus3: '+20% ATK & +10% Crit Chance',
  },
  {
    id: 'set_reactor',
    name: 'Meltdown Containment Set',
    color: '#d4ff3d',
    pieces: ['meltdown_reaver', 'reactor_hazmat', 'cherenkov_mask'],
    bonus2: '+18% Ability Damage & +15% Rad Resistance',
    bonus3: '+120 Max HP & -12% Ability Cooldowns',
  },
  {
    id: 'set_apex',
    name: 'Apex Sovereign Set',
    color: '#ffb84d',
    pieces: ['behemoth_greatsword', 'aegis_plate', 'apex_halo_helm'],
    bonus2: '+25% All Damage & +8% Lifesteal',
    bonus3: '+220 Max HP, +18% Crit & +30% Skill Power',
  },
];

export const DRONE_MODES = {
  laser: { id: 'laser', name: 'Pulse Laser', color: '#68fff0', desc: 'Rapid single-target beams with high precision.' },
  plasma: { id: 'plasma', name: 'Rad-Mortar', color: '#a8ff4a', desc: 'Explosive radioactive plasma splash hitting packs of enemies.' },
  healer: { id: 'healer', name: 'Bio-Medic', color: '#7effb2', desc: 'Periodically heals your HP and scrubs ambient Radiation.' },
};

export const SKIFF_SKINS = {
  standard: { id: 'standard', name: 'Aegis Issue', cost: 0, hull: 0x35464a, glow: 0x68fff0 },
  hazmat_gold: { id: 'hazmat_gold', name: 'Hazmat Caution', cost: 140, hull: 0x9c8222, glow: 0xffe047 },
  cherenkov_neon: { id: 'cherenkov_neon', name: 'Cherenkov Acid', cost: 220, hull: 0x223d28, glow: 0x9eff4a },
  void_apex: { id: 'void_apex', name: 'Apex Singularity', cost: 340, hull: 0x3a244f, glow: 0xdc78ff },
};

export const PLAYER_TITLES = [
  { id: 't_drifter', name: 'Basin Drifter', req: 'Starter Title', unlockedByDefault: true },
  { id: 't_stalker', name: 'Fallout Stalker', req: 'Reach Level 3', check: (p, prog) => p.level >= 3 },
  { id: 't_rift', name: 'Rift Breaker', req: 'Clear any Raid Rift', check: (p, prog) => (prog.riftsCleared || 0) >= 1 },
  { id: 't_storm', name: 'Stormwalker', req: 'Discover 4 Waypoints', check: (p, prog) => prog.discoveredWaypoints.size >= 4 },
  { id: 't_titan', name: 'Titanslayer', req: 'Defeat 2 World Bosses', check: (p, prog) => (prog.achievements.ach_bosses?.unlocked) },
  { id: 't_apex', name: 'Apex Legend', req: 'Reach Sanctuary Rank 5 or Clear Rift III', check: (p, prog) => prog.getFactionRank().current.rank >= 5 || (prog.riftsCleared || 0) >= 3 },
];

export const RAID_RIFTS = [
  {
    id: 'rift_1',
    name: 'Rift I: Reactor Spillway',
    minLevel: 2,
    color: '#8eff4a',
    desc: '3 escalating mutant waves + Spillway Overlord Mega-Boss. Guaranteed Isotope Gem & Rare+ Gear!',
    waves: [
      ['spore_hound', 'scavenger', 'spore_hound', 'scavenger'],
      ['scavenger', 'stalker', 'rad_spitter', 'stalker'],
      ['crater_matriarch', 'rad_spitter', 'stalker'],
    ],
    rewards: { xp: 360, shards: 150, rep: 140, gemRarity: 'rare', gearTier: 4 },
  },
  {
    id: 'rift_2',
    name: 'Rift II: Bio-Lab Sector 07',
    minLevel: 5,
    color: '#66e3ff',
    desc: '3 toxic swarm waves + Mire Leviathan & Elites. Guaranteed Epic Gem & Epic Gear!',
    waves: [
      ['stalker', 'rad_spitter', 'charger', 'rad_spitter'],
      ['charger', 'meltdown_brute', 'rad_spitter', 'stalker'],
      ['mire_leviathan', 'rad_spitter', 'charger'],
    ],
    rewards: { xp: 680, shards: 280, rep: 220, gemRarity: 'epic', gearTier: 7 },
  },
  {
    id: 'rift_3',
    name: 'Rift III: Meltdown Singularity',
    minLevel: 8,
    color: '#df87ff',
    desc: 'Endgame raid gauntlet culminating in the Mythic Apex Behemoth. Guaranteed Legendary Gear & Gem!',
    waves: [
      ['meltdown_brute', 'rad_spitter', 'meltdown_brute', 'charger'],
      ['reactor_warden', 'rad_spitter', 'meltdown_brute'],
      ['apex_behemoth', 'meltdown_brute', 'rad_spitter'],
    ],
    rewards: { xp: 1350, shards: 560, rep: 380, gemRarity: 'legendary', gearTier: 10 },
  },
];

export const DIFFICULTIES = {
  normal: { id: 'normal', name: 'Standard Fallout', enemyMult: 1.0, radMult: 1.0, rewardMult: 1.0, desc: 'Balanced single-player MMORPG progression.' },
  hardcore: { id: 'hardcore', name: 'Hardcore Meltdown', enemyMult: 1.45, radMult: 1.5, rewardMult: 1.6, desc: '+45% Enemy HP/DMG, +50% Radiation, +60% XP & Rare Loot!' },
};

export const SUIT_PRESETS = [
  { id: 'ranger', name: 'Fallout Olive', coat: 0x3c4f3d, visor: 0x9eff57 },
  { id: 'aegis', name: 'Aegis Cyan', coat: 0x2c4a52, visor: 0x68fff0 },
  { id: 'hazmat', name: 'Hazmat Amber', coat: 0x7d6522, visor: 0xffe047 },
  { id: 'crimson', name: 'Vanguard Rust', coat: 0x6b2f2c, visor: 0xff7a5c },
  { id: 'void', name: 'Caldera Violet', coat: 0x4b3161, visor: 0xdf87ff },
];

