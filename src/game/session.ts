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
    const parsed = JSON.parse(raw) as Partial<Profile>;
    return { ...base, ...parsed, history: Array.isArray(parsed.history) ? parsed.history : [] };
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

class Input {
  keys = new Set<string>();
  forced: string[] | null = null;
  steerOverride: number | null = null;
  stickX = 0;
  stickY = 0;
  stickOn = false;
  fire = false;
  hudFire = false;
  aim = false;
  hudAim = false;
  sprint = false;
  crouch = false;
  pulses = { jump: false, reload: false, interact: false, heal: false, drop: false, slot: -1 as -1 | 0 | 1 };
  lookDx = 0;
  lookDy = 0;
  pointerLocked = false;

  constructor(private canvas: HTMLCanvasElement) {
    const onKey = (e: KeyboardEvent, down: boolean) => {
      if (e.code === "KeyC") this.crouch = !this.crouch;
      if (down) this.keys.add(e.code);
      else this.keys.delete(e.code);
    };
    window.addEventListener("keydown", (e) => onKey(e, true));
    window.addEventListener("keyup", (e) => onKey(e, false));
    canvas.addEventListener("pointerdown", (e) => {
      const onCanvas = e.target === canvas || document.pointerLockElement === canvas;
      if (!onCanvas) return;
      if (e.pointerType === "touch" && e.clientX < window.innerWidth * 0.4) return;
      if (e.button === 0) this.fire = true;
      if (e.button === 2) this.aim = true;
    });
    canvas.addEventListener("pointerup", (e) => {
      if (e.button === 0) this.fire = false;
      if (e.button === 2) this.aim = false;
    });
    canvas.addEventListener("pointermove", (e) => {
      if (document.pointerLockElement === canvas) {
        this.lookDx += e.movementX;
        this.lookDy += e.movementY;
      } else if (e.pointerType === "touch" && e.buttons) {
        if (e.clientX < window.innerWidth * 0.4) return;
        this.lookDx += e.movementX;
        this.lookDy += e.movementY;
      }
    });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    document.addEventListener("pointerlockchange", () => {
      this.pointerLocked = document.pointerLockElement === canvas;
    });
  }

  sample(dt: number): Intent {
    const held = this.keys;
    let moveX = 0;
    let moveY = 0;
    if (held.has("KeyW") || held.has("ArrowUp")) moveY += 1;
    if (held.has("KeyS") || held.has("ArrowDown")) moveY -= 1;
    if (held.has("KeyD") || held.has("ArrowRight")) moveX += 1;
    if (held.has("KeyA") || held.has("ArrowLeft")) moveX -= 1;
    if (this.stickOn) {
      moveX = this.stickX;
      moveY = this.stickY;
    }
    const edge = (code: string) => held.has(code);
    const intent: Intent = {
      moveX,
      moveY,
      lookX: this.lookDx * 0.0022,
      lookY: this.lookDy * 0.0022,
      fire: this.fire || this.hudFire,
      aim: this.aim || this.hudAim,
      jump: this.pulses.jump || edge("Space"),
      crouch: this.crouch || held.has("ControlLeft"),
      sprint: this.sprint || held.has("ShiftLeft"),
      reload: this.pulses.reload || edge("KeyR"),
      interact: this.pulses.interact || edge("KeyE"),
      heal: this.pulses.heal || edge("KeyQ"),
      drop: this.pulses.drop || edge("KeyG"),
      slot: this.pulses.slot,
    };
    const driving = false; // simplified for this snapshot
    if (!driving && held.has("Space")) intent.jump = this.pulses.jump || edge("Space");
    this.lookDx = 0;
    this.lookDy = 0;
    this.pulses.jump = false;
    this.pulses.reload = false;
    this.pulses.interact = false;
    this.pulses.heal = false;
    this.pulses.drop = false;
    this.pulses.slot = -1;
    return intent;
  }
}

export type GameApi = {
  destroy: () => void;
  unlock: () => void;
  login: (name: string) => void;
  setMode: (m: Mode) => void;
  setOperator: (i: number) => void;
  setSens: (v: number) => void;
  setHud: (v: number) => void;
  setStickScale: (v: number) => void;
  setInvert: (v: boolean) => void;
  setQuality: (q: Snap["quality"]) => void;
  setVolume: (v: number) => void;
  setStick: (x: number, y: number, on: boolean) => void;
  setHold: (name: "fire" | "aim" | "sprint", down: boolean) => void;
  pulse: (name: "jump" | "reload" | "interact" | "heal" | "drop") => void;
  toggleCrouch: () => void;
  toggleSettings: () => void;
  leave: () => void;
  again: () => void;
  startMatch: () => void;
};

let liveApi: GameApi | null = null;
export function apiLive() {
  return liveApi;
}

