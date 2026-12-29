export type Mode = "solo" | "duo" | "squad";

export type WeaponId = "melee" | "pistol" | "smg" | "rifle" | "shotgun" | "sniper";

export type WeaponDef = {
  id: WeaponId;
  name: string;
  damage: number;
  pellets: number;
  rpm: number;
  mag: number;
  reload: number;
  spread: number;
  ads: number;
  range: number;
  auto: boolean;
  ammo: "none" | "light" | "shell" | "heavy";
};

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  melee: {
    id: "melee",
    name: "Kukri",
    damage: 42,
    pellets: 1,
    rpm: 110,
    mag: 1,
    reload: 0,
    spread: 0,
    ads: 0,
    range: 2.35,
    auto: true,
    ammo: "none",
  },
  pistol: {
    id: "pistol",
    name: "Vikar",
    damage: 21,
    pellets: 1,
    rpm: 320,
    mag: 12,
    reload: 1.35,
    spread: 0.028,
    ads: 0.012,
    range: 70,
    auto: false,
    ammo: "light",
  },
  smg: {
    id: "smg",
    name: "Chita",
    damage: 11,
    pellets: 1,
    rpm: 860,
    mag: 32,
    reload: 1.55,
    spread: 0.055,
    ads: 0.03,
    range: 55,
    auto: true,
    ammo: "light",
  },
  rifle: {
    id: "rifle",
    name: "Arjun",
    damage: 18,
    pellets: 1,
    rpm: 560,
    mag: 30,
    reload: 1.85,
    spread: 0.02,
    ads: 0.008,
    range: 140,
    auto: true,
    ammo: "light",
  },
  shotgun: {
    id: "shotgun",
    name: "Bhairav",
    damage: 10,
    pellets: 7,
    rpm: 78,
    mag: 5,
    reload: 2.3,
    spread: 0.14,
    ads: 0.09,
    range: 28,
    auto: false,
    ammo: "shell",
  },
  sniper: {
    id: "sniper",
    name: "Teer",
    damage: 86,
    pellets: 1,
    rpm: 42,
    mag: 5,
    reload: 2.5,
    spread: 0.004,
    ads: 0.0008,
    range: 220,
    auto: false,
    ammo: "heavy",
  },
};

export const OPERATORS = [
  {
    id: "kaal",
    name: "KAAL",
    role: "Assault",
    blurb: "Faster reloads. Built for the first house.",
    reloadMul: 0.86,
    speedMul: 1,
    healMul: 1,
    bonusArmor: 0,
    bonusHeal: 0,
  },
  {
    id: "nila",
    name: "NILA",
    role: "Support",
    blurb: "Carries a medkit and patches faster.",
    reloadMul: 1,
    speedMul: 1,
    healMul: 0.72,
    bonusArmor: 0,
    bonusHeal: 1,
  },
  {
    id: "raza",
    name: "RAZA",
    role: "Anchor",
    blurb: "Drops with a vest. Slightly heavier stride.",
    reloadMul: 1,
    speedMul: 0.94,
    healMul: 1,
    bonusArmor: 40,
    bonusHeal: 0,
  },
  {
    id: "vira",
    name: "VIRA",
    role: "Scout",
    blurb: "Longer sprint. First to the crate.",
    reloadMul: 1,
    speedMul: 1.08,
    healMul: 1,
    bonusArmor: 0,
    bonusHeal: 0,
  },
] as const;

export const BOT_NAMES = [
  "Arjun", "Meera", "Kabir", "Zoya", "Dev", "Anaya", "Ishaan", "Riya", "Vivaan", "Sana",
  "Ayaan", "Kiara", "Reyansh", "Myra", "Advait", "Inaaya", "Shaurya", "Diya", "Aarav", "Pari",
  "Veer", "Anika", "Rohan", "Tara", "Neel", "Aisha", "Krish", "Mira", "Yash", "Noor",
  "Harsh", "Lavanya", "Om", "Sara", "Vikram", "Aditi", "Rehan", "Nisha", "Farhan", "Isha",
  "Kian", "Amaya", "Devansh", "Rhea", "Arnav", "Saanvi", "Kabirjot", "Zara", "Nikhil", "Aanya",
];

export const ZONE_PHASES = [
  { hold: 32, shrink: 24, radius: 155, dps: 2 },
  { hold: 22, shrink: 18, radius: 100, dps: 4 },
  { hold: 18, shrink: 16, radius: 58, dps: 7 },
  { hold: 14, shrink: 13, radius: 26, dps: 12 },
  { hold: 12, shrink: 12, radius: 8, dps: 18 },
];

export const TIPS = [
  "The storm does not care about your vest. Move early.",
  "Shotguns own doorways. Rifles own the road.",
  "Duo and squad bots will loot and fight with you.",
  "Jeeps are loud. They also outrun the circle.",
  "Aim down sights before you tap fire on a rifle.",
  "High ground compounds have the better crates.",
];

export function teamSize(mode: Mode) {
  if (mode === "duo") return 2;
  if (mode === "squad") return 4;
  return 1;
}
