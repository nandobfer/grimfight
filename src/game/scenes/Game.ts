// src/game/scenes/Game.ts

import { EventBus } from "../tools/EventBus"
import { Scene } from "phaser"
import { Grid } from "../tools/Grid"
import { CharacterRegistry } from "../creature/CharacterRegistry"
import { FireEffect } from "../fx/FireEffect"
import { TorchLighting } from "../fx/TorchLighting"
import { PARTICLE_BURST_STYLES, ParticleBurstPool } from "../fx/ParticleBurstPool"
import { GraphicsQualityController } from "../systems/Graphics/GraphicsQualityController"
import { generateEncounter } from "../tools/Encounter"
import { PlayerTeam } from "../creature/character/PlayerTeam"
import { Character, CharacterDto } from "../creature/character/Character"
import { toBenchDto } from "../creature/character/BenchDto"
import { hydrateOrDiscard } from "../creature/character/CharacterHydration"
import type { UiDragEndPayload } from "../creature/character/DragEnd"
import { RNG } from "../tools/RNG"
import { DamageType } from "../ui/DamageNumbers"
import { ColdHit } from "../fx/ColdHit"
import { FireHit } from "../fx/FireHit"
import { Creature } from "../creature/Creature"
import type { CreatureGroup } from "../creature/CreatureGroup"
import { PoisonHit } from "../fx/PoisonHit"
import { AugmentsRegistry } from "../systems/Augment/AugmentsRegistry"
import { Augment } from "../systems/Augment/Augment"
import { LightningHit } from "../fx/LightningHit"
import { GoldCoinFx } from "../fx/GoldExplosion"
import { Shopkeeper } from "../systems/Shopkeeper"
import { EnemyTeam } from "../creature/monsters/EnemyTeam"
import { GameRecord } from "../systems/GameRecord"
import { GameRecordTraits } from "../systems/GameRecordTraits"
import { ItemRegistry } from "../systems/Items/ItemRegistry"
import { ItemInventory } from "../systems/Items/ItemInventory"
import type { Item } from "../systems/Items/Item"
import type { ItemDeposit } from "../systems/Items/ItemDeposit"
import { canPlayerRearrangeItems } from "../systems/Items/ItemTransfer"
import { InventoryBag } from "../ui/InventoryBag"
import { Tavern } from "../systems/Tavern"
import { ArtifactAndCompletedAnvilAugment } from "../systems/Augment/ArtifactAndCompletedAnvilAugment"
import { BattleTimer, BattleTimerSnapshot, defaultBattleTimerOptions } from "../systems/BattleTimer"
import { BattleTimerHud } from "../ui/BattleTimerHud"
import { CombatClock } from "../systems/CombatClock"
import { applyPhysicsTimeScale, type ArcadeWorldTimingLike } from "../systems/PhysicsSpeedTransition"
import { CharacterCountRefresh } from "../ui/characterCountView"
import { PhysicsTimingDispatcher } from "../systems/Performance/PhysicsTimingDispatcher"
import { PerformanceMonitor } from "../systems/Performance/PerformanceMonitor"
import { PhysicsRateController } from "../systems/Performance/PhysicsRateController"
import { RefreshRateEstimator } from "../systems/Performance/RefreshRateEstimator"
import { TweenClockResync } from "../systems/Performance/TweenClockResync"
import { createGamePerformanceHost } from "../systems/Performance/GamePerformanceProbe"
import { ROUND_RESOLVED_EVENT, SoakRunner, SoakOutcome } from "../systems/Performance/SoakRunner"
import { GameSoakPort } from "../systems/Performance/GameSoakPort"
import { setRunStorageWritesSuspended, writeRunStorage } from "../tools/RunStorage"
import { CombatProximity, MovementStrategy } from "../systems/Movement/CombatProximity"
import { PhysicsProgress, WORLD_STEP_EVENT } from "../systems/Movement/PhysicsProgress"
import type { ArenaBounds } from "../systems/Movement/ArenaBounds"
import { requestManualRoundStart } from "../systems/ManualRoundStart"
import type { LegacyAvoidanceCounters } from "../creature/LegacyAvoidance"
import { CrowdScenario } from "../systems/Performance/CrowdScenario"
import { GameCrowdPort } from "../systems/Performance/GameCrowdPort"
import { Lifetime } from "../tools/Lifetime"

export type GameState = "fighting" | "idle"

/** Active while the debug soak script runs: keeps rounds comparable and the history clean. */
export interface SoakSession {
    baseFloor: number
}

/** Active while the debug crowd scenario runs: same isolation as the soak session. */
export interface CrowdSession {
    units: number
}

export interface GameProgressDto {
    playerLives: number
    playerGold: number
    floor: number
    version?: string
    playerAugments: Augment[]
    enemyAugments: Augment[]
    availableItems: string[]
    claimedItemChoiceFloors?: number[]
    record?: GameRecord
}

export const starting_player_lives = 10
export const starting_player_gold = 1
export const max_bench_size = Infinity

export class Game extends Scene {
    version = "v1.1.0"
    camera: Phaser.Cameras.Scene2D.Camera
    background: Phaser.GameObjects.Image
    gameText: Phaser.GameObjects.Text
    playerTeam: PlayerTeam
    enemyTeam: EnemyTeam
    state: GameState = "idle"
    walls: Phaser.GameObjects.Group
    projectiles: Phaser.GameObjects.Group
    floor = 1
    grid: Grid
    private fireEffects: Phaser.GameObjects.Group
    /** Graphics preset (Econômico/Normal/Alto): lights, glow, particles and decorative detail. */
    graphicsQuality?: GraphicsQualityController<Phaser.GameObjects.Light>
    /** Shared, capped emitters for frequent bursts (hits, teleports). */
    particleBursts?: ParticleBurstPool
    private torchLighting?: TorchLighting
    goldCoinFx: GoldCoinFx
    shopkeeper: Shopkeeper
    tavern: Tavern
    currentRecord: GameRecord
    inventory = new ItemInventory()
    inventoryBag?: InventoryBag
    claimedItemChoiceFloors = new Set<number>()
    pendingItemChoiceFloor?: number
    isHydratingSavedRun = false

    battleTimer: BattleTimer
    battleTimerHud: BattleTimerHud
    /** Simulated time every per-frame game rule reads (see CombatClock). */
    combatClock = new CombatClock()
    /** Physics time scale waiting for the next frame boundary (see setGameSpeed). */
    private pendingPhysicsTimeScale?: number
    private manualGameSpeed = 1
    private fastVictory = false

