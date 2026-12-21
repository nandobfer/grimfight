import type { Creature } from "../../../creature/Creature"
import { frostStrikeClock } from "../../../fx/IceCombatGeometry"
import type { AdventureEnemy } from "../AdventureEnemy"
import type { AdventureCombatState } from "../AdventureCombatState"
import type { AdventureParty } from "../Party/AdventureParty"
import type { AdventureEconomy } from "../Economy/AdventureEconomy"
import type { ExpeditionRuntime } from "./ExpeditionRuntime"
import type { Treasure } from "../Dungeon/DungeonTreasure"
import type { encounters } from "../Dungeon/DungeonEncounters"
import type { economyLayout } from "../Dungeon/DungeonEconomyLayout"
import { generate, presets, tile } from "../Dungeon/DungeonGenerator"
import { validPackedSurface } from "../Dungeon/DungeonSurfaceMask"
import { openingMs } from "../Dungeon/DungeonGeometry"
import { restore } from "../Economy/AdventureInventory"
import type { Catalog } from "../Economy/AdventureLoot"
import type { Save } from "./AdventurePersistence"
import { companions } from "../Party/AdventureRecruitment"
import { royalStrikes } from "./AdventureBalance"
import type { Flight, pendingCombat } from "./AdventurePendingCombat"

