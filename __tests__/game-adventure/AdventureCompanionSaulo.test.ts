import { expect, it } from "vitest"
import { AdventureCompanion, leash } from "../../src/game/systems/Adventure/Party/AdventureCompanion"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import { DungeonLayout, tile, world } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { DungeonGeometry } from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
import { DungeonNavigation, distance } from "../../src/game/systems/Adventure/Dungeon/DungeonNavigation"
import { hit, type Strike } from "../../src/game/systems/Adventure/Expedition/AdventureStrike"
import { training, type Point } from "../../src/game/systems/Adventure/AdventureTypes"
import { bodyExtentsOf } from "../../src/game/systems/Movement/ArenaBounds"
import { SAULO_GAS_RADIUS } from "../../src/game/creature/classes/SauloPoisonGas"
import type { Creature } from "../../src/game/creature/Creature"

const frameMs = 1000 / 60

type Fake = Point & { target?: unknown; active: boolean; health: number }

/** Saulo recruited as an NPC in an open room (or the given floor), driven only by `AdventureCompanion.decide`. */
function room(
    enemyTiles: Point[],
    options: { actor?: Point; leader?: Point; floor?: (map: DungeonLayout) => void; frame?: number; physicsHz?: number } = {},
) {
    // Frame delta, and Arcade's fixed step: velocity is integrated in whole steps, carrying the remainder to later frames.
    const frame = options.frame ?? frameMs, hz = options.physicsHz ?? 1000 / frame
    const physics = { fps: hz, timeScale: 1, _elapsed: options.frame ? 1000 / hz - 0.01 : 0 }
    const map = new DungeonLayout(20, 12, 0)
    if (options.floor) options.floor(map)
    else map.carve(1, 1, 18, 10)
    const geo = new DungeonGeometry(map),
        nav = new DungeonNavigation(geo)
    const team = { minions: {} }
    const enemies = enemyTiles.map((p, i) => ({
        ...world(p), id: `e${i}`, team, active: true, visible: true, canBeTargeted: true, health: 10, target: undefined as unknown,
    }))
    const leader = { ...world(options.leader ?? { x: 6, y: 5 }), active: true, facing: "right", speed: 70 }
    const actor = {
        ...world(options.actor ?? { x: 5, y: 5 }),
        name: "saulo",
        width: 32, height: 32, scaleX: 1, scaleY: 1, originX: 0.5, originY: 0.75,
        health: 100, speed: 110, baseAttackRange: 1, active: true,
        target: undefined as Fake | undefined,
        vx: 0, vy: 0, moving: false, facing: "right", webbed: false, teleports: 0,
        calculateAttackRange: () => tile,
        getEnemyTeam: () => ({ getChildren: () => enemies }),
        scene: {
            enemyTeam: team,
            combatClock: { nowMs: 1, frameDeltaMs: frame },
            physics: { world: physics },
            combatProximity: { queryCircle: () => enemies.filter((e) => e.active), queryAvoidanceNeighbors: () => [] },
        },
        animator: { walk() {}, stop() {} },
        emit() {}, idle() {}, updateFacingDirection() {}, startAttack() {},
        setVelocity(x: number, y: number) { this.vx = x; this.vy = y },
        teleportTo(x: number, y: number) { this.x = x; this.y = y; this.teleports++ },
        stopMoving() { this.vx = this.vy = 0 },
    }
    const ai = new AdventureCompanion(actor as unknown as Creature, new AdventureEncounter("test", "host"), nav, 0)
    ai.leader = leader as unknown as Creature
    const body = bodyExtentsOf(actor)
    /** One combat frame: decide, then move by the chosen velocity. Records every new crossing. */
    const crossings: { end: Point; from: Point; target: unknown; fleeing: boolean }[] = []
    const path: Point[] = []
    let reversals = 0, lastVx = 0
    /** Longest distance covered in a frame, over what the walking pace allows in that frame's physics steps. */
    let stride = 0
    const step = () => {
        const from = { x: actor.x, y: actor.y }
        const before = ai.crossing
        ai.decide()
        const c = ai.crossing
        if (c && c !== before) crossings.push({ end: c.end, from, target: actor.target, fleeing: c.fleeing })
        if (c && c === before) expect(actor.target).toBe(crossings.at(-1)?.target ?? actor.target)
        if (actor.vx && lastVx && Math.sign(actor.vx) !== Math.sign(lastVx)) reversals++
        if (actor.vx) lastVx = actor.vx
        let moved = 0
        const stepMs = 1000 / physics.fps
        for (physics._elapsed += frame; physics._elapsed >= stepMs - 1e-9; physics._elapsed -= stepMs) {
            moved += stepMs
            actor.x += (actor.vx * stepMs) / 1000
            actor.y += (actor.vy * stepMs) / 1000
        }
        const travelled = distance(from, actor), pace = actor.speed * training.speedFactor * (actor.webbed ? 0.4 : 1)
        if (travelled > 1e-9) stride = Math.max(stride, travelled / ((pace * moved) / 1000))
        actor.scene.combatClock.nowMs += frame
        path.push({ x: actor.x, y: actor.y })
    }
    const run = (frames: number, each?: () => void) => { for (let i = 0; i < frames; i++) { each?.(); step() } }
    /** Frames for Saulo to run a given number of tiles at his own pace. */
    const framesFor = (tiles: number) => Math.ceil((tiles * tile) / (actor.speed * training.speedFactor) / (frame / 1000))
    return { actor, physics, enemies, leader, ai, nav, body, crossings, path, run, framesFor, reversals: () => reversals, stride: () => stride }
}