    /** Times Arcade physics in its original slot of the scene loop (see PhysicsTimingDispatcher). */
    private physicsTiming?: PhysicsTimingDispatcher
    /** Matches the Arcade step to the display refresh rate (see PhysicsRateController). */
    physicsRate?: PhysicsRateController
    /** Kept across scene restarts so a restarted scene starts at the measured rate. */
    private readonly refreshRateEstimator = new RefreshRateEstimator()
    /** Set by every change that can alter the board counter; consumed once by `update`. */
    private characterCountRefresh?: CharacterCountRefresh
    /** Debug performance monitor; disabled by default. */
    performanceMonitor: PerformanceMonitor
    soakRunner: SoakRunner
    soakSession?: SoakSession
    /** Debug crowd scenario (10/25/50 units) used to measure movement cost. */
    crowdScenario: CrowdScenario
    crowdSession?: CrowdSession
    /** Neighbor queries of the combatants (rebuilt at most once per frame). */
    combatProximity: CombatProximity<Creature>
    /** Inner limits of the arena walls (where a body can stand), set when the walls are built. */
    arenaBounds: ArenaBounds
    /** Time simulated by completed physics steps (avoidance progress check). */
    physicsProgress: PhysicsProgress
    /** Avoidance algorithm; only the debug crowd scenario switches it to `legacy`. */
    movementStrategy: MovementStrategy = "indexed"
    /** Cost of the legacy avoidance while the crowd scenario compares it (cumulative). */
    readonly legacyMovementCounters: LegacyAvoidanceCounters = { pairs: 0, allocations: 0 }

    playerGold = starting_player_gold
    playerLives = starting_player_lives
    max_bench_size = max_bench_size

    private uiGhost?: Character
    private dragFromBoard = new Map<string, Character>()
    private endingRound = false

    // keep handler refs to unsubscribe cleanly on shutdown
    private sceneBindingsDisposed = false
    private onKeyD?: () => void
    private onKeySpace?: () => void
    private onKeyEsc?: () => void
    private onGetProgress?: () => void
    private onUiAugment?: () => void
    private onUiAnvil?: () => void
    private onUnpause?: () => void
    private onUiDragStart?: (payload: { dto: CharacterDto; clientX: number; clientY: number }) => void
    private onUiDragMove?: ({ clientX, clientY }: { clientX: number; clientY: number }) => void
    private onUiDragEnd?: (payload: UiDragEndPayload) => void

    private onPhDragStart?: ({ id }: { id: string }) => void
    private onBenchHoverEnter?: ({ id }: { id: string }) => void
    private onBenchHoverLeave?: ({ id }: { id: string }) => void
    private onBenchDrop?: ({ id }: { id: string }) => void
    private onBenchCancel?: ({ id }: { id: string }) => void

    perRoundFx: Phaser.GameObjects.Group
    /** Combat timers of the current battle; disposed by every battle ending. */
    private roundLifetime?: Lifetime

    constructor() {
        super("Game")
    }

    get max_characters_in_board() {
        return this.playerTeam?.getMaxBoardCharacters() ?? 1
    }

    /** Backpack that holds every item the player owns. Kept as a compatibility
     *  alias for the former `availableItems` loose-item set. */
    get availableItems(): ItemInventory {
        return this.inventory
    }

    create() {
        this.sceneBindingsDisposed = false
        // Must run before any game listener is registered so physics keeps its place in the loop.
        this.installPhysicsTiming()
        this.installCombatClock()
        this.installPhysicsProgress()
        this.installPhysicsRate()
        this.installTweenClockResync()
        this.resetRuntimeRunState()
        this.combatProximity = new CombatProximity<Creature>({
            currentFrame: () => this.game.loop.frame,
            forEachCombatant: (visit) => this.forEachCombatant(visit),
        })
        this.camera = this.cameras.main
        this.createGraphicsQuality()

        this.createBackground()
        this.perRoundFx = this.add.group()
        this.projectiles = this.add.group()
        this.grid = new Grid(this, this.background)
        this.goldCoinFx = new GoldCoinFx(this)
        this.playerTeam = new PlayerTeam(this, true)
        this.enemyTeam = new EnemyTeam(this, true)
        this.shopkeeper = new Shopkeeper(this)
        this.tavern = new Tavern(this)
        this.battleTimer = new BattleTimer(defaultBattleTimerOptions)
        this.battleTimerHud = new BattleTimerHud(this)
        // Fresh timing systems after a restart start in sync with the current speed.
        this.applyGameSpeed()
        this.performanceMonitor = new PerformanceMonitor(createGamePerformanceHost(this, this.physicsTiming, () => this.physicsRate))
        this.soakRunner = new SoakRunner(new GameSoakPort(this))
        this.soakSession = undefined
        this.crowdScenario = new CrowdScenario(new GameCrowdPort(this))
        this.crowdSession = undefined

        this.configurePhysics()
        this.createLight()

        this.enemyTeam.reset()

        this.loadProgress()
        this.loadPlayerCharacters()
        // The meter is new with this scene: start it with one empty row per hydrated unit.
        this.playerTeam.damageChart.reset()
        this.inventoryBag = new InventoryBag(this, this.inventory)
        this.createArenaTorches()
        this.connectGraphicsQuality()
        this.buildFloor()

        this.onKeyD = () => {
            const debugGraphic = this.physics.world.debugGraphic ?? this.physics.world.createDebugGraphic()
            const nextDebugState = !this.physics.world.drawDebug
            this.physics.world.drawDebug = nextDebugState
            debugGraphic.visible = nextDebugState
            if (!nextDebugState) debugGraphic.clear()
            console.log(`Physics debug: ${nextDebugState}`)
        }
        this.onKeySpace = () => {
            this.requestStartRound()
        }
        this.onKeyEsc = () => {
            this.onPause()
        }

        this.input.keyboard?.on("keydown-D", this.onKeyD)
        this.input.keyboard?.on("keydown-SPACE", this.onKeySpace)
        this.input.keyboard?.on("keydown-ESC", this.onKeyEsc)

        EventBus.emit("game-ready", this)
        this.onGetProgress = () => this.emitProgress()
        this.onUiAugment = () => this.handleAugmentsFloor()
        this.onUiAnvil = () => this.handleArtifactsFloor()
        this.onUnpause = () => this.game.resume()
        EventBus.on("get-progress", this.onGetProgress)
        EventBus.on("ui-augment", this.onUiAugment)
        EventBus.on("ui-anvil", this.onUiAnvil)
        EventBus.on("unpause", this.onUnpause)
        this.installUiDragBridge()
        this.installBenchHoverBridge()
        // Overlay components stay mounted across a scene restart; push the rehydrated progress to them.
        this.emitProgress()

        // Clean up listeners on shutdown or destroy, whichever comes first, so hot-reloads or
        // scene restarts don't leak. Both subscriptions go together: a restart must not leave
        // the unused one behind and stack another on the next create.
        const sceneLifecycle = new Lifetime()
        const disposeOnSceneEnd = () => {
            sceneLifecycle.dispose()
            this.disposeSceneBindings()
        }
        sceneLifecycle.once(this.events, Phaser.Scenes.Events.SHUTDOWN, disposeOnSceneEnd)
        sceneLifecycle.once(this.events, Phaser.Scenes.Events.DESTROY, disposeOnSceneEnd)
    }