export type ActorState = Pick<Creature, "name" | "x" | "y" | "health" | "mana" | "rage" | "energy" | "shield" | "facing" | "active"> & {
    id: string
    target?: string
    protection: number
    actions: ReturnType<typeof pendingCombat>
    ai?: ReturnType<AdventureEnemy["snapshot"]>
    combat?: ReturnType<AdventureCombatState["snapshot"]>
    items: { id: string; hits: number; elapsed: number; armed?: boolean }[]
    bases?: { baseMaxHealth: number; baseAttackDamage: number; baseAbilityPower: number }
}
export type FloorState = {
    treasure?: Treasure
    encounters: ReturnType<typeof encounters>
    layout: ReturnType<typeof economyLayout>
    doors: number[]
    memory: number[][]
    actors: ActorState[]
    economy: ReturnType<AdventureEconomy["snapshot"]>
    selection: ReturnType<AdventureParty["selection"]>
    expedition: ReturnType<ExpeditionRuntime["snapshot"]>
    shots: Flight[]
}
const unique = (ids: string[]) => new Set(ids).size === ids.length
const count = (n: number) => Number.isSafeInteger(n) && n >= 0
// Validation never mutates the topology. Keep only the last floor, without a treasure roll.
let topology: { key: string; map: ReturnType<typeof generate> } | undefined
function validationMap({ theme, size, floor, seed }: Save["config"]) {
    const key = `${theme}:${size}:${floor}:${seed}`
    if (topology?.key !== key) topology = { key, map: generate({ theme, size, floor, seed }, 24, {}) }
    return topology.map
}
export function validateFloor(save: Save, catalog: Catalog, seen: Set<string>) {
    const s = save.floor!,
        { width, height } = presets[save.config.size]
    function requireValid(ok: boolean) {
        if (!ok) throw Error("Andar inválido")
    }
    const inside = ({ x, y }: { x: number; y: number }) =>
        Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 && x < width * tile && y < height * tile
    const { market, rewarded, queue, serial, potionSerial, debugSerial } = s.economy
    requireValid(
        [serial, potionSerial, debugSerial, s.selection.serial, s.selection.revision, s.selection.roll, s.expedition.revision].every(count),
    )
    requireValid(!s.selection.offer || companions.includes(s.selection.offer))
    const map = validationMap(save.config)
    const walkable = (p: { x: number; y: number }) => inside(p) && map.free(Math.floor(p.x / tile), Math.floor(p.y / tile))
    requireValid(
        s.doors.length === map.doors.length &&
            s.doors.every((t) => Number.isFinite(t) && t >= -1 && t <= openingMs) &&
            s.memory.length <= width * height &&
            new Set(s.memory.map((row) => row[0])).size === s.memory.length &&
            s.memory.every((r) => validPackedSurface(r, width * height)),
    )
    const chests = s.layout.chests.map((c) => c.id),
        enemies = s.encounters.flatMap((g) => g.members)
    requireValid(
        unique(chests) &&
            walkable(s.layout.shop) &&
            s.layout.chests.every(
                (c) =>
                    walkable(c) &&
                    /^chest:\d+$/.test(c.id) &&
                    !!map.rooms[Number(c.id.slice(6))] &&
                    ["chest", "treasure"].includes(c.source),
            ),
    )
    requireValid(s.layout.chests.filter((c) => c.source === "treasure").length === Number(!!s.treasure))
    const treasure = s.treasure
    if (treasure) {
        const room = map.rooms[treasure.room],
            links = map.links.filter((l) => l.a === treasure.room || l.b === treasure.room)
        const defenders = s.encounters.find((g) => g.room === treasure.room)
        requireValid(
            room?.role === "sala" &&
                links.length === 1 &&
                links[0].door?.id === treasure.door &&
                treasure.guards.length === 3 &&
                defenders?.members.length === 3 &&
                defenders.members.every((u, i) => u.id === `${room.id}:${i}` && u.name === treasure.guards[i].name) &&
                s.layout.chests.some(
                    (c) => c.id === `chest:${room.id}` && c.source === "treasure" && c.x === treasure.chest.x && c.y === treasure.chest.y,
                ),
        )
    }
    const ids = s.actors.map((a) => a.id),
        validIds = new Set<string>(["king", ...save.seats.map((a) => a.hero), ...save.members.map((m) => `npc:${m.serial}`)])
    requireValid(
        s.encounters.every(
            (g) =>
                map.rooms[g.room]?.role === "sala" &&
                g.members.length > 0 &&
                g.members.length <= 3 &&
                g.members.every((u, i) => u.id === `${g.room}:${i}` && count(u.seed)),
        ),
    )
    for (const u of enemies) {
        requireValid(
            /^\d+:\d+$/.test(u.id) &&
                !validIds.has(u.id) &&
                ["skeleton", "skeleton_archer", "zombie", "armored_skeleton"].includes(u.name) &&
                inside(u.origin) &&
                u.patrol.length > 0 &&
                u.patrol.every(inside),
        )
        validIds.add(u.id)
    }
    requireValid(
        unique(ids) &&
            [...validIds].every((id) => save.seats.some((a) => a.hero === id) || ids.includes(id)) &&
            s.actors.every(
                (a) =>
                    validIds.has(a.id) &&
                    inside(a) &&
                    (!a.target || validIds.has(a.target)) &&
                    typeof a.active === "boolean" &&
                    [a.health, a.mana, a.energy, a.rage, a.shield, a.protection].every(Number.isFinite) &&
                    a.items.every(
                        (i) => count(i.hits) && Number.isFinite(i.elapsed) && (i.armed === undefined || typeof i.armed === "boolean"),
                    ),
            ),
    )
    requireValid(
        s.shots.every(
            (f) =>
                validIds.has(f.owner) &&
                inside(f) &&
                Number.isFinite(f.angle) &&
                (f.velocity === undefined || (Number.isFinite(f.velocity?.x) && Number.isFinite(f.velocity?.y))) &&
                (f.consumed === undefined || typeof f.consumed === "boolean") &&
                (!f.hit || f.hit.every((k) => validIds.has(k))) &&
                (f.kind !== "shield" || (count(f.bounces!) && f.bounces! > 0 && f.bounces! <= 3)) &&
                (f.kind !== "cleave" || Number.isFinite(f.multiplier)) &&
                (f.remaining === undefined || (Number.isFinite(f.remaining) && f.remaining >= 0)) &&
                (f.multiplier === undefined || Number.isFinite(f.multiplier)) &&
                [
                    "basic",
                    "piercing",
                    "volley",
                    "silver",
                    "fireball",
                    "shield",
                    "cleave",
                    "ice",
                    "lance",
                    "knife",
                    "orb",
                    "bubble",
                    "nova",
                ].includes(f.kind),
        ),
    )
    for (const a of s.actors) {
        if (a.actions.attacks !== undefined) requireValid(count(a.actions.attacks))
        if (a.combat?.sniperSpent !== undefined) requireValid(typeof a.combat.sniperSpent === "boolean")
        requireValid(walkable(a) && a.protection >= 0 && Number.isFinite(a.actions.hidden) && a.actions.hidden >= 0)
        const spawn = enemies.find((e) => e.id === a.id)
        if (spawn) requireValid(spawn.name === a.name && !!a.ai && !!a.bases && a.active !== rewarded.includes(a.id))
        if (a.ai)
            requireValid(
                count(a.ai.rng) &&
                    Number.isFinite(a.ai.rest) &&
                    Number.isFinite(a.ai.behavior.remaining) &&
                    ["patrol", "pursuit", "search", "return", "combat"].includes(a.ai.behavior.state),
            )
        if (a.combat)
            requireValid(
                count(a.combat.generation) && Number.isFinite(a.combat.remaining) && Object.values(a.combat.arcane).every(Number.isFinite),
            )
        if (a.actions.storms)
            requireValid(
                a.actions.storms.every(
                    (b) =>
                        a.name === "jadis" &&
                        inside(b) &&
                        [b.elapsed, b.duration, b.damage, b.freeze].every(Number.isFinite) &&
                        b.elapsed >= 0 &&
                        b.elapsed < b.duration &&
                        b.hit.every((id) => validIds.has(id)),
                ),
            )
        if (a.actions.orbs)
            requireValid(a.name === "banguela" && a.actions.orbs.every((o) => inside(o) && Number.isFinite(o.remaining) && o.remaining > 0))
        if (a.actions.ranged) requireValid(validActions(a.actions.ranged, a.name, validIds, inside))
        const { attack, freezes, burns, ray, follow } = a.actions
        const { step, lava, aegis, slash, waves, winds } = a.actions
        const cast = a.actions.novaCast
        if (cast)
            requireValid(
                a.name === "ymir" &&
                    (cast.pending === true ||
                        (cast.pending === false &&
                            count(cast.startFrame) &&
                            Number.isFinite(cast.accumulator) &&
                            cast.accumulator >= 0 &&
                            Number.isFinite(cast.nextTick) &&
                            cast.nextTick > 0)),
            )
        if (a.combat?.recasts)
            requireValid(
                a.combat.recasts.every(
                    (r) => Number.isFinite(r.remaining) && r.remaining >= 0 && Number.isFinite(r.multiplier) && r.multiplier > 0,
                ),
            )
        if (a.combat) requireValid([a.combat.blood ?? 0, a.combat.revival ?? 0].every((v) => Number.isFinite(v) && v >= 0))
        if (step)
            requireValid(
                ["fandral", "dracula", "rukia"].includes(a.name) &&
                    inside(step.end) &&
                    validIds.has(step.target!) &&
                    validIds.has(step.original!) &&
                    count(step.count) &&
                    Number.isFinite(step.remaining) &&
                    step.remaining > 0,
            )
        if (lava !== undefined) requireValid(a.name === "ragnaros" && Number.isFinite(lava) && lava >= 0)
        if (aegis)
            requireValid(
                a.name === "edno" &&
                    inside(aegis) &&
                    ["left", "right", "up", "down"].includes(aegis.facing) &&
                    count(aegis.roll) &&
                    aegis.roll >= 1 &&
                    aegis.roll <= 4 &&
                    Number.isFinite(aegis.shield) &&
                    Number.isFinite(aegis.age) &&
                    aegis.age >= 0,
            )
        if (slash)
            requireValid(
                a.name === "fandral" &&
                    slash.progress >= 0 &&
                    slash.progress <= 1 &&
                    Number.isFinite(slash.multiplier) &&
                    Object.values(slash.bounds).every(Number.isFinite),
            )
        if (waves)
            requireValid(
                a.name === "ymir" &&
                    waves.every((w) => inside(w) && w.progress >= 0 && w.progress <= 1 && w.hit.every((k) => validIds.has(k))),
            )
        if (winds)
            requireValid(
                a.name === "iago" &&
                    winds.every(
                        (w) => inside(w) && [w.travelled, w.angle, w.damage].every(Number.isFinite) && w.hit.every((k) => validIds.has(k)),
                    ),
            )
        if (a.actions.frost !== undefined) {
            const enemy = (id: string) => id === "king" || enemies.some((u) => u.id === id)
            requireValid(
                a.name === "arthas" &&
                    Array.isArray(a.actions.frost) &&
                    a.actions.frost.every(
                        (f) =>
                            inside(f) &&
                            enemy(f.target) &&
                            Array.isArray(f.hit) &&
                            unique(f.hit) &&
                            f.hit.every(enemy) &&
                            Number.isFinite(f.rotation) &&
                            Number.isFinite(f.damage) &&
                            f.damage >= 0 &&
                            [0.5, 1.4].includes(f.scaleFactor) &&
                            count(f.clock.remaining) &&
                            f.clock.remaining > 0 &&
                            f.clock.remaining <= frostStrikeClock.frames &&
                            f.clock.accumulator >= 0 &&
                            f.clock.accumulator <= frostStrikeClock.frameMs &&
                            Number.isFinite(f.clock.accumulator),
                    ),
            )
        }
        requireValid(
            ["left", "right", "up", "down"].includes(a.facing) &&
                (!a.bases || [a.bases.baseMaxHealth, a.bases.baseAbilityPower, a.bases.baseAttackDamage].every(Number.isFinite)),
        )
        if (attack)
            requireValid(
                typeof attack.key === "string" &&
                    count(attack.startFrame) &&
                    count(attack.impact) &&
                    Number.isFinite(attack.frameRate) &&
                    attack.frameRate > 0 &&
                    Number.isFinite(attack.nextTick) &&
                    Number.isFinite(attack.accumulator),
            )
        if (ray) requireValid(Number.isFinite(ray.remaining) && ray.remaining > 0 && Number.isFinite(ray.multiplier))
        if (follow) requireValid(Number.isFinite(follow.damage) && Number.isFinite(follow.remaining) && follow.remaining > 0)
        requireValid(
            freezes.every((f) => Number.isFinite(f.remaining) && f.remaining > 0) &&
                burns.every(
                    (b) =>
                        [b.tickRate, b.tickDamage, b.duration, b.totalTimePassed, b.timeSinceLastTick].every(Number.isFinite) &&
                        b.tickRate > 0,
                ),
        )
    }
    const sources = new Set(["king", ...chests, ...enemies.map((u) => u.id)])
    requireValid(
        unique(rewarded) &&
            rewarded.every((id) => sources.has(id)) &&
            unique(market.opened) &&
            market.opened.every((id) => chests.includes(id) && rewarded.includes(id)),
    )
    requireValid(
        unique(market.ground.map((d) => d.id)) &&
            market.ground.every(
                (d) =>
                    /^drop:p?\d+$/.test(d.id) &&
                    walkable(d) &&
                    (d.kind === "item" || (d.kind === "gold" && count(d.amount) && d.amount > 0)),
            ),
    )
    for (const item of [...queue, ...market.ground.flatMap((d) => (d.kind === "item" ? [d.item] : []))])
        restore({ version: 1, players: [{ playerId: "ground", gold: 0, inventory: [item], equipped: [] }] }, catalog, seen)
    const keys = new Set([...catalog.components(), ...catalog.completed(), "healthpotion"])
    requireValid(
        unique(market.offers.map((o) => o.id)) &&
            market.offers.every(
                (o) =>
                    keys.has(o.key) &&
                    count(o.price) &&
                    o.price > 0 &&
                    typeof o.sold === "boolean" &&
                    (o.remaining === undefined || count(o.remaining)),
            ),
    )
    const { phase, boss } = s.expedition,
        t = boss.strike
    const seats = new Set(save.seats.map((s) => s.hero)),
        vote = s.expedition.vote
    requireValid(
        s.expedition.channels.every(
            (c) =>
                seats.has(c.from) && seats.has(c.to) && c.from !== c.to && inside(c.point) && Number.isFinite(c.elapsed) && c.elapsed >= 0,
        ),
    )
    if (vote)
        requireValid(
            Number.isFinite(vote.remaining) &&
                vote.remaining >= 0 &&
                unique(vote.all) &&
                unique(vote.ready) &&
                vote.all.every((h) => seats.has(h)) &&
                vote.ready.every((h) => vote.all.includes(h)),
        )
    requireValid(
        ["explore", "battle", "won"].includes(phase) &&
            count(boss.index) &&
            Number.isFinite(boss.cooldown) &&
            (phase === "won") === rewarded.includes("king"),
    )
    if (t)
        requireValid(
            phase === "battle" &&
                count(t.kind) &&
                t.kind < royalStrikes.length &&
                t.remaining > 0 &&
                t.remaining <= t.duration &&
                inside(t.origin) &&
                t.points.length > 0 &&
                t.points.every(inside),
        )
}
import { validActions } from "./AdventureA09Validation"