const nearest = (path: Point[], p: Point) => Math.min(...path.map((q) => distance(q, p)))

it("atravessa o grupo inteiro, sai do outro lado e volta cruzando de novo, sem oscilar", () => {
    const { enemies, crossings, path, run, framesFor, reversals } = room([{ x: 7, y: 5 }, { x: 8, y: 5 }, { x: 9, y: 5 }])
    const [first, , last] = enemies
    run(framesFor(4) * 6)
    expect(crossings.length).toBeGreaterThanOrEqual(4)
    expect(crossings.every((c) => !c.fleeing)).toBe(true)
    // The first run goes for the farthest enemy and ends past it; the next one comes back past the nearest.
    expect(crossings[0].target).toBe(last)
    expect(crossings[0].end.x).toBeGreaterThan(last.x)
    expect(crossings[1].target).toBe(first)
    expect(crossings[1].end.x).toBeLessThan(first.x)
    // Never the same victim twice in a row while other enemies remain.
    for (let i = 1; i < crossings.length; i++) expect(crossings[i].target).not.toBe(crossings[i - 1].target)
    expect(Math.max(...path.map((p) => p.x))).toBeGreaterThan(last.x)
    expect(Math.min(...path.map((p) => p.x))).toBeLessThan(first.x)
    // Every enemy of the group stands on the poisoned trail.
    for (const e of enemies) expect(nearest(path, e)).toBeLessThan(SAULO_GAS_RADIUS)
    // One turn per end of the run, never a back-and-forth in place.
    expect(reversals()).toBeLessThanOrEqual(crossings.length - 1)
})

it("contra um único inimigo que o persegue, atravessa e volta em vez de fugir", () => {
    const { actor, enemies, crossings, path, run, framesFor, reversals } = room([{ x: 7, y: 5 }])
    const [enemy] = enemies
    enemy.target = actor
    run(framesFor(2) * 6)
    expect(crossings.length).toBeGreaterThanOrEqual(4)
    expect(crossings.every((c) => !c.fleeing && c.target === enemy)).toBe(true)
    for (const c of crossings) expect(Math.sign(c.end.x - enemy.x)).toBe(-Math.sign(c.from.x - enemy.x))
    expect(Math.max(...path.map((p) => p.x))).toBeGreaterThan(enemy.x)
    expect(Math.min(...path.map((p) => p.x))).toBeLessThan(enemy.x)
    expect(nearest(path, enemy)).toBeLessThan(SAULO_GAS_RADIUS)
    expect(reversals()).toBeLessThanOrEqual(crossings.length - 1)
})

it("mantém os pontos finais dentro da guia do líder e longe das paredes, sem travar", () => {
    for (const setup of [
        // Enemy against the east wall: the point past it is inside the wall.
        { enemies: [{ x: 18, y: 5 }], actor: { x: 16, y: 5 }, leader: { x: 16, y: 6 } },
        // Enemy at the edge of the leash: a full stride past it leaves the leader's reach.
        { enemies: [{ x: 8, y: 5 }], actor: { x: 6, y: 5 }, leader: { x: 4, y: 5 } },
    ]) {
        const { leader, nav, body, crossings, path, run, framesFor } = room(setup.enemies, setup)
        run(framesFor(2) * 6)
        expect(crossings.length).toBeGreaterThanOrEqual(3)
        for (const c of crossings) {
            expect(distance(c.end, leader)).toBeLessThan(leash)
            expect(nav.clear(c.from, c.end, body)).toBe(true)
        }
        for (let i = 1; i < path.length; i++) expect(nav.clear(path[i - 1], path[i], body)).toBe(true)
        // Still moving at the end: no stall in front of the obstacle.
        const tail = path.slice(-30)
        expect(distance(tail[0], tail.at(-1)!)).toBeGreaterThan(tile / 4)
    }
})