    disposeSceneBindings() {
        if (this.sceneBindingsDisposed) return
        this.sceneBindingsDisposed = true

        if (this.onKeyD) this.input.keyboard?.off("keydown-D", this.onKeyD)
        if (this.onKeySpace) this.input.keyboard?.off("keydown-SPACE", this.onKeySpace)
        if (this.onKeyEsc) this.input.keyboard?.off("keydown-ESC", this.onKeyEsc)
        if (this.onGetProgress) EventBus.off("get-progress", this.onGetProgress)
        if (this.onUiAugment) EventBus.off("ui-augment", this.onUiAugment)
        if (this.onUiAnvil) EventBus.off("ui-anvil", this.onUiAnvil)
        if (this.onUnpause) EventBus.off("unpause", this.onUnpause)
        if (this.onUiDragStart) EventBus.off("ui-drag-start", this.onUiDragStart)
        if (this.onUiDragMove) EventBus.off("ui-drag-move", this.onUiDragMove)
        if (this.onUiDragEnd) EventBus.off("ui-drag-end", this.onUiDragEnd)
        if (this.onPhDragStart) EventBus.off("ph-drag-start", this.onPhDragStart)
        if (this.onBenchHoverEnter) EventBus.off("bench-hover-enter", this.onBenchHoverEnter)
        if (this.onBenchHoverLeave) EventBus.off("bench-hover-leave", this.onBenchHoverLeave)
        if (this.onBenchDrop) EventBus.off("bench-drop", this.onBenchDrop)
        if (this.onBenchCancel) EventBus.off("bench-cancel", this.onBenchCancel)

        // Display objects go with the scene itself; only the round's timers and status effects are ended here.
        this.endRoundTimersAndStatuses()

        this.inventoryBag?.dispose()
        this.inventoryBag = undefined

        this.torchLighting?.dispose()
        this.torchLighting = undefined
        this.particleBursts?.dispose()
        this.particleBursts = undefined
        this.graphicsQuality?.dispose()

        this.shopkeeper?.dispose()
        this.tavern?.dispose()
        this.playerTeam?.damageChart?.dispose?.()
        this.battleTimer?.reset()
        this.battleTimerHud?.destroy()
        this.soakRunner?.dispose()
        this.crowdScenario?.dispose()
        this.performanceMonitor?.dispose()
        this.soakSession = undefined
        this.crowdSession = undefined
        this.combatProximity?.clear()
        this.dragFromBoard.clear()
        this.uiGhost = undefined
    }

    /**
     * Class fields are not re-initialized when the scene restarts (the soak script
     * restarts it to rehydrate the restored save), so run state starts from the
     * defaults here and is then filled by loadProgress.
     */
    private resetRuntimeRunState() {
        this.state = "idle"
        this.floor = 1
        this.playerGold = starting_player_gold
        this.playerLives = starting_player_lives
        this.inventory.clear()
        this.claimedItemChoiceFloors = new Set()
        this.pendingItemChoiceFloor = undefined
        this.endingRound = false
        this.fastVictory = false
        this.movementStrategy = "indexed"
        this.characterCountRefresh = new CharacterCountRefresh()
        // A soak that ended with a restart kept run writes suspended until the save was reloaded.
        setRunStorageWritesSuspended(false)
    }

    /** Counts completed Arcade steps; removed with the scene like the combat clock. */
    private installPhysicsProgress() {
        this.physicsProgress = new PhysicsProgress()

        const world = this.physics.world
        const events = this.sys.events
        const step = (deltaSeconds: number) => this.physicsProgress.step(deltaSeconds)
        const uninstall = () => {
            world.off(WORLD_STEP_EVENT, step)
            events.off(Phaser.Scenes.Events.SHUTDOWN, uninstall)
            events.off(Phaser.Scenes.Events.DESTROY, uninstall)
        }
        world.on(WORLD_STEP_EVENT, step)
        events.once(Phaser.Scenes.Events.SHUTDOWN, uninstall)
        events.once(Phaser.Scenes.Events.DESTROY, uninstall)
    }

    private installPhysicsTiming() {
        const dispatcher = new PhysicsTimingDispatcher(this.sys.events, this.physics)
        this.physicsTiming = dispatcher

        // Removed only when the scene really goes away (shutdown or destroy, whichever comes
        // first): quitting calls disposeSceneBindings a few frames early and physics must keep
        // running until then. Both lifecycle subscriptions are removed together.
        dispatcher.bindLifecycle(this.sys.events, () => {
            if (this.physicsTiming === dispatcher) this.physicsTiming = undefined
        })
    }

    /**
     * Advances the combat clock at the start of every frame, before groups, physics and
     * update listeners read it. Removed only when the scene really goes away (like the
     * physics dispatcher): disposeSceneBindings runs a few frames early when quitting and
     * the creatures still update until then.
     */
    private installCombatClock() {
        this.combatClock.reset()

        const events = this.sys.events
        const advance = (_time: number, delta: number) => {
            // Same frame boundary for both: the physics scale and the combat clock speed.
            this.applyPendingPhysicsTimeScale()
            this.combatClock.advance(delta)
        }
        // The combat clock only moves with delivered frames; the tween manager's own wall clock
        // is kept in step by TweenClockResync (installTweenClockResync).
        const uninstall = () => {
            events.off(Phaser.Scenes.Events.PRE_UPDATE, advance)
            events.off(Phaser.Scenes.Events.SHUTDOWN, uninstall)
            events.off(Phaser.Scenes.Events.DESTROY, uninstall)
        }

        events.on(Phaser.Scenes.Events.PRE_UPDATE, advance)
        events.once(Phaser.Scenes.Events.SHUTDOWN, uninstall)
        events.once(Phaser.Scenes.Events.DESTROY, uninstall)
    }

    /** Applies a speed change to Arcade outside World.update, keeping the pending step fraction in simulated time. */
    private applyPendingPhysicsTimeScale() {
        if (this.pendingPhysicsTimeScale === undefined) return
        applyPhysicsTimeScale(this.physics.world as unknown as ArcadeWorldTimingLike, this.pendingPhysicsTimeScale)
        this.pendingPhysicsTimeScale = undefined
    }

    private installPhysicsRate() {
        const controller = new PhysicsRateController(
            { gameEvents: this.game.events, loop: this.game.loop, world: this.physics.world },
            this.refreshRateEstimator
        )
        this.physicsRate = controller

        // Listens on the game (not the scene) emitter, so it must go away with the scene.
        controller.bindLifecycle(this.sys.events, () => {
            if (this.physicsRate === controller) this.physicsRate = undefined
        })
    }

    /** Pausing or hiding the tab must not fast-forward tweens on return (see TweenClockResync). */
    private installTweenClockResync() {
        const resync = new TweenClockResync(this.game.events, () => this.tweens)
        resync.bindLifecycle(this.sys.events)
    }

    private hasLivePlayerTeam() {
        return Boolean(this.playerTeam && (this.playerTeam as unknown as { children?: unknown }).children)
    }

    onPause() {
        this.game.pause()
        EventBus.emit("open-menu")
    }

    createLight() {
        // Never disabled by a preset: Light2D objects are not drawn at all while lights are off.
        this.lights.enable().setAmbientColor(0xaaaaaa)
    }

