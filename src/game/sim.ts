import { BOT_NAMES, OPERATORS, WEAPONS, ZONE_PHASES, teamSize, type Mode, type WeaponId } from "@/game/content";
import { clamp, dampAngle, forwardFromYaw, lerp, mulberry32, rightFromYaw } from "@/game/math";
import {
  MAP_R,
  buildWorld,
  collideCircle,
  rayAABB,
  rayCapsule,
  segmentHitsBuilding,
  terrainHeight,
  type WorldData,
} from "@/game/world";

export type ActorState = "plane" | "chute" | "ground" | "vehicle" | "dead";

export type Gun = {
  id: WeaponId;
  mag: number;
  reserve: number;
};

export type Actor = {
  id: number;
  name: string;
  team: number;
  bot: boolean;
  op: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  vy: number;
  hp: number;
  armor: number;
  state: ActorState;
  crouch: boolean;
  sprint: boolean;
  aim: boolean;
  weapons: [Gun | null, Gun | null];
  slot: 0 | 1;
  heals: number;
  healT: number;
  vehicle: number;
  kills: number;
  damage: number;
  reloadT: number;
  fireCd: number;
  dropAt: number;
  chuteT: number;
  grounded: boolean;
  hitFlash: number;
  goalX: number;
  goalZ: number;
  think: number;
  burst: number;
  target: number;
  stuckT: number;
  lastX: number;
  lastZ: number;
  aliveTime: number;
};

export type Jeep = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  driver: number;
};

export type Loot = {
  id: number;
  x: number;
  z: number;
  y: number;
  kind: "weapon" | "ammo" | "heal" | "armor";
  weapon?: WeaponId;
  taken: boolean;
};

export type Intent = {
  moveX: number;
  moveY: number;
  steer: number;
  throttle: number;
  jump: boolean;
  crouch: boolean;
  sprint: boolean;
  fire: boolean;
  aim: boolean;
  reload: boolean;
  interact: boolean;
  heal: boolean;
  slot: -1 | 0 | 1;
  drop: boolean;
};

export type KillLine = { id: number; killer: string; victim: string; how: string; teamTone: "you" | "foe" };

export type Tracer = { x: number; y: number; z: number; x2: number; y2: number; z2: number; life: number };

const MAX = 50;
const PLANE_TIME = 38;

export class MatchSim {
  world: WorldData;
  actors: Actor[] = [];
  jeeps: Jeep[] = [];
  loots: Loot[] = [];
  tracers: Tracer[] = [];
  feed: KillLine[] = [];
  time = 0;
  planeT = 0;
  camYaw = 0;
  camPitch = 0.18;
  recoil = 0;
  spread = 0.02;
  zoneX = 0;
  zoneZ = 0;
  zoneR = 230;
  nextX = 0;
  nextZ = 0;
  nextR = 230;
  phase = 0;
  phaseT = 0;
  shrinking = false;
  over = false;
  won = false;
  placement = 1;
  prompt = "";
  hitmarker = 0;
  damageFlash = 0;
  lastHitYaw = 0;
  announcer = "";
  announceT = 0;
  rng: () => number;
  qa: boolean;
  mode: Mode;
  feedSeq = 1;
  playerDeadAt = -1;
  winAt = -1;
  shake = 0;
  shotSeq = 0;
  readonly playerId = 0;

  constructor(opts: { mode: Mode; operator: number; callsign: string; qa?: boolean; seed?: number }) {
    this.mode = opts.mode;
    this.qa = !!opts.qa;
    this.rng = mulberry32(opts.seed ?? (Date.now() & 0xffffffff));
    this.world = buildWorld();
    this.jeeps = this.world.jeeps.map((j) => ({
      x: j.x,
      z: j.z,
      y: terrainHeight(j.x, j.z),
      yaw: j.yaw,
      speed: 0,
      driver: -1,
    }));
    this.loots = this.world.loots.map((l, i) => ({
      id: i,
      x: l.x,
      z: l.z,
      y: terrainHeight(l.x, l.z),
      kind: l.kind,
      weapon: l.weapon as WeaponId | undefined,
      taken: false,
    }));
    const size = teamSize(opts.mode);
    for (let i = 0; i < MAX; i++) {
      const team = Math.floor(i / size);
      const op = i === 0 ? opts.operator : Math.floor(this.rng() * OPERATORS.length);
      const profile = OPERATORS[op];
      const a: Actor = {
        id: i,
        name: i === 0 ? opts.callsign || "You" : BOT_NAMES[i % BOT_NAMES.length],
        team,
        bot: i !== 0,
        op,
        x: 0,
        y: 72,
        z: 0,
        yaw: 0,
        vx: 0,
        vz: 0,
        vy: 0,
        hp: 100,
        armor: profile.bonusArmor,
        state: "plane",
        crouch: false,
        sprint: false,
        aim: false,
        weapons: [null, null],
        slot: 0,
        heals: profile.bonusHeal,
        healT: 0,
        vehicle: -1,
        kills: 0,
        damage: 0,
        reloadT: 0,
        fireCd: 0,
        dropAt: 0.18 + this.rng() * 0.7,
        chuteT: 0,
        grounded: false,
        hitFlash: 0,
        goalX: (this.rng() * 2 - 1) * 80,
        goalZ: (this.rng() * 2 - 1) * 80,
        think: this.rng() * 0.4,
        burst: 0,
        target: -1,
        stuckT: 0,
        lastX: 0,
        lastZ: 0,
        aliveTime: 0,
      };
      if (a.bot && this.rng() < 0.42) {
        a.weapons[0] = makeGun("pistol");
      }
      this.actors.push(a);
    }
    if (this.qa) {
      const p = this.player;
      const jeep = this.jeeps[0];
      p.state = "ground";
      p.x = jeep.x;
      p.z = jeep.z + 3;
      p.y = terrainHeight(p.x, p.z);
      p.weapons[0] = makeGun("rifle");
      // Seat immediately so the control probe can steer on the first frame.
      this.enterVehicle(p, 0);
      jeep.speed = 0;
      for (const a of this.actors) {
        if (a.bot) a.state = "dead";
      }
    }
    this.retargetZone(true);
  }

