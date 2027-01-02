import { Game } from "../../src/game/scenes/Game"
import type { Creature } from "../../src/game/creature/Creature"
import { CreatureGroup } from "../../src/game/creature/CreatureGroup"
import { BattleTimer } from "../../src/game/systems/BattleTimer"
import { ItemInventory } from "../../src/game/systems/Items/ItemInventory"
import { committedAtlasJson } from "./creatureWorld"
import { FakeAnimationManager } from "./fakeAnimationManager"
import { fxTextures } from "./fxTextures"
import { permissive } from "./phaserRuntimeStub"

/**
 * A combat arena for real creatures under the Phaser runtime stub (see phaserRuntimeStub).
 * Tests that use it must install the stub first (vi.hoisted + vi.mock("phaser"), as in
 * CreatureCombatFlow). Real Game round-resolution methods, CreatureGroup teams (with minion
 * groups), creatures, items and projectiles run; only rendering and physics are doubles:
 *
 * - `frame(delta)` runs due timers and then updates every active combatant (team, then minions);
 * - creature `play` calls are recorded per creature, and `playAnimation` replays the recorded
 *   one frame by frame through the sprite's own `animationupdate`/`animationcomplete` events;
 * - projectile overlaps are captured, and `resolveProjectiles` delivers each live one to the
 *   enemy its owner is aiming at, the way the arcade overlap would;
 * - tweens are recorded so tests can see which ones are still running.
 */

type Timer = { at: number; callback: () => void; removed: boolean }

export interface RecordedOverlap {
    projectile: { active: boolean; owner?: Creature; destroyed?: boolean }
    group: { contains(child: unknown): boolean } | undefined
    callback: (projectile: unknown, target: unknown) => void
    destroyed: boolean
}

export interface RecordedTween {
    config: Record<string, unknown>
    stopped: boolean
    removed: boolean
}

export interface ArenaOptions {
    state?: "fighting" | "idle"
    /** Enemy team to use instead of a plain CreatureGroup (e.g. a real EnemyTeam). */
    enemyTeam?: (scene: Game) => CreatureGroup
}