    private createGraphicsQuality() {
        const webgl = this.sys.game?.renderer?.type === Phaser.WEBGL
        this.graphicsQuality = new GraphicsQualityController<Phaser.GameObjects.Light>({
            capabilities: { webgl },
            bus: EventBus,
            lights: {
                add: (x, y, radius, color, intensity) => this.lights?.addLight(x, y, radius, color, intensity),
                remove: (light) => this.lights?.removeLight(light),
            },
            collectDynamicConsumers: () => this.collectGraphicsCreatures(),
        })

        const quality = this.graphicsQuality
        this.particleBursts = new ParticleBurstPool(
            (style, maxAliveParticles) => {
                const { texture, config } = PARTICLE_BURST_STYLES[style]
                return this.add.particles(0, 0, texture, { ...config, frequency: -1, emitting: false, maxAliveParticles })
            },
            () => quality.profile
        )
    }

    /** Registers the scene-lifetime consumers once their objects exist and emits the state to the UI. */
    private connectGraphicsQuality() {
        const quality = this.graphicsQuality
        if (!quality) return
        if (this.particleBursts) quality.register(this.particleBursts)
        if (this.torchLighting) quality.register(this.torchLighting)
        quality.register(this.shopkeeper.npcGlow)
        quality.register(this.tavern.npcGlow)
        quality.emitState()
    }

    private collectGraphicsCreatures(): Creature[] {
        const creatures: Creature[] = []
        for (const team of [this.playerTeam, this.enemyTeam]) {
            if (!team?.children) continue
            // includes the team's minions
            creatures.push(...team.getChildren(true))
        }
        return creatures
    }

    createBackground() {
        this.background = this.add.image(this.camera.width / 2, this.camera.height / 2, "arena")
        this.background.setDepth(-2)
        this.background.setScale(0.6)
        this.background.setPipeline("Light2D")

        // Walls (invisible colliders)
        const thickness = 50 // adjust to match your arena border thickness
        const arenaWidth = this.background.displayWidth
        const arenaHeight = this.background.displayHeight
        const centerX = this.camera.width / 2
        const centerY = this.camera.height / 2

        this.walls = this.physics.add.staticGroup()

        // Top wall
        const topWall = this.walls
            .create(centerX, centerY + 68 - arenaHeight / 2)
            .setDisplaySize(arenaWidth, thickness)
            .setVisible(false)
            .refreshBody()

        // Bottom wall
        const bottomWall = this.walls
            .create(centerX, centerY - 90 + arenaHeight / 2)
            .setDisplaySize(arenaWidth, thickness)
            .setVisible(false)
            .refreshBody()

        // Left wall
        const leftWall = this.walls
            .create(centerX + 72 - arenaWidth / 2, centerY)
            .setDisplaySize(thickness, arenaHeight)
            .setVisible(false)
            .refreshBody()

        // Right wall
        const rightWall = this.walls
            .create(centerX - 72 + arenaWidth / 2, centerY)
            .setDisplaySize(thickness, arenaHeight)
            .setVisible(false)
            .refreshBody()

        const inner = (wall: Phaser.Types.Physics.Arcade.SpriteWithStaticBody) => wall.body
        this.arenaBounds = {
            left: inner(leftWall).right,
            top: inner(topWall).bottom,
            right: inner(rightWall).left,
            bottom: inner(bottomWall).top,
        }
    }

    /**
     * Units do not physically push each other (avoidance steers them apart), so there are no
     * team-vs-team overlaps: without callbacks they only cost CPU. Every combatant group,
     * summons included, collides with the arena walls.
     */
    configurePhysics() {
        this.physics.add.collider(this.walls, this.playerTeam, undefined, this.shouldCollideWithArenaWall, this)
        this.physics.add.collider(this.walls, this.enemyTeam, undefined, this.shouldCollideWithArenaWall, this)
        this.physics.add.collider(this.walls, this.playerTeam.minions, undefined, this.shouldCollideWithArenaWall, this)
        this.physics.add.collider(this.walls, this.enemyTeam.minions, undefined, this.shouldCollideWithArenaWall, this)
    }

    /** Every unit of both teams, minions included, without building arrays (alive or not). */
    forEachCombatant(visit: (creature: Creature) => void) {
        this.visitCombatants(this.playerTeam, visit)
        this.visitCombatants(this.playerTeam?.minions, visit)
        this.visitCombatants(this.enemyTeam, visit)
        this.visitCombatants(this.enemyTeam?.minions, visit)
    }

    private visitCombatants(group: CreatureGroup | undefined, visit: (creature: Creature) => void) {
        // a destroyed group has no children list
        if (!group?.children) return
        const creatures = group.getChildren()
        for (let index = 0; index < creatures.length; index++) visit(creatures[index])
    }

    /**
     * Player's round start (Space, `fight` button): refused outside idle and while the soak
     * script or the crowd scenario owns the run, which start their own rounds.
     */
    requestStartRound() {
        return requestManualRoundStart(this)
    }

    /** The soak script or the crowd scenario owns the run: no manual rounds, rewards or records. */
    isDebugSessionActive() {
        return Boolean(this.soakSession || this.crowdSession)
    }

    private shouldCollideWithArenaWall(_wall: unknown, object: unknown): boolean {
        return !(object instanceof Creature && object.name === "saulo")
    }

    private installUiDragBridge() {
        this.onUiDragStart = (payload: { dto: CharacterDto; clientX: number; clientY: number }) => {
            if (this.sceneBindingsDisposed || !this.hasLivePlayerTeam()) return
            if (this.state === "fighting") return
            const { dto, clientX, clientY } = payload

            // A second start (pointer + touch) must never orphan the previous ghost.
            this.discardUiGhost()

            // The bench entry is the source of truth, not the UI copy.
            const benchDto = this.playerTeam.bench.getCharacter(dto.id)
            if (!benchDto) return

            // Build a character instance WITHOUT adding to the team yet
            let ghost: Character
            try {
                // hydrateOrDiscard destroys the partial ghost itself if loading fails.
                ghost = hydrateOrDiscard(CharacterRegistry.create(benchDto.name, this, benchDto.id, 0, 0), toBenchDto(benchDto))
            } catch (error) {
                console.error("Error creating bench drag ghost:", error)
                return
            }
            if (ghost.body) ghost.body.enable = false // no physics until we drop
            ghost.setAlpha(0.95).setDepth(9999)
            ghost.disableInteractive() // we control it manually
            ghost.anims.play(`${ghost.name}-idle-down`, true)

            this.shopkeeper.onCharacterDragGlow(true)
            this.shopkeeper.renderCharacterCost(ghost)

            // place at pointer
            const { x, y } = this.clientToWorld(clientX, clientY)
            ghost.setPosition(x, y)
            ghost.body?.reset(x, y)

            this.uiGhost = ghost
            this.grid.showDropOverlay()
        }
        EventBus.on("ui-drag-start", this.onUiDragStart)

        this.onUiDragMove = ({ clientX, clientY }: { clientX: number; clientY: number }) => {
            if (this.sceneBindingsDisposed) return
            if (!this.uiGhost) return
            const { x, y } = this.clientToWorld(clientX, clientY)
            this.uiGhost.setPosition(x, y)
            this.grid.showHighlightAtWorld(x, y)
        }
        EventBus.on("ui-drag-move", this.onUiDragMove)

        this.onUiDragEnd = ({ clientX, clientY, cancelled }: UiDragEndPayload) => {
            if (this.sceneBindingsDisposed || !this.hasLivePlayerTeam()) return
            if (!this.uiGhost) return
            const ghost = this.uiGhost
            this.uiGhost = undefined

            const { x, y } = this.clientToWorld(clientX, clientY)

            this.grid.hideHighlight()
            this.grid.hideDropOverlay()
            this.shopkeeper.onCharacterDragGlow(false)
            this.shopkeeper.hideCharacterCost()

            // A cancelled gesture only discards the ghost, before any destination is evaluated.
            const outcome = this.playerTeam.settleBenchGhost(ghost, {
                cancelled: Boolean(cancelled),
                overShopkeeper: () => this.shopkeeper.getBounds().contains(x, y),
                plan: () => this.grid.planCharacterDrop(ghost, x, y, true),
                cellCenter: (cell) => this.grid.cellToCenter(cell.col, cell.row),
            })
            if (outcome === "entered") this.invalidateCharacterCount()
        }
        EventBus.on("ui-drag-end", this.onUiDragEnd)
    }