  get player() {
    return this.actors[0];
  }

  controlledYaw() {
    const p = this.player;
    if (p.vehicle >= 0) return this.jeeps[p.vehicle].yaw;
    return p.yaw;
  }

  controlledSpeed() {
    const p = this.player;
    if (p.vehicle >= 0) return this.jeeps[p.vehicle].speed;
    return Math.hypot(p.vx, p.vz);
  }

  applyLook(dx: number, dy: number, sens: number, invertY: boolean) {
    this.camYaw -= dx * sens;
    const dir = invertY ? -1 : 1;
    this.camPitch = clamp(this.camPitch + dy * sens * dir, -0.85, 1.15);
  }

  step(dt: number, intent: Intent) {
    if (this.over && this.time > (this.won ? this.winAt : this.playerDeadAt) + 1.2) {
      // Keep a quiet world after the call, but stop damage.
    }
    this.time += dt;
    this.hitmarker = Math.max(0, this.hitmarker - dt);
    this.damageFlash = Math.max(0, this.damageFlash - dt);
    this.announceT = Math.max(0, this.announceT - dt);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    this.recoil = lerp(this.recoil, 0, 1 - Math.pow(0.001, dt));
    for (const tr of this.tracers) tr.life -= dt;
    this.tracers = this.tracers.filter((t) => t.life > 0);

    if (!this.qa) this.stepPlane(dt);
    this.stepZone(dt);

    for (const a of this.actors) {
      if (a.state === "dead") continue;
      a.aliveTime += dt;
      a.fireCd = Math.max(0, a.fireCd - dt);
      a.reloadT = Math.max(0, a.reloadT - dt);
      a.hitFlash = Math.max(0, a.hitFlash - dt);
      const use = a.id === 0 ? intent : this.qa ? EMPTY : this.botIntent(a, dt);
      if (a.state === "plane") this.stepActorPlane(a, use);
      else if (a.state === "chute") this.stepChute(a, use, dt);
      else if (a.state === "vehicle") this.stepRider(a, use, dt);
      else this.stepGround(a, use, dt);
      if (a.state === "ground" || a.state === "vehicle") this.storm(a, dt);
    }
    if (!this.qa) this.separate();
    this.stepJeeps(dt);
    this.prompt = this.computePrompt(intent);
    if (!this.over) this.checkEnd();
  }

  private stepPlane(dt: number) {
    const flying = this.actors.some((a) => a.state === "plane");
    if (!flying) return;
    this.planeT = Math.min(1, this.planeT + dt / PLANE_TIME);
  }

  planePos(seat: number) {
    const t = this.planeT;
    const x = lerp(-MAP_R * 0.9, MAP_R * 0.9, t);
    const z = lerp(-36, 48, t);
    const along = seat - 8;
    return { x: x - along * 0.15, y: 74, z: z + ((seat % 5) - 2) * 0.7 };
  }

  private stepActorPlane(a: Actor, intent: Intent) {
    const seat = this.planePos(a.id);
    a.x = seat.x;
    a.y = seat.y;
    a.z = seat.z;
    a.yaw = 0;
    const force = this.planeT >= 0.96 || (a.bot && this.planeT >= a.dropAt);
    if (force || (!a.bot && (intent.drop || intent.jump))) this.beginChute(a);
  }

  private beginChute(a: Actor) {
    if (a.state !== "plane") return;
    a.state = "chute";
    a.chuteT = 0;
    a.vy = -6;
    a.goalX = clamp(a.x + (this.rng() * 2 - 1) * 50, -MAP_R + 20, MAP_R - 20);
    a.goalZ = clamp(a.z + (this.rng() * 2 - 1) * 50, -MAP_R + 20, MAP_R - 20);
  }

  private stepChute(a: Actor, intent: Intent, dt: number) {
    a.chuteT += dt;
    const open = a.chuteT > 0.85;
    const fall = open ? 8.2 : 32;
    a.vy = -fall;
    let mx = 0;
    let mz = 0;
    if (a.bot) {
      const dx = a.goalX - a.x;
      const dz = a.goalZ - a.z;
      const len = Math.hypot(dx, dz) || 1;
      mx = dx / len;
      mz = dz / len;
    } else {
      const f = forwardFromYaw(this.camYaw);
      const r = rightFromYaw(this.camYaw);
      const steer = open ? 16 : 8;
      mx = (r.x * intent.moveX + f.x * intent.moveY) * steer;
      mz = (r.z * intent.moveX + f.z * intent.moveY) * steer;
      a.x += mx * dt;
      a.z += mz * dt;
    }
    if (a.bot) {
      a.x += mx * (open ? 14 : 7) * dt;
      a.z += mz * (open ? 14 : 7) * dt;
    }
    a.y += a.vy * dt;
    const ground = terrainHeight(a.x, a.z);
    if (a.y <= ground + 0.05) {
      a.y = ground;
      a.vy = 0;
      a.state = "ground";
      a.grounded = true;
      if (a.id === 0) this.say("TOUCHDOWN");
    }
  }

