import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Crosshair,
  Heart,
  LogOut,
  Settings,
  Shield,
  Swords,
  Users,
  UserRound,
  Volume2,
} from "lucide-react";
import { OPERATORS } from "@/game/content";
import type { GameApi, Snap } from "@/game/session";

const INITIAL: Snap = {
  phase: "login",
  callsign: "",
  mode: "solo",
  operator: 0,
  sens: 1,
  hud: 1,
  stick: 1,
  invertY: false,
  quality: "auto",
  volume: 0.7,
  qa: false,
  alive: 50,
  kills: 0,
  hp: 100,
  armor: 0,
  weapon: "Fists",
  mag: 0,
  reserve: 0,
  slot: 0,
  guns: [null, null],
  heals: 0,
  healing: 0,
  zoneEta: 0,
  shrinking: false,
  inZone: true,
  prompt: "",
  hitmarker: false,
  pain: 0,
  feed: [],
  placement: 50,
  won: false,
  damage: 0,
  survived: 0,
  queueCount: 0,
  names: [],
  tip: "Loot fast. The storm does not wait.",
  spread: 0.02,
  reloading: false,
  vehicle: false,
  speed: 0,
  announce: "",
  compass: "N",
  state: "lobby",
  history: [],
  settings: false,
};

export function BattleApp() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const miniRef = useRef<HTMLCanvasElement>(null);
  const apiRef = useRef<GameApi | null>(null);
  const [snap, setSnap] = useState<Snap>(INITIAL);
  const [draft, setDraft] = useState("");
  const [booted, setBooted] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let api: GameApi | null = null;
    let cancel = false;
    void import("@/game/session").then(({ attach }) => {
      if (cancel || !canvasRef.current) return;
      api = attach(canvasRef.current, miniRef.current, setSnap);
      apiRef.current = api;
      liveApi = api;
      setBooted(true);
    });
    return () => {
      cancel = true;
      api?.destroy();
      apiRef.current = null;
      liveApi = null;
    };
  }, []);

  const unlock = () => apiRef.current?.unlock();

  return (
    <main className="game-shell text-fg" onPointerDown={unlock}>
      <canvas ref={canvasRef} className="world" aria-label="Kaveri Atoll" />
      <canvas
        ref={miniRef}
        width={192}
        height={192}
        className={
          snap.phase === "match"
            ? "border-line pointer-events-none absolute top-3 left-3 z-20 h-24 w-24 rounded-full border sm:h-32 sm:w-32"
            : "hidden"
        }
      />
      {snap.qa && snap.phase !== "match" && snap.phase !== "results" ? (
        <div className="absolute inset-0 z-20 flex items-end justify-center p-6">
          <button
            className="font-display bg-primary text-bg h-14 rounded-xl px-8 text-xl font-semibold"
            onClick={() => apiLive()?.startQa()}
          >
            Start
          </button>
        </div>
      ) : null}

      {snap.phase === "login" && !snap.qa ? (
        <section className="absolute inset-0 z-10 flex items-end justify-center p-4 sm:items-center">
          <div className="bg-surface border-line w-full max-w-md rounded-2xl border p-6 shadow-2xl">
            <p className="text-primary font-display text-xs tracking-[0.28em]">KAVERI ATOLL</p>
            <h1 className="font-display mt-1 text-5xl leading-none font-semibold">BATTLE X</h1>
            <p className="text-muted mt-3 text-sm leading-relaxed">
              50-operator battle royale. This drop is an offline match — you, forty-nine bots, one island.
              Callsign stays on this device.
            </p>
            <label className="mt-5 block text-sm" htmlFor="callsign">
              Callsign
              <input
                id="callsign"
                maxLength={14}
                value={draft}
                placeholder="ROOK"
                autoComplete="nickname"
                onChange={(e) => setDraft(e.target.value)}
                className="border-line bg-bg text-fg mt-2 h-12 w-full rounded-lg border px-3 text-base outline-none"
              />
            </label>
            <button
              className="bg-primary text-bg mt-4 h-12 w-full rounded-lg font-semibold"
              onClick={() => apiLive()?.login(draft || "ROOK")}
            >
              Enter lobby
            </button>
          </div>
        </section>
      ) : null}

      {snap.phase === "lobby" && !snap.qa ? (
        <Lobby snap={snap} booted={booted} />
      ) : null}

      {snap.phase === "queue" || snap.phase === "loading" ? (
        <section className="bg-bg/80 absolute inset-0 z-10 flex items-center justify-center p-6">
          <div className="w-full max-w-md">
            <p className="text-primary font-display text-xs tracking-[0.28em]">
              {snap.phase === "loading" ? "DEPLOYING" : "FILLING LOBBY"}
            </p>
            <h2 className="font-display mt-2 text-4xl font-semibold">
              {snap.queueCount}/50
            </h2>
            <p className="text-muted mt-2 text-sm">{snap.tip}</p>
            <div className="bg-surface mt-4 h-2 overflow-hidden rounded-full">
              <div className="bg-primary h-full" style={{ width: `${(snap.queueCount / 50) * 100}%` }} />
            </div>
            <p className="text-muted mt-4 text-xs">Offline roster — bots drop with you. No remote server.</p>
          </div>
        </section>
      ) : null}

      {snap.phase === "match" ? <Hud snap={snap} /> : null}

      {snap.phase === "results" ? (
        <section className="absolute inset-0 z-20 flex items-center justify-center p-4">
          <div className="bg-surface border-line w-full max-w-md rounded-2xl border p-6">
            <p className="text-primary font-display text-xs tracking-[0.28em]">
              {snap.won ? "LAST STANDING" : "RETURN TO LOBBY"}
            </p>
            <h2 className="font-display mt-2 text-6xl leading-none font-semibold">
              #{snap.placement}
            </h2>
            <dl className="mt-5 grid grid-cols-3 gap-3 text-center">
              <Stat label="Kills" value={String(snap.kills)} />
              <Stat label="Damage" value={String(snap.damage)} />
              <Stat label="Time" value={`${snap.survived}s`} />
            </dl>
            <div className="mt-6 flex gap-3">
              <button className="bg-primary text-bg h-12 flex-1 rounded-lg font-semibold" onClick={() => apiLive()?.again()}>
                Drop again
              </button>
              <button className="border-line h-12 flex-1 rounded-lg border" onClick={() => apiLive()?.leave()}>
                Lobby
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {snap.settings ? <SettingsSheet snap={snap} /> : null}
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-bg rounded-lg px-2 py-3">
      <dt className="text-muted text-xs">{label}</dt>
      <dd className="font-display text-xl">{value}</dd>
    </div>
  );
}

function Lobby({ snap, booted }: { snap: Snap; booted: boolean }) {
  return (
    <section className="absolute inset-0 z-10 flex items-end justify-center p-3 sm:items-center sm:p-8">
      <div className="bg-surface/95 border-line w-full max-w-3xl rounded-2xl border p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-primary font-display text-xs tracking-[0.28em]">INDIA ROTATION · OFFLINE</p>
            <h1 className="font-display text-4xl leading-none font-semibold sm:text-5xl">BATTLE X</h1>
            <p className="text-muted mt-2 text-sm">
              {snap.callsign} · Kaveri Atoll · {booted ? "island live" : "charting coast"}
            </p>
          </div>
          <button
            aria-label="Settings"
            className="border-line grid h-11 w-11 place-items-center rounded-lg border"
            onClick={() => apiLive()?.toggleSettings()}
          >
            <Settings className="size-5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          {(
            [
              ["solo", "Solo", UserRound],
              ["duo", "Duo", Users],
              ["squad", "Squad", Swords],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => apiLive()?.setMode(id)}
              className={
                "flex h-12 items-center justify-center gap-2 rounded-lg border text-sm font-semibold " +
                (snap.mode === id ? "bg-primary text-bg border-primary" : "border-line text-fg")
              }
            >
              <Icon className="size-4" />
              {label}
            </button>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {OPERATORS.map((op, i) => (
            <button
              key={op.id}
              onClick={() => apiLive()?.setOperator(i)}
              className={
                "rounded-lg border p-3 text-left " +
                (snap.operator === i ? "border-primary bg-bg" : "border-line")
              }
            >
              <p className="font-display text-lg leading-none">{op.name}</p>
              <p className="text-primary mt-1 text-xs">{op.role}</p>
              <p className="text-muted mt-2 text-xs leading-snug">{op.blurb}</p>
            </button>
          ))}
        </div>

        {snap.history.length > 0 ? (
          <p className="text-muted mt-3 text-xs">
            Recent places: {snap.history.map((h) => `#${h.place} (${h.kills}k)`).join(" · ")}
          </p>
        ) : null}

        <button
          className="bg-primary text-bg font-display mt-4 h-14 w-full rounded-xl text-2xl font-semibold"
          onClick={() => apiLive()?.startMatch()}
        >
          Start Match
        </button>
        <p className="text-muted mt-2 text-center text-xs">
          Solo, duo, or squad. Allies are bots. Last team standing wins.
        </p>
      </div>
    </section>
  );
}

function apiLive(): GameApi | null {
  return liveApi;
}

let liveApi: GameApi | null = null;

function Hud({ snap }: { snap: Snap }) {
  return (
    <div className="hud-layer pointer-events-none absolute inset-0 z-10" style={{ transform: `scale(${snap.hud})`, transformOrigin: "center" }}>
      <div
        className="pointer-events-auto absolute inset-0"
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button === 0) {
            const node = e.currentTarget as HTMLElement;
            if (!window.matchMedia("(pointer: coarse)").matches) void node.requestPointerLock?.();
            apiLive()?.setHold("fire", true);
          }
          if (e.button === 2) apiLive()?.setHold("aim", true);
        }}
        onPointerMove={(e) => {
          if (e.pointerType === "touch" && e.clientX < window.innerWidth * 0.4) return;
          if (e.pointerType === "mouse" && e.buttons === 0 && document.pointerLockElement == null) return;
          apiLive()?.look(e.movementX, e.movementY);
        }}
        onPointerUp={(e) => {
          if (e.pointerType === "mouse" && e.button === 0) apiLive()?.setHold("fire", false);
          if (e.button === 2) apiLive()?.setHold("aim", false);
        }}
        onContextMenu={(e) => e.preventDefault()}
      />

      <div className="pointer-events-none absolute top-3 right-0 left-0 flex justify-center">
        <div className="bg-bg/80 border-line flex items-center gap-4 rounded-full border px-4 py-2">
          <span className="font-display text-lg">{snap.alive} alive</span>
          <span className="text-primary font-display">{snap.compass}</span>
          <span className={snap.shrinking ? "text-danger" : "text-muted"}>
            {snap.shrinking ? "CLOSING" : formatTime(snap.zoneEta)}
          </span>
        </div>
      </div>

      {!snap.inZone && snap.state !== "plane" && snap.state !== "chute" ? (
        <p className="text-danger font-display pointer-events-none absolute top-16 right-0 left-0 text-center text-sm tracking-widest">
          OUTSIDE THE ZONE
        </p>
      ) : null}

      {snap.announce ? (
        <p className="font-display pointer-events-none absolute top-1/4 right-0 left-0 text-center text-3xl tracking-wide">
          {snap.announce}
        </p>
      ) : null}

      <ul className="pointer-events-none absolute top-20 right-3 space-y-1 text-right text-xs">
        {snap.feed.map((f) => (
          <li key={f.id} className="bg-bg/75 rounded px-2 py-1">
            <span className="text-primary">{f.killer}</span>
            <span className="text-muted"> {f.how} </span>
            <span>{f.victim}</span>
          </li>
        ))}
      </ul>

      <div
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
        aria-hidden
      >
        <Crosshair className={snap.hitmarker ? "text-primary size-8" : "text-fg size-6"} style={{ opacity: 0.9 }} />
      </div>

      {snap.pain > 0 ? (
        <div className="bg-danger pointer-events-none absolute inset-0" style={{ opacity: Math.min(0.45, snap.pain * 0.5) }} />
      ) : null}

      <div className="pointer-events-none absolute right-3 bottom-28 left-3 flex items-end justify-between gap-3 sm:bottom-8">
        <Stick scale={snap.stick} />
        <div className="mb-2 min-w-36 flex-1">
          <div className="bg-bg/80 mb-1 h-3 overflow-hidden rounded-full">
            <div className="bg-danger h-full" style={{ width: `${snap.hp}%` }} />
          </div>
          <div className="bg-bg/80 h-2 overflow-hidden rounded-full">
            <div className="bg-primary h-full" style={{ width: `${snap.armor}%` }} />
          </div>
          <div className="mt-2 flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1">
              <Heart className="size-3" /> {Math.ceil(snap.hp)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Shield className="size-3" /> {Math.ceil(snap.armor)}
            </span>
          </div>
          {snap.healing > 0 ? (
            <div className="bg-bg mt-1 h-1 overflow-hidden rounded-full">
              <div className="bg-primary h-full" style={{ width: `${snap.healing * 100}%` }} />
            </div>
          ) : null}
        </div>
        <div className="pointer-events-auto mb-1 flex flex-col items-end gap-2" data-ctrl>
          <div className="flex gap-2">
            <Slot label={snap.guns[0] ?? "—"} active={snap.slot === 0} onClick={() => apiLive()?.slot(0)} />
            <Slot label={snap.guns[1] ?? "—"} active={snap.slot === 1} onClick={() => apiLive()?.slot(1)} />
          </div>
          <p className="font-display text-right text-lg leading-none">
            {snap.weapon}
            {snap.weapon !== "Fists" && snap.weapon !== "Kukri" ? (
              <span className="text-muted ml-2 text-sm">
                {snap.reloading ? "REL" : `${snap.mag}/${snap.reserve}`}
              </span>
            ) : null}
          </p>
        </div>
      </div>

      <div className="pointer-events-auto absolute right-3 bottom-3 grid grid-cols-3 gap-2" data-ctrl>
        <Ctrl label="HEAL" onClick={() => apiLive()?.pulse("heal")} />
        <Ctrl label={snap.prompt || (snap.state === "plane" ? "DROP" : "USE")} onClick={() => {
          if (snap.state === "plane" || snap.state === "chute") apiLive()?.pulse("drop");
          else apiLive()?.pulse("interact");
        }} />
        <Ctrl label="JUMP" onClick={() => apiLive()?.pulse("jump")} />
        <Hold label="AIM" onDown={() => apiLive()?.setHold("aim", true)} onUp={() => apiLive()?.setHold("aim", false)} />
        <Hold label="FIRE" big onDown={() => apiLive()?.setHold("fire", true)} onUp={() => apiLive()?.setHold("fire", false)} />
        <Hold label="RUN" onDown={() => apiLive()?.setHold("sprint", true)} onUp={() => apiLive()?.setHold("sprint", false)} />
        <Ctrl label="CROUCH" onClick={() => apiLive()?.toggleCrouch()} />
        <Ctrl label="RELOAD" onClick={() => apiLive()?.pulse("reload")} />
        <button aria-label="Leave match" className="border-line grid h-12 place-items-center rounded-lg border" onClick={() => apiLive()?.toggleSettings()}>
          <LogOut className="size-4" />
        </button>
      </div>

      {snap.state === "plane" ? (
        <p className="pointer-events-none absolute bottom-36 left-0 right-0 text-center text-sm sm:bottom-24">
          Ride the line, then drop. Steer the canopy before you touch down.
        </p>
      ) : null}
      {snap.vehicle ? (
        <p className="font-display text-primary pointer-events-none absolute bottom-36 left-16 text-sm">
          {Math.round(snap.speed * 3.6)} km/h
        </p>
      ) : null}
    </div>
  );
}