    private installBenchHoverBridge() {
        // Keep track of which character is being dragged
        this.onPhDragStart = ({ id }: { id: string }) => {
            if (this.sceneBindingsDisposed || !this.hasLivePlayerTeam()) return
            const character = this.playerTeam.getById(id)
            if (character) this.dragFromBoard.set(id, character)
        }
        EventBus.on("ph-drag-start", this.onPhDragStart)

        // React will tell us when pointer enters/leaves the bench area
        this.onBenchHoverEnter = ({ id }: { id: string }) => {
            if (this.sceneBindingsDisposed || !this.hasLivePlayerTeam()) return
            const character = this.dragFromBoard.get(id)
            if (!character) return
            character.setVisible(false)
            if (character.body) character.body.enable = false
            // (Optional) add a subtle marker in-world if you want
        }
        EventBus.on("bench-hover-enter", this.onBenchHoverEnter)

        this.onBenchHoverLeave = ({ id }: { id: string }) => {
            if (this.sceneBindingsDisposed || !this.hasLivePlayerTeam()) return
            const character = this.dragFromBoard.get(id)
            if (!character) return
            character.setVisible(true)
            if (character.body) character.body.enable = true
        }
        EventBus.on("bench-hover-leave", this.onBenchHoverLeave)

        // Commit: the live unit goes through the single benching path (the UI DTO is ignored)
        this.onBenchDrop = ({ id }: { id: string }) => {
            if (this.sceneBindingsDisposed || !this.hasLivePlayerTeam()) return
            const character = this.dragFromBoard.get(id)
            if (!character) return
            this.dragFromBoard.delete(id)

            const benched = this.state === "idle" && this.playerTeam.contains(character) && character.onBenchDrop()
            if (!benched) {
                // Refused: behave like a cancel so the unit never stays hidden or bodiless.
                if (character.scene) {
                    character.setVisible(true)
                    if (character.body) character.body.enable = true
                }
                return
            }

            this.invalidateCharacterCount()
        }
        EventBus.on("bench-drop", this.onBenchDrop)

        // Cancel: not dropped on bench; restore and let the character's dragend do its normal snap/revert
        this.onBenchCancel = ({ id }: { id: string }) => {
            if (this.sceneBindingsDisposed || !this.hasLivePlayerTeam()) return
            const ch = this.dragFromBoard.get(id)
            if (!ch) return
            ch.setVisible(true)
            if (ch.body) ch.body.enable = true
            this.dragFromBoard.delete(id)
        }
        EventBus.on("bench-cancel", this.onBenchCancel)
    }

    private discardUiGhost() {
        if (!this.uiGhost) return
        const ghost = this.uiGhost
        this.uiGhost = undefined
        this.playerTeam.discardCharacter(ghost)
    }

    // Map browser client coords -> world coords under the camera, robust to CSS scaling + DPR
    private clientToWorld(clientX: number, clientY: number) {
        // ScaleManager expects *page* coords; add current scroll offset
        const pageX = clientX + window.scrollX
        const pageY = clientY + window.scrollY

        // Transform into game-space coords (relative to the canvas)
        const gx = this.scale.transformX(pageX)
        const gy = this.scale.transformY(pageY)

        // Finally, to world space via the active camera
        const p = this.cameras.main.getWorldPoint(gx, gy)
        return { x: p.x, y: p.y }
    }

    changeScene() {
        this.scene.start("GameOver")
    }

    changeState(state: GameState) {
        // Gestures started during preparation can't finish after combat begins.
        if (state === "fighting") this.cancelPendingDrags()

        this.state = state
        // a new phase never sees neighbors indexed during the previous one
        this.combatProximity?.clear()
        this.events.emit("gamestate", this.state)
        EventBus.emit("gamestate", this.state)

        // The backpack cannot be rearranged during combat, and an item gesture that
        // started during the preparation is cancelled instead of landing mid-fight.
        if (state === "fighting") {
            this.cancelItemDrags()
            this.inventoryBag?.close()
        }

        // The counter's colour and visibility depend on the state.
        this.invalidateCharacterCount()
    }

    /**
     * Marks the board counter as stale. Every change that can alter it (units entering or
     * leaving the board, levels, state, drop overlay) calls this; `update` refreshes the
     * counter once on the next frame instead of rebuilding it every frame.
     */
    invalidateCharacterCount() {
        this.countRefresh.invalidate()
    }

    private get countRefresh(): CharacterCountRefresh {
        return (this.characterCountRefresh ??= new CharacterCountRefresh())
    }

    /** Applies a pending counter refresh. Returns whether the counter was refreshed. */
    flushCharacterCount(): boolean {
        if (!this.grid || !this.hasLivePlayerTeam()) return false
        return this.countRefresh.flush(() => this.grid.updateCharacterCount())
    }

    /**
     * Single point that ends every unit drag in progress: board units go back to their cell
     * (still in preparation), the bench ghost is discarded and drag feedback is cleared.
     */
    cancelPendingDrags() {
        this.playerTeam.cancelDrags()
        this.discardUiGhost()
        this.dragFromBoard.clear()
        this.grid.hideHighlight()
        this.grid.hideDropOverlay()
        this.shopkeeper.onCharacterDragGlow(false)
        this.shopkeeper.hideCharacterCost()
    }

    /** Whether the player can move, combine or unequip items right now. */
    canRearrangeItems() {
        return canPlayerRearrangeItems(this.state)
    }

    /** Cancels every item drag in progress, restoring each item to its owner. */
    cancelItemDrags() {
        for (const item of this.inventory) item.cancelDrag()
        for (const character of this.playerTeam?.getChildren() ?? []) {
            for (const item of character.items) item.cancelDrag()
        }
    }

    startRound() {
        this.enemyTeam.reset()
        this.playerTeam.reset()
        this.playerTeam.damageChart.reset()
        this.changeState("fighting")
        this.startBattleTimer()
    }