  private stepGround(a: Actor, intent: Intent, dt: number) {
    const profile = OPERATORS[a.op];
    a.crouch = intent.crouch;
    a.aim = intent.aim;
    a.sprint = intent.sprint && intent.moveY > 0.4 && !intent.aim && !intent.crouch;
    const eye = a.crouch ? 1.05 : 1.55;
    let speed = (a.crouch ? 3.15 : a.sprint ? 7.35 : 5.15) * profile.speedMul;
    if (a.aim) speed *= 0.72;
    if (a.healT > 0) speed *= 0.45;

    let wishX = 0;
    let wishZ = 0;
    if (a.bot) {
      const dx = a.goalX - a.x;
      const dz = a.goalZ - a.z;
      const dist = Math.hypot(dx, dz);
      if (a.target >= 0 && dist < 28) {
        // strafe while fighting
        const strafe = Math.sin(this.time * 2.2 + a.id) * 0.85;
        const fx = dx / (dist || 1);
        const fz = dz / (dist || 1);
        wishX = -fz * strafe;
        wishZ = fx * strafe;
        if (dist > 16) {
          wishX += fx * 0.4;
          wishZ += fz * 0.4;
        }
      } else if (dist > 1.5) {
        wishX = dx / (dist || 1);
        wishZ = dz / (dist || 1);
      }
      const face = Math.atan2(-wishX, -wishZ);
      if (a.target >= 0) {
        const t = this.actors[a.target];
        a.yaw = dampAngle(a.yaw, Math.atan2(-(t.x - a.x), -(t.z - a.z)), dt * 6);
      } else {
        a.yaw = dampAngle(a.yaw, face, dt * 8);
      }
    } else {
      const f = forwardFromYaw(this.camYaw);
      const r = rightFromYaw(this.camYaw);
      wishX = r.x * intent.moveX + f.x * intent.moveY;
      wishZ = r.z * intent.moveX + f.z * intent.moveY;
      const moving = Math.hypot(wishX, wishZ) > 0.2;
      if (intent.aim || intent.fire) a.yaw = dampAngle(a.yaw, this.camYaw, dt * 14);
      else if (moving) a.yaw = dampAngle(a.yaw, Math.atan2(-wishX, -wishZ), dt * 10);
    }

    const wl = Math.hypot(wishX, wishZ);
    if (wl > 1) {
      wishX /= wl;
      wishZ /= wl;
    }
    a.vx = lerp(a.vx, wishX * speed, 1 - Math.pow(0.001, dt));
    a.vz = lerp(a.vz, wishZ * speed, 1 - Math.pow(0.001, dt));
    if (!a.grounded) a.vy -= 24 * dt;
    else if (intent.jump && !a.crouch && a.healT <= 0) {
      a.vy = 8.4;
      a.grounded = false;
    }
    a.x += a.vx * dt;
    a.z += a.vz * dt;
    a.y += a.vy * dt;
    const hit = collideCircle(a.x, a.z, a.crouch ? 0.38 : 0.46, this.world.buildings, a.y, eye);
    if (hit.x !== a.x || hit.z !== a.z) {
      a.x = hit.x;
      a.z = hit.z;
      a.vx *= 0.2;
      a.vz *= 0.2;
    }
    const g = terrainHeight(a.x, a.z);
    if (a.y <= g) {
      a.y = g;
      a.vy = 0;
      a.grounded = true;
    } else a.grounded = false;

    if (intent.heal) this.tryHeal(a);
    if (a.healT > 0) {
      if (Math.hypot(wishX, wishZ) > 0.35) a.healT = 0;
      else {
        a.healT -= dt;
        if (a.healT <= 0) {
          a.hp = clamp(a.hp + 45, 0, 100);
          a.heals -= 1;
          if (a.id === 0) this.say("PATCHED");
        }
      }
    }
    if (intent.reload) this.tryReload(a);
    if (intent.slot === 0 || intent.slot === 1) {
      if (a.weapons[intent.slot]) a.slot = intent.slot;
    }
    if (intent.interact) this.tryInteract(a);
    this.autoPickup(a);
    if (intent.fire) this.tryFire(a);
    if (a.id === 0) this.spread = this.currentSpread(a);
  }

  private stepRider(a: Actor, intent: Intent, dt: number) {
    const jeep = this.jeeps[a.vehicle];
    if (!jeep || jeep.driver !== a.id) {
      a.state = "ground";
      a.vehicle = -1;
      return;
    }
    a.x = jeep.x;
    a.y = jeep.y;
    a.z = jeep.z;
    a.yaw = jeep.yaw;
    a.grounded = true;
    if (!a.bot && (intent.interact || intent.jump)) this.exitVehicle(a);
    if (intent.fire && !a.bot) this.tryFire(a);
    if (intent.reload && !a.bot) this.tryReload(a);
    if ((intent.slot === 0 || intent.slot === 1) && !a.bot && a.weapons[intent.slot]) a.slot = intent.slot;
    if (a.bot) {
      // Driver brain lives on the jeep step via goal.
      void dt;
    }
  }

