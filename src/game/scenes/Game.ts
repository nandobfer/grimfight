import {PreparationHud} from "../ui/Preparation/PreparationHud"
// src/game/scenes/Game.ts

import { EventBus } from "../tools/EventBus"
import { Scene } from "phaser"
import {ArenaDefinition} from '../systems/Arena/ArenaDefinition'
import { ArenaRig } from '../systems/Arena/ArenaRig'
import { resolveTheme,type ArenaAppearance } from '../systems/Arena/ArenaThemeRegistry'
import {frameArena} from '../systems/Arena/ArenaProjection'
import { Grid } from "../tools/Grid"
import { CharacterRegistry } from "../creature/CharacterRegistry"
import { ParticleBurstPool } from "../fx/ParticleBurstPool"
import { createBurstEmitter } from '../fx/Blood'
import { GraphicsQualityController } from "../systems/Graphics/GraphicsQualityController"
import { generateEncounter } from "../tools/Encounter"
import { PlayerTeam } from "../creature/character/PlayerTeam"
import { Character, CharacterDto } from "../creature/character/Character"
import { hydrateOrDiscard } from "../creature/character/CharacterHydration"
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
import { HolyHit } from "../fx/HolyHit"
import { GoldCoinFx } from "../fx/GoldExplosion"
import { Shopkeeper } from "../systems/Shopkeeper"
import { EnemyTeam } from "../creature/monsters/EnemyTeam"
import { GameRecord, recordCharacter } from "../systems/GameRecord"
import { GameRecordTraits } from "../systems/GameRecordTraits"
import { ItemRegistry } from "../systems/Items/ItemRegistry"
import { itemKey, saveItem, type SavedItem } from "../systems/Items/SavedItem"
import { TraitsRegistry } from "../systems/Traits/TraitsRegistry"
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
import { setRunStorageWritesSuspended } from "../tools/RunStorage"
import { CombatProximity, MovementStrategy } from "../systems/Movement/CombatProximity"
import { PhysicsProgress, WORLD_STEP_EVENT } from "../systems/Movement/PhysicsProgress"
import type { ArenaBounds } from "../systems/Movement/ArenaBounds"
import { requestManualRoundStart } from "../systems/ManualRoundStart"
import type { LegacyAvoidanceCounters } from "../creature/LegacyAvoidance"
import { CrowdScenario } from "../systems/Performance/CrowdScenario"
import { GameCrowdPort } from "../systems/Performance/GameCrowdPort"
import { Lifetime } from "../tools/Lifetime"
import { RunPersistence } from "../systems/Run/RunPersistence"
import { readConfiguration, towerArena, type RunLaunch, type RunConfiguration } from "../systems/Run/RunConfiguration"
import { ArenaGeometry } from "../systems/Arena/ArenaGeometry"
import { RunProgression, RunProgressionHost, STARTING_PLAYER_GOLD, STARTING_PLAYER_LIVES } from "../systems/Run/RunProgression"
import type { ItemChoiceSource, PendingItemChoices } from "../systems/Run/RunProgression"
import { RoundFlow, RoundFlowHost } from "../systems/Run/RoundFlow"
import { RunCatalog, SavedAugment, sanitizeCharacterDtos, sanitizeProgress } from "../systems/Run/RunSaveSchema"
import { restoreEncounter, type EncounterCatalogCheck, type EncounterRestore, type SavedEncounter } from "../systems/Run/RunEncounter"
import { ENCOUNTER_CATALOG, ENCOUNTER_CATALOGS, LEGACY_ENCOUNTER_CATALOG, MonsterRegistry } from "../creature/monsters/MonsterRegistry"
import {ArenaDebugSession,EncounterReplay} from '../systems/Arena/ArenaDebugSession'
import { RodolfoFxScenario, type FatePreview } from '../systems/Debug/RodolfoFxScenario'
import { NeryssaScenario, type TideGroup } from '../systems/Debug/NeryssaScenario'

import { isAudibleAugment } from "../systems/Audio/ArtifactAudioCatalog"
import { AudioDirector } from "../systems/Audio/AudioDirector"
import { audioSession } from "../systems/Audio/AudioSession"
import { TowerMusic } from "../systems/Audio/TowerMusic"
import { DungeonAudio } from "../systems/Audio/DungeonAudio"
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
    availableItems: SavedItem[]
    claimedItemChoiceFloors?: number[]
    pendingItemChoices?: PendingItemChoices
    /** Consecutive store refreshes without a relevant offer (hidden store PRD state). */
    storePrdMisses?: number
    record?: GameRecord
    /** Identity of the run, so its record is kept once. */
    runId?: string
    configuration: RunConfiguration
    /** Enemies of the floor in progress (missing on saves written before it existed). */
    encounter?: SavedEncounter
}

export const starting_player_lives = STARTING_PLAYER_LIVES
export const starting_player_gold = STARTING_PLAYER_GOLD
export const max_bench_size = Infinity

const hasOwn = (target: object, key: string) => Object.prototype.hasOwnProperty.call(target, key)

/** Saved names that still exist in the registries. */
const registryCatalog: RunCatalog = {
    hasItem: (key) => ItemRegistry.has(key),
    hasTrait: (name) => TraitsRegistry.names().includes(name),
    hasAugment: (name) => AugmentsRegistry.has(name),
    hasMonster: (name)=>MonsterRegistry.names().includes(name),
    hasCharacter: (name) => CharacterRegistry.has(name),
}

const encounterCatalogCheck: EncounterCatalogCheck = {
    hasMonster: (name) => MonsterRegistry.names().includes(name),
    hasItem: (key) => ItemRegistry.has(key),
    hasTrait: (name) => TraitsRegistry.names().includes(name),
    hasCatalog: (version) => (ENCOUNTER_CATALOGS as readonly number[]).includes(version),
}