    spawnItem(key: string, silent = false) {
        const item = ItemRegistry.create(key, this)
        this.addItemToBag(item)

        if (!silent) {
            this.saveProgress()
        }
    }

    spawnItems(quantity: number, silent = false) {
        for (let count = 1; count <= quantity; count++) {
            const item = ItemRegistry.randomComponent(this)
            this.addItemToBag(item, this.rewardDeposit(count - 1))

            if (!silent) {
                this.saveProgress()
            }
        }
    }

    /**
     * Hands an item to the backpack, animating it in from its visible source. Callers
     * that know where the item physically was (a creature, a drop point) pass their own
     * `deposit`; rewards and the anvil fall back to the arena delivery point.
     */
    addItemToBag(item: Item, deposit?: ItemDeposit) {
        this.availableItems.add(item, deposit ?? this.rewardDeposit())
    }

    /** Spreads simultaneous rewards so their fly-in animations do not overlap. */
    private rewardDeposit(index = 0): ItemDeposit {
        const point = this.inventoryBag?.deliveryPoint()
        if (!point) return { animate: false }

        const column = index % 3
        const row = Math.floor(index / 3)

        return { from: { x: point.x + (column - 1) * 44, y: point.y + (row - 1) * 44 } }
    }

    handleLootReward() {
        if (this.isDebugSessionActive()) return

        if (this.floor === 1) {
            this.spawnItems(3, true)
            return
        }

        if (this.floor % 10 === 0) {
            this.spawnItems(1, true)
        }

        for (let count = 1; count <= 3; count++) {
            const result = Phaser.Math.RND.between(1, 100)
            if (result <= 3) {
                this.spawnItems(1, true)
            }
        }
    }

    onFloorDefeated() {
        const fastVictory = this.fastVictory
        this.fastVictory = false
        this.playerTeam.grantFloorReward(this.floor, fastVictory)

        this.handleLootReward()

        this.floor += 1
        this.clearFloor()
        this.buildFloor()
        EventBus.emit("floor-change", this.floor)
        this.saveProgress()
    }

    clearFloor() {
        this.combatProximity?.clear()
        // statuses expire while their creatures still exist; FX spawned by the teardown are swept after it
        this.endRoundTimersAndStatuses()
        this.enemyTeam.clear(true, true)
        this.disposeRoundResources()
    }

    /**
     * Common ending of a battle (victory, defeat, game over, restart, soak rebuild): status effects
     * of every creature expire, combat timers are cancelled and per-round projectiles and FX are
     * destroyed, so nothing from the previous battle can act on the next one. Idempotent.
     */
    disposeRoundResources() {
        this.endRoundTimersAndStatuses()
        this.projectiles?.clear(true, true)
        this.perRoundFx?.clear(true, true)
    }

    private endRoundTimersAndStatuses() {
        this.roundLifetime?.dispose()
        this.roundLifetime = new Lifetime()

        for (const creature of this.roundCreatures()) {
            creature.expireStatusEffects()
        }
    }

    /**
     * Every creature of both teams and their summons, tolerating groups already destroyed: on scene
     * shutdown Phaser's UpdateList destroys the groups (and, through their creatures' `destroy`, their
     * status effects) before the scene's own SHUTDOWN cleanup runs, leaving `children` undefined.
     */
    private roundCreatures(): Creature[] {
        const creatures: Creature[] = []
        for (const team of [this.playerTeam, this.enemyTeam]) {
            for (const group of [team, team?.minions]) {
                if (!group?.children) continue
                creatures.push(...(group.getChildren() as Creature[]))
            }
        }
        return creatures
    }

    /**
     * Schedules a combat callback bound to the current battle: any battle ending cancels it, so it
     * never fires between battles or in the next one.
     */
    scheduleRoundCall(delayMs: number, callback: () => void) {
        const lifetime = (this.roundLifetime ??= new Lifetime())
        let dispose: (() => void) | undefined
        const timer = this.time.delayedCall(delayMs, () => {
            if (dispose) lifetime.release(dispose)
            callback()
        })
        dispose = () => timer.remove(false)
        lifetime.add(dispose)
        return timer
    }

    buildFloor() {
        const { monsters } = generateEncounter(this, this.floor)

        // add to group; positions come from enemyTeam.reset() honoring preferredPosition
        for (const m of monsters) {
            this.enemyTeam.add(m)
        }

        this.handleEnemiesAugments()
        this.resetFloor()

        this.handleAugmentsFloor()
        this.handleArtifactsFloor()
    }

    handleEnemiesAugments() {
        if (this.isDebugSessionActive()) return
        if (this.floor === 1 || (this.floor - 1) % 5 !== 0) {
            return
        }
        const enemiesAugments = Array.from(this.enemyTeam.augments.values())
        if (enemiesAugments.find((augment) => augment.chosenFloor === this.floor)) return

        const excludeList = ["bonusgold", "bonushealth", "anvil", "item"]
        const randomAugment = AugmentsRegistry.random(excludeList)
        this.enemyTeam.addAugment(randomAugment)
        console.log(this.enemyTeam.augments)
    }

    handleAugmentsFloor() {
        if (this.isDebugSessionActive()) return
        if (this.floor % 5 !== 0 || this.floor % 10 === 0) {
            return
        }

        const playerAugments = Array.from(this.playerTeam.augments.values())
        if (playerAugments.find((augment) => augment.chosenFloor === this.floor)) return

        const augments = AugmentsRegistry.randomList(3, ["anvil", "item"])

        EventBus.emit("choose-augment", augments)
    }

    handleArtifactsFloor() {
        if (this.isDebugSessionActive()) return
        if (this.floor % 10 !== 0) {
            return
        }

        if (this.claimedItemChoiceFloors.has(this.floor)) return

        const playerAugments = Array.from(this.playerTeam.augments.values())
        if (playerAugments.find((augment) => augment.chosenFloor === this.floor)) return

        this.pendingItemChoiceFloor = this.floor
        new ArtifactAndCompletedAnvilAugment().onPick(this.playerTeam)
    }

    claimPendingItemChoiceReward() {
        if (this.pendingItemChoiceFloor) {
            this.claimedItemChoiceFloors.add(this.pendingItemChoiceFloor)
            this.pendingItemChoiceFloor = undefined
        }
        this.saveProgress()
    }

    /** Soak script: go back to the base floor after a victory advanced it. */
    rebuildFloorForSoak(floor: number) {
        this.floor = floor
        this.clearFloor()
        this.buildFloor()
        EventBus.emit("floor-change", this.floor)
    }

    /** Soak script: refill lives so forced defeats never end the run. */
    refillLivesForSoak() {
        if (this.playerLives !== starting_player_lives) this.changePlayerLives(starting_player_lives)
    }

    /** Soak script: kill the losing side through the normal death path. */
    forceSoakOutcome(outcome: SoakOutcome) {
        if (this.state !== "fighting") return

        const losingTeam = outcome === "victory" ? this.enemyTeam : this.playerTeam
        const creatures = [...(losingTeam.minions?.getChildren(false, true) ?? []), ...losingTeam.getChildren(false, true)]
        for (const creature of creatures) {
            if (this.state !== "fighting") break
            if (creature.active) creature.die()
        }
    }