  private stepJeeps(dt: number) {
    for (const jeep of this.jeeps) {
      if (jeep.driver < 0) {
        jeep.speed = lerp(jeep.speed, 0, 1 - Math.pow(0.05, dt));
        jeep.y = terrainHeight(jeep.x, jeep.z);
        continue;
      }
      const driver = this.actors[jeep.driver];
      let steer = 0;
      let throttle = 0;
      if (!driver.bot) {
        // Intent was stored on the last player step via fields we re-read from a shadow.
        steer = this.playerSteer;
        throttle = this.playerThrottle;
      } else {
        const dx = driver.goalX - jeep.x;
        const dz = driver.goalZ - jeep.z;
        const desired = Math.atan2(-dx, -dz);
        const diff = Math.atan2(Math.sin(desired - jeep.yaw), Math.cos(desired - jeep.yaw));
        steer = clamp(diff * 2.2, -1, 1);
        throttle = Math.hypot(dx, dz) > 6 ? 0.8 : 0;
        if (Math.abs(diff) > 1.2) throttle = 0.25;
      }
      const accel = 26;
      const drag = 7;
      jeep.speed += throttle * accel * dt;
      if (Math.abs(throttle) < 0.05) jeep.speed -= Math.sign(jeep.speed) * drag * dt;
      else jeep.speed -= Math.sign(jeep.speed) * 1.5 * dt;
      jeep.speed = clamp(jeep.speed, -8, 18);
      if (Math.abs(jeep.speed) < 0.15 && Math.abs(throttle) < 0.05) jeep.speed = 0;
      const reverse = jeep.speed >= 0 ? 1 : -1;
      const speedFactor = clamp(Math.abs(jeep.speed) / 7, 0.3, 1);
      // A / left stick → steer > 0 → +yaw → nose left on the chase cam.
      jeep.yaw += steer * 1.85 * speedFactor * reverse * dt;
      const f = forwardFromYaw(jeep.yaw);
      const ox = jeep.x;
      const oz = jeep.z;
      jeep.x += f.x * jeep.speed * dt;
      jeep.z += f.z * jeep.speed * dt;
      const hit = collideCircle(jeep.x, jeep.z, 1.35, this.world.buildings, jeep.y, 1.4);
      if (hit.x !== jeep.x || hit.z !== jeep.z) {
        jeep.x = hit.x;
        jeep.z = hit.z;
        if (Math.hypot(jeep.x - ox, jeep.z - oz) < Math.abs(jeep.speed) * dt * 0.35) jeep.speed *= -0.25;
      }
      jeep.y = terrainHeight(jeep.x, jeep.z);
      driver.x = jeep.x;
      driver.y = jeep.y;
      driver.z = jeep.z;
      driver.yaw = jeep.yaw;
    }
  }

  playerSteer = 0;
  playerThrottle = 0;

