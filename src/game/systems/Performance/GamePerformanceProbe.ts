/**
 * Phaser-facing side of the performance monitor: reads counts and texture
 * sizes from the live Game scene. Only called at the monitor's sampling rate
 * (or for soak checkpoints), never every frame.
 */

import type { Game } from "../../scenes/Game"
import { Creature } from "../../creature/Creature"
import { EventBus } from "../../tools/EventBus"
import { countClockTimers, countEmitterListeners, measured, MetricValue, MovementCounterTotals, ResourceCounts, TextureSourceSize, unavailable } from "./PerformanceMetrics"
import type { PacingSourceLike, PerformanceMonitorHost, PhysicsTimingLike } from "./PerformanceMonitor"

const safeCount = (read: () => number, reason: string): MetricValue => {
    try {
        const value = read()
        return Number.isFinite(value) ? measured(value) : unavailable(reason)
    } catch {
        return unavailable(reason)
    }
}

export function collectGameCounts(scene: Game): ResourceCounts {
    const displayList = scene.children.list
    const sceneEvents = scene.sys.events

    let creatureObjects = 0
    let creatureListeners = 0
    let modifierScopes = 0
    let postFxObjects = 0
    let particleEmitters = 0
    let aliveParticles = 0
    for (const child of displayList) {
        // post FX (glow) live as post pipelines of the object; the FX `list` only holds pre FX
        const postPipelines = (child as { postPipelines?: unknown[] }).postPipelines
        if (postPipelines && postPipelines.length > 0) postFxObjects += 1
        const emitter = child as { getAliveParticleCount?: () => number }
        if (typeof emitter.getAliveParticleCount === "function") {
            particleEmitters += 1
            aliveParticles += emitter.getAliveParticleCount()
        }
        if (!(child instanceof Creature)) continue
        creatureObjects += 1
        creatureListeners += countEmitterListeners(child)
        modifierScopes += child.resourceScopes.size
    }

    const playerCreatures = safeCount(() => scene.playerTeam.getChildren(true, true).length, "player team not ready")
    const enemyCreatures = safeCount(() => scene.enemyTeam.getChildren(true, true).length, "enemy team not ready")

    return {
        creatures: measured(creatureObjects, "Creature objects on the display list (alive or dead, any team)"),
        playerCreatures,
        enemyCreatures,
        projectiles: safeCount(() => scene.projectiles.getLength(), "projectile group not ready"),
        displayObjects: measured(displayList.length),
        updateListObjects: safeCount(() => scene.sys.updateList.length, "update list not available"),
        physicsBodies: safeCount(() => scene.physics.world.bodies.size + scene.physics.world.staticBodies.size, "physics world not available"),
        colliders: safeCount(() => scene.physics.world.colliders.length, "physics world not available"),
        timers: countClockTimers(scene.time),
        tweens: safeCount(() => scene.tweens.getTweens().length, "tween manager not available"),
        preUpdateListeners: measured(sceneEvents.listenerCount("preupdate")),
        updateListeners: measured(sceneEvents.listenerCount("update")),
        postUpdateListeners: measured(sceneEvents.listenerCount("postupdate")),
        eventBusListeners: measured(countEmitterListeners(EventBus)),
        sceneEventListeners: measured(countEmitterListeners(sceneEvents)),
        creatureListeners: measured(creatureListeners, "listeners on Creature objects of the display list"),
        modifierScopes: measured(modifierScopes, "item, trait and aura resource scopes held by those creatures"),
        lights: safeCount(() => scene.lights.getLightCount(), "lights plugin not available"),
        dynamicLights: scene.graphicsQuality
            ? measured(scene.graphicsQuality.lightBudget.inUse, "FX/projectile lights within the graphics preset budget")
            : unavailable("graphics quality controller not ready"),
        postFxObjects: measured(postFxObjects, "display objects with a post FX (glow) attached"),
        particleEmitters: measured(particleEmitters, "particle emitters on the display list"),
        aliveParticles: measured(aliveParticles, "alive particles of those emitters"),
        textures: safeCount(() => scene.textures.getTextureKeys().length, "texture manager not available"),
        inventoryItems: measured(scene.inventory.size),
    }
}

export function* collectTextureSources(scene: Game): Generator<TextureSourceSize> {
    const list = scene.textures.list as Record<string, Phaser.Textures.Texture>
    for (const key of Object.keys(list)) {
        for (const source of list[key].source) {
            yield { width: source.width, height: source.height }
        }
    }
}

/** Fill `out` with the scene's cumulative movement counters (read every frame: no allocation). */
export function readGameMovementTotals(scene: Game, out: MovementCounterTotals): MovementCounterTotals {
    const stats = scene.combatProximity?.stats
    const legacy = scene.legacyMovementCounters
    out.strategy = scene.movementStrategy
    out.queries = stats?.queries ?? 0
    out.pairs = (stats?.candidates ?? 0) + (scene.combatProximity?.steeringCounter.pairs ?? 0) + legacy.pairs
    out.rebuilds = stats?.rebuilds ?? 0
    // legacy: vectors, arrays and closures per call; indexed: index buckets, created the first
    // time a cell is touched (the steering path itself creates nothing)
    out.allocations = legacy.allocations + (stats?.bucketsCreated ?? 0)
    return out
}

export function createGamePerformanceHost(scene: Game, physicsTiming?: PhysicsTimingLike, pacing?: () => PacingSourceLike | undefined): PerformanceMonitorHost {
    const movementTotals: MovementCounterTotals = { strategy: "indexed", queries: 0, pairs: 0, rebuilds: 0, allocations: 0 }
    return {
        gameEvents: scene.game.events,
        loop: scene.game.loop,
        physicsTiming,
        pacing,
        collectCounts: () => collectGameCounts(scene),
        collectTextureSources: () => collectTextureSources(scene),
        readState: () => ({ gameState: scene.state, gameSpeed: scene.time.timeScale, graphicsPreset: scene.graphicsQuality?.preset }),
        readMovementTotals: () => readGameMovementTotals(scene, movementTotals),
        performance: typeof performance === "undefined" ? undefined : performance,
        now: () => performance.now(),
    }
}