export function createCombatArena(options: ArenaOptions = {}) {
    const timers: Timer[] = []
    const overlaps: RecordedOverlap[] = []
    const tweens: RecordedTween[] = []
    const outcomes: string[] = []
    // Keyed by creature: the permissive stub answers any unknown member, so no marker property.
    const plays = new WeakMap<Creature, string[]>()
    let now = 0

    const scene = permissive(Object.create(Game.prototype) as Game & Record<string, unknown>)
    Object.assign(scene, {
        state: options.state ?? "fighting",
        endingRound: false,
        roundLifetime: undefined,
        add: permissive({ sprite: (x: number, y: number, key: string, frame: string) => new Phaser.GameObjects.Sprite(scene, x, y, key, frame) }),
        manualGameSpeed: 1,
        fastVictory: false,
        floor: 1,
        isHydratingSavedRun: false,
        battleTimer: new BattleTimer(),
        battleTimerHud: { update() {} },
        inventory: new ItemInventory(),
        anims: new FakeAnimationManager(),
        textures: permissive(fxTextures),
        // Rig atlas creatures (e.g. the skeleton) read their animation data from the JSON cache, as in the game.
        cache: permissive({ json: permissive({ get: committedAtlasJson }) }),
        grid: permissive({ worldToCell: () => undefined, getBandForRow: () => null, updateCharacterCount() {} }),
        arenaBounds: { left: -10_000, top: -10_000, right: 10_000, bottom: 10_000 },
        // The whole-field avoidance needs no proximity index: positions only.
        movementStrategy: "legacy",
        legacyMovementCounters: { pairs: 0, allocations: 0 },
        time: permissive({
            timeScale: 1,
            delayedCall: (delay: number, callback: () => void) => {
                const timer: Timer = { at: now + delay, callback, removed: false }
                timers.push(timer)
                return { remove: () => (timer.removed = true), getRemaining: () => Math.max(0,timer.at-now), getProgress: () => Math.min(1, 1 - (timer.at - now) / delay) }
            },
        }),
        tweens: permissive({
            add: (config: Record<string, unknown>) => {
                const tween: RecordedTween = { config, stopped: false, removed: false }
                tweens.push(tween)
                return permissive({
                    // Like Phaser: stopping a running tween fires its `onStop` once, synchronously.
                    stop: () => {
                        if (tween.stopped) return
                        tween.stopped = true
                        const onStop = config.onStop
                        if (typeof onStop === "function") onStop()
                    },
                    remove: () => (tween.removed = true),
                })
            },
            remove: () => undefined,
        }),
        physics: permissive({
            velocityFromAngle: (degrees: number, speed: number, vector?: { x: number; y: number }) => {
                if (!vector) return
                vector.x = Math.cos((degrees * Math.PI) / 180) * speed
                vector.y = Math.sin((degrees * Math.PI) / 180) * speed
            },
            // Same as Arcade: a projectile's launch writes its velocity, which tests can integrate.
            velocityFromRotation: (angle: number, speed: number, vector?: { x: number; y: number }) => {
                if (!vector) return vector
                vector.x = Math.cos(angle) * speed
                vector.y = Math.sin(angle) * speed
                return vector
            },
            add: permissive({
                overlap: (projectile: RecordedOverlap["projectile"], group: RecordedOverlap["group"], callback: RecordedOverlap["callback"]) => {
                    const overlap: RecordedOverlap = { projectile, group, callback, destroyed: false }
                    overlaps.push(overlap)
                    return { destroy: () => (overlap.destroyed = true) }
                },
                collider: () => ({ destroy() {} }),
            }),
        }),
        onHitFx() {},
        onFloorDefeated: () => outcomes.push("victory"),
        onPlayerDefeated: () => outcomes.push("defeat"),
    })
    scene.battleTimer.start()

    const playerTeam = new CreatureGroup(scene, true) as CreatureGroup & { activeTraits: unknown[] }
    playerTeam.activeTraits = []
    const enemyTeam = options.enemyTeam?.(scene) ?? new CreatureGroup(scene, true)
    Object.assign(scene, { playerTeam, enemyTeam })

    const combatants = (): Creature[] => [
        ...playerTeam.getChildren(),
        ...playerTeam.minions.getChildren(),
        ...enemyTeam.getChildren(),
        ...enemyTeam.minions.getChildren(),
    ]

    /** Records every `play` of the creature (the stub sprite otherwise ignores it). */
    const record = <T extends Creature>(creature: T): T => {
        if (plays.has(creature)) return creature
        const keys: string[] = []
        plays.set(creature, keys)
        Object.assign(creature, {
            play: (config: string | { key: string }) => {
                keys.push(typeof config === "string" ? config : config.key)
                return creature
            },
        })
        return creature
    }

    const join = <T extends Creature>(team: CreatureGroup, creature: T, x: number, y: number) => {
        record(creature)
        team.add(creature)
        creature.refreshStats()
        creature.teleportTo(x, y)
        return creature
    }

    /** Phaser runs due timers, then updates only active group members (team, then minions). */
    const frame = (delta = 16) => {
        now += delta
        flushTimers()
        for (const creature of combatants()) {
            record(creature)
            if (creature.active) creature.update(now, delta)
        }
    }

    const flushTimers = () => {
        for (const timer of timers.filter((item) => !item.removed && item.at <= now)) {
            timer.removed = true
            timer.callback()
        }
    }

    /** Last animation key the creature played. */
    const lastPlay = (creature: Creature) => plays.get(creature)?.at(-1)

    /**
     * Plays the creature's current one-shot animation to the end: every frame index is
     * announced through the sprite's `animationupdate`, then `animationcomplete`.
     */
    const playAnimation = (creature: Creature) => {
        const key = lastPlay(creature)
        if (!key) return
        const animation = { key }
        const frames = (scene.anims as unknown as FakeAnimationManager).get(key)?.frames.length ?? 0
        for (let index = 1; index <= frames; index++) creature.emit("animationupdate", animation, { index })
        creature.emit("animationcomplete", animation)
    }

    /** Delivers every live projectile to the enemy its owner aims at, as the overlap would. */
    const resolveProjectiles = () => {
        for (const overlap of [...overlaps]) {
            if (overlap.destroyed || !overlap.projectile.active) continue
            const target = overlap.projectile.owner?.target
            if (!target || !overlap.group?.contains(target)) continue
            overlap.callback(overlap.projectile, target)
        }
    }

    /** Arcade's step for the velocities the creatures set (the stub has no physics world). */
    const integrateMotion = (delta: number) => {
        for (const creature of combatants()) {
            if (!creature.active) continue
            const velocity = creature.body?.velocity
            if (!velocity || (!velocity.x && !velocity.y)) continue
            creature.setPosition(creature.x + (velocity.x * delta) / 1000, creature.y + (velocity.y * delta) / 1000)
        }
    }

    /** One combat step for a whole round: update, move, finish started attacks, land projectiles. */
    const step = (delta = 16) => {
        frame(delta)
        integrateMotion(delta)
        for (const creature of combatants()) {
            if (creature.attacking) playAnimation(creature)
        }
        resolveProjectiles()
    }

    return {
        scene,
        playerTeam,
        enemyTeam,
        overlaps,
        tweens,
        outcomes,
        record,
        addPlayer: <T extends Creature>(creature: T, x = 0, y = 0) => join(playerTeam, creature, x, y),
        addEnemy: <T extends Creature>(creature: T, x = 0, y = 0) => join(enemyTeam, creature, x, y),
        frame,
        step,
        flushTimers: () => frame(0),
        lastPlay,
        playAnimation,
        resolveProjectiles,
    }
}

export type CombatArena = ReturnType<typeof createCombatArena>