  private separate() {
    const list = this.actors;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.state !== "ground") continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.state !== "ground") continue;
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.001 && d < 0.85) {
          const push = (0.85 - d) * 0.5;
          dx /= d;
          dz /= d;
          a.x -= dx * push;
          a.z -= dz * push;
          b.x += dx * push;
          b.z += dz * push;
        }
      }
    }
  }

  private storm(a: Actor, dt: number) {
    const d = Math.hypot(a.x - this.zoneX, a.z - this.zoneZ);
    if (d > this.zoneR) {
      const dps = ZONE_PHASES[Math.min(this.phase, ZONE_PHASES.length - 1)]?.dps ?? 8;
      this.hurt(a, dps * dt * (0.35 + this.phase * 0.25), null, "storm");
    }
  }

  private stepZone(dt: number) {
    if (this.phase >= ZONE_PHASES.length) return;
    const spec = ZONE_PHASES[this.phase];
    this.phaseT += dt;
    if (!this.shrinking) {
      if (this.phaseT >= spec.hold) {
        this.shrinking = true;
        this.phaseT = 0;
        this.shrinkFromR = this.zoneR;
        this.shrinkFromX = this.zoneX;
        this.shrinkFromZ = this.zoneZ;
        this.say(this.phase === 0 ? "STORM MOVING" : "CIRCLE CLOSING");
      }
    } else {
      const t = clamp(this.phaseT / spec.shrink, 0, 1);
      this.zoneR = lerp(this.shrinkFromR, spec.radius, t);
      this.zoneX = lerp(this.shrinkFromX, this.nextX, t);
      this.zoneZ = lerp(this.shrinkFromZ, this.nextZ, t);
      if (t >= 1) {
        this.phase += 1;
        this.phaseT = 0;
        this.shrinking = false;
        this.retargetZone(false);
      }
    }
  }

  private retargetZone(first: boolean) {
    if (first) {
      this.zoneX = 0;
      this.zoneZ = 0;
      this.zoneR = 230;
    }
    const next = ZONE_PHASES[this.phase];
    if (!next) {
      this.nextX = this.zoneX;
      this.nextZ = this.zoneZ;
      this.nextR = 8;
      return;
    }
    const reach = Math.max(8, this.zoneR - next.radius);
    const ang = this.rng() * Math.PI * 2;
    const rad = this.rng() * reach * 0.55;
    this.nextX = clamp(this.zoneX + Math.cos(ang) * rad, -MAP_R + 30, MAP_R - 30);
    this.nextZ = clamp(this.zoneZ + Math.sin(ang) * rad, -MAP_R + 30, MAP_R - 30);
    this.nextR = next.radius;
  }

  shrinkFromR = 230;
  shrinkFromX = 0;
  shrinkFromZ = 0;

  private botIntent(a: Actor, dt: number): Intent {
    const intent = { ...EMPTY };
    a.think -= dt;
    if (a.think <= 0) {
      a.think = 0.35 + this.rng() * 0.25;
      this.thinkBot(a);
    }
    if (a.state === "plane") {
      intent.drop = this.planeT >= a.dropAt;
      return intent;
    }
    if (a.healT > 0) return intent;
    if (a.state === "ground" && a.heals > 0 && a.hp < 48 && a.target < 0) {
      intent.heal = a.healT <= 0;
    }
    if (a.target >= 0) {
      const t = this.actors[a.target];
      if (!t || t.state === "dead" || t.team === a.team) a.target = -1;
      else {
        const dist = Math.hypot(t.x - a.x, t.z - a.z);
        const los = !segmentHitsBuilding(a.x, a.z, t.x, t.z, this.world.buildings);
        if (dist < 62 && los && a.state === "ground") {
          intent.fire = a.burst < 5;
          intent.aim = dist > 18;
          a.burst += dt * (intent.fire ? 8 : -3);
          if (a.burst > 7) a.burst = -2;
        } else if (dist > 70) a.target = -1;
      }
    }
    const gun = a.weapons[a.slot];
    if (gun && gun.id !== "melee" && gun.mag <= 0 && gun.reserve > 0 && a.reloadT <= 0) intent.reload = true;
    return intent;
  }

  private thinkBot(a: Actor) {
    if (a.state === "dead" || a.state === "plane" || a.state === "chute") return;
    const moved = Math.hypot(a.x - a.lastX, a.z - a.lastZ);
    if (moved < 0.4 && a.state === "ground") a.stuckT += 0.4;
    else a.stuckT = 0;
    a.lastX = a.x;
    a.lastZ = a.z;

    let best = -1;
    let bestD = 70;
    for (const o of this.actors) {
      if (o.state === "dead" || o.team === a.team || o.state === "plane") continue;
      const d = Math.hypot(o.x - a.x, o.z - a.z);
      if (d < bestD && !segmentHitsBuilding(a.x, a.z, o.x, o.z, this.world.buildings)) {
        bestD = d;
        best = o.id;
      }
    }
    a.target = best;

    const hasGun = a.weapons.some((w) => w && w.id !== "melee");
    if (!hasGun) {
      const loot = this.nearestLoot(a, "weapon");
      if (loot) {
        a.goalX = loot.x;
        a.goalZ = loot.z;
        if (Math.hypot(loot.x - a.x, loot.z - a.z) < 2.2) this.takeLoot(a, loot);
        return;
      }
    } else if (this.rng() < 0.25) {
      const loot = this.nearestLoot(a, "any");
      if (loot && Math.hypot(loot.x - a.x, loot.z - a.z) < 18) {
        a.goalX = loot.x;
        a.goalZ = loot.z;
        if (Math.hypot(loot.x - a.x, loot.z - a.z) < 2.2) this.takeLoot(a, loot);
        return;
      }
    }

    if (a.stuckT > 1.6) {
      a.goalX = a.x + (this.rng() * 2 - 1) * 20;
      a.goalZ = a.z + (this.rng() * 2 - 1) * 20;
      a.stuckT = 0;
      return;
    }

    const outside = Math.hypot(a.x - this.zoneX, a.z - this.zoneZ) > this.zoneR * 0.82;
    if (outside || a.target < 0) {
      const ang = this.rng() * Math.PI * 2;
      const rad = this.rng() * Math.max(6, this.nextR * 0.7);
      a.goalX = this.nextX + Math.cos(ang) * rad;
      a.goalZ = this.nextZ + Math.sin(ang) * rad;
    }

    if (a.state === "ground" && a.target < 0 && Math.hypot(a.x - this.zoneX, a.z - this.zoneZ) > 70) {
      for (let i = 0; i < this.jeeps.length; i++) {
        const j = this.jeeps[i];
        if (j.driver >= 0) continue;
        if (Math.hypot(j.x - a.x, j.z - a.z) < 14 && this.rng() < 0.5) {
          this.enterVehicle(a, i);
          break;
        }
      }
    }
  }

  private nearestLoot(a: Actor, kind: "weapon" | "any") {
    let best: Loot | null = null;
    let bestD = kind === "weapon" ? 80 : 18;
    for (const l of this.loots) {
      if (l.taken) continue;
      if (kind === "weapon" && l.kind !== "weapon") continue;
      const d = Math.hypot(l.x - a.x, l.z - a.z);
      if (d < bestD) {
        bestD = d;
        best = l;
      }
    }
    return best;
  }

  private tryInteract(a: Actor) {
    if (a.state === "vehicle") {
      this.exitVehicle(a);
      return;
    }
    let best = -1;
    let bestD = 3.3;
    for (let i = 0; i < this.jeeps.length; i++) {
      const j = this.jeeps[i];
      if (j.driver >= 0) continue;
      const d = Math.hypot(j.x - a.x, j.z - a.z);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best >= 0) {
      this.enterVehicle(a, best);
      return;
    }
    const loot = this.nearestLoot(a, "any");
    if (loot && Math.hypot(loot.x - a.x, loot.z - a.z) < 2.4) this.takeLoot(a, loot);
  }

  private autoPickup(a: Actor) {
    for (const l of this.loots) {
      if (l.taken) continue;
      if (l.kind === "weapon") continue;
      if (Math.hypot(l.x - a.x, l.z - a.z) < 1.5) this.takeLoot(a, l);
    }
  }

  private takeLoot(a: Actor, loot: Loot) {
    if (loot.taken) return;
    if (loot.kind === "weapon" && loot.weapon) {
      const gun = makeGun(loot.weapon);
      if (!a.weapons[0]) a.weapons[0] = gun;
      else if (!a.weapons[1]) a.weapons[1] = gun;
      else a.weapons[a.slot] = gun;
      const idx = a.weapons[0] === gun ? 0 : a.weapons[1] === gun ? 1 : a.slot;
      a.slot = idx as 0 | 1;
      loot.taken = true;
      if (a.id === 0) this.say(WEAPONS[loot.weapon].name.toUpperCase());
      return;
    }
    if (loot.kind === "ammo") {
      for (const g of a.weapons) {
        if (g && g.id !== "melee") g.reserve = Math.min(g.reserve + 36, 180);
      }
      loot.taken = true;
      return;
    }
    if (loot.kind === "heal") {
      if (a.heals >= 5) return;
      a.heals += 1;
      loot.taken = true;
      return;
    }
    if (loot.kind === "armor") {
      if (a.armor >= 100) return;
      a.armor = Math.min(100, a.armor + 40);
      loot.taken = true;
    }
  }

  private enterVehicle(a: Actor, index: number) {
    const jeep = this.jeeps[index];
    if (!jeep || jeep.driver >= 0) return;
    if (a.vehicle >= 0) return;
    jeep.driver = a.id;
    a.vehicle = index;
    a.state = "vehicle";
    a.healT = 0;
    a.x = jeep.x;
    a.z = jeep.z;
    if (a.id === 0) {
      this.camYaw = jeep.yaw;
      this.say("DRIVING");
    }
  }

  private exitVehicle(a: Actor) {
    const jeep = this.jeeps[a.vehicle];
    if (jeep) {
      jeep.driver = -1;
      const r = rightFromYaw(jeep.yaw);
      a.x = jeep.x + r.x * 2.1;
      a.z = jeep.z + r.z * 2.1;
      a.y = terrainHeight(a.x, a.z);
    }
    a.vehicle = -1;
    a.state = "ground";
    if (Math.abs(jeep?.speed ?? 0) > 12) this.hurt(a, 8, null, "bail");
  }

  private tryHeal(a: Actor) {
    if (a.heals <= 0 || a.healT > 0 || a.state !== "ground" || a.hp >= 100) return;
    a.healT = 3.1 * OPERATORS[a.op].healMul;
  }

  private tryReload(a: Actor) {
    const g = a.weapons[a.slot];
    if (!g || g.id === "melee" || a.reloadT > 0) return;
    if (g.mag >= WEAPONS[g.id].mag || g.reserve <= 0) return;
    a.reloadT = WEAPONS[g.id].reload * OPERATORS[a.op].reloadMul;
  }

  private finishReload(a: Actor) {
    const g = a.weapons[a.slot];
    if (!g || g.id === "melee") return;
    const need = WEAPONS[g.id].mag - g.mag;
    const take = Math.min(need, g.reserve);
    g.mag += take;
    g.reserve -= take;
  }

  private currentSpread(a: Actor) {
    const g = a.weapons[a.slot];
    if (!g) return 0.04;
    const def = WEAPONS[g.id];
    let s = a.aim ? def.ads : def.spread;
    if (a.crouch) s *= 0.8;
    if (Math.hypot(a.vx, a.vz) > 3) s *= 1.55;
    if (a.state === "vehicle") s *= 1.8;
    return s;
  }

  private tryFire(a: Actor) {
    if (a.state !== "ground" && a.state !== "vehicle") return;
    if (a.reloadT > 0 || a.fireCd > 0 || a.healT > 0) return;
    let g = a.weapons[a.slot];
    if (!g) {
      // Fists if both slots empty.
      this.melee(a);
      a.fireCd = 0.48;
      return;
    }
    const def = WEAPONS[g.id];
    if (g.id !== "melee" && g.mag <= 0) {
      if (g.reserve > 0) this.tryReload(a);
      return;
    }
    if (g.id === "melee") {
      this.melee(a);
      a.fireCd = 60 / def.rpm;
      return;
    }
    g.mag -= 1;
    a.fireCd = 60 / def.rpm;
    const spread = a.bot ? def.spread + 0.02 : this.currentSpread(a);
    if (a.id === 0) {
      this.recoil = Math.min(0.22, this.recoil + (g.id === "sniper" ? 0.07 : 0.016));
      this.camPitch = clamp(this.camPitch - (g.id === "sniper" ? 0.045 : 0.012), -0.85, 1.15);
      this.shake = Math.min(1, this.shake + (g.id === "shotgun" ? 0.55 : 0.22));
    }
    if (a.id === 0) this.shotSeq += 1;
    const origin = this.muzzle(a);
    const dir = a.bot ? this.botAim(a, spread) : this.playerAim(spread);
    for (let p = 0; p < def.pellets; p++) {
      const d = p === 0 && !a.bot ? dir : cone(dir, a.bot ? spread : spread, this.rng);
      this.hitscan(a, origin, d, def.damage, def.range);
    }
    if (g.mag === 0) this.tryReload(a);
  }

  private melee(a: Actor) {
    const f = forwardFromYaw(a.yaw);
    for (const o of this.actors) {
      if (o.id === a.id || o.state === "dead" || o.team === a.team) continue;
      const dx = o.x - a.x;
      const dz = o.z - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 2.3 || dist < 0.01) continue;
      const dot = (dx * f.x + dz * f.z) / dist;
      if (dot > 0.35) this.hurt(o, 42, a, "Kukri");
    }
  }

  private muzzle(a: Actor) {
    if (a.id === 0 && a.state !== "vehicle") {
      const eye = a.y + (a.crouch ? 1.05 : 1.5);
      const cp = this.camPitch - this.recoil;
      const c = Math.cos(cp);
      return {
        x: a.x - Math.sin(this.camYaw) * c * 0.4,
        y: eye,
        z: a.z - Math.cos(this.camYaw) * c * 0.4,
      };
    }
    const f = forwardFromYaw(a.yaw);
    return { x: a.x + f.x * 0.5, y: a.y + 1.35, z: a.z + f.z * 0.5 };
  }

  private playerAim(spread: number) {
    const driving = this.player.state === "vehicle" && this.player.vehicle >= 0;
    const yaw = driving ? this.jeeps[this.player.vehicle].yaw : this.camYaw;
    const cp = (driving ? 0.12 : this.camPitch) - this.recoil;
    const c = Math.cos(cp);
    const base = {
      x: -Math.sin(yaw) * c,
      y: Math.sin(cp),
      z: -Math.cos(yaw) * c,
    };
    return cone(base, spread, this.rng);
  }

  private botAim(a: Actor, spread: number) {
    const t = a.target >= 0 ? this.actors[a.target] : null;
    if (!t) {
      const f = forwardFromYaw(a.yaw);
      return cone({ x: f.x, y: 0, z: f.z }, spread, this.rng);
    }
    const ox = a.x;
    const oy = a.y + 1.4;
    const oz = a.z;
    const dx = t.x - ox;
    const dy = t.y + 1.1 - oy;
    const dz = t.z - oz;
    const len = Math.hypot(dx, dy, dz) || 1;
    return cone({ x: dx / len, y: dy / len, z: dz / len }, spread + 0.012, this.rng);
  }

  private hitscan(
    attacker: Actor,
    origin: { x: number; y: number; z: number },
    dir: { x: number; y: number; z: number },
    damage: number,
    range: number,
  ) {
    let bestT = range;
    let hitActor: Actor | null = null;
    for (const o of this.actors) {
      if (o.id === attacker.id || o.state === "dead" || o.state === "plane") continue;
      if (o.team === attacker.team) continue;
      const feet = o.y + 0.25;
      const head = o.y + (o.crouch ? 1.15 : 1.7);
      const t = rayCapsule(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, o.x, feet, o.z, o.x, head, o.z, 0.42);
      if (t != null && t < bestT) {
        bestT = t;
        hitActor = o;
      }
    }
    for (const b of this.world.buildings) {
      const t = rayAABB(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, b);
      if (t != null && t > 0 && t < bestT) {
        bestT = t;
        hitActor = null;
      }
    }
    const x2 = origin.x + dir.x * bestT;
    const y2 = origin.y + dir.y * bestT;
    const z2 = origin.z + dir.z * bestT;
    if (this.tracers.length < 24) {
      this.tracers.push({ x: origin.x, y: origin.y, z: origin.z, x2, y2, z2, life: 0.08 });
    }
    if (hitActor) {
      const name = attacker.weapons[attacker.slot] ? WEAPONS[attacker.weapons[attacker.slot]!.id].name : "Fists";
      this.hurt(hitActor, damage, attacker, name);
    }
  }

  private hurt(target: Actor, raw: number, attacker: Actor | null, how: string) {
    if (target.state === "dead" || raw <= 0) return;
    let dmg = raw;
    if (target.armor > 0 && how !== "storm") {
      dmg = raw * 0.62;
      target.armor = Math.max(0, target.armor - raw);
    }
    target.hp -= dmg;
    target.hitFlash = 0.12;
    if (target.healT > 0) target.healT = 0;
    if (attacker && attacker.id !== target.id) {
      attacker.damage += dmg;
      if (target.id === 0) {
        this.damageFlash = 0.45;
        this.lastHitYaw = Math.atan2(-(attacker.x - target.x), -(attacker.z - target.z));
        this.shake = Math.min(1, this.shake + 0.45);
      }
      if (attacker.id === 0) this.hitmarker = 0.18;
    } else if (target.id === 0 && how === "storm") {
      this.damageFlash = Math.max(this.damageFlash, 0.2);
    }
    if (target.hp <= 0) {
      target.hp = 0;
      target.state = "dead";
      if (target.vehicle >= 0) {
        const j = this.jeeps[target.vehicle];
        if (j) j.driver = -1;
        target.vehicle = -1;
      }
      if (attacker && attacker.team !== target.team) attacker.kills += 1;
      const killer = attacker ? attacker.name : "Storm";
      this.feed.unshift({
        id: this.feedSeq++,
        killer,
        victim: target.name,
        how,
        teamTone: attacker?.id === 0 ? "you" : "foe",
      });
      this.feed.length = Math.min(this.feed.length, 5);
      if (target.id === 0) {
        this.say("ELIMINATED");
        this.placement = this.aliveTeams() + 1;
        this.over = true;
        this.won = false;
        this.playerDeadAt = this.time;
      }
    }
  }

  private aliveTeams() {
    const s = new Set<number>();
    for (const a of this.actors) if (a.state !== "dead") s.add(a.team);
    return s.size;
  }

  private checkEnd() {
    const teams = this.aliveTeams();
    const playerUp = this.player.state !== "dead";
    if (playerUp && teams <= 1 && this.time > 8 && !this.qa && !this.actors.some((a) => a.state === "plane")) {
      this.over = true;
      this.won = true;
      this.placement = 1;
      this.winAt = this.time;
      this.say("BOOYAH");
    }
  }

  private computePrompt(intent: Intent) {
    const p = this.player;
    if (p.state === "dead") return "";
    if (p.state === "plane") return "DROP";
    if (p.state === "vehicle") return "EXIT";
    let bestD = 3.3;
    let label = "";
    for (const j of this.jeeps) {
      if (j.driver >= 0) continue;
      const d = Math.hypot(j.x - p.x, j.z - p.z);
      if (d < bestD) {
        bestD = d;
        label = "DRIVE";
      }
    }
    for (const l of this.loots) {
      if (l.taken || l.kind !== "weapon") continue;
      const d = Math.hypot(l.x - p.x, l.z - p.z);
      if (d < 2.3 && d < bestD + 0.4) {
        bestD = d;
        label = l.weapon ? WEAPONS[l.weapon].name.toUpperCase() : "LOOT";
      }
    }
    void intent;
    return label;
  }

  private say(text: string) {
    this.announcer = text;
    this.announceT = 1.6;
  }

  // Called from the session with the player intent BEFORE step so jeeps read it.
  setVehicleInput(steer: number, throttle: number) {
    this.playerSteer = steer;
    this.playerThrottle = throttle;
  }

  zoneEta() {
    if (this.phase >= ZONE_PHASES.length) return 0;
    const spec = ZONE_PHASES[this.phase];
    if (!this.shrinking) return Math.max(0, spec.hold - this.phaseT);
    return 0;
  }

  inZone(a: Actor) {
    return Math.hypot(a.x - this.zoneX, a.z - this.zoneZ) <= this.zoneR;
  }

  /** Reload completion is edge-triggered when the timer lands. */
  tickReloadDone() {
    for (const a of this.actors) {
      if (a.state === "dead") continue;
      if (a.reloadT > 0 && a.reloadT < 0.02) {
        // handled below more reliably
      }
    }
  }
}