export class Game extends Scene {
    legionSight?: (point:{x:number;y:number})=>boolean
    cathedralFloor?: (origin:{x:number;y:number})=>import("../systems/Adventure/Heroes/AdventureFilomenaCathedral").AdventureFilomenaCathedral
    audioDirector?: AudioDirector
    dungeonAudio?: DungeonAudio
    version = "v1.1.0"
    readonly arenaDebug = new ArenaDebugSession()
    rodolfoDemo?: RodolfoFxScenario
    tideDemo?: NeryssaScenario

    previewTide(group:TideGroup, bonus:number) {
        if(this.arenaDebug.changing)return
        if(this.tideDemo){
            this.resetFloor()
            this.tideDemo.play(group,bonus)
        }else if(!this.arenaDebug.active){
            this.arenaDebug.apply(this,this.arena.definition,this.manualGameSpeed,false,this.arenaDebug.appearance,true)
            this.tideDemo=new NeryssaScenario(this,group,bonus)
        }
    }
    closeTidePreview(){
        if(!this.tideDemo||this.arenaDebug.changing)return
        this.resetFloor()
        this.tideDemo=undefined
        this.applyArena(null)
    }

    previewFate(action: FatePreview, group: boolean) {
        if (this.arenaDebug.changing) return
        if (this.rodolfoDemo) {
            this.resetFloor()
            this.rodolfoDemo.play(action, group)
            return
        }
        if (this.arenaDebug.active) return
        this.arenaDebug.apply(this, this.arena.definition, this.manualGameSpeed, false, this.arenaDebug.appearance, true)
        this.rodolfoDemo = new RodolfoFxScenario(this, action, group)
    }

    closeFatePreview() {
        if (!this.rodolfoDemo || this.arenaDebug.changing) return
        this.resetFloor()
        this.rodolfoDemo = undefined
        this.applyArena(null)
    }
    private configuration = readConfiguration(undefined).value
    private runArena: ArenaGeometry
    get arena() { return this.arenaDebug?.active ? this.arenaDebug.geometry : this.runArena }
    get appearance() { return this.arenaDebug.appearance }
    get hasArenaOverride() {
        const original = this.configuration.appearance
        return this.arenaDebug.active || original.theme !== this.appearance.theme || original.seed !== this.appearance.seed
    }
    encounterReplay?:EncounterReplay
    /** Enemies of the floor in progress, saved with the progress. */
    currentEncounter?: SavedEncounter
    /** What the loaded save said about the encounter of its floor, until that floor is built. */
    private pendingEncounter?: EncounterRestore & { floor: number }
    applyArenaTheme(appearance: ArenaAppearance) {
        this.arenaDebug.assertReady(this)
        const previous=resolveTheme(this.arenaDebug.appearance)
        const bind=(theme:typeof previous)=>{
            this.shopkeeper.applyTheme(theme)
            this.tavern.applyTheme(theme)
            this.inventoryBag?.applyTheme(theme)
        }
        this.background = this.arenaRig.apply(appearance,theme=>{
            try{bind(theme)}catch(error){bind(previous);throw error}
        })
        if(this.appearance.theme!==appearance.theme) this.dungeonAudio?.close()
        this.arenaDebug.appearance = { ...appearance }
        if(previous.id!==appearance.theme) this.audioDirector?.tower?.arenaChanged()
        if(this.preparation)this.preparation.resize()
        else this.reframe()
    }

    applyArena(definition: ArenaDefinition | null, demo = false, appearance = this.arenaDebug.appearance) {
        if (!definition && !this.arenaDebug.active) return this.applyArenaTheme(this.configuration.appearance)
        if (definition?.id === this.arena.definition.id && !demo) return this.applyArenaTheme(appearance)
        this.arenaRig.validate(definition?appearance:this.arenaDebug.restoreAppearance)
        this.arenaDebug.apply(this, definition, this.manualGameSpeed, demo, appearance)
    }

    private reframe = ()=>{
        if(this.preparation && this.state==='idle'){
            const {zoom,origin,w,h}=this.preparation.layout
            this.camera.setZoom(zoom).centerOn(origin.x+w/(2*zoom),origin.y+h/(2*zoom))
        } else frameArena(this.camera,this.arena,this.camera.height)
        this.battleTimerHud.reframe(this.camera, this.arenaRig?.timerOffset ?? 0)
        this.inventoryBag?.reframe()
    }

    camera: Phaser.Cameras.Scene2D.Camera
    background: Phaser.GameObjects.Image
    gameText: Phaser.GameObjects.Text
    playerTeam: PlayerTeam
    enemyTeam: EnemyTeam
    state: GameState = "idle"
    walls: Phaser.GameObjects.Group
    projectiles: Phaser.GameObjects.Group
    grid: Grid
    private arenaRig: ArenaRig
    get arenaRiverCenters(){ return this.arenaRig?.riverCenters }
    /** Graphics preset (Econômico/Normal/Alto): lights, glow, particles and decorative detail. */
    graphicsQuality?: GraphicsQualityController<Phaser.GameObjects.Light>
    /** Shared, capped emitters for frequent bursts (hits, teleports). */
    particleBursts?: ParticleBurstPool
    goldCoinFx: GoldCoinFx
    shopkeeper: Shopkeeper
    tavern: Tavern
    currentRecord: GameRecord
    inventory = new ItemInventory()
    inventoryBag?: InventoryBag

    /** Single writer of the run keys (see RunPersistence); kept across scene restarts. */
    private runPersistenceInstance?: RunPersistence
    /** Floor, gold, lives and pending choices of the run (see RunProgression). */
    private runProgressionInstance?: RunProgression
    /** Preparation → battle → resolution cycle (see RoundFlow). */
    private roundFlowInstance?: RoundFlow

