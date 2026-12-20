import { projectileScene, Zone } from "./projectileArcade"
import { createRequire } from "node:module"
import { vi } from "vitest"
import { EdnoSpectralShield } from "../../src/game/fx/EdnoSpectralShield"
import { Arrow } from "../../src/game/objects/Projectile/Arrow"
import { ednoVisuals, arrowVisual, paladinVisuals, iceVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import type { Creature, Direction } from "../../src/game/creature/Creature"
import { EventBus } from "../../src/game/tools/EventBus"

const load = createRequire(import.meta.url)
const Sprite = load("phaser/src/gameobjects/sprite/Sprite.js") as typeof Phaser.GameObjects.Sprite
const Group = load("phaser/src/gameobjects/group/Group.js") as typeof Phaser.GameObjects.Group
const Emitter = load("phaser/src/events/EventEmitter.js") as typeof Phaser.Events.EventEmitter
const atlas = (id: string) => load(`../../public/assets/particles/rig/${id}.json`)

export function ednoArena(count: number, facing: Direction, reverse = false) {
    const { scene, world } = projectileScene(
        arrowVisual.textureKey,
        atlas(arrowVisual.id),
        false,
        Object.fromEntries([...Object.values(ednoVisuals), paladinVisuals.flight, iceVisuals.iceshard, iceVisuals.renoLance].map((v) => [v.textureKey, atlas(v.id)])),
    )
    const events = new Emitter()
    Object.assign(scene.sys, { events })
    const pieces: Phaser.GameObjects.Sprite[] = [],
        zones: Phaser.GameObjects.Zone[] = []
    const timers = new Set<() => void>(),
        disposers = new Set<() => void>()
    const onHitFx = vi.fn(),
        ended = vi.fn()
    const player = Object.assign(new Group(scene), { minions: new Group(scene) })
    const enemy = Object.assign(new Group(scene), { minions: new Group(scene) })
    const projectiles = new Group(scene),
        perRoundFx = new Group(scene)
    const dispose = () => {
        for (const f of disposers) f()
        perRoundFx.clear(true, true)
    }
    Object.assign(scene, {
        events,
        playerTeam: player,
        enemyTeam: enemy,
        projectiles,
        perRoundFx,
        onHitFx,
        onRoundDispose: (fn: () => void) => {
            disposers.add(fn)
            return () => disposers.delete(fn)
        },
        walls: new Group(scene),
        time: {
            delayedCall: (_: number, f: () => void) => {
                timers.add(f)
                return { remove: () => timers.delete(f) }
            },
        },
    })
    Object.assign(scene.add, {
        sprite: (x: number, y: number, key: string, frame: string) => {
            const part = new Sprite(scene, x, y, key, frame)
            pieces.push(part)
            return part
        },
        zone: (x: number, y: number, w: number, h: number) => {
            const z = new Zone(scene, x, y, w, h)
            zones.push(z)
            return z
        },
    })
    const colliders: Phaser.Physics.Arcade.Collider[] = []
    Object.assign(scene.physics.add, {
        existing: (o: Phaser.GameObjects.GameObject, fixed: boolean) => world.enable(o, fixed ? 1 : 0),
        overlap: (
            a: Phaser.GameObjects.GameObject,
            b: Phaser.GameObjects.Group,
            cb: Phaser.Types.Physics.Arcade.ArcadePhysicsCallback,
        ) => {
            const pair = reverse && b === projectiles ? world.addOverlap(b, a, cb) : world.addOverlap(a, b, cb)
            colliders.push(pair)
            return pair
        },
        collider: (...args: Parameters<typeof world.addCollider>) => {
            const pair = world.addCollider(...args)
            colliders.push(pair)
            return pair
        },
    })
    const damage = vi.fn()
    const owner = Object.assign(new Zone(scene, 200, 200, 10, 10), { facing, team: player, takeDamage: damage })
    world.enable(owner)
    player.add(owner)
    const live = () => ({
        timers: timers.size,
        colliders: colliders.filter((o) => o.active).length,
        updates: events.listenerCount("update"),
        stateListeners: EventBus.listenerCount("gamestate"),
        projectiles: projectiles.getLength(),
        roundFx: perRoundFx.getLength(),
        disposers: disposers.size,
    })
    const baseline = live()
    const shield = new EdnoSpectralShield(owner as unknown as Creature, count, ended)
    const fire = (team: Phaser.GameObjects.Group = enemy, y = 200, x = 320) => {
        const shooter = {
            scene,
            x,
            y,
            team,
            depth: 0,
            getEnemyTeam: () => (team === player || team === player.minions ? enemy : player),
            onAttackLand: vi.fn(),
        }
        return new Arrow(scene, x, y, shooter as unknown as Creature).fireAtAngle(Math.PI, x, y)
    }
    const step = () => {
        world.update(0, 1000 / 60)
        world.postUpdate()
    }
    return { scene, events, owner, shield, ended, onHitFx, pieces, zones, player, enemy, damage, step, fire, live, baseline, dispose }
}
