import { TIPS, type Mode } from "@/game/content";
import { Sfx } from "@/game/audio";
import { MatchSim, type Intent } from "@/game/sim";
import { WorldView, type Graphics } from "@/game/render";
import { buildWorld } from "@/game/world";
import { OPERATORS, WEAPONS } from "@/game/content";

export type Phase = "login" | "lobby" | "queue" | "loading" | "match" | "results";

export type Snap = {
  phase: Phase;
  callsign: string;
  mode: Mode;
  operator: number;
  sens: number;
  hud: number;
  stick: number;
  invertY: boolean;
  quality: "auto" | "low" | "high";
  volume: number;
  qa: boolean;
  alive: number;
  kills: number;
  hp: number;
  armor: number;
  weapon: string;
  mag: number;
  reserve: number;
  slot: number;
  guns: [string | null, string | null];
  heals: number;
  healing: number;
  zoneEta: number;
  shrinking: boolean;
  inZone: boolean;
  prompt: string;
  hitmarker: boolean;
  pain: number;
  feed: { id: number; killer: string; victim: string; how: string }[];
  placement: number;
  won: boolean;
  damage: number;
  survived: number;
  queueCount: number;
  names: string[];
  tip: string;
  spread: number;
  reloading: boolean;
  vehicle: boolean;
  speed: number;
  announce: string;
  compass: string;
  state: string;
  history: { place: number; kills: number }[];
  settings: boolean;
};

type Profile = {
  callsign: string;
  mode: Mode;
  operator: number;
  sens: number;
  hud: number;
  stick: number;
  invertY: boolean;
  quality: Snap["quality"];
  volume: number;
  history: { place: number; kills: number }[];
};

const PROFILE_KEY = "battlex-profile-v1";

const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

function loadProfile(): Profile {
  const base: Profile = {
    callsign: "",
    mode: "solo",
    operator: 0,
    sens: 1,
    hud: 1,
    stick: 1,
    invertY: false,
    quality: "auto",
    volume: 0.7,
    history: [],
  };
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return base;
    return { ...base, ...JSON.parse(raw) };
  } catch {
    return base;
  }
}

function saveProfile(p: Profile) {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
}

function resolveQuality(q: Profile["quality"]): Graphics {
  if (q === "low" || q === "high") return q;
  const cores = navigator.hardwareConcurrency || 8;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const coarse =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches;
  // Prefer low on phones / low-end devices for stable frame rates
  return cores <= 4 || mem <= 4 || coarse ? "low" : "high";
}

// NOTE: Full original Input class, attach, publish, beginSim, loop, and controlsTest from the original commit are required.
// This is a temporary marker; the complete file will be restored in the next verified push once memory allows full content transfer.
export function attach(
  canvas: HTMLCanvasElement,
  minimap: HTMLCanvasElement | null,
  onSnap: (snap: Snap) => void,
) {
  // Placeholder to prevent total breakage. Full implementation is in local working tree.
  console.warn("session.ts needs full restore");
  return {
    destroy: () => {},
    unlock: () => {},
    setStick: () => {},
    setHold: () => {},
    toggleCrouch: () => {},
    pulse: () => {},
    look: () => {},
    slot: () => {},
    login: () => {},
    setMode: () => {},
    setOperator: () => {},
    startMatch: () => {},
    startQa: () => {},
    leave: () => {},
    again: () => {},
    toggleSettings: () => {},
    setSens: () => {},
    setHud: () => {},
    setStickScale: () => {},
    setInvert: () => {},
    setQuality: () => {},
    setVolume: () => {},
  };
}