    resetFloor() {
        this.changeState("idle") // wait for player to start
        this.disposeRoundResources()
        this.enemyTeam.reset()
        this.playerTeam.reset()
        this.resetBattleTimer()
    }

    onPlayerDefeated() {
        this.changePlayerLives(this.playerLives - 1)

        if (this.playerLives === 0) {
            this.gameOver()
            return
        }

        this.playerTeam.grantDefeatConsolation(this.floor)
        this.resetFloor()
        this.saveProgress()
    }

    changePlayerLives(lives: number) {
        this.playerLives = lives
        EventBus.emit("lives-change", lives)
        this.saveProgress()
    }

    handleTeamWiping() {
        if (this.enemyTeam.isWiped()) {
            this.onFloorDefeated()
            return true
        }

        if (this.playerTeam.isWiped()) {
            this.onPlayerDefeated()
            return true
        }

        return false
    }

    gameOver(saveRecord = true) {
        if (saveRecord) {
            this.saveRecord()
        }

        this.resetProgress()
        this.clearFloor()
        // Teardown of the finished run (item sprites...) before the new floor exists, so
        // nothing created for the next run reacts to the previous run's end.
        this.events.emit("gameover")
        this.buildFloor()
        this.playerTeam.bench.clear()
        this.playerTeam.store.shuffle()

        EventBus.emit("gameover")
    }

    saveRecord() {
        // The soak script plays throwaway rounds that must never reach the run history.
        if (this.isDebugSessionActive()) return

        const progress = this.getProgress()
        this.currentRecord = this.getCurrentRecord(progress)
        this.currentRecord.finishedAt = Date.now()
        this.currentRecord.traits = GameRecordTraits.fromComposition(this.currentRecord.comp.map((character) => character.name))

        const records = this.getSavedGameRecords()
        records.push(this.currentRecord)
        try {
            localStorage.setItem("gamerecords", JSON.stringify(records))
        } catch (error) {
            console.log(error)
        }
    }

    getSavedGameRecords() {
        try {
            const data = localStorage.getItem("gamerecords")
            if (data) {
                return JSON.parse(data) as GameRecord[]
            }
        } catch (error) {
            console.log(error)
        }
        return []
    }

    resetProgress() {
        this.resetBattleTimer()
        this.floor = 1
        this.playerLives = starting_player_lives
        this.playerGold = starting_player_gold
        // Flights from the previous run must not survive the reset.
        this.inventoryBag?.cancelFlights()
        for (const item of this.availableItems) {
            item.sprite.destroy(true)
        }
        this.availableItems.clear()
        this.claimedItemChoiceFloors.clear()
        this.pendingItemChoiceFloor = undefined
        this.resetAugments()
        this.saveProgress()
        this.savePlayerCharacters([])
        this.loadPlayerCharacters()
        this.emitProgress()
    }

    resetAugments() {
        this.playerTeam.augments.clear()
        this.enemyTeam.augments.clear()
        this.playerTeam.emitAugments()
    }

    getSavedCharacters(): CharacterDto[] {
        try {
            const data = localStorage.getItem("characters")
            if (data) {
                return JSON.parse(data) as CharacterDto[]
            }
        } catch (error) {
            console.error("Error loading saved characters:", error)
        }
        return []
    }

    loadPlayerCharacters() {
        let repaired = false
        this.isHydratingSavedRun = true
        try {
            this.playerTeam.clear(true, true)
            const characters = this.getSavedCharacters()
            const seenIds = new Set<string>()

            for (const dto of characters) {
                let character: Character | undefined
                try {
                    character = CharacterRegistry.create(dto.name, this, dto.id, dto.boardX, dto.boardY)
                    // Old saves may hold two units with one id: keep both, give the copy a new id.
                    if (seenIds.has(character.id)) {
                        character.id = RNG.uuid()
                        repaired = true
                    }
                    seenIds.add(character.id)
                    hydrateOrDiscard(character, dto)
                    this.playerTeam.add(character)
                } catch (error) {
                    console.error("Error creating character:", error)
                    // Never leave a partial sprite behind (it would drift to the corner).
                    if (character?.scene) this.playerTeam.discardCharacter(character)
                }
            }

            // Saved positions may be outside the grid, on a forbidden row or shared.
            if (this.playerTeam.normalizeBoardPlacements()) repaired = true
            this.playerTeam.reset()
        } finally {
            this.isHydratingSavedRun = false
        }

        this.playerTeam.bench.reconcileWithBoard(this.playerTeam.getChildren().map((character) => character.id))
        if (repaired) this.playerTeam.saveCurrentCharacters()

        if (this.playerTeam.getLength() === 0) {
            this.generateFirstCharacter()
        }
    }

    savePlayerCharacters(characters: CharacterDto[]) {
        try {
            writeRunStorage("characters", JSON.stringify(characters))
        } catch (error) {
            console.error("Error saving characters:", error)
        }
    }

    saveProgress() {
        if (this.isHydratingSavedRun) return

        const data = this.getProgress()
        try {
            writeRunStorage("progress", JSON.stringify(data))
        } catch (error) {
            console.error("Error saving progress:", error)
        }
    }

    getProgress() {
        const progress: GameProgressDto = {
            floor: this.floor,
            playerGold: this.playerGold,
            playerLives: this.playerLives,
            version: this.version,
            playerAugments: Array.from(this.playerTeam.augments.values()),
            enemyAugments: Array.from(this.enemyTeam.augments.values()),
            availableItems: this.inventory.serialize(),
            claimedItemChoiceFloors: Array.from(this.claimedItemChoiceFloors.values()),
        }
        progress.record = this.getCurrentRecord(progress)
        return progress
    }

    getCurrentRecord(progress: GameProgressDto) {
        const characters = this.getSavedCharacters()
        const record: GameRecord = {
            augments: progress.playerAugments,
            comp: characters,
            finishedAt: 0,
            floor: progress.floor,
        }
        return record
    }

    loadProgress() {
        try {
            const data = localStorage.getItem("progress")
            if (data) {
                const progress = JSON.parse(data) as GameProgressDto
                console.log({ progress })

                this.floor = progress.floor
                this.playerGold = progress.playerGold
                this.playerLives = progress.playerLives
                this.currentRecord = progress.record || this.getCurrentRecord(progress)
                this.claimedItemChoiceFloors = new Set(progress.claimedItemChoiceFloors ?? [])
                progress.availableItems?.forEach((item) => this.availableItems.add(ItemRegistry.create(item, this)))
                progress.playerAugments?.forEach((aug) => this.playerTeam.augments.add(AugmentsRegistry.create(aug.name, aug)))
                progress.enemyAugments?.forEach((aug) => this.enemyTeam.augments.add(AugmentsRegistry.create(aug.name, aug)))
                this.playerTeam.emitAugments()
                this.inventory.emit()
            }
        } catch (error) {
            console.error("Error loading saved progress:", error)
        }
    }