it.each([
    ["meio tile", 0, undefined],
    // The enemy pressed further against the dead end: less room for Saulo's center past it than the shortest step (tile / 8).
    ["poucos pixels", tile / 16, undefined],
    // Less than the old search resolution (tile / 256): a fraction of a pixel.
    ["fração de pixel", tile / 320, undefined],
    // Short frames against Arcade's longer fixed step, which can spend time carried over from earlier frames.
    ["fração de pixel, quadro de 12 ms e física a 60 Hz", tile / 320, { frame: 12, physicsHz: 60 }],
    ["poucos pixels, quadro de 12 ms e física a 60 Hz", tile / 16, { frame: 12, physicsHz: 60 }],
    // Long frames against a faster physics step.
    ["fração de pixel, quadro de 33 ms e física a 120 Hz", tile / 320, { frame: 33, physicsHz: 120 }],
])("no fim de um corredor estreito, passa pela vítima encostada na parede (%s de folga) e volta, sem oscilar antes dela", (_, gap, pacing) => {
    // One tile wide, dead end right behind the enemy: only a sliver of room past it, nothing beside it.
    const corridor = (map: DungeonLayout) => map.carve(2, 5, 8, 1)
    const { actor, enemies, nav, body, crossings, path, run, framesFor, reversals } = room([{ x: 9, y: 5 }], { actor: { x: 3, y: 5 }, leader: { x: 5, y: 5 }, floor: corridor, ...pacing })
    const [enemy] = enemies
    // Only `gap` of room for Saulo's center past the enemy.
    const wall = world({ x: 9, y: 5 }).x + tile / 2
    if (gap) enemy.x = wall - body.right - gap
    expect(nav.clear(actor, { x: enemy.x + tile / 8, y: enemy.y }, body)).toBe(!gap)
    run(framesFor(8) * 4)
    expect(crossings.length).toBeGreaterThanOrEqual(4)
    // Every crossing ends on the far side of the enemy from where it started: never a retreat on Saulo's side.
    for (const c of crossings) expect(Math.sign(c.end.x - enemy.x)).toBe(-Math.sign(c.from.x - enemy.x))
    for (let i = 1; i < path.length; i++) expect(nav.clear(path[i - 1], path[i], body)).toBe(true)
    // His body never ends a frame overlapping the wall.
    for (const p of path) expect(nav.clear(p, p, body)).toBe(true)
    // He reaches the enemy against the wall and runs back down the corridor, more than once.
    expect(Math.max(...path.map((p) => p.x))).toBeGreaterThan(enemy.x)
    expect(nearest(path, enemy)).toBeLessThan(SAULO_GAS_RADIUS)
    expect(path.filter((p, i) => i && path[i - 1].x <= enemy.x && p.x > enemy.x).length).toBeGreaterThanOrEqual(2)
    expect(reversals()).toBeLessThanOrEqual(crossings.length)
})

/** Narrow corridor whose dead end leaves a fraction of a pixel past the enemy: the last step really has to land on the endpoint. */
function deadEnd(pacing?: { frame: number; physicsHz: number }) {
    const setup = room([{ x: 9, y: 5 }], { actor: { x: 3, y: 5 }, leader: { x: 5, y: 5 }, floor: (map) => map.carve(2, 5, 8, 1), ...pacing })
    setup.enemies[0].x += tile / 2 - setup.body.right - tile / 320
    return setup
}

it("não entra na parede quando a física muda de frequência no último passo, com saldo da frequência anterior", () => {
    const { actor, physics, enemies, ai, nav, body, crossings, path, run, framesFor } = deadEnd({ frame: 9, physicsHz: 60 })
    for (let i = 0; i < framesFor(8) && !ai.crossing; i++) run(1)
    const end = ai.crossing!.end
    // One pixel short of an endpoint pressed against the wall, almost a whole 60 Hz step pending: Arcade's `setFPS` keeps that
    // balance, so the next frame runs three 120 Hz steps, more than the frame plus one new step.
    actor.x = end.x - 1
    physics._elapsed = 16.4
    physics.fps = 120
    const spent = physics._elapsed + 9
    run(1)
    expect(spent - physics._elapsed).toBeGreaterThan(9 + 1000 / physics.fps)
    expect(actor.x).toBeLessThanOrEqual(end.x + 1e-9)
    run(framesFor(8) * 4)
    for (const p of path) expect(nav.clear(p, p, body)).toBe(true)
    // And he still finishes the crossing and comes back.
    expect(crossings.length).toBeGreaterThanOrEqual(3)
    expect(Math.max(...path.map((p) => p.x))).toBeGreaterThan(enemies[0].x)
    expect(actor.teleports).toBe(0)
})