    battleTimer: BattleTimer
    battleTimerHud: BattleTimerHud
    /** Simulated time every per-frame game rule reads (see CombatClock). */
    combatClock = new CombatClock()
    /** Physics time scale waiting for the next frame boundary (see setGameSpeed). */
    private pendingPhysicsTimeScale?: number
    private manualGameSpeed = 1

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
    tideArea?: import('../systems/Adventure/Heroes/AdventureLifeTide').AdventureLifeTide
    /** Time simulated by completed physics steps (avoidance progress check). */
    physicsProgress: PhysicsProgress
    /** Avoidance algorithm; only the debug crowd scenario switches it to `legacy`. */
    movementStrategy: MovementStrategy = "indexed"
    /** Cost of the legacy avoidance while the crowd scenario compares it (cumulative). */
    readonly legacyMovementCounters: LegacyAvoidanceCounters = { pairs: 0, allocations: 0 }

    max_bench_size = max_bench_size

    preparation?: PreparationHud
    // keep handler refs to unsubscribe cleanly on shutdown
    protected sceneBindingsDisposed = false
    private onKeyD?: () => void
    private onKeySpace?: () => void
    private onKeyEsc?: () => void
    private onGetProgress?: () => void
    private onUiAugment?: () => void
    private onUiAnvil?: () => void
    private onUnpause?: () => void
    perRoundFx: Phaser.GameObjects.Group
    /** Combat timers of the current battle; disposed by every battle ending. */
    private roundLifetime?: Lifetime

    constructor(private launch: RunLaunch = { kind: "continue" }, key = "Game") {
        super(key)
    }

    get usesBoard() { return true }
    restoringAdventureParty = false
    get isAdventureReplica() { return false }

    get max_characters_in_board() {
        return this.playerTeam?.getMaxBoardCharacters() ?? 1
    }

    // The controllers are created on first use (own properties only), so a scene built without its
    // constructor (tests, restarts) still gets real ones.
    get runPersistence(): RunPersistence {
        if (!hasOwn(this, "runPersistenceInstance") || !this.runPersistenceInstance) this.runPersistenceInstance = new RunPersistence()
        return this.runPersistenceInstance
    }

    get runProgression(): RunProgression {
        if (!hasOwn(this, "runProgressionInstance") || !this.runProgressionInstance) {
            this.runProgressionInstance = new RunProgression(this.createProgressionHost())
        }
        return this.runProgressionInstance
    }

    get roundFlow(): RoundFlow {
        if (!hasOwn(this, "roundFlowInstance") || !this.roundFlowInstance) this.roundFlowInstance = new RoundFlow(this.createRoundFlowHost())
        return this.roundFlowInstance
    }

    get floor(): number {
        return this.runProgression.floor
    }

    set floor(floor: number) {
        this.runProgression.floor = floor
    }

    get playerGold(): number {
        return this.runProgression.gold
    }

    set playerGold(gold: number) {
        this.runProgression.gold = gold
    }

    get playerLives(): number {
        return this.runProgression.lives
    }

    set playerLives(lives: number) {
        this.runProgression.lives = lives
    }

    get claimedItemChoiceFloors(): Set<number> {
        return this.runProgression.claimedItemChoiceFloors
    }

    set claimedItemChoiceFloors(floors: Set<number>) {
        this.runProgression.claimedItemChoiceFloors = floors
    }

    get pendingItemChoiceFloor(): number | undefined {
        return this.runProgression.pendingItemChoiceFloor
    }

    /** True while a saved run is loading: ordinary saves are ignored until it is complete. */
    get isHydratingSavedRun(): boolean {
        return this.runPersistence.isHydrating
    }

    set isHydratingSavedRun(hydrating: boolean) {
        this.runPersistence.setHydrating(hydrating)
    }

    private createProgressionHost(): RunProgressionHost {
        return {
            isDebugSessionActive: () => this.isDebugSessionActive(),
            grantVictoryReward: (floor, fastVictory) => this.playerTeam.grantFloorReward(floor, fastVictory),
            rollLootPercent: () => Phaser.Math.RND.between(1, 100),
            grantLoot: (components) => {
                this.spawnItems(components, true)
                if (components > 0) this.audioDirector?.progression.grantLoot()
            },
            changeLives: (lives) => this.changePlayerLives(lives),
            grantDefeatConsolation: (floor) => this.playerTeam.grantDefeatConsolation(floor),
            advanceToFloor: (floor) => {
                this.clearFloor()
                this.buildFloor()
                EventBus.emit("floor-change", floor)
            },
            resetFloor: () => this.resetFloor(),
            endRun: () => this.gameOver(),
            saveProgress: () => this.saveProgress(),
            // overlays still showing an earlier offer drop it
            offersExpired: () => EventBus.emit("choice-offers-expired"),
        }
    }

