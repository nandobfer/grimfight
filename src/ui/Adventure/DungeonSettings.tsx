import {dungeonLabel} from "../../game/systems/Adventure/Dungeon/DungeonThemeRegistry"
import { Button, Stack, TextField } from "@mui/material"
import { useState } from "react"
import { presets, valid, type Config, tile } from "../../game/systems/Adventure/Dungeon/DungeonGenerator"
import type { AdventureView } from "../../game/systems/Adventure/AdventureTypes"
import { EventBus } from "../../game/tools/EventBus"

const roll = () => crypto.getRandomValues(new Uint32Array(1))[0]
export function DungeonSettings({ initial, apply }: { initial?: Config; apply: (c: Config) => void }) {
    const [size, setSize] = useState<Config["size"]>(initial?.size ?? "medium")
    const [seed, setSeed] = useState(initial?.seed.toString() ?? "")
    const [floor, setFloor] = useState(String(initial?.floor ?? 1))
    const config: Config = { size, seed: Number(seed), floor: Number(floor), theme: initial?.theme??"dark-dungeon" }
    const ok = /^\d*$/.test(seed) && /^\d+$/.test(floor) && valid(config)
    return (
        <Stack spacing={1} alignItems="center">
            <strong>{dungeonLabel(config.theme)}</strong>
            <Stack direction="row" spacing={1}>
                {(Object.keys(presets) as Config["size"][]).map((k) => (
                    <Button key={k} variant={size === k ? "contained" : "outlined"} onClick={() => setSize(k)}>
                        {presets[k].label}
                    </Button>
                ))}
            </Stack>
            <Stack direction="row" spacing={1}>
                <TextField
                    size="small"
                    label="Seed"
                    placeholder="Aleatória"
                    value={seed}
                    onChange={(e) => setSeed(e.target.value)}
                    sx={{ width: 150 }}
                />
                {initial && (
                    <TextField
                        size="small"
                        label="Andar"
                        value={floor}
                        onChange={(e) => setFloor(e.target.value)}
                        sx={{ width: 80 }}
                    />
                )}
                <Button onClick={() => setSeed(String(roll()))}>Nova seed</Button>
            </Stack>
            {!ok && <small>Seed: 0 a 4294967295 · Andar inteiro positivo</small>}
            <Button
                disabled={!ok}
                variant="contained"
                size="large"
                onClick={() => apply({ ...config, seed: seed ? config.seed : roll() })}
            >
                {initial ? "Aplicar seed" : "Iniciar aventura"}
            </Button>
        </Stack>
    )
}

export function DungeonInspector({ view }: { view: AdventureView }) {
    const [show, setShow] = useState(false),
        [collision, toggle] = useState(false)
    if (!view.preview) return null
    const { map, walls, hero } = view.preview
    return (
        <>
            <Button onClick={() => setShow(!show)}>Inspecionar planta · Seed {view.config.seed}</Button>
            {show && (
                <Stack spacing={1} alignItems="center">
                    <DungeonSettings initial={view.config} apply={(c) => EventBus.emit("dungeon-apply", c)} />
                    <small>
                        {map.rooms.length} salas · {map.distance} lajes até o portão · verde: aberta · cobre: fechada
                    </small>
                    <svg
                        viewBox={`0 0 ${map.width} ${map.height}`}
                        style={{ width: "min(68vw,560px)", maxHeight: "40dvh", background: "#08070b" }}
                    >
                        <path fill="#47414a" d={Array.from(map.cells,(cell,i)=>cell?`M${i%map.width} ${Math.floor(i/map.width)}h1v1h-1Z`:"").join("")} />
                        {map.links.map((l) => (
                            <polyline
                                key={l.a + ":" + l.b}
                                points={l.path.map((p) => `${p.x + 0.5},${p.y + 0.5}`).join(" ")}
                                fill="none"
                                stroke="#c0ac8e"
                                strokeWidth={0.55}
                            />
                        ))}
                        <g transform={`scale(${1 / tile})`}>
                            {collision &&
                                walls.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.width} height={r.height} fill="#763646" />)}
                            {map.doors.map((r) => (
                                <rect
                                    key={r.id}
                                    x={r.x}
                                    y={r.y}
                                    width={r.width}
                                    height={r.height}
                                    fill={walls.includes(r) ? "#f89345" : "#60cf88"}
                                />
                            ))}
                            <circle {...{ cx: hero.x, cy: hero.y }} r={54} fill="#63eaff" />
                        </g>
                        {map.rooms
                            .filter((r) => r.role !== "sala")
                            .map((r) => (
                                <text
                                    key={r.id}
                                    x={r.x}
                                    y={r.y - 1}
                                    fontSize={map.width / 45}
                                    textAnchor="middle"
                                    stroke="#09060b"
                                    strokeWidth={0.4}
                                    paintOrder="stroke"
                                    fill="#ffeab3"
                                >
                                    {r.role}
                                </text>
                            ))}
                    </svg>
                    <label>
                        <input type="checkbox" checked={collision} onChange={() => toggle(!collision)} />
                        Mostrar colisões
                    </label>
                    <select
                        aria-label="Ir para área"
                        defaultValue=""
                        onChange={(e) => EventBus.emit("dungeon-jump", Number(e.target.value))}
                    >
                        <option value="" disabled>
                            Ir para área
                        </option>
                        {map.rooms.map((r) => (
                            <option key={r.id} value={r.id}>
                                {r.id + 1} · {r.role}
                            </option>
                        ))}
                    </select>
                </Stack>
            )}
        </>
    )
}