    emitProgress() {
        const progress = this.getProgress()
        EventBus.emit("load-progress", progress)
    }

    addPlayerGold(gold: number) {
        this.changePlayerGold(this.playerGold + gold)
        this.goldCoinFx.explodeCameraCenterToCounter(gold)
    }

    changePlayerGold(gold: number) {
        this.playerGold = gold
        EventBus.emit("gold-change", gold)
        this.saveProgress()
    }

    clearAllCharacters() {
        this.savePlayerCharacters([])
        this.loadPlayerCharacters()
    }

    generateFirstCharacter() {
        const randomCharacter = CharacterRegistry.random(this)
        this.playerTeam.add(randomCharacter)
        this.playerTeam.reset()
        this.invalidateCharacterCount()
    }

    onHitFx(damageType: DamageType, _x: number, _y: number, target?: Creature) {
        const x = target?.x || _x
        const y = target?.y || _y

        switch (damageType) {
            // case "block":
            //     return spawnParrySpark(this, x, y)
            case "cold":
                return new ColdHit(this, x, y)
            case "fire":
                return new FireHit(this, x, y)
            case "lightning":
                return new LightningHit(this, x, y)
            case "normal":
                return target ? target.onNormalHit() : null
            case "poison":
                return new PoisonHit(this, x, y)
            case "true":
                //
                return
        }
    }

    createArenaTorches() {
        const centerX = this.camera.width / 2
        const centerY = this.camera.height / 2
        const arenaWidth = this.background.displayWidth
        const arenaHeight = this.background.displayHeight
        const offset = 83

        // Calculate corner positions
        const topLeft = {
            x: centerX - arenaWidth / 2 + offset, // Adjust offset as needed
            y: centerY - arenaHeight / 2 + offset + 17,
        }

        const topRight = {
            x: centerX + arenaWidth / 2 - offset,
            y: centerY - arenaHeight / 2 + offset + 17,
        }

        const bottomLeft = {
            x: centerX - arenaWidth / 2 + offset,
            y: centerY + arenaHeight / 2 - offset - 7,
        }

        const bottomRight = {
            x: centerX + arenaWidth / 2 - offset,
            y: centerY + arenaHeight / 2 - offset - 7,
        }

        this.fireEffects = this.add.group()

        // Add fire effects to corners
        const torches = [topLeft, topRight, bottomLeft, bottomRight].map((corner) => new FireEffect(this, corner.x, corner.y))
        for (const torch of torches) this.fireEffects.add(torch)
        // Flicker follows the graphics profile (applied when registered in connectGraphicsQuality).
        this.torchLighting = new TorchLighting(this.time, torches)
    }

    /** schedule a round end once; verify team is still wiped when it runs */
    endRoundSoon() {
        if (this.endingRound || this.state !== "fighting") return
        this.endingRound = true
        // capture whether the battle ended within the time limit before leaving fighting
        this.stopBattleTimer()
        // flip to idle immediately so actors stop doing combat logic
        this.changeState("idle")

        this.time.delayedCall(0, () => {
            // Publish the fight's final totals once the lethal action and its synchronous follow-ups
            // (e.g. a shield granted after the killing blow) have been counted, before the outcome
            // can change the team.
            this.playerTeam.damageChart.flush()
            this.finishRoundNow()
            this.endingRound = false
        })
    }

    /** do the actual resolution (no state changes / scans inside actor updates) */
    private finishRoundNow() {
        // decide the outcome; ROUND_RESOLVED_EVENT fires before rewards or penalties change the
        // floor, so both outcomes are observed at the same point of the round
        if (this.enemyTeam.isWiped()) {
            this.events.emit(ROUND_RESOLVED_EVENT, "victory")
            this.onFloorDefeated()
        } else if (this.playerTeam.isWiped()) {
            this.events.emit(ROUND_RESOLVED_EVENT, "defeat")
            this.onPlayerDefeated()
        }
    }

    // keep a public entry that is safe to call but just defers
    finishRound() {
        // infer reason cheaply; either side wiped gets handled correctly later
        this.endRoundSoon()
    }

    /** Apply an absolute game speed to every timing system the battle depends on. */
    setGameSpeed(factor: number) {
        const safeFactor = Number.isFinite(factor) && factor > 0 ? factor : 1

        // Phaser scales its own timers, physics, tweens and animations; the combat clock
        // scales the per-frame rules (regen, status effects, channels, pulses). Nothing is
        // scaled twice: rules read the clock instead of the raw frame delta.
        this.time.timeScale = safeFactor
        // Physics takes the new scale at the start of the next frame (PRE_UPDATE), never in the
        // middle of World.update: a lethal collision can end the battle and change the speed
        // while Arcade is still consuming its accumulator with the step size it already read.
        this.pendingPhysicsTimeScale = 1 / safeFactor
        this.tweens.timeScale = safeFactor
        // Global animation scale also covers creatures and FX created after the change.
        this.anims.globalTimeScale = safeFactor
        this.combatClock.setSpeed(safeFactor)

        this.children.list.forEach((child) => {
            if (child.type === "ParticleEmitter") {
                ;(child as Phaser.GameObjects.Particles.ParticleEmitter).timeScale = safeFactor
            }
        })

        EventBus.emit("game-speed", safeFactor)
    }

    /**
     * Manual speed requested from the debug menu. Kept separate from the battle
     * overtime multiplier so the battle never permanently overwrites it.
     */
    setManualGameSpeed(factor: number) {
        this.manualGameSpeed = Number.isFinite(factor) && factor > 0 ? factor : 1
        this.applyGameSpeed()
    }

    /** Effective speed: manual debug speed composed with the battle overtime multiplier. */
    private applyGameSpeed() {
        this.setGameSpeed(this.manualGameSpeed * this.battleTimer.speedMultiplier)
    }

    getBattleTimerSnapshot(): BattleTimerSnapshot {
        return this.battleTimer.snapshot()
    }

    private startBattleTimer() {
        this.fastVictory = false
        this.battleTimer.start()
        this.applyGameSpeed()
        this.battleTimerHud.update(this.battleTimer)
    }

    /** Capture whether the battle ended within the time limit, then stop the timer. */
    private stopBattleTimer() {
        this.fastVictory = this.battleTimer.isRunning && !this.battleTimer.isExpired
        this.battleTimer.stop()
        this.applyGameSpeed()
        this.battleTimerHud.update(this.battleTimer)
    }

    private resetBattleTimer() {
        this.fastVictory = false
        this.battleTimer.reset()
        this.applyGameSpeed()
        this.battleTimerHud.update(this.battleTimer)
    }

    update(_time: number, delta: number): void {
        // Only when something changed: rebuilding the counter text every frame re-uploads its texture.
        this.flushCharacterCount()

        if (this.state === "idle") return

        if (this.state === "fighting") {
            if (this.battleTimer.tick(delta)) {
                // Battle time ran out: switch to overtime speed.
                this.applyGameSpeed()
            }

            this.battleTimerHud.update(this.battleTimer)
        }
    }
}
