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
  lookX = 0;
  lookY = 0;
  pulses = { jump: false, reload: false, interact: false, heal: false, drop: false, slot: -1 as -1 | 0 | 1 };
  private prev = new Set<string>();

  attach(canvas: HTMLCanvasElement) {
    const down = (e: KeyboardEvent) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === "KeyC") this.crouch = !this.crouch;
    };
    const up = (e: KeyboardEvent) => this.keys.delete(e.code);
    const md = (e: MouseEvent) => {
      const onCanvas = e.target === canvas || document.pointerLockElement === canvas;
      if (!onCanvas) return;
      if (e.button === 0) this.fire = true;
      if (e.button === 2) this.aim = true;
    };
    const mu = (e: MouseEvent) => {
      if (e.button === 0) this.fire = false;
      if (e.button === 2) this.aim = false;
    };
    const mm = (e: MouseEvent) => {
      if (document.pointerLockElement === canvas) {
        this.lookX += e.movementX;
        this.lookY += e.movementY;
      }
    };
    const lock = () => {
      if (window.matchMedia("(pointer: coarse)").matches) return;
      void canvas.requestPointerLock?.();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("mouseup", mu);
    canvas.addEventListener("mousedown", md);
    window.addEventListener("mousemove", mm);
    canvas.addEventListener("click", lock);
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    window.addEventListener("blur", () => {
      this.keys.clear();
      this.fire = false;
      this.aim = false;
    });
    this.detachKeys = () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("mouseup", mu);
      canvas.removeEventListener("mousedown", md);
      window.removeEventListener("mousemove", mm);
      canvas.removeEventListener("click", lock);
    };
  }

  private detachKeys = () => {};

  detach() {
    this.detachKeys();
  }

  setForced(codes: string[]) {
    this.forced = codes;
  }

  held() {
    return this.forced ? new Set(this.forced) : this.keys;
  }

  consumeLook() {
    const v = { x: this.lookX, y: this.lookY };
    this.lookX = 0;
    this.lookY = 0;
    return v;
  }

  sample(driving: boolean): Intent {
    const held = this.held();
    let moveX = 0;
    let moveY = 0;
    if (held.has("KeyW") || held.has("ArrowUp")) moveY += 1;
    if (held.has("KeyS") || held.has("ArrowDown")) moveY -= 1;
    if (held.has("KeyD") || held.has("ArrowRight")) moveX += 1;
    if (held.has("KeyA") || held.has("ArrowLeft")) moveX -= 1;
    if (this.stickOn && !this.forced) {
      moveX = this.stickX;
      moveY = this.stickY;
    }
    const mag = Math.hypot(moveX, moveY);
    if (mag > 1) {
      moveX /= mag;
      moveY /= mag;
    }
    const steer = driving ? (this.steerOverride ?? -moveX) : 0;
    const throttle = driving ? moveY : 0;
    const edge = (code: string) => held.has(code) && !this.prev.has(code);
    const intent: Intent = {
      moveX,
      moveY,
      steer,
      throttle,
      jump: this.pulses.jump || edge("Space"),
      crouch: this.crouch || held.has("ControlLeft"),
      sprint: this.sprint || held.has("ShiftLeft"),
      fire: this.fire || this.hudFire || held.has("KeyF"),
      aim: this.aim || this.hudAim || held.has("MouseRight") || held.has("KeyV"),
      reload: this.pulses.reload || edge("KeyR"),
      interact: this.pulses.interact || edge("KeyE"),
      heal: this.pulses.heal || edge("KeyQ"),
      slot: this.pulses.slot,
      drop: this.pulses.drop || edge("KeyG") || edge("Space"),
    };
    if (!driving && held.has("Space")) intent.jump = this.pulses.jump || edge("Space");
    this.prev = new Set(held);
    return intent;
  }

  clearPulses() {
    this.pulses.jump = false;
    this.pulses.reload = false;
    this.pulses.interact = false;
    this.pulses.heal = false;
    this.pulses.drop = false;
    this.pulses.slot = -1;
  }
}

export type GameApi = {
  destroy: () => void;
  unlock: () => void;
  setStick: (x: number, y: number, on: boolean) => void;
  setHold: (name: "fire" | "aim" | "sprint", down: boolean) => void;
  toggleCrouch: () => void;
  pulse: (name: "jump" | "reload" | "interact" | "heal" | "drop") => void;
  look: (dx: number, dy: number) => void;
  slot: (index: 0 | 1) => void;
  login: (name: string) => void;
  setMode: (mode: Mode) => void;
  setOperator: (index: number) => void;
  startMatch: () => void;
  startQa: () => void;
  leave: () => void;
  again: () => void;
  toggleSettings: () => void;
  setSens: (n: number) => void;
  setHud: (n: number) => void;
  setStickScale: (n: number) => void;
  setInvert: (v: boolean) => void;
  setQuality: (q: Snap["quality"]) => void;
  setVolume: (n: number) => void;
};