function makeGun(id: WeaponId): Gun {
  const def = WEAPONS[id];
  const reserve = id === "sniper" ? 15 : id === "shotgun" ? 20 : id === "pistol" ? 36 : 90;
  return { id, mag: def.mag, reserve };
}

function cone(dir: { x: number; y: number; z: number }, spread: number, rng: () => number) {
  if (spread <= 0) return dir;
  const rx = (rng() * 2 - 1) * spread;
  const ry = (rng() * 2 - 1) * spread;
  const x = dir.x + rx;
  const y = dir.y + ry;
  const z = dir.z + (rng() * 2 - 1) * spread * 0.35;
  const len = Math.hypot(x, y, z) || 1;
  return { x: x / len, y: y / len, z: z / len };
}

const EMPTY: Intent = {
  moveX: 0,
  moveY: 0,
  steer: 0,
  throttle: 0,
  jump: false,
  crouch: false,
  sprint: false,
  fire: false,
  aim: false,
  reload: false,
  interact: false,
  heal: false,
  slot: -1,
  drop: false,
};

// Reload completion: when reloadT crosses to 0 inside step, the subtraction already happened.
// Patch by checking a flag. We'll complete reload at the moment it expires inside stepGround
// by wrapping reload timer. See MatchSim.prototype patch applied below.

const origStep = MatchSim.prototype.step;
MatchSim.prototype.step = function (this: MatchSim, dt: number, intent: Intent) {
  const before = this.actors.map((a) => a.reloadT);
  origStep.call(this, dt, intent);
  for (let i = 0; i < this.actors.length; i++) {
    const a = this.actors[i];
    if (before[i] > 0 && a.reloadT <= 0 && a.state !== "dead") {
      const g = a.weapons[a.slot];
      if (!g || g.id === "melee") continue;
      const def = WEAPONS[g.id];
      const need = def.mag - g.mag;
      const take = Math.min(Math.max(0, need), g.reserve);
      g.mag += take;
      g.reserve -= take;
    }
  }
};