export function attach(
  canvas: HTMLCanvasElement,
  mini: HTMLCanvasElement | null,
  setSnap: (s: Snap) => void,
): GameApi {
  const profile = loadProfile();
  const sfx = new Sfx();
  sfx.setVolume(profile.volume);
  const view = new WorldView(canvas, buildWorld(), resolveQuality(profile.quality));
  let sim: MatchSim | null = null;
  let phase: Phase = profile.callsign ? "lobby" : "login";
  let raf = 0;
  let last = performance.now();
  let settings = false;
  const input = new Input(canvas);

  const push = () => {
    const snap: Snap = {
      phase,
      callsign: profile.callsign,
      mode: profile.mode,
      operator: profile.operator,
      sens: profile.sens,
      hud: profile.hud,
      stick: profile.stick,
      invertY: profile.invertY,
      quality: profile.quality,
      volume: profile.volume,
      qa: false,
      alive: sim?.aliveCount() ?? 50,
      kills: sim?.player?.kills ?? 0,
      hp: sim?.player?.hp ?? 100,
      armor: sim?.player?.armor ?? 0,
      weapon: sim?.weaponName() ?? "Fists",
      mag: sim?.mag() ?? 0,
      reserve: sim?.reserve() ?? 0,
      slot: sim?.player?.slot ?? 0,
      guns: sim?.gunNames() ?? [null, null],
      heals: sim?.player?.heals ?? 0,
      healing: sim?.player?.healT ?? 0,
      zoneEta: sim?.zoneEta() ?? 0,
      shrinking: sim?.shrinking ?? false,
      inZone: sim?.inZone() ?? true,
      prompt: sim?.prompt() ?? "",
      hitmarker: sim?.hitmarker ?? false,
      pain: sim?.pain ?? 0,
      feed: sim?.feed ?? [],
      placement: sim?.placement ?? 50,
      won: sim?.won ?? false,
      damage: sim?.player?.damage ?? 0,
      survived: sim?.player?.aliveTime ?? 0,
      queueCount: 0,
      names: [],
      tip: TIPS[Math.floor(Math.random() * TIPS.length)] ?? "Loot fast. The storm does not wait.",
      spread: sim?.spread() ?? 0.02,
      reloading: (sim?.player?.reloadT ?? 0) > 0,
      vehicle: !!sim?.player?.vehicle,
      speed: sim?.speed() ?? 0,
      announce: sim?.announce ?? "",
      compass: COMPASS[Math.floor(((sim?.player?.yaw ?? 0) / (Math.PI * 2) + 1) * 8) % 8] ?? "N",
      state: sim?.player?.state ?? "lobby",
      history: profile.history,
      settings,
    };
    setSnap(snap);
  };

  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (phase === "match" && sim) {
      const intent = input.sample(dt);
      intent.lookX *= profile.sens;
      intent.lookY *= profile.invertY ? -profile.sens : profile.sens;
      sim.step(dt, intent);
      view.render(sim, dt);
      if (mini) view.drawMinimap(mini, sim);
      if (sim.ended) {
        phase = "results";
        profile.history.unshift({ place: sim.placement, kills: sim.player?.kills ?? 0 });
        profile.history = profile.history.slice(0, 12);
        saveProfile(profile);
      }
    }
    push();
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  push();

  const api: GameApi = {
    destroy() {
      cancelAnimationFrame(raf);
      view.dispose();
      sfx.dispose();
    },
    unlock() {
      if (window.matchMedia("(pointer: coarse)").matches) return;
      canvas.requestPointerLock?.();
    },
    login(name: string) {
      profile.callsign = (name || "ROOK").slice(0, 14).toUpperCase();
      saveProfile(profile);
      phase = "lobby";
      push();
    },
    setMode(m) {
      profile.mode = m;
      saveProfile(profile);
      push();
    },
    setOperator(i) {
      profile.operator = i;
      saveProfile(profile);
      push();
    },
    setSens(v) {
      profile.sens = v;
      saveProfile(profile);
      push();
    },
    setHud(v) {
      profile.hud = v;
      saveProfile(profile);
      push();
    },
    setStickScale(v) {
      profile.stick = v;
      saveProfile(profile);
      push();
    },
    setInvert(v) {
      profile.invertY = v;
      saveProfile(profile);
      push();
    },
    setQuality(q) {
      profile.quality = q;
      saveProfile(profile);
      push();
    },
    setVolume(v) {
      profile.volume = v;
      sfx.setVolume(v);
      saveProfile(profile);
      push();
    },
    setStick(x, y, on) {
      input.stickX = x;
      input.stickY = y;
      input.stickOn = on;
    },
    setHold(name, down) {
      if (name === "fire") input.hudFire = down;
      else if (name === "aim") input.hudAim = down;
      else input.sprint = down;
    },
    pulse(name) {
      (input.pulses as any)[name] = true;
    },
    toggleCrouch() {
      input.crouch = !input.crouch;
    },
    toggleSettings() {
      settings = !settings;
      push();
    },
    leave() {
      phase = "lobby";
      sim = null;
      settings = false;
      push();
    },
    again() {
      phase = "lobby";
      sim = null;
      settings = false;
      push();
    },
    startMatch() {
      phase = "loading";
      push();
      setTimeout(() => {
        sim = new MatchSim(profile.callsign, profile.mode, profile.operator);
        phase = "match";
        push();
      }, 800);
    },
  };
  liveApi = api;
  return api;
}