export function attach(
  canvas: HTMLCanvasElement,
  minimap: HTMLCanvasElement | null,
  onSnap: (snap: Snap) => void,
): GameApi {
  const profile = loadProfile();
  const input = new Input();
  input.attach(canvas);
  const sfx = new Sfx();
  sfx.volume = profile.volume;
  const view = new WorldView(canvas, buildWorld(), resolveQuality(profile.quality));
  const miniCtx = minimap?.getContext("2d") ?? null;

  let sim: MatchSim | null = null;
  let phase: Phase = profile.callsign ? "lobby" : "login";
  let settings = false;
  let queueCount = 0;
  let queueNames: string[] = [];
  let tip = TIPS[0];
  let last = performance.now();
  let acc = 0;
  let hudAcc = 0;
  let raf = 0;
  let dead = false;
  let shotSeen = 0;
  let hitSeen = 0;
  let painSeen = 0;
  let ended = false;
  const qa = new URLSearchParams(location.search).has("qa");

  const compassOf = (yaw: number) => {
    const h = (((-yaw * 180) / Math.PI) % 360 + 360) % 360;
    return COMPASS[Math.round(h / 45) % 8];
  };

  const publish = () => {
    const p = sim?.player;
    const gun = p?.weapons[p.slot];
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
      qa,
      alive: sim ? sim.actors.filter((a) => a.state !== "dead").length : 50,
      kills: p?.kills ?? 0,
      hp: p ? Math.max(0, p.hp) : 100,
      armor: p?.armor ?? 0,
      weapon: gun ? WEAPONS[gun.id].name : "Fists",
      mag: gun && gun.id !== "melee" ? gun.mag : 0,
      reserve: gun && gun.id !== "melee" ? gun.reserve : 0,
      slot: p?.slot ?? 0,
      guns: [
        p?.weapons[0] ? WEAPONS[p.weapons[0].id].name : null,
        p?.weapons[1] ? WEAPONS[p.weapons[1].id].name : null,
      ],
      heals: p?.heals ?? 0,
      healing: p && p.healT > 0 ? 1 - p.healT / (3.1 * OPERATORS[p.op].healMul) : 0,
      zoneEta: sim?.zoneEta() ?? 0,
      shrinking: sim?.shrinking ?? false,
      inZone: sim && p ? sim.inZone(p) : true,
      prompt: sim?.prompt ?? "",
      hitmarker: (sim?.hitmarker ?? 0) > 0,
      pain: sim?.damageFlash ?? 0,
      feed: sim?.feed.map((f) => ({ id: f.id, killer: f.killer, victim: f.victim, how: f.how })) ?? [],
      placement: sim?.placement ?? 1,
      won: sim?.won ?? false,
      damage: Math.round(p?.damage ?? 0),
      survived: Math.round(p?.aliveTime ?? 0),
      queueCount,
      names: queueNames,
      tip,
      spread: sim?.spread ?? 0.02,
      reloading: (p?.reloadT ?? 0) > 0,
      vehicle: p?.state === "vehicle",
      speed: sim ? Math.abs(sim.controlledSpeed()) : 0,
      announce: (sim?.announceT ?? 0) > 0 ? sim!.announcer : "",
      compass: sim ? compassOf(p?.state === "vehicle" && p.vehicle >= 0 ? sim.jeeps[p.vehicle].yaw : sim.camYaw) : "N",
      state: p?.state ?? "lobby",
      history: profile.history.slice(0, 5),
      settings,
    };
    onSnap(snap);
  };

  const beginSim = (qaMode: boolean) => {
    sim = new MatchSim({
      mode: profile.mode,
      operator: profile.operator,
      callsign: profile.callsign || "ROOK",
      qa: qaMode,
      seed: qaMode ? 7 : Date.now() & 0xffffffff,
    });
    phase = "match";
    ended = false;
    shotSeen = 0;
    acc = 0;
    publish();
  };

  const finishMatch = () => {
    if (!sim || ended) return;
    ended = true;
    phase = "results";
    profile.history.unshift({ place: sim.placement, kills: sim.player.kills });
    profile.history = profile.history.slice(0, 8);
    saveProfile(profile);
    if (sim.won) sfx.win();
    publish();
  };

  const loop = (now: number) => {
    if (dead) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (phase === "queue") {
      queueCount = Math.min(50, Math.floor((queueCount + dt * 22)));
      if (queueNames.length < queueCount) {
        queueNames = Array.from({ length: queueCount }, (_, i) => (i === 0 ? profile.callsign || "You" : `Op ${i + 1}`));
      }
      if (queueCount >= 50) {
        phase = "loading";
        queueCount = 50;
        tip = TIPS[Math.floor(Math.random() * TIPS.length)];
        window.setTimeout(() => {
          if (!dead && phase === "loading") beginSim(false);
        }, 700);
      }
    }
    if (sim && phase === "match") {
      const look = input.consumeLook();
      const sens = 0.0026 * profile.sens;
      sim.applyLook(look.x, look.y, sens, profile.invertY);
      acc += dt;
      const step = 1 / 40;
      let guard = 0;
      let pulsed = false;
      const driving = sim.player.state === "vehicle";
      while (acc >= step && guard < 4) {
        const intent = input.sample(driving);
        if (!pulsed) input.clearPulses();
        pulsed = true;
        sim.setVehicleInput(intent.steer, intent.throttle);
        const gun = sim.player.weapons[sim.player.slot];
        if (gun && !WEAPONS[gun.id].auto && intent.fire) {
          // Semi-auto: only the rising edge.
        }
        sim.step(step, intent);
        acc -= step;
        guard++;
      }
      if (sim.shotSeq !== shotSeen) {
        shotSeen = sim.shotSeq;
        const g = sim.player.weapons[sim.player.slot];
        sfx.shot(g?.id ?? "rifle");
      }
      if (sim.hitmarker > 0 && hitSeen !== 1) {
        hitSeen = 1;
        sfx.hit();
      }
      if (sim.hitmarker <= 0) hitSeen = 0;
      if (sim.damageFlash > 0.3 && painSeen === 0) {
        painSeen = 1;
        sfx.hurt();
      }
      if (sim.damageFlash <= 0) painSeen = 0;
      sfx.plane(sim.player.state === "plane");
      if (sim.over && sim.time > (sim.won ? sim.winAt : sim.playerDeadAt) + 1.15) finishMatch();
      if (miniCtx && minimap) {
        const rect = minimap.getBoundingClientRect();
        const size = Math.max(64, Math.floor(rect.width * (window.devicePixelRatio || 1)));
        if (minimap.width !== size) {
          minimap.width = size;
          minimap.height = size;
        }
        view.drawMinimap(miniCtx, sim);
      }
    } else {
      sfx.plane(false);
    }
    view.draw(phase === "match" ? sim : null, dt);
    hudAcc += dt;
    if (hudAcc > 0.1) {
      hudAcc = 0;
      if (phase === "match" || phase === "queue" || phase === "results") publish();
    }
    raf = requestAnimationFrame(loop);
  };

  const onResize = () => view.resize();
  window.addEventListener("resize", onResize);
  view.resize();
  publish();
  raf = requestAnimationFrame(loop);

  window.__controlsTest = {
    getYaw: () => sim?.controlledYaw() ?? 0,
    getSpeed: () => sim?.controlledSpeed() ?? 0,
    setKeys: (codes: string[]) => input.setForced(codes),
    setSteer: (v: number) => {
      input.steerOverride = v;
    },
  };

  return {
    destroy: () => {
      dead = true;
      cancelAnimationFrame(raf);
      input.detach();
      window.removeEventListener("resize", onResize);
      sfx.plane(false);
      view.destroy();
      if (window.__controlsTest) delete window.__controlsTest;
    },
    unlock: () => sfx.unlock(),
    setStick: (x, y, on) => {
      input.stickX = x;
      input.stickY = y;
      input.stickOn = on;
    },
    setHold: (name, down) => {
      if (name === "fire") input.hudFire = down;
      else if (name === "aim") input.hudAim = down;
      else input.sprint = down;
    },
    toggleCrouch: () => {
      input.crouch = !input.crouch;
    },
    pulse: (name) => {
      input.pulses[name] = true;
    },
    look: (dx, dy) => {
      input.lookX += dx;
      input.lookY += dy;
    },
    slot: (index) => {
      input.pulses.slot = index;
    },
    login: (name) => {
      profile.callsign = name.trim().slice(0, 14) || "ROOK";
      saveProfile(profile);
      phase = "lobby";
      publish();
    },
    setMode: (mode) => {
      profile.mode = mode;
      saveProfile(profile);
      publish();
    },
    setOperator: (index) => {
      profile.operator = index;
      saveProfile(profile);
      publish();
    },
    startMatch: () => {
      if (phase === "queue" || phase === "loading" || phase === "match") return;
      phase = "queue";
      queueCount = 1;
      queueNames = [profile.callsign || "You"];
      sim = null;
      publish();
    },
    startQa: () => beginSim(true),
    leave: () => {
      sim = null;
      phase = "lobby";
      settings = false;
      input.setForced([]);
      input.forced = null;
      publish();
    },
    again: () => {
      phase = "queue";
      queueCount = 1;
      queueNames = [profile.callsign || "You"];
      sim = null;
      publish();
    },
    toggleSettings: () => {
      settings = !settings;
      publish();
    },
    setSens: (n) => {
      profile.sens = n;
      saveProfile(profile);
      publish();
    },
    setHud: (n) => {
      profile.hud = n;
      saveProfile(profile);
      publish();
    },
    setStickScale: (n) => {
      profile.stick = n;
      saveProfile(profile);
      publish();
    },
    setInvert: (v) => {
      profile.invertY = v;
      saveProfile(profile);
      publish();
    },
    setQuality: (q) => {
      profile.quality = q;
      saveProfile(profile);
      publish();
    },
    setVolume: (n) => {
      profile.volume = n;
      sfx.volume = n;
      saveProfile(profile);
      publish();
    },
  };
}

declare global {
  interface Window {
    __controlsTest?: {
      getYaw: () => number;
      getSpeed: () => number;
      setSteer?: (v: number) => void;
      setKeys?: (codes: string[]) => void;
    };
  }
}
