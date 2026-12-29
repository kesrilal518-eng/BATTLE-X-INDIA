import * as ThreeNS from "three";
import type { MatchSim } from "@/game/sim";
import { rayAABB, terrainHeight, MAP_R, type WorldData } from "@/game/world";
import { forwardFromYaw, rightFromYaw } from "@/game/math";

// The installed three build does not ship a resolver-visible type entry here.
const THREE = ThreeNS as Record<string, new (...args: never[]) => any> & Record<string, any>;

export type Graphics = "low" | "high";

export class WorldView {
  readonly renderer: any;
  readonly scene = new THREE.Scene();
  readonly camera: any;
  private world: WorldData;
  private dummy = new THREE.Object3D();
  private sun: any;
  private hemi: any;
  private terrain: any;
  private water: any;
  private walls: any;
  private roofs: any;
  private trims: any;
  private roads: any;
  private trunks: any;
  private leaves: any;
  private rocks: any;
  private crates: any;
  private parts: Record<"torso" | "head" | "leg" | "arm", any>;
  private chutes: any;
  private gunMesh: Record<string, any>;
  private jeeps: any[] = [];
  private aircraft: any;
  private zoneRing: any;
  private nextRing: any;
  private tracers: any[] = [];
  private orbit = 0.4;
  private quality: Graphics;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, world: WorldData, quality: Graphics) {
    this.world = world;
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality === "high", powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === "high" ? 1.75 : 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    if (quality === "high") {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.12, 700);
    this.scene.background = new THREE.Color(0xb7cec6);
    this.scene.fog = new THREE.Fog(0xb7cec6, 70, 320);

    this.hemi = new THREE.HemisphereLight(0xd5eee6, 0x3d4a32, 0.72);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffe2b8, 2.35);
    this.sun.position.set(80, 120, 40);
    if (quality === "high") {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(1024, 1024);
      const cam = this.sun.shadow.camera;
      cam.near = 8;
      cam.far = 180;
      cam.left = -46;
      cam.right = 46;
      cam.top = 46;
      cam.bottom = -46;
      this.sun.shadow.bias = -0.0006;
    }
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.terrain = this.makeTerrain();
    this.scene.add(this.terrain);
    const waterGeo = new THREE.CircleGeometry(MAP_R * 2.4, 48);
    waterGeo.rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(
      waterGeo,
      new THREE.MeshStandardMaterial({ color: 0x1c6e78, roughness: 0.18, metalness: 0.08, transparent: true, opacity: 0.86 }),
    );
    this.water.position.y = 0.22;
    this.scene.add(this.water);

    const box = new THREE.BoxGeometry(1, 1, 1);
    this.walls = this.bucket("wall", box, 0xd8d0c2, 0.92);
    this.roofs = this.bucket("roof", box, 0x8d4e3c, 0.86);
    this.trims = this.bucket("trim", box, 0xe39b12, 0.7);
    this.roads = this.bucket("road", box, 0x3e4642, 0.95);
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.22, 1, 5);
    const leafGeo = new THREE.ConeGeometry(1, 1.6, 6);
    this.trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x5c4030, roughness: 0.9 }), world.trees.length);
    this.leaves = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ color: 0x2f7a45, roughness: 0.8 }), world.trees.length);
    this.placeTrees();
    this.scene.add(this.trunks, this.leaves);
    const rockGeo = new THREE.DodecahedronGeometry(0.6, 0);
    this.rocks = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0x6d675e, roughness: 1 }), world.rocks.length);
    world.rocks.forEach((r, i) => {
      this.dummy.position.set(r.x, terrainHeight(r.x, r.z) + 0.2, r.z);
      this.dummy.rotation.set(r.s, r.s * 2, 0);
      this.dummy.scale.setScalar(r.s);
      this.dummy.updateMatrix();
      this.rocks.setMatrixAt(i, this.dummy.matrix);
    });
    this.rocks.instanceMatrix.needsUpdate = true;
    this.scene.add(this.rocks);

    this.crates = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.55, 0.38, 0.55),
      new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.05 }),
      world.loots.length,
    );
    this.crates.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(world.loots.length * 3), 3);
    this.scene.add(this.crates);

    const matBody = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.04 });
    const count = 50;
    this.parts = {
      torso: new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.58, 0.24), matBody, count),
      head: new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), matBody.clone(), count),
      leg: new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.62, 0.16), matBody.clone(), count * 2),
      arm: new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.46, 0.12), matBody.clone(), count * 2),
    };
    for (const m of Object.values(this.parts)) {
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.count * 3), 3);
      m.frustumCulled = false;
      this.scene.add(m);
    }
    this.chutes = new THREE.InstancedMesh(
      new THREE.ConeGeometry(1.5, 0.7, 7),
      new THREE.MeshStandardMaterial({ color: 0xe39b12, roughness: 0.55, side: THREE.DoubleSide }),
      count,
    );
    this.chutes.frustumCulled = false;
    this.scene.add(this.chutes);

    const gunMat = new THREE.MeshStandardMaterial({ color: 0x2a2e2c, roughness: 0.45, metalness: 0.35 });
    this.gunMesh = {
      rifle: new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.12, 0.72), gunMat, count),
      smg: new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.14, 0.42), gunMat.clone(), count),
      shotgun: new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.12, 0.62), new THREE.MeshStandardMaterial({ color: 0x6a3a2a, roughness: 0.6 }), count),
      sniper: new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.1, 0.95), gunMat.clone(), count),
      pistol: new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.14, 0.28), gunMat.clone(), count),
    };
    for (const m of Object.values(this.gunMesh)) {
      m.frustumCulled = false;
      this.scene.add(m);
    }

    for (let i = 0; i < 2; i++) this.jeeps.push(this.makeJeep());
    this.aircraft = this.makeAircraft();
    this.scene.add(this.aircraft);

    this.zoneRing = new THREE.Mesh(
      new THREE.RingGeometry(0.98, 1.02, 72),
      new THREE.MeshBasicMaterial({ color: 0xe23d3d, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
    );
    this.zoneRing.rotation.x = -Math.PI / 2;
    this.nextRing = new THREE.Mesh(
      new THREE.RingGeometry(0.985, 1.015, 72),
      new THREE.MeshBasicMaterial({ color: 0xefe7d6, side: THREE.DoubleSide, transparent: true, opacity: 0.55 }),
    );
    this.nextRing.rotation.x = -Math.PI / 2;
    this.scene.add(this.zoneRing, this.nextRing);

    const lineMat = new THREE.LineBasicMaterial({ color: 0xffe2b0 });
    for (let i = 0; i < 16; i++) {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const line = new THREE.Line(geo, lineMat);
      line.visible = false;
      line.frustumCulled = false;
      this.tracers.push(line);
      this.scene.add(line);
    }
    this.resize();
  }

  private bucket(kind: WorldData["boxes"][number]["kind"], geo: any, color: number, rough: number) {
    const items = this.world.boxes.filter((b) => b.kind === kind);
    const mesh = new THREE.InstancedMesh(
      geo,
      new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: kind === "trim" ? 0.15 : 0.02 }),
      Math.max(1, items.length),
    );
    items.forEach((b, i) => {
      this.dummy.position.set(b.x, b.y, b.z);
      this.dummy.rotation.set(0, b.ry, 0);
      this.dummy.scale.set(Math.max(0.05, b.sx), Math.max(0.05, b.sy), Math.max(0.05, b.sz));
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (this.quality === "high" && kind !== "road") {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return mesh;
  }

  private placeTrees() {
    this.world.trees.forEach((t, i) => {
      const y = terrainHeight(t.x, t.z);
      this.dummy.position.set(t.x, y + 1.1 * t.s, t.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(t.s, 2.2 * t.s, t.s);
      this.dummy.updateMatrix();
      this.trunks.setMatrixAt(i, this.dummy.matrix);
      this.dummy.position.set(t.x, y + (t.palm ? 2.5 : 2.15) * t.s, t.z);
      this.dummy.scale.set(1.15 * t.s, t.palm ? 0.7 * t.s : 1.5 * t.s, 1.15 * t.s);
      this.dummy.updateMatrix();
      this.leaves.setMatrixAt(i, this.dummy.matrix);
      this.leaves.setColorAt(i, new THREE.Color(t.palm ? 0x3e8f52 : 0x2c6b3e));
    });
    this.trunks.instanceMatrix.needsUpdate = true;
    this.leaves.instanceMatrix.needsUpdate = true;
    if (this.leaves.instanceColor) this.leaves.instanceColor.needsUpdate = true;
    this.trunks.frustumCulled = false;
    this.leaves.frustumCulled = false;
  }

  private makeTerrain() {
    const seg = this.quality === "high" ? 80 : 48;
    const size = MAP_R * 2.15;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const grass = new THREE.Color(0x3e6b45);
    const sand = new THREE.Color(0xd2c09a);
    const rock = new THREE.Color(0x6a645c);
    const dirt = new THREE.Color(0x4e5a3c);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = terrainHeight(x, z);
      pos.setY(i, h);
      const edge = Math.min(1, Math.max(0, (MAP_R - Math.hypot(x, z)) / 18));
      const col = sand.clone();
      if (edge > 0.35) col.lerp(h > 8 ? rock : grass, Math.min(1, (edge - 0.2) * 1.6));
      if (h > 9) col.lerp(rock, 0.55);
      if (Math.abs(x) < 8 || Math.abs(z) < 8) col.lerp(dirt, 0.35);
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }),
    );
    mesh.receiveShadow = this.quality === "high";
    return mesh;
  }

  private makeJeep() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.55, 3.1),
      new THREE.MeshStandardMaterial({ color: 0xc6862a, roughness: 0.55, metalness: 0.2 }),
    );
    body.position.y = 0.7;
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 0.55, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x24302c, roughness: 0.4, metalness: 0.1 }),
    );
    cab.position.set(0, 1.15, -0.15);
    g.add(body, cab);
    g.traverse((o: { isMesh?: boolean; castShadow: boolean; receiveShadow: boolean }) => {
      if (o.isMesh && this.quality === "high") {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    this.scene.add(g);
    return g;
  }

  private makeAircraft() {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0xd9d3c6, roughness: 0.45, metalness: 0.25 });
    const fuse = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.3, 9), mat);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(11, 0.18, 1.6), mat);
    wing.position.z = 0.4;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 0.9), mat);
    tail.position.set(0, 0.4, -3.6);
    g.add(fuse, wing, tail);
    this.scene.add(g);
    return g;
  }

  resize() {
    const c = this.renderer.domElement;
    const w = c.clientWidth || window.innerWidth;
    const h = c.clientHeight || window.innerHeight;
    if (w < 2 || h < 2) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  draw(sim: MatchSim | null, dt: number) {
    if (this.disposed) return;
    this.water.position.y = 0.22 + Math.sin(performance.now() * 0.001) * 0.05;
    if (!sim || sim.player.state === "dead" && sim.over) {
      // Still show the body on the results beat; only orbit when there is no match.
    }
    if (!sim) {
      this.orbit += dt * 0.08;
      this.camera.position.set(Math.sin(this.orbit) * 130, 58, Math.cos(this.orbit) * 130);
      this.camera.lookAt(10, 4, 0);
      this.hideActors();
      this.aircraft.visible = false;
      this.zoneRing.visible = false;
      this.nextRing.visible = false;
    } else {
      this.syncActors(sim);
      this.syncLoot(sim);
      this.syncVehicles(sim);
      this.syncZone(sim);
      this.syncTracers(sim);
      this.frameCamera(sim);
      this.sun.position.set(sim.player.x + 40, 90, sim.player.z + 24);
      this.sun.target.position.set(sim.player.x, 0, sim.player.z);
      this.sun.target.updateMatrixWorld();
    }
    this.renderer.render(this.scene, this.camera);
  }

  private hideActors() {
    for (let i = 0; i < 50; i++) this.hideActor(i);
  }

  private hideActor(i: number) {
    this.dummy.position.set(0, -80, 0);
    this.dummy.scale.setScalar(0.001);
    this.dummy.updateMatrix();
    this.parts.torso.setMatrixAt(i, this.dummy.matrix);
    this.parts.head.setMatrixAt(i, this.dummy.matrix);
    this.parts.leg.setMatrixAt(i * 2, this.dummy.matrix);
    this.parts.leg.setMatrixAt(i * 2 + 1, this.dummy.matrix);
    this.parts.arm.setMatrixAt(i * 2, this.dummy.matrix);
    this.parts.arm.setMatrixAt(i * 2 + 1, this.dummy.matrix);
    this.chutes.setMatrixAt(i, this.dummy.matrix);
  }

  private syncActors(sim: MatchSim) {
    const saffron = new THREE.Color(0xe39b12);
    const ally = new THREE.Color(0xd7c08a);
    const foe = new THREE.Color(0xc4453c);
    const cloth = new THREE.Color(0x24302c);
    const skin = new THREE.Color(0xc4a484);
    for (let i = 0; i < sim.actors.length; i++) {
      const a = sim.actors[i];
      if (a.state === "dead") {
        this.hideActor(i);
        continue;
      }
      const fwd = forwardFromYaw(a.yaw);
      const right = rightFromYaw(a.yaw);
      const bob = Math.sin(sim.time * 9 + i) * Math.min(0.08, Math.hypot(a.vx, a.vz) * 0.012);
      const baseY = a.y;
      private place = (mesh: any, index: number, ox: number, oy: number, oz: number, sx: number, sy: number, sz: number) => {
        this.dummy.position.set(a.x + right.x * ox + fwd.x * oz, baseY + oy + bob, a.z + right.z * ox + fwd.z * oz);
        this.dummy.rotation.set(0, a.yaw + Math.PI, 0);
        this.dummy.scale.set(sx, sy, sz);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(index, this.dummy.matrix);
      };
      place(this.parts.torso, i, 0, 1.05, 0, 1, 1, 1);
      place(this.parts.head, i, 0, 1.58, 0, 1, 1, 1);
      const swing = Math.sin(sim.time * 10 + i) * Math.min(1, Math.hypot(a.vx, a.vz) / 4);
      place(this.parts.leg, i * 2, -0.12, 0.38, swing * 0.12, 1, 1, 1);
      place(this.parts.leg, i * 2 + 1, 0.12, 0.38, -swing * 0.12, 1, 1, 1);
      place(this.parts.arm, i * 2, -0.32, 1.05, 0.05, 1, 1, 1);
      place(this.parts.arm, i * 2 + 1, 0.32, 1.05, 0.12, 1, 1, 1);
      const headCol = i === 0 ? saffron : a.team === sim.player.team ? ally : foe;
      this.parts.head.setColorAt(i, headCol);
      this.parts.torso.setColorAt(i, a.hitFlash > 0 ? saffron : cloth);
      this.parts.leg.setColorAt(i * 2, cloth);
      this.parts.leg.setColorAt(i * 2 + 1, cloth);
      this.parts.arm.setColorAt(i * 2, skin);
      this.parts.arm.setColorAt(i * 2 + 1, skin);
      if (a.state === "chute" && a.chuteT > 0.85) {
        this.dummy.position.set(a.x, a.y + 3.3, a.z);
        this.dummy.rotation.set(Math.PI, 0, 0);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        this.chutes.setMatrixAt(i, this.dummy.matrix);
      } else {
        this.dummy.position.set(0, -80, 0);
        this.dummy.scale.setScalar(0.001);
        this.dummy.updateMatrix();
        this.chutes.setMatrixAt(i, this.dummy.matrix);
      }
      const gun = a.weapons[a.slot];
      for (const [name, mesh] of Object.entries(this.gunMesh)) {
        if (gun && gun.id === name && a.state !== "plane") {
          this.dummy.position.set(a.x + right.x * 0.28 + fwd.x * 0.45, baseY + 1.05, a.z + right.z * 0.28 + fwd.z * 0.45);
          this.dummy.rotation.set(0, a.yaw + Math.PI, 0);
          this.dummy.scale.setScalar(1);
        } else {
          this.dummy.position.set(0, -80, 0);
          this.dummy.scale.setScalar(0.001);
          this.dummy.rotation.set(0, 0, 0);
        }
        this.dummy.updateMatrix();
        mesh.setMatrixAt(i, this.dummy.matrix);
      }
    }
    for (const m of Object.values(this.parts)) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    this.chutes.instanceMatrix.needsUpdate = true;
    for (const m of Object.values(this.gunMesh)) m.instanceMatrix.needsUpdate = true;
  }

  private syncLoot(sim: MatchSim) {
    const colors: Record<string, any> = {
      weapon: new THREE.Color(0xe39b12),
      ammo: new THREE.Color(0xefe7d6),
      heal: new THREE.Color(0x7dcea0),
      armor: new THREE.Color(0x8fb4c9),
    };
    sim.loots.forEach((l, i) => {
      if (l.taken) {
        this.dummy.position.set(0, -40, 0);
        this.dummy.scale.setScalar(0.001);
      } else {
        const y = terrainHeight(l.x, l.z);
        this.dummy.position.set(l.x, y + 0.28 + Math.sin(sim.time * 2 + i) * 0.05, l.z);
        this.dummy.rotation.set(0, sim.time * 0.6 + i, 0);
        this.dummy.scale.setScalar(1);
      }
      this.dummy.updateMatrix();
      this.crates.setMatrixAt(i, this.dummy.matrix);
      this.crates.setColorAt(i, colors[l.kind] ?? colors.weapon);
    });
    this.crates.instanceMatrix.needsUpdate = true;
    if (this.crates.instanceColor) this.crates.instanceColor.needsUpdate = true;
  }

  private syncVehicles(sim: MatchSim) {
    sim.jeeps.forEach((j, i) => {
      const g = this.jeeps[i];
      g.position.set(j.x, j.y, j.z);
      g.rotation.y = j.yaw + Math.PI;
    });
    const flying = sim.actors.some((a) => a.state === "plane");
    this.aircraft.visible = flying;
    if (flying) {
      const p = sim.planePos(0);
      this.aircraft.position.set(p.x, p.y - 1.2, p.z);
      this.aircraft.rotation.y = Math.PI; // nose toward -Z-ish along +x travel; tweak visually
      const dx = 1;
      const dz = 84 / (MAP_R * 1.8);
      this.aircraft.rotation.y = Math.atan2(dx, dz);
    }
  }

  private syncZone(sim: MatchSim) {
    const y = 0.55;
    this.zoneRing.visible = true;
    this.nextRing.visible = !sim.shrinking;
    this.zoneRing.position.set(sim.zoneX, y, sim.zoneZ);
    this.zoneRing.scale.set(sim.zoneR, sim.zoneR, 1);
    this.nextRing.position.set(sim.nextX, y + 0.05, sim.nextZ);
    this.nextRing.scale.set(Math.max(4, sim.nextR), Math.max(4, sim.nextR), 1);
  }

  private syncTracers(sim: MatchSim) {
    for (let i = 0; i < this.tracers.length; i++) {
      const tr = sim.tracers[i];
      const line = this.tracers[i];
      if (!tr) {
        line.visible = false;
        continue;
      }
      line.visible = true;
      const pos = line.geometry.attributes.position as { setXYZ: (i: number, x: number, y: number, z: number) => void; needsUpdate: boolean };
      pos.setXYZ(0, tr.x, tr.y, tr.z);
      pos.setXYZ(1, tr.x2, tr.y2, tr.z2);
      pos.needsUpdate = true;
    }
  }

  private frameCamera(sim: MatchSim) {
    const p = sim.player;
    let yaw = sim.camYaw;
    let pitch = sim.camPitch;
    let dist = p.aim ? 3.6 : 6.2;
    if (p.state === "vehicle" && p.vehicle >= 0) {
      yaw = sim.jeeps[p.vehicle].yaw;
      pitch = 0.32;
      dist = 8.4;
    } else if (p.state === "plane") {
      yaw = 0.4;
      pitch = 0.42;
      dist = 16;
    } else if (p.state === "chute") {
      dist = 7.4;
      pitch = Math.max(pitch, 0.2);
    } else if (p.state === "dead") {
      dist = 9;
      pitch = 0.6;
    }
    const cp = pitch;
    const c = Math.cos(cp);
    const fx = -Math.sin(yaw) * c;
    const fy = Math.sin(cp);
    const fz = -Math.cos(yaw) * c;
    const eyeY = p.y + (p.crouch ? 1.0 : 1.5);
    let dx = -fx * dist;
    let dy = -fy * dist + 0.15;
    let dz = -fz * dist;
    let maxT = 1;
    for (const b of sim.world.buildings) {
      const t = rayAABB(p.x, eyeY, p.z, dx, dy, dz, b);
      if (t != null && t > 0.02 && t < maxT) maxT = Math.max(0.12, t * 0.86);
    }
    const sh = sim.shake;
    this.camera.position.set(
      p.x + dx * maxT + Math.sin(sim.time * 43) * sh * 0.1,
      Math.max(terrainHeight(p.x, p.z) + 0.4, eyeY + dy * maxT) + Math.cos(sim.time * 39) * sh * 0.06,
      p.z + dz * maxT,
    );
    this.camera.lookAt(p.x + fx * 2, eyeY + fy * 2, p.z + fz * 2);
  }

  drawMinimap(ctx: CanvasRenderingContext2D, sim: MatchSim) {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#101613";
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2);
    ctx.fill();
    const scale = (w * 0.46) / MAP_R;
    const to = (x: number, z: number) => ({ px: w / 2 + x * scale, py: h / 2 + z * scale });
    ctx.strokeStyle = "#314038";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(to(-MAP_R, 0).px, to(0, 0).py);
    ctx.lineTo(to(MAP_R, 0).px, to(0, 0).py);
    ctx.moveTo(to(0, -MAP_R).px, to(0, 0).py);
    ctx.lineTo(to(0, MAP_R).px, to(0, 0).py);
    ctx.stroke();
    ctx.strokeStyle = "rgba(226,61,61,0.9)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    const c = to(sim.zoneX, sim.zoneZ);
    ctx.arc(c.px, c.py, sim.zoneR * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(239,231,214,0.7)";
    ctx.beginPath();
    const n = to(sim.nextX, sim.nextZ);
    ctx.arc(n.px, n.py, Math.max(3, sim.nextR * scale), 0, Math.PI * 2);
    ctx.stroke();
    for (const a of sim.actors) {
      if (a.state === "dead") continue;
      if (a.id === 0) continue;
      if (a.team !== sim.player.team && Math.hypot(a.x - sim.player.x, a.z - sim.player.z) > 95) continue;
      const p = to(a.x, a.z);
      ctx.fillStyle = a.team === sim.player.team ? "#efe7d6" : "#e23d3d";
      ctx.fillRect(p.px - 1.5, p.py - 1.5, 3, 3);
    }
    const me = to(sim.player.x, sim.player.z);
    ctx.strokeStyle = "#e39b12";
    ctx.beginPath();
    ctx.arc(me.px, me.py, 5, 0, Math.PI * 2);
    ctx.stroke();
  }

  destroy() {
    this.disposed = true;
    this.renderer.dispose();
    this.scene.traverse((obj: { geometry?: { dispose: () => void }; material?: { dispose: () => void } | { dispose: () => void }[] }) => {
      if (obj.geometry) obj.geometry.dispose();
      const mat = obj.material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });
  }
}