    private createRoundFlowHost(): RoundFlowHost {
        const scene = this
        return {
            get state() {
                return scene.state
            },
            setState: (state) => this.changeState(state),
            battleTimer: () => this.battleTimer,
            applySpeed: () => this.applyGameSpeed(),
            updateTimerHud: () => this.battleTimerHud.update(this.battleTimer),
            prepareBattle: () => {
                this.enemyTeam.reset()
                this.playerTeam.reset()
                for(const u of this.playerTeam.getChildren())u.army?.deploy(true)
                this.playerTeam.damageChart.reset()
            },
            defer: (callback) => {
                this.time.delayedCall(0, callback)
            },
            flushRoundTotals: () => this.playerTeam.damageChart.flush(),
            isEnemyWiped: () => this.enemyTeam.isWiped(),
            isPlayerWiped: () => this.playerTeam.isWiped(),
            roundResolved: (outcome) => {
                for(const u of this.playerTeam.getChildren())u.army?.finish()
                this.events.emit(ROUND_RESOLVED_EVENT, outcome)
            },
            onVictory: (fastVictory) => {
                this.onFloorDefeated(fastVictory)
                this.audioDirector?.progression.victory()
            },
            onDefeat: () => {
                const outcome = this.onPlayerDefeated()
                this.audioDirector?.progression.loss(outcome === "game-over")
            },
        }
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
        if(this.arenaDebug?.changing) this.runPersistenceInstance=this.arenaDebug.writer()
        this.resetRuntimeRunState()
        const launch = this.launch
        this.launch = { kind: "continue" }
        this.runPersistence.discardPending()
        this.runPersistence.recover()
        const fresh = launch?.kind === "new"
        const saved = fresh ? undefined : this.runPersistence.read("progress")
        if (this.arenaDebug && !this.arenaDebug.active) {
            const raw = fresh ? launch.configuration : (saved?.value as { configuration?: unknown } | undefined)?.configuration
            this.configuration = readConfiguration(raw).value
            this.runArena = new ArenaGeometry(towerArena(this.configuration))
            this.arenaDebug.geometry = this.runArena
            this.arenaDebug.appearance = { ...this.configuration.appearance }
        }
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

        // Publish the replacement only after the entire first floor has been built.
        if (fresh) {
            if (!this.runPersistence.persist(() => this.prepareFloor(true))) {
                this.runPersistence.discardPending()
                this.disposeSceneBindings()
                this.scene.stop()
                EventBus.emit("run-save-failed")
                return
            }
        } else this.runPersistence.batch(() => this.prepareFloor(false, saved))
        this.arenaDebug?.ready()

        if (this.game?.events) this.audioDirector = new AudioDirector(this)
        this.audioDirector?.traits.baseline(this.playerTeam.activeTraits)
        if(this.audioDirector) this.dungeonAudio=new DungeonAudio(this,this.audioDirector)
        this.audioDirector?.life.on(EventBus,"game-audio-exit",()=>{
            this.audioDirector?.tower?.close()
            this.dungeonAudio?.close()
        })
        this.installSceneBindings()
        if (this.audioDirector?.mixer && audioSession.music)
            this.audioDirector.tower=new TowerMusic(this,this.audioDirector,audioSession.music)
        this.rodolfoDemo?.play()
        this.tideDemo?.play()
    }

    private prepareFloor(fresh: boolean, saved?: ReturnType<RunPersistence["read"]>) {
        if (fresh) {
            this.playerTeam.bench.save()
            this.playerTeam.store.shuffle()
            this.generateFirstCharacter()
            this.saveProgress()
        } else this.loadRun(saved)
        const choices = this.arenaDebug?.choices
        if (choices && choices.floor === this.floor) {
            if (choices.augments) {
                // Picking mutates the augment. Keep the original isolated from the test team.
                const { offers, rerolled } = choices.augments
                this.runProgression.offerAugments(offers.map(a => AugmentsRegistry.create(a.name, a)), rerolled)
            }
        }
        // The meter is new with this scene: start it with one empty row per hydrated unit.
        this.playerTeam.damageChart.reset()
        this.inventoryBag = new InventoryBag(this, this.inventory)
        if(this.game?.canvas && this.scale) this.preparation=new PreparationHud(this,this.reframe)
        if(this.scale)this.reframe()
        this.connectGraphicsQuality()
        this.buildFloor(this.arenaDebug?.replay)
        if (this.arenaDebug?.zones) this.grid.showZones(true)
    }

    private installSceneBindings() {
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
        this.dungeonAudio?.close()
        this.dungeonAudio=undefined
        this.audioDirector?.dispose()
        this.audioDirector = undefined

        if (this.onKeyD) this.input.keyboard?.off("keydown-D", this.onKeyD)
        if (this.onKeySpace) this.input.keyboard?.off("keydown-SPACE", this.onKeySpace)
        if (this.onKeyEsc) this.input.keyboard?.off("keydown-ESC", this.onKeyEsc)
        if (this.onGetProgress) EventBus.off("get-progress", this.onGetProgress)
        if (this.onUiAugment) EventBus.off("ui-augment", this.onUiAugment)
        if (this.onUiAnvil) EventBus.off("ui-anvil", this.onUiAnvil)
        if (this.onUnpause) EventBus.off("unpause", this.onUnpause)
        this.preparation?.dispose()
        this.preparation=undefined
        // Display objects go with the scene itself; only the round's timers and status effects are ended here.
        this.endRoundTimersAndStatuses()

        this.inventoryBag?.dispose()
        this.inventoryBag = undefined

        this.arenaRig?.dispose()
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
        this.arenaDebug?.dispose()
        if (!this.arenaDebug?.changing) this.rodolfoDemo = undefined
        if (!this.arenaDebug?.changing) this.tideDemo = undefined
        this.soakSession = undefined
        this.crowdSession = undefined
        this.combatProximity?.clear()
    }

    /**
     * Class fields are not re-initialized when the scene restarts (the soak script
     * restarts it to rehydrate the restored save), so run state starts from the
     * defaults here and is then filled by loadProgress.
     */
    private resetRuntimeRunState() {
        this.state = "idle"
        this.runProgression.startNewRun()
        this.inventory.clear()
        this.roundFlow.abandonPending()
        this.runPersistence.setHydrating(false)
        this.movementStrategy = "indexed"
        this.characterCountRefresh = new CharacterCountRefresh()
        // A soak that ended with a restart kept run writes suspended until the save was reloaded.
        setRunStorageWritesSuspended(Boolean(this.arenaDebug?.active))
    }