function formatTime(s: number) {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

function Slot({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={"h-10 max-w-28 truncate rounded-md border px-2 text-xs " + (active ? "border-primary text-primary" : "border-line")}
    >
      {label}
    </button>
  );
}

function Ctrl({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="border-line bg-bg/80 h-12 rounded-lg border px-1 text-[11px] font-semibold tracking-wide">
      {label}
    </button>
  );
}

function Hold({
  label,
  onDown,
  onUp,
  big,
}: {
  label: string;
  onDown: () => void;
  onUp: () => void;
  big?: boolean;
}) {
  return (
    <button
      className={
        (big ? "bg-primary text-bg col-span-1 h-16 " : "border-line bg-bg/80 h-12 border ") +
        "rounded-lg text-[11px] font-semibold tracking-wide"
      }
      onPointerDown={(e) => {
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        onDown();
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        onUp();
      }}
      onPointerCancel={onUp}
    >
      {label}
    </button>
  );
}

function Stick({ scale }: { scale: number }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const origin = useRef<{ x: number; y: number; id: number } | null>(null);
  const radius = 46 * scale;
  return (
    <div
      data-ctrl
      className="border-line bg-bg/50 pointer-events-auto relative rounded-full border"
      style={{ width: radius * 2.3, height: radius * 2.3 }}
      onPointerDown={(e) => {
        e.stopPropagation();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        origin.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
      }}
      onPointerMove={(e) => {
        if (!origin.current || origin.current.id !== e.pointerId) return;
        let dx = e.clientX - origin.current.x;
        let dy = e.clientY - origin.current.y;
        const len = Math.hypot(dx, dy) || 1;
        const max = radius;
        const k = Math.min(max, len);
        dx = (dx / len) * k;
        dy = (dy / len) * k;
        setKnob({ x: dx, y: dy });
        apiLive()?.setStick(dx / max, -dy / max, true);
      }}
      onPointerUp={(e) => {
        if (origin.current?.id !== e.pointerId) return;
        origin.current = null;
        setKnob({ x: 0, y: 0 });
        apiLive()?.setStick(0, 0, false);
      }}
    >
      <div
        className="bg-fg/90 absolute top-1/2 left-1/2 h-12 w-12 rounded-full"
        style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
      />
    </div>
  );
}

function SettingsSheet({ snap }: { snap: Snap }) {
  return (
    <section className="absolute inset-0 z-30 flex items-end justify-center p-3 sm:items-center">
      <div className="bg-surface border-line w-full max-w-md rounded-2xl border p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl">Settings</h2>
          <button className="border-line h-10 rounded-lg border px-3 text-sm" onClick={() => apiLive()?.toggleSettings()}>
            Close
          </button>
        </div>
        <Field label="Look sensitivity">
          <input type="range" min={0.4} max={2.2} step={0.05} value={snap.sens} onChange={(e) => apiLive()?.setSens(Number(e.target.value))} className="w-full" />
        </Field>
        <Field label="HUD scale">
          <input type="range" min={0.8} max={1.25} step={0.05} value={snap.hud} onChange={(e) => apiLive()?.setHud(Number(e.target.value))} className="w-full" />
        </Field>
        <Field label="Stick size">
          <input type="range" min={0.8} max={1.4} step={0.05} value={snap.stick} onChange={(e) => apiLive()?.setStickScale(Number(e.target.value))} className="w-full" />
        </Field>
        <label className="mt-3 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={snap.invertY} onChange={(e) => apiLive()?.setInvert(e.target.checked)} />
          Invert look vertically
        </label>
        <Field label="Graphics">
          <div className="grid grid-cols-3 gap-2">
            {(["auto", "low", "high"] as const).map((q) => (
              <button
                key={q}
                className={"h-10 rounded-lg border text-sm capitalize " + (snap.quality === q ? "bg-primary text-bg border-primary" : "border-line")}
                onClick={() => apiLive()?.setQuality(q)}
              >
                {q}
              </button>
            ))}
          </div>
          <p className="text-muted mt-1 text-xs">Graphics choice applies the next time you open the match.</p>
        </Field>
        <Field label="Effects">
          <div className="flex items-center gap-2">
            <Volume2 className="size-4" />
            <input type="range" min={0} max={1} step={0.05} value={snap.volume} onChange={(e) => apiLive()?.setVolume(Number(e.target.value))} className="w-full" />
          </div>
        </Field>
        <div className="mt-4 flex gap-2">
          <button className="border-line h-11 flex-1 rounded-lg border" onClick={() => apiLive()?.leave()}>
            Leave match
          </button>
        </div>
        <p className="text-muted mt-3 text-xs leading-relaxed">
          Desktop: click the island to capture the mouse, WASD to move, hold left mouse to fire, C crouch, Shift sprint, R reload, E use, Q heal, G or Space to drop from the plane. A turns a jeep left.
        </p>
      </div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="mt-3 block text-sm">
      <span className="text-muted">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}