it.each([
    ["60 Hz", undefined],
    ["quadro de 12 ms e física a 60 Hz", { frame: 12, physicsHz: 60 }],
])("sob teia, atravessa e volta sem passar da velocidade reduzida nem no último passo (%s)", (_, pacing) => {
    const { actor, enemies, crossings, path, run, framesFor, stride } = deadEnd(pacing)
    actor.webbed = true
    run(framesFor(8) * 8)
    expect(crossings.length).toBeGreaterThanOrEqual(3)
    expect(Math.max(...path.map((p) => p.x))).toBeGreaterThan(enemies[0].x)
    expect(stride()).toBeLessThanOrEqual(1 + 1e-6)
    expect(actor.teleports).toBe(0)
})

it("com um aviso de chefe longe da rota, termina cada travessia andando, sem teleporte", () => {
    const { actor, enemies, ai, crossings, path, run, framesFor, stride } = deadEnd()
    const origin = world({ x: 15, y: 9 })
    ai.warn({ kind: 0, points: [origin], origin, radius: tile / 3, angle: 0, length: 0, remaining: 60_000, duration: 60_000 })
    run(framesFor(8) * 4)
    expect(crossings.length).toBeGreaterThanOrEqual(3)
    expect(Math.max(...path.map((p) => p.x))).toBeGreaterThan(enemies[0].x)
    expect(actor.teleports).toBe(0)
    expect(stride()).toBeLessThanOrEqual(1 + 1e-6)
})

it("segue o alvo que sai da faixa durante a corrida e só o dá por atravessado depois de passar por ele", () => {
    const { actor, enemies, crossings, run, framesFor } = room([{ x: 8, y: 4 }, { x: 5, y: 7 }], { actor: { x: 4, y: 4 }, leader: { x: 6, y: 5 } })
    const [far, near] = enemies
    const pace = (actor.speed * training.speedFactor) / 60
    const shift = tile * 1.5, origin = far.y
    let touched = false
    const targets: unknown[] = []
    // The far enemy walks sideways off Saulo's lane at half his pace, then stands.
    run(framesFor(12), () => {
        if (far.y < origin + shift) far.y = Math.min(origin + shift, far.y + pace / 2)
        if (distance(actor, far) <= SAULO_GAS_RADIUS) touched = true
        if (!touched) targets.push(actor.target)
    })
    expect(crossings[0].target).toBe(far)
    // Re-aimed through where it moved, with the same target, until Saulo goes by it.
    expect(targets.slice(1).every((t) => t === far)).toBe(true)
    expect(crossings.filter((c) => c.target === far).length).toBeGreaterThanOrEqual(2)
    expect(touched).toBe(true)
    // Only then does he run at the other enemy.
    expect(crossings.some((c) => c.target === near)).toBe(true)
})

it("não atravessa o aviso de chefe e deixa a esquiva com prioridade", () => {
    const { actor, enemies, ai, crossings, path, run, framesFor } = room([{ x: 7, y: 5 }])
    const [enemy] = enemies
    const origin = world({ x: 8, y: 5 })
    const strike: Strike = { kind: 0, points: [origin], origin, radius: tile / 3, angle: 0, length: 0, remaining: 60_000, duration: 60_000 }
    ai.warn(strike)
    run(framesFor(2) * 6)
    expect(crossings.length).toBeGreaterThanOrEqual(3)
    expect(path.some((p) => hit(strike, p))).toBe(false)
    expect(Math.max(...path.map((p) => p.x))).toBeGreaterThan(enemy.x)
    // Standing inside the warning, evasion wins over the crossing.
    Object.assign(actor, origin)
    ai.decide()
    expect(ai.state).toBe("Esquivando")
    expect(actor.target).toBeUndefined()
})

it("retoma a travessia salva com o mesmo alvo e recalcula travessias antigas de fuga", () => {
    const resumed = room([{ x: 7, y: 5 }, { x: 9, y: 5 }])
    const [near] = resumed.enemies
    const saved = { end: { x: near.x + tile, y: near.y }, fleeing: false }
    // As restored by the pending-combat snapshot: crossing and target mid-run, toward the nearer enemy.
    resumed.ai.crossing = saved
    resumed.actor.target = near
    resumed.ai.decide()
    expect(resumed.actor.target).toBe(near)
    expect(resumed.ai.crossing).toBe(saved)

    const legacy = room([{ x: 7, y: 5 }])
    const old = { end: { x: legacy.actor.x - tile, y: legacy.actor.y }, fleeing: true }
    legacy.ai.crossing = old
    legacy.actor.target = legacy.enemies[0]
    legacy.ai.decide()
    expect(legacy.ai.crossing).not.toBe(old)
    expect(legacy.ai.crossing?.fleeing).toBe(false)
    expect(legacy.ai.crossing!.end.x).toBeGreaterThan(legacy.enemies[0].x)
})