    /** Counts completed Arcade steps; removed with the scene like the combat clock. */
    protected installPhysicsProgress() {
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

    protected installPhysicsTiming() {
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
    protected installCombatClock() {
        this.combatClock.reset()

        const events = this.sys.events
        const advance = (_time: number, delta: number) => {
            // Same frame boundary for both: the physics scale and the combat clock speed.
            this.applyPendingPhysicsTimeScale()
            this.combatClock.advance(delta)
            this.particleBursts?.advanceSmoke(delta)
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

    protected installPhysicsRate() {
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
    protected installTweenClockResync() {
        const resync = new TweenClockResync(this.game.events, () => this.tweens)
        resync.bindLifecycle(this.sys.events)
    }

    private hasLivePlayerTeam() {
        return Boolean(this.playerTeam && (this.playerTeam as unknown as { children?: unknown }).children)
    }

    onPause() {
        this.cancelPendingDrags()
        this.game.pause()
        EventBus.emit("open-menu")
    }

    createLight() {
        // Never disabled by a preset: Light2D objects are not drawn at all while lights are off.
        this.lights.enable().setAmbientColor(0xaaaaaa)
    }

    protected createGraphicsQuality() {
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
            (style, maxAliveParticles) => createBurstEmitter(this, style, 0, 0, maxAliveParticles),
            () => quality.profile
        )
    }

    /** Registers the scene-lifetime consumers once their objects exist and emits the state to the UI. */
    protected connectGraphicsQuality() {
        const quality = this.graphicsQuality
        if (!quality) return
        if (this.particleBursts) quality.register(this.particleBursts)
        if (this.arenaRig) quality.register(this.arenaRig)
        if (this.usesBoard) {
            quality.register(this.shopkeeper.npcGlow)
            quality.register(this.tavern.npcGlow)
        }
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
        this.arenaRig = new ArenaRig(this, this.arena)
        this.background = this.arenaRig.apply(this.appearance)
        this.physics.world.setBounds(0, 0, this.arena.x * 2, this.arena.y * 2)
        this.walls = this.physics.add.staticGroup()
        for (const { x, y, width, height } of this.arena.walls) {
            this.walls.create(x, y).setDisplaySize(width, height).setVisible(false).refreshBody()
        }
        this.arenaBounds = this.arena.bounds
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
        return Boolean(this.soakSession || this.crowdSession || this.rodolfoDemo || this.tideDemo)
    }

    private shouldCollideWithArenaWall(_wall: unknown, object: unknown): boolean {
        return !(object instanceof Creature && object.name === "saulo")
    }

    changeScene() {
        this.scene.start("GameOver")
    }

    changeState(state: GameState) {
        // Gestures started during preparation can't finish after combat begins.
        if (state === "fighting") this.cancelPendingDrags()

        this.state = state
        this.preparation?.phase(state)
        this.grid?.showZones?.(state==="idle" && !!this.arenaDebug?.zones)
        // a new phase never sees neighbors indexed during the previous one
        this.combatProximity?.clear()
        if (state === "fighting") this.events.emit("before-fighting", state)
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
     * (still in preparation), HUD gestures are cancelled and drag feedback is cleared.
     */
    cancelPendingDrags() {
        this.playerTeam.cancelDrags()
        this.preparation?.cancel()
        this.grid.hideHighlight()
        this.grid.hideDropOverlay()
        this.shopkeeper.onCharacterDragGlow(false)
        this.shopkeeper.hideCharacterCost()
    }

    /** Whether the player can move, combine or unequip items right now. */
    canRearrangeItems() {
        return canPlayerRearrangeItems(this.state) && this.canPrepare()
    }

    /** Cancels every item drag in progress, restoring each item to its owner. */
    cancelItemDrags() {
        for (const item of this.inventory) item.cancelDrag()
        for (const character of this.playerTeam?.getChildren() ?? []) {
            for (const item of character.items) item.cancelDrag()
        }
    }

    /**
     * Starts the battle from preparation (see RoundFlow). Refused while the last battle waits for
     * its resolution and while a fusion is still running. Returns whether it started.
     */
    startRound() {
        if (this.playerTeam?.getChildren().some((character) => character.merging)) return false
        if(this.arenaDebug?.changing===true) return false
        if(!this.crowdSession && this.playerTeam?.getChildren().length>this.playerTeam?.getMaxBoardCharacters?.()) return false
        const started = this.roundFlow.start()
        if (started) this.audioDirector?.progression.start(this.roundFlow.startedRounds)
        return started
    }

    /** Whether the player can prepare right now (see RoundFlow.canPrepare). */
    canPrepare(): boolean {
        return this.roundFlow.canPrepare()
    }

    /** Commits the real run before an arena experiment suspends writes. */
    saveRunBeforeArenaTest(): boolean {
        if (!this.canPrepare() || this.arenaDebug?.active) return false
        return this.runPersistence.persist(() => {
            this.playerTeam.bench?.save?.()
            this.playerTeam.store?.save?.()
            this.playerTeam.saveCurrentCharacters()
            this.saveProgress()
        })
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
        }

        if (!silent) {
            this.saveProgress()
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

    /**
     * Victory over the current floor (also the debug "next floor" button): reward, loot and next
     * floor, saved once at the end, or not at all if anything fails on the way.
     */
    onFloorDefeated(fastVictory = this.roundFlow.consumeFastVictory()) {
        this.runPersistence.batch(() => this.runProgression.completeFloor(fastVictory))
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
        this.particleBursts?.hideImpacts()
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

    /** Also covers direct round disposal without a state transition. */
    onRoundDispose(dispose: () => void) {
        const lifetime = (this.roundLifetime ??= new Lifetime())
        lifetime.add(dispose)
        return () => lifetime.release(dispose)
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

    buildFloor(replay?:EncounterReplay) {
        // A loaded save names the encounter of its own floor only; any later build draws anew.
        const pending = this.pendingEncounter?.floor === this.floor ? this.pendingEncounter : undefined
        this.pendingEncounter = undefined
        const catalog = replay ? replay.catalog ?? ENCOUNTER_CATALOG : pending?.catalog ?? ENCOUNTER_CATALOG
        if(replay) Phaser.Math.RND.state(replay.random)
        this.encounterReplay=replay ?? (this.arena ? {seed:1337,limit:this.arena.definition.capacity.enemies,random:Phaser.Math.RND.state(),catalog}:undefined)
        // A replay of the run's own floor rebuilds the materialized encounter; generated replays
        // (demo, previews) restore the RNG and roll the same items again, keeping every later draw.
        const replayed = replay?.saved?.floor === this.floor ? replay.saved : undefined
        const { monsters, record } = generateEncounter(this, this.floor,replay?.seed,this.encounterReplay?.limit,replay?.demo,{catalog,saved:replay?replayed:pending?.encounter})
        if (!replay) {
            this.currentEncounter = record
            if (this.encounterReplay) this.encounterReplay.saved = record
            this.saveProgress()
        } else if (replayed) {
            // Back from the preview: the rebuilt floor is again the run's encounter for the next save.
            this.currentEncounter = record
        }

        // add to group; positions come from enemyTeam.reset() honoring preferredPosition
        for (const m of monsters) {
            this.enemyTeam.add(m)
        }

        if(!replay) this.handleEnemiesAugments()
        this.resetFloor()

        this.handleAugmentsFloor()
        this.handleArtifactsFloor()
    }

    handleEnemiesAugments() {
        if (this.isDebugSessionActive()) return
        if (!this.runProgression.enemyAugmentDue(this.enemyTeam.augments)) return

        const excludeList = ["bonusgold", "bonushealth", "anvil", "item"]
        const randomAugment = AugmentsRegistry.random(excludeList)
        this.enemyTeam.addAugment(randomAugment)
        console.log(this.enemyTeam.augments)
    }

    /** Offers player augments on augment floors (again on request, while none was chosen). */
    handleAugmentsFloor() {
        if (this.isDebugSessionActive()) return
        if (!this.runProgression.augmentOfferDue(this.playerTeam.augments)) return

        const pending = this.runProgression.pendingAugments
        if (pending) {
            EventBus.emit("choose-augment", pending.offers, pending.rerolled)
            return
        }
        const augments = AugmentsRegistry.randomList(3, ["anvil", "item"])
        this.runProgression.offerAugments(augments)

        EventBus.emit("choose-augment", augments)
    }

    rerollAugment(index: number, current: Augment): Augment | undefined {
        if (!this.canPrepare()) return undefined
        return this.runProgression.rerollAugment(index, current, () => AugmentsRegistry.random())
    }

    /**
     * The player's pick among the offered augments. Accepted once, only for the current offer and
     * only during preparation (an augment resets the team). Returns whether it was applied.
     */
    chooseAugment(augment: Augment): boolean {
        if (!this.canPrepare()) return false

        return this.runPersistence.batch(() => {
            if (!this.runProgression.takeAugmentOffer(augment)) return false
            const lives = this.playerLives
            this.playerTeam.addAugment(augment)
            if (isAudibleAugment(augment.name) &&
                augment.name !== "colossus" && (augment.name !== "bonushealth" || this.playerLives > lives))
                this.audioDirector?.play(augment.name)
            return true
        })
    }

    offerAugmentItems(items: Item[]) {
        if (!this.canPrepare()) return
        this.runProgression.offerItemChoice(items.map(saveItem), "augment")
        this.saveProgress()
        this.presentItemChoice()
    }

    /** Also replays saved augment choices when the overlay mounts on an ordinary floor. */
    handleArtifactsFloor() {
        if (this.isDebugSessionActive()) return
        if (this.runProgression.itemChoiceDue() && this.pendingItemChoiceFloor !== this.floor) {
            const items = ArtifactAndCompletedAnvilAugment.rollOffer(this)
            this.runProgression.offerItemChoice(items.map(saveItem))
            this.saveProgress()
        }
        this.presentItemChoice()
    }

    private presentItemChoice() {
        const offer = this.runProgression.nextItemChoice
        if (!offer) return
        const items = offer.keys.map(key => ItemRegistry.create(key, this, true))
        EventBus.emit("choose-item-anvil", items, offer.source, offer.id)
    }

    /** Whether the augments offered for the current floor can still be chosen. */
    hasAugmentOffer(): boolean {
        return this.runProgression.hasAugmentOffer
    }

    hasItemChoice(): boolean {
        return !!this.runProgression.nextItemChoice
    }

    claimItemChoice(source: ItemChoiceSource, id: string, key: string): boolean {
        if (!this.canPrepare()) return false

        const claimed = this.runPersistence.batch(() => {
            const copy = this.runProgression.pendingItemChoices?.[source]?.keys.find(item => itemKey(item) === key)
            if (!copy || !this.runProgression.claimItemChoice(source, id, key)) return false
            this.addItemToBag(ItemRegistry.create(copy, this))
            this.saveProgress()
            return true
        })
        if (claimed) {
            this.audioDirector?.progression.reward()
            this.presentItemChoice()
        }
        return claimed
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
        // A bind recovery window belongs to the round that applied it.
        for (const creature of this.roundCreatures()) creature.recoverUntil = 0
        this.enemyTeam.reset()
        this.playerTeam.reset()
        this.roundFlow.reset()
    }

    /** Defeat: one life less and the floor again, or the end of the run; saved once. */
    onPlayerDefeated() {
        return this.runPersistence.batch(() => this.runProgression.loseRound())
    }

    changePlayerLives(lives: number) {
        this.playerLives = lives
        EventBus.emit("lives-change", lives)
        this.saveProgress()
    }

    /**
     * End of the run (last life, or the debug restart): record, reset and the first floor of a new
     * run, saved once at the end.
     */
    gameOver(saveRecord = true) {
        this.runPersistence.batch(() => {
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
            this.playerTeam.store.shuffleInitial()
        })

        EventBus.emit("gameover")
    }

    saveRecord() {
        if(this.arenaDebug?.active) return
        // The soak script plays throwaway rounds that must never reach the run history.
        if (this.isDebugSessionActive()) return

        const progress = this.getProgress()
        this.currentRecord = this.getCurrentRecord(progress)
        // the names the player saw are recorded with the run; older records keep the keys they were saved with
        this.currentRecord.comp = this.currentRecord.comp.map((character) =>
            recordCharacter(character, (key) => (ItemRegistry.has(key) ? ItemRegistry.describe(key).name : key)),
        )
        this.currentRecord.finishedAt = Date.now()
        this.currentRecord.traits = GameRecordTraits.fromComposition(this.currentRecord.comp.map(character => character.name), this.currentRecord.comp)
        this.currentRecord.runId = this.runProgression.runId

        // committed with the end of the run (gameOver batch): a failed end records nothing
        this.runPersistence.appendRecord(this.currentRecord)
    }

    getSavedGameRecords() {
        return this.runPersistence.readRecords()
    }

    resetProgress() {
        this.audioDirector?.resetProgression()
        this.runPersistence.batch(() => {
            this.roundFlow.reset()
            this.currentEncounter = undefined
            this.pendingEncounter = undefined
            this.runProgression.startNewRun()
            // Flights from the previous run must not survive the reset.
            this.inventoryBag?.cancelFlights()
            for (const item of this.availableItems) {
                item.sprite.destroy(true)
            }
            this.availableItems.clear()
            this.resetAugments()
            this.saveProgress()
            this.savePlayerCharacters([])
            this.loadPlayerCharacters([])
            this.audioDirector?.traits?.baseline(this.playerTeam.activeTraits)
            this.emitProgress()
        })
    }

    resetAugments() {
        this.playerTeam.augments.clear()
        this.enemyTeam.augments.clear()
        this.playerTeam.emitAugments()
    }

    /** Board saved in storage (the last complete save), sanitized. */
    getSavedCharacters(): CharacterDto[] {
        const { value } = this.runPersistence.read("characters")
        return sanitizeCharacterDtos(value, registryCatalog).value
    }

    /**
     * Loads the saved run as one unit: bench, store, progress and board are restored without any
     * partial save, and only the repairs of the loaded data are written, once, at the end. The
     * order (bench, store, progress, board) is the order the random offers always used.
     */
    loadRun(saved?: ReturnType<RunPersistence["read"]>) {
        this.audioDirector?.resetProgression()
        // the run is rebuilt from storage: writes kept in memory for the replaced run are dropped,
        // and a commit interrupted by a failed write is completed before anything is read
        if (!saved) {
            this.runPersistence.discardPending()
            this.runPersistence.recover()
        }
        this.runPersistence.batch(() => {
            this.runPersistence.hydrate(() => {
                this.playerTeam.bench.load((name) => registryCatalog.hasCharacter(name))
                this.playerTeam.store.load(registryCatalog)
                this.loadProgress(saved)
            })
            this.loadPlayerCharacters()
            this.playerTeam.store.finishLoad()
            this.audioDirector?.traits?.baseline(this.playerTeam.activeTraits)
        })
    }

    /**
     * Rebuilds the board from the saved units (or from `characters`). Units that fail to load are
     * discarded without a partial sprite, repeated ids get a new id, invalid or shared positions are
     * normalized, bench entries already on the board are dropped, and the board is written once
     * when anything was repaired. An empty board gets a first random unit.
     */
    loadPlayerCharacters(characters?: CharacterDto[]) {
        this.runPersistence.batch(() => {
            let repaired = false

            this.runPersistence.hydrate(() => {
                this.playerTeam.clear(true, true)
                let dtos = characters
                if (!dtos) {
                    const saved = sanitizeCharacterDtos(this.runPersistence.read("characters").value, registryCatalog)
                    if (saved.changed) repaired = true
                    dtos = saved.value
                }
                const seenIds = new Set<string>()

                for (const dto of dtos) {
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

                const team=this.playerTeam
                if(team.getLength()>team.getMaxBoardCharacters?.()){
                    const extras=[...team.getChildren()].sort((a,b)=>b.level-a.level).slice(this.max_characters_in_board)
                    for(const extra of extras) team.recoverToBench(extra)
                    repaired=true
                }
                // Saved positions may be outside the grid, on a forbidden row or shared.
                if (this.playerTeam.normalizeBoardPlacements()) repaired = true
                this.playerTeam.reset()
            })

            this.playerTeam.bench.reconcileWithBoard(this.playerTeam.getChildren().map((character) => character.id))
            if (repaired) this.playerTeam.saveCurrentCharacters()

            // A valid, intentionally empty formation must survive resizing and the return trip.
            const replayingEmptyBoard = this.arenaDebug?.changing && this.arenaDebug.replay && !repaired
            if (this.playerTeam.getLength() === 0 && !replayingEmptyBoard) {
                this.generateFirstCharacter()
            }
        })
    }

    savePlayerCharacters(characters: CharacterDto[]) {
        const value = JSON.stringify(characters)
        this.runPersistence.request("characters", () => value)
    }

    /** Persists the run progress (once per batch, never while a saved run is loading). */
    saveProgress() {
        this.runPersistence.request("progress", charactersJson => this.serializeProgress(charactersJson))
    }

    private serializeProgress(charactersJson?: string) {
        const characters: CharacterDto[] | undefined = charactersJson === undefined ? undefined : JSON.parse(charactersJson)
        return JSON.stringify(this.getProgress(characters))
    }

    getProgress(characters?: CharacterDto[]) {
        const progress: GameProgressDto = {
            configuration: this.configuration,
            floor: this.floor,
            playerGold: this.playerGold,
            playerLives: this.playerLives,
            version: this.version,
            playerAugments: Array.from(this.playerTeam.augments.values()),
            enemyAugments: Array.from(this.enemyTeam.augments.values()),
            availableItems: this.inventory.serialize(),
            claimedItemChoiceFloors: Array.from(this.claimedItemChoiceFloors.values()),
            pendingItemChoices: this.runProgression.pendingItemChoices,
            storePrdMisses: this.runProgression.storePrdMisses,
            runId: this.runProgression.runId,
        }
        if (this.currentEncounter?.floor === this.floor) progress.encounter = this.currentEncounter
        progress.record = this.getCurrentRecord(progress, characters)
        return progress
    }

    getCurrentRecord(progress: GameProgressDto, characters = this.getSavedCharacters()) {
        const record: GameRecord = {
            augments: progress.playerAugments,
            comp: characters,
            finishedAt: 0,
            floor: progress.floor,
        }
        return record
    }

    /**
     * Restores floor, gold, lives, claimed item floors, backpack and augments. Missing or invalid
     * fields fall back to the new-run values and only the entries that no longer exist are dropped;
     * a save that needed fixing is rewritten once the run is loaded.
     */
    loadProgress(saved = this.runPersistence.read("progress")) {
        if (saved.status !== "ok") return

        const { value: progress, changed } = sanitizeProgress(saved.value, registryCatalog)
        if (!this.arenaDebug?.active) this.configuration = progress.configuration
        let repaired = changed

        this.runProgression.restore(progress)
        this.currentRecord = progress.record || this.getCurrentRecord(progress as unknown as GameProgressDto)

        const rawEncounter = typeof saved.value === "object" && saved.value !== null ? (saved.value as { encounter?: unknown }).encounter : undefined
        const encounter = restoreEncounter(rawEncounter, progress.floor, LEGACY_ENCOUNTER_CATALOG, encounterCatalogCheck)
        this.pendingEncounter = { floor: progress.floor, ...encounter }
        repaired ||= encounter.changed

        for (const key of progress.availableItems) {
            try {
                this.availableItems.add(ItemRegistry.create(key, this))
            } catch (error) {
                console.error(`Error loading saved item ${key}:`, error)
                repaired = true
            }
        }

        const restoreAugments = (team: PlayerTeam | EnemyTeam, augments: SavedAugment[]) => {
            for (const data of augments) {
                try {
                    team.augments.add(AugmentsRegistry.create(data.name, data))
                } catch (error) {
                    console.error(`Error loading saved augment ${data.name}:`, error)
                    repaired = true
                }
            }
        }
        restoreAugments(this.playerTeam, progress.playerAugments)
        restoreAugments(this.enemyTeam, progress.enemyAugments)

        this.playerTeam.emitAugments()
        this.inventory.emit()

        if (repaired) this.runPersistence.repair("progress", charactersJson => this.serializeProgress(charactersJson))
    }

    emitProgress() {
        const progress = this.getProgress()
        EventBus.emit("load-progress", progress)
    }

    addPlayerGold(gold: number, result?: "victory" | "defeat") {
        this.changePlayerGold(this.playerGold + gold)
        if (gold > 0 && !this.isHydratingSavedRun) {
            if (result) this.audioDirector?.progression.credit()
            else this.audioDirector?.play("gold")
        }
        this.goldCoinFx.explodeCameraCenterToCounter(gold)
    }

    changePlayerGold(gold: number) {
        this.playerGold = gold
        EventBus.emit("gold-change", gold)
        this.saveProgress()
    }

    clearAllCharacters() {
        this.runPersistence.batch(() => {
            this.savePlayerCharacters([])
            this.loadPlayerCharacters([])
        })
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
            case "holy":
                return new HolyHit(this, x, y)
            case "normal":
                return target ? target.onNormalHit() : null
            case "poison":
                return new PoisonHit(this, x, y)
            case "true":
                //
                return
        }
    }


    /**
     * Schedules the end of the current battle once (see RoundFlow): the state flips to idle at
     * once so actors stop fighting, and the outcome is decided after the frame, a single time.
     */
    endRoundSoon() {
        this.roundFlow.requestEnd()
    }

    // keep a public entry that is safe to call but just defers
    finishRound() {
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
        this.particleBursts?.setSmokeSpeed(safeFactor)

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

    update(_time: number, delta: number): void {
        if(this.dungeonAudio && (this.appearance.theme==="infernal-throne" || this.appearance.theme==="necropolis" || this.appearance.theme==="dragons-lair")){
            if(this.state==="fighting"){
                for(const u of this.playerTeam.getChildren())
                    this.dungeonAudio.walk(u,u.x,u.y,!u.moving || !(u.body?.velocity.x || u.body?.velocity.y))
            }else this.dungeonAudio.resetSteps()
        }
        this.dungeonAudio?.tick(this.state==="fighting",this.cameras.main.midPoint)
        const speed=this.graphicsQuality?.profile.arena.speed??1
        this.preparation?.update()
        this.shopkeeper?.animate(delta,speed)
        this.tavern?.animate(delta,speed)
        this.inventoryBag?.animate(delta)
        // Only when something changed: rebuilding the counter text every frame re-uploads its texture.
        this.flushCharacterCount()

        // Battle time counts real (unscaled) frame time; when it runs out the game speeds up.
        const timer=this.battleTimer
        const running=timer?.isRunning && !timer.isExpired
        this.roundFlow.tick(delta)
        if (running && timer.isExpired) this.audioDirector?.tower?.overtime()
    }
}
