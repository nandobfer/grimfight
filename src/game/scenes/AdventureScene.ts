import Phaser from "phaser"
import { navigateSound } from "../systems/Audio/NavigationAudio"
import { Game } from "./Game"
import { restoringFlows } from "../systems/Audio/PoisonAbilityAudio"
import { AudioDirector } from "../systems/Audio/AudioDirector"
import { FeralTrait } from "../systems/Traits/FeralTrait"
import { audioSession } from "../systems/Audio/AudioSession"
import { themeEvent } from "../systems/Audio/ThemeMusicEntry"
import { AdventureMusic } from "../systems/Audio/AdventureMusic"
import { discoveredGate } from "../systems/Audio/AdventureMusicState"
import { AdventureAudioGroups } from "../systems/Audio/BestiaryMetrics"
import { DungeonAudio } from "../systems/Audio/DungeonAudio"
import { DungeonAudioSources } from "../systems/Audio/DungeonAudioSources"
import { CharacterRegistry } from "../creature/CharacterRegistry"
import { AdventureRoster, AdventurePersistence, previewMode } from "../systems/Adventure/Expedition/AdventurePersistence"
import { ItemRegistry } from "../systems/Items/ItemRegistry"
import { AdventureCombatState } from '../systems/Adventure/AdventureCombatState'
import {AdventureCompanion} from '../systems/Adventure/Party/AdventureCompanion'
import { ExpeditionRuntime } from "../systems/Adventure/Expedition/ExpeditionRuntime"
import { floorBossPlan } from "../systems/Adventure/Expedition/AdventureBossPlan"
import { scaleEnemy, heroFactor } from "../systems/Adventure/Expedition/AdventureBalance"
import { capturedFloor, entryProgress, type SourceXP } from '../systems/Adventure/Expedition/AdventureExperience'
import { MonsterRegistry } from "../creature/monsters/MonsterRegistry"
import { SkeletonCryomancer } from "../creature/monsters/SkeletonCryomancer"
import { PlayerTeam } from "../creature/character/PlayerTeam"
import { EnemyTeam } from "../creature/monsters/EnemyTeam"
import type { Creature } from "../creature/Creature"
import { EventBus } from "../tools/EventBus"
import { characterDisplayName } from "../creature/CharacterDisplayName"
import { clearDamagePool } from "../ui/DamageNumbers"
import { CombatProximity } from "../systems/Movement/CombatProximity"
import { RunPersistence } from "../systems/Run/RunPersistence"
import { ArenaGeometry } from "../systems/Arena/ArenaGeometry"
import { classic } from "../systems/Arena/ArenaPresets"
import { bodyExtentsOf } from "../systems/Movement/ArenaBounds"
import { AdventureEncounter } from "../systems/Adventure/AdventureEncounter"
import { pilots } from '../systems/Adventure/AdventureTypes'
import { AdventureInput } from "../systems/Adventure/AdventureInput"
import { AdventureInventoryHud } from '../ui/Adventure/AdventureInventoryHud'
import { AdventureHud } from '../ui/Adventure/AdventureHud'
import { heroPreview } from '../systems/Adventure/Heroes/AdventureA09'
import { AdventureController } from "../systems/Adventure/AdventureController"
import { AdventureEconomyReplication } from "../systems/Adventure/Multiplayer/AdventureEconomyReplication"
import { AdventureEnemy } from "../systems/Adventure/AdventureEnemy"
import { AdventureEnemySimulation } from "../systems/Adventure/AdventureEnemySimulation"
import { encounters } from "../systems/Adventure/Dungeon/DungeonEncounters"
import { AdventureAutosave } from '../systems/Adventure/Expedition/AdventureAutosave'
import { AdventureFloorSnapshot } from '../systems/Adventure/Expedition/AdventureFloorSnapshot'
import { DungeonNavigation } from "../systems/Adventure/Dungeon/DungeonNavigation"
import { DungeonVisibility } from "../systems/Adventure/Dungeon/DungeonVisibility"
import { AdventureFilomenaCathedral } from "../systems/Adventure/Heroes/AdventureFilomenaCathedral"
import { DungeonLighting } from "../systems/Adventure/Dungeon/DungeonLighting"
import { DungeonFog } from "../systems/Adventure/Dungeon/DungeonFog"
import { DungeonMinimap } from "../systems/Adventure/Dungeon/DungeonMinimap"
import { cameraView } from "../systems/Adventure/AdventureProjection"
import { seatHero } from "../systems/Adventure/Multiplayer/AdventureLobby"
import { entryPosition, freeSpawn } from "../systems/Adventure/AdventureGeometry"
import { training, type Pilot, type AdventureView, type Rect } from "../systems/Adventure/AdventureTypes"
import { generate, valid, world, tile, type Config, type DungeonLayout } from "../systems/Adventure/Dungeon/DungeonGenerator"
import { DungeonGeometry } from "../systems/Adventure/Dungeon/DungeonGeometry"
import { DungeonRig } from "../systems/Adventure/Dungeon/DungeonRig"
import type { AdventureSession } from "../systems/Adventure/Multiplayer/AdventureSession"
import { AdventureReplication, Participant } from "../systems/Adventure/Multiplayer/AdventureReplication"

const rangeStyle = { width: 1, color: 0xffda88, alpha: 0.25, depth: -1.2 }

import { AdventureParty } from "../systems/Adventure/Party/AdventureParty"
export class AdventureScene extends Game {
    private expedition: ExpeditionRuntime
    private autosave?:AdventureAutosave
    private savedChange=''
    private flushSave=()=>{
        this.autosave?.request()
        return this.autosave?.flush()??true
    }
    private saveExit=(result:{ok:boolean})=>{result.ok=this.flushSave()}
    private formation: AdventureParty
    private defenders: Creature[] = []
    override addPlayerGold(gold: number) {
        const a = this.economy?.authority
        if (!a) return
        for (const wallet of a.players.values()) wallet.gold += gold
        this.economy.changed()
    }
    override get isAdventureReplica() { return this.session?.host === false }
    override get usesBoard() {
        return false
    }
    override get arena() {
        return this.room
    }
    override get appearance() {
        return this.settings
    }
    private readonly memory = new Map<string, string>()
    private readonly writer = new RunPersistence(() => ({
        getItem: (key) => this.memory.get(key) ?? null,
        setItem: (key, value) => this.memory.set(key, value),
        removeItem: (key) => this.memory.delete(key),
    }))
    override get runPersistence() {
        return this.writer
    }
    private attempt = 0
    private encounter: AdventureEncounter
    private controls: AdventureInput
    private controller: AdventureController
    private hero: Creature
    private view?: Rect
    private marker: Phaser.GameObjects.Graphics
    private rangeRing: Phaser.GameObjects.Graphics
    private drawnRange?: number
    private previous?: AdventureView

    private room: ArenaGeometry
    private layout: DungeonLayout
    private geometry: DungeonGeometry
    private rig: DungeonRig
    private groups: AdventureEnemySimulation[] = []
    private nav: DungeonNavigation
    private sight: DungeonVisibility
    private lighting: DungeonLighting
    get visualEmitter(){return this.lighting}
    private fog: DungeonFog
    private minimap: DungeonMinimap
    private bodies = new Map<Rect, Phaser.GameObjects.GameObject>()
    private party: Participant[] = []
    private living: Creature[] = []
    private replication?: AdventureReplication
    private economy: AdventureEconomyReplication
    private inventoryHud?: AdventureInventoryHud
    private adventureHud?:AdventureHud
    private menu = false
    private loading = false
    private get focus() {
        return this.hero.active ? this.hero : (this.living.find((u) => u.active) ?? this.hero)
    }
    constructor(
        private pilot: Pilot,
        private settings: Config,
        private session?: AdventureSession,
        private roster = new AdventureRoster(),
    ) {
        super(undefined, "Adventure")
    }

    override create() {
        const saved = this.roster.saved
        if (!this.attempt && saved && (!this.session || this.session.host)) {
            let current
            try {
                current = new AdventurePersistence(ItemRegistry).read()
            } catch {
                // An unreadable checkpoint cannot authorize a pending resume.
            }
            if (current?.id !== saved.id || current.revision !== saved.revision) {
                this.scene.stop()
                EventBus.emit("adventure-resume-failed")
                return
            }
        }
        this.sceneBindingsDisposed = false
        this.state = "idle"
        this.floor = this.settings.floor
        this.floorAttempt=this.session?.lobby.attempt
        this.view = this.previous = undefined
        const session = this.session
        this.attempt++
        this.menu = false
        this.loading = !!session
        this.encounter = new AdventureEncounter(session?.lobby.attempt ?? `dungeon-${this.attempt}`, session?.id ?? "local")
        const materialized = saved?.floor ?? session?.lobby.materialized
        const map = (this.layout = generate(this.settings,24,materialized))
        this.room = new ArenaGeometry({
            ...classic,
            cols: map.width,
            rows: map.height,
            cellW: tile,
            cellH: tile,
            margins: { left: 0, top: 0, right: 0, bottom: 0 },
        })
        this.geometry = new DungeonGeometry(map)
        this.tideArea = new AdventureLifeTide(map,tile,(target,tracked)=>{
            const boss=this.expedition
            if(boss?.group.lineage.includes(target) || boss?.group.minions.includes(target))return boss.phase==='battle'
            return target.control instanceof AdventureEnemy && target.control.eligibleForTide(tracked)
        })
        this.nav = new DungeonNavigation(this.geometry)
        this.sight = new DungeonVisibility(this.geometry, session?.host ?? true)
        this.cathedralFloor=origin=>new AdventureFilomenaCathedral(this.sight,origin)
        this.legionSight=p=>this.living.some(u=>u.active&&this.sight.sees(u,p))
        this.geometry.interaction.visible = (hero, b) => this.sight.door(hero, b)
        const entry = world(map.room("entrada"))
        this.installPhysicsTiming()
        this.installCombatClock()
        this.events.on('preupdate', this.advanceCombat)
        this.installPhysicsProgress()
        this.installPhysicsRate()
        this.installTweenClockResync()
        this.combatProximity = new CombatProximity({
            currentFrame: () => this.game.loop.frame,
            forEachCombatant: (visit) => this.forEachCombatant(visit),
        })
        this.camera = this.cameras.main
        this.createLight()
        this.lights.setAmbientColor(0xc5bfd0)
        this.createGraphicsQuality()
        this.rig = new DungeonRig(this, map, this.geometry)
        this.buildCover()
        this.connectGraphicsQuality()
        this.perRoundFx = this.add.group()
        this.projectiles = this.add.group()
        this.restoringAdventureParty = !!saved
        this.playerTeam = new PlayerTeam(this, true)
        this.enemyTeam = new EnemyTeam(this, true)
        this.configurePhysics()
        this.events.on('adventure-summon',this.bindSummon,this)
        this.events.once('shutdown',()=>this.events.off('adventure-summon',this.bindSummon,this))
        for (const m of session?.lobby.actors ?? session?.lobby.members ?? [{ id: "local", hero: this.pilot, slot: 1 }]) {
            const encounter = m.id === this.encounter.playerId ? this.encounter : new AdventureEncounter(this.encounter.id, m.id)
            // Only a cooperative launch passes the session, so its `shared` flag holds for the whole expedition,
            // even after the last guest leaves.
            const name = seatHero(!!session?.lobby.shared, m)!
            const u = CharacterRegistry.create(name, this, session ? encounter.id + ":" + m.id : encounter.id + ":hero")
            this.playerTeam.addCombatant(u)
            const { level } = entryProgress(saved)
            u.setAdventureLevel(level, heroFactor(level))
            const point = entryPosition(entry, m.slot, tile)
            this.spawn(u, point.x, point.y)
            if (!freeSpawn(u.body, this.geometry.floor, this.party.map(p => p.unit.body))) throw Error('Entrada ocupada')
            const p = new Participant(u, name as Pilot, encounter, this.sight, m.hero!)
            u.adventureSeat=p.seat
            if (u.bond) u.bond.seat = p.seat
            this.party.push(p)
            this.living.push(u)
            if (encounter === this.encounter) {
                this.hero = u
                this.controller = p.controller
            }
        }
        this.economy = new AdventureEconomyReplication(
            this,
            this.party,
            this.sight,
            this.settings,
            () => this.controls.clear(),
            session,
            this.roster,
        )
        this.formation = new AdventureParty(this, this.party, this.nav, this.sight, this.settings, this.economy, session)
        const definitions = MonsterRegistry.definitions()
        const reference = definitions.find((d) => d.name === "skeleton")!.challengeRating
        const sources: SourceXP[] = []
        const soundGroups = new AdventureAudioGroups()
        const plans = materialized?.encounters ?? encounters(map, this.settings, definitions)
        for (const plan of plans) {
            const group = new AdventureEnemySimulation()
            group.onSplit = clone => this.replication?.watchExtra(clone, 'lineage')
            this.groups.push(group)
            for (const member of plan.members) {
                const enemy = MonsterRegistry.create(member.name, this)
                enemy.id = this.encounter.id + ":enemy:" + member.id
                soundGroups.register(enemy,String(member.id),group)
                this.enemyTeam.add(enemy)
                const strong = definitions.find((d) => d.name === member.name)!.challengeRating > reference
                this.economy.register(enemy, member.id, strong)
                sources.push({ id: member.id, strong })
                this.spawn(enemy, member.origin.x, member.origin.y)
                enemy.disableInteractive()
                enemy.control = new AdventureEnemy(enemy, this.encounter, this.hero, this.nav, member, group, this.defenders)
            }
        }
        if (this.economy.authority) this.formation.experience.prepare(this.floor, sources)
        // Guests never roll the boss: they materialize the host's plan from the attempt.
        const boss = session && !session.host ? session.lobby.boss : floorBossPlan(saved, this.settings)
        if (!boss) throw Error("Chefe do andar ausente")
        this.expedition = new ExpeditionRuntime(this, this.settings, this.nav, this.formation, this.economy, session, this.roster, (config) => {
            this.settings = config
            if (session) {
                session.lobby.config = config
                session.restart()
            }
            this.reload()
        }, boss)
        this.lighting = new DungeonLighting(this,this.sight)
        this.fog = new DungeonFog(this, this.sight, this.rig)
        this.minimap = new DungeonMinimap(this, this.sight)
        this.minimap.objects = this.economy.world.objects
        this.minimap.recruit = this.formation.recruit
        this.marker = this.add.graphics().setDepth(-0.1)
        this.rangeRing = this.add.graphics().setDepth(rangeStyle.depth)
        this.drawnRange = undefined
        this.controls = new AdventureInput(this.game.canvas, this.encounter, this.toggle, this.restart, this.blur, () => {
            if (!this.menu && !this.loading) this.economy.toggle()
        }, () => this.economy.debugging)
        this.controls.targetAt = point => this.geometry.interaction.at(this.hero, point)
        this.inventoryHud = new AdventureInventoryHud(this,this.economy)
        this.adventureHud=new AdventureHud(this,this.controls,this.inventoryHud,this.minimap,()=>!!this.roster.saved,this.restart)
        if (session) {
            this.replication = new AdventureReplication(
                session,
                this,
                this.party,
                this.sight,
                this.release,
                () => {
                    this.loading = false
                    this.flushSave()
                    this.controls.clear()
                    this.scene.resume()
                    this.publish(true)
                },
                () => {
                    this.controls.clear()
                    this.scene.pause()
                    this.publish(true)
                },
                this.reload,
                live => this.finishRound(live),
                this.economy,
            )
            this.scene.pause()
        }
        if (this.roster.saved && this.economy.authority) {
            this.economy.restoreReturns(this.roster.saved.returns ?? [], this.roster.dismissed)
            this.roster.dismissed.length = 0
            this.formation.restore(
                this.roster.saved.members.map((m) => ({
                    ...m,
                    owner: this.party.find((p) => p.seat === m.owner)?.encounter.playerId ?? m.owner,
                })),
                capturedFloor(this.roster.saved),
            )
        } else if (this.economy.authority) this.formation.enlist(this.roster.lineup)
        let restoreActions:(()=>void)|undefined
        if(this.economy.authority){
            const state=new AdventureFloorSnapshot(this.settings,this.economy,this.sight,this.groups,this.expedition,plans)
            // Restored actors already carry their own bases. Fresh floors count the restored party once.
            if (!saved?.floor) {
                const group = this.formation.difficultyGroup()
                this.expedition.floorGroup = group
                for (const g of this.groups) for (const {actor} of g.agents) {
                    scaleEnemy(actor, this.floor, group.humans.length, group.npcs.length, false, MonsterRegistry.definition(actor.name).profile)
                    actor.refreshStats()
                    actor.health = actor.maxHealth
                    // A new floor's Cryomancer opens with its Nevasca; restored floors keep the saved mana.
                    if (actor instanceof SkeletonCryomancer) actor.mana = actor.maxMana
                }
            }
            if(saved?.guards&&!saved.floor){
                for(const p of this.formation.humans)p.unit.army?.load(saved.guards[p.seat]??[])
                for(const [i,n] of this.formation.npc)n.unit.army?.load(saved.guards[`npc:${i}`]??[])
            }
            if(saved?.floor){
                const floor=saved.floor
                state.resume(floor,this.release)
                restoreActions=()=>state.resumeActions(floor)
            }
            this.autosave=new AdventureAutosave(()=>state.save(),message=>{
                if(this.expedition.saveError===message)return
                this.expedition.saveError=message
                this.expedition.sync()
            })
            window.addEventListener('pagehide',this.flushSave)
            EventBus.on('adventure-save-exit',this.saveExit)
            this.savedChange=''
            if(!session)this.economy.sync()
        }
        this.events.on(Phaser.Scenes.Events.POST_UPDATE, this.syncIndicators)
        this.state = session && !session.host ? "idle" : "fighting"
        this.events.emit("gamestate", this.state)
        if (this.game?.events) this.audioDirector = new AudioDirector(this, {
            hero:this.hero, focus:()=>this.focus,
            isPartyHero:actor=>this.party.some(p=>p.unit===actor),
            group:(actor,victim,step)=>soundGroups.resolve(actor,victim,step),
            sees:(p,surface)=>this.sight.sees(this.focus,p,surface) || this.living.some(a=>a.active && this.sight.sees(a,p,surface)),
        })
        let resumeFlows:ReturnType<typeof restoringFlows>|undefined
        if(restoreActions){
            const resume=()=>{resumeFlows=restoringFlows(this,restoreActions)}
            if(this.audioDirector)this.audioDirector.restore(resume)
            else resume()
        }
        resumeFlows?.(this.audioDirector)
        for(const door of this.geometry.doors){
            door.onOpen=()=>this.audioDirector?.exploration.door(door,()=>
                this.living.some(u=>u.active && this.sight.door(u,door.bounds)))
        }
        this.audioDirector?.ice.sync()
        this.restoringAdventureParty = false
        this.sample()
        this.syncIndicators()
        this.events.on("preupdate", this.sample)
        this.events.once("shutdown", this.cleanup)
        this.events.once("destroy", this.cleanup)
        EventBus.on("adventure-toggle", this.toggle)
        EventBus.on("adventure-query", this.query)
        EventBus.on("dungeon-apply", this.applySettings)
        EventBus.on("dungeon-jump", this.jump)
        if(!session&&heroPreview())EventBus.on('a08-hero',this.switchPreview)
        this.publish()
        this.audioDirector?.traits.baseline(this.playerTeam.activeTraits)
        if(this.audioDirector && !this.isAdventureReplica){
            const feral=this.playerTeam.activeTraits.find(t=>t.name==="Feral" && t.activeStage)
            if(feral instanceof FeralTrait)for(const actor of this.playerTeam.getChildren())
                if(feral.isThreatened(actor))this.audioDirector.traits.enter(actor,false)
        }
        this.audioDirector?.warmWarnings([...this.expedition.plan.attacks,...new Set(this.enemyTeam.getChildren().map(u=>u.name))])
        if(this.audioDirector){
            this.audioDirector.adventureMusic=new AdventureMusic(this.settings.theme,this.hero,
                (field,count,encounter)=>this.events.emit("music-adventure",field,count,encounter),
                (...args)=>this.events.emit(themeEvent(args[0]),...args),
                (...args)=>this.events.emit("music-s25",...args))
        }
        if(this.audioDirector)
            this.dungeonAudio=new DungeonAudio(this,this.audioDirector,new DungeonAudioSources(this.layout,tile,this.settings.theme))
        if(this.dungeonAudio && !this.isAdventureReplica) for(const {unit:u} of this.party)
            this.audioDirector?.life.on(u,"move",(_actor:Creature,x?:number)=>{
                if(x!==undefined) this.dungeonAudio?.walk(u,u.x,u.y,true)
            })
        this.audioDirector?.life.on(EventBus,"game-audio-exit",()=>{
            this.dungeonAudio?.close()
            this.audioDirector?.adventureMusic?.close()
            if(this.audioDirector) this.audioDirector.adventureMusic=undefined
        })
        EventBus.emit("current-scene-ready", this)
        EventBus.emit("game-ready", this)
        if (this.confirmRestart) {
            this.confirmRestart = false
            navigateSound("uiConfirm")
        }
        this.replication?.start()
    }

    private summonSerial=0
    private bindSummon(u:Creature){
        const master=u.master!
        if (master.team === this.enemyTeam) {
            if (master === this.expedition.ruler) return this.expedition.group.adopt(u)
            if (master.control instanceof AdventureEnemy && master.name === 'skeleton_necromancer' && u.name === 'skeleton') {
                master.control.adoptGuard(u)
                this.replication?.watchExtra(u)
            } else u.destroy(true)
            return
        }
        do u.id=`summon:${++this.summonSerial}`
        while(this.playerTeam.minions.getChildren().some(v=>v!==u&&v.id===u.id))
        const ai=new AdventureCompanion(u,this.encounter,this.nav,this.summonSerial%6,this.sight)
        ai.leader=master
        if(u.name==='chichi'&&master.stance==='back')ai.decide=()=>u.withTargetUpdate()
        u.control=ai
        if(u.name!=='chichi'&&master.name!=="silvano")u.adventureCombat=new AdventureCombatState(u,()=>{})
        u.disableInteractive()
        const remove=()=>u.destroy(true)
        master.once('destroy',remove)
        u.once('destroy',()=>master.off('destroy',remove))
    }
    private spawn(unit: Creature, x: number, y: number) {
        unit.refreshStats()
        if (!unit.baseMaxMana) unit.manaLocked = true
        unit.teleportTo(x, y)
        if (!freeSpawn(unit.body, this.geometry.floor, this.geometry.walls)) throw Error(`Posição inválida: ${unit.id}`)
    }

    private buildCover() {
        const { width, height } = this.geometry.floor
        this.physics.world.setBounds(0, 0, width, height)
        this.arenaBounds = { left: 0, top: 0, right: width, bottom: height }
        this.walls = this.physics.add.staticGroup()
        this.geometry.restoreBody = r => {
            this.bodies.set(
                r,
                this.walls
                    .create(r.x + r.width / 2, r.y + r.height / 2)
                    .setDisplaySize(r.width, r.height)
                    .setVisible(false)
                    .refreshBody(),
            )
        }
        for (const r of this.geometry.walls) this.geometry.restoreBody(r)
    }
    private applySettings = (config: Config) => {
        if (this.session || !previewMode()) return
        if (this.encounter.phase !== "paused" || !valid(config)) return
        this.settings = { ...config }
        EventBus.emit('adventure-restart')
    }
    private jump = (id: number) => {
        if (this.session || !previewMode() || this.layout.rooms[id]?.role === "chefe") return
        const room = this.layout.rooms[id]
        if (this.encounter.phase !== "paused" || !room) return
        const e = bodyExtentsOf(this.hero),
            a = room.area
        const walls = [
            ...this.geometry.walls,
            ...this.enemyTeam
                .getChildren()
                .filter((u) => u.active)
                .map((u) => u.body),
        ]
        for (let j = 1; j < a.height - 1; j++)
            for (let i = 1; i < a.width - 1; i++) {
                const { x, y } = world({ x: a.x + i, y: a.y + j })
                if (!freeSpawn({ x: x - e.left, y: y - e.top, width: e.left + e.right, height: e.top + e.bottom }, this.geometry.floor, walls))
                    continue
                this.hero.teleportTo(x, y)
                this.view = undefined
                this.toggle()
                return
            }
    }

    private release = (r: Rect) => {
        this.bodies.get(r)?.destroy()
        this.bodies.delete(r)
    }
    private sample = () => {
        if (this.encounter.phase !== "playing") return
        this.living.length = 0
        for (const p of this.party) if (p.unit.active) this.living.push(p.unit)
        this.formation.tick()
        if (!this.living.length && (!this.session || this.session.host)) {
            this.finishRound()
            return
        }
        this.defenders.length = 0
        this.defenders.push(...this.living)
        for(const u of this.playerTeam.minions.getChildren())if(u.active)this.defenders.push(u)
        for (const { unit, ai } of this.formation.npc.values())
            if (unit.active && ai.leader && this.sight.sees(ai.leader, unit)) this.defenders.push(unit)
        const c = this.camera
        const frame = cameraView(
            this.focus,
            { x: this.geometry.floor.width, y: this.geometry.floor.height },
            { x: c.width, y: c.height },
            training.halfLife,
            this.combatClock.frameDeltaMs,
            this.view,
        )
        this.view = frame
        c.setZoom(frame.zoom).centerOn(frame.x + frame.width / 2, frame.y + frame.height / 2)
        this.economy.tick(this.combatClock.frameDeltaMs)
        const enabled = !this.economy.blocked && !this.loading && !this.menu && !this.session?.deadline && this.hero.active
        if (enabled) this.controls.sample(this.hero, frame)
        else {
            this.controls.clear()
            this.encounter.command = undefined
        }
        const authority = !this.session || this.session.host
        const delta = this.combatClock.frameDeltaMs
        this.replication?.before(delta)
        if (!this.loading) this.expedition.tick(delta)
        if (authority) {
            this.geometry.tick(delta, this.release)
            for (const group of this.groups) group.update(this.hero, this.session ? this.living : undefined)
        }
        if (enabled)
            this.geometry.interaction.resolve(this.hero, this.controls.cursor, this.encounter.command?.interaction, this.economy.activate, this.controls.expected)
        this.rig.update(frame, this.focus)
        if (!enabled) this.rig.hide()
        this.controller.prepare(frame, this.economy.local.pilot, !!this.session)
    }

    private reveal() {
        this.sight.update(this.focus, this.living.filter(u=>u.active&&u.health>0))
        for (const u of this.enemyTeam.getChildren(true)) {
            const visible = this.replication
                ? this.replication.visible(u) && this.living.some((a) => a.active && this.sight.sees(a, u))
                : this.sight.sees(this.hero, u)
            if (u.visible !== visible) {
                u.setVisible(visible)
                u.hud?.setVisible(visible && u.active)
            }
        }
        for (const shot of this.projectiles.getChildren())
            if (shot instanceof Phaser.GameObjects.Sprite && shot.active) shot.setVisible(this.living.some((a) => this.sight.sees(a, shot)))
    }

    // Arcade commits the sprite position in postupdate. The effective range
    // already includes any character scaling, so the ring stays at world scale.
    private syncIndicators = () => {
        this.formation.flushExperience()
        this.reveal()
        this.expedition.afterReveal()
        this.updateMusic()
        const ambient=this.dungeonAudio
        if(ambient && !this.loading){
            const phase=this.expedition.phase
            if(phase==="lost" || phase==="loading" || this.encounter.phase==="defeat") ambient.close()
            else if(this.encounter.phase==="playing"){
                if(!this.isAdventureReplica) for(const {unit:u} of this.party) ambient.walk(u,u.x,u.y)
                ambient.tick(phase==="battle" || (phase==="explore" && this.living.some(u=>u.active &&
                    (u.adventureCombat?.fighting || (this.isAdventureReplica && u.target?.visible && u.target.active)))),this.focus)
            }
        }
        if(this.autosave&&!this.loading&&this.encounter.phase==='playing'){
            const a=this.economy.authority!
            const change=`${a.revision}:${a.consumed}:${this.expedition.phase}:${this.economy.gear.consumptionCount}:${this.geometry.revision}`
            this.autosave.tick(this.combatClock.frameDeltaMs,change!==this.savedChange)
            this.savedChange=change
        }
        this.economy.world.draw(this.living)
        if(!this.loading && this.audioDirector){
            if(this.arrival){
                const {floor,attempt}=this.arrival
                this.arrival=undefined
                if(floor===this.floor && attempt===this.session?.lobby.attempt && this.encounter.phase==="playing")
                    this.audioDirector.exploration.play("descend",undefined,{priority:2})
            }
            this.audioDirector.exploration.tick(this.combatClock.nowMs)
        }
        this.formation.recruit.draw(this.living)
        this.events.emit("adventure-postphysics")
        this.replication?.after(this.combatClock.frameDeltaMs)
        this.lighting.sync()
        if (this.view) this.fog.sync(this.view, this.lighting.simplified)
        this.minimap.sync(
            this.focus,
            this.encounter.phase === "playing" && !this.inventoryHud?.opened,
            this.session ? this.living : undefined,
            this.expedition.view?.phase === "battle",
        )
        this.drawMarkers()
        const hero = this.hero
        const visible = this.encounter.phase === "playing" && hero.active && hero.health > 0
        this.rangeRing.setVisible(visible && hero.visible)
        if (!visible) return
        this.rangeRing.setPosition(hero.x, hero.y)
        const radius = hero.calculateAttackRange()
        if (radius === this.drawnRange) return
        this.drawnRange = radius
        this.rangeRing.clear().lineStyle(rangeStyle.width, rangeStyle.color, rangeStyle.alpha).strokeCircle(0, 0, radius)
    }

    private musicSpecies=()=>this.expedition.plan.monster
    private updateMusic(){
        const music=this.audioDirector?.adventureMusic
        if(!music) return
        if(this.loading || this.session?.deadline) return music.reset()
        if(this.session?.suspended) return music.pause()
        if(this.encounter.phase!=="playing") return
        const e=this.expedition
        let activity=-1
        if(!this.isAdventureReplica) for(const u of this.living)
            activity=Math.max(activity,u.adventureCombat?.lastActivity??-1)
        music.tick(audioSession.music,this.combatClock.nowMs,performance.now(),{
            phase:e.phase,revision:e.musicRevision,rage:e.furious,shop:this.economy.shopping,voting:e.voting,
            near:e.phase==="explore" && discoveredGate(e.gateBounds,tile,this.layout.width,this.sight.explored,this.focus),
        },this.musicSpecies,activity)
    }
    override update() {
        if (this.attempt) this.publish()
    }

    private drawMarkers() {
        const u = this.hero,
            t = u.target,
            cmd = this.encounter.command,
            p = this.controls.cursor
        const g = this.marker.clear()
        if (t?.active && t.visible && t.health > 0) g.lineStyle(2, 0xff7642).strokeEllipse(t.x, t.y + 10, 48, 19)
        if (cmd && (cmd.aimX || cmd.aimY)) {
            g.lineStyle(2, 0xffda88, 0.95).lineBetween(u.x + cmd.aimX * 23, u.y + cmd.aimY * 23, u.x + cmd.aimX * 37, u.y + cmd.aimY * 37)
            if (p) g.lineStyle(1, 0xffffff).strokeCircle(p.x, p.y, 6)
        }
    }

    private query = () => this.publish(true)
    private publish = (force = false) => {
        const u = this.hero
        const snapshot: AdventureView = {
            expedition: this.expedition.view,
            formation: this.formation.view,
            touch:
                u.active &&
                !this.loading &&
                !this.menu &&
                !this.session?.deadline &&
                !this.session?.suspended &&
                this.encounter.phase === "playing"
                    ? this.controls.touch
                    : undefined,
            action: this.geometry.interaction.near?.label,
            actionTarget: this.economy.blocked ? undefined : this.geometry.interaction.near,
            config: this.settings,
            preview: this.encounter.phase === "paused" ? { map: this.layout, walls: this.geometry.walls, hero: { x: u.x, y: u.y } } : undefined,
            phase: this.menu && this.encounter.phase === "playing" ? "paused" : this.encounter.phase,
            host: this.session?.host,
            group:
                this.session &&
                this.party
                    .filter((p) => this.session?.lobby.find(p.encounter.playerId))
                    .map(
                        (p) =>
                            `${characterDisplayName(p.pilot)}: ${!p.unit.active ? "morto" : !this.session?.lobby.find(p.encounter.playerId)?.online ? "desconectado" : Math.ceil(p.unit.health) + " HP"}`,
                    )
                    .join(" · "),
            notice: this.session?.deadline
                ? `Reconectando à aventura · ${Math.ceil((this.session.deadline - Date.now()) / 1000)} s`
                : this.loading
                  ? "Aguardando o grupo…"
                  : this.session?.suspended
                    ? "Aventura suspensa pelo anfitrião"
                    : this.focus !== u
                      ? `Observando ${characterDisplayName(this.focus.name)}`
                      : "",
            hero: this.pilot,
            hp: Math.max(0, Math.ceil(u.health)),
            max: Math.ceil(u.maxHealth),
            shield: Math.ceil(u.shield),
            mana: Math.floor(u.getCurrentResourceValue()),
            capacity: u.getCurrentResourceMax(),
            ability: u.abilityName,
            remaining: this.enemyTeam.countActive(),
        }
        for (const k in snapshot) {
            const key = k as keyof AdventureView
            if (force || snapshot[key] !== this.previous?.[key]) {
                this.previous = snapshot
                EventBus.emit("adventure-view", snapshot)
                break
            }
        }
    }
    // D5 (19/12/2026): Esc is local. Only hiding the host tab suspends the world.
    private blur = () => {
        this.flushSave()
        if (!this.session) {
            if (this.encounter.phase === "playing") {
                if (this.economy.blocked) this.economy.toggle()
                this.toggle(false)
            }
            return
        }
        this.encounter.command = undefined
        this.hero.stopMoving()
        if (document.hidden && this.session?.host && this.encounter.phase === "playing") {
            this.menu = true
            this.replication?.suspend(true)
        }
    }
    private toggle = (audible = true) => {
        this.flushSave()
        if (this.economy.blocked) return this.economy.toggle()
        if (this.session) {
            if (this.loading || this.encounter.phase !== "playing") return
            this.menu = !this.menu
            if (audible) navigateSound(this.menu ? "uiOpen" : "uiClose")
            this.controls.clear()
            this.hero.stopMoving()
            this.encounter.command = undefined
            if (!this.menu && this.session.host && this.session.suspended) this.replication?.suspend(false)
            this.publish(true)
            return
        }
        if (this.state !== "fighting") return
        this.controls.clear()
        this.hero.stopMoving()
        this.encounter.toggle()
        this.syncIndicators()
        if (this.encounter.phase === "paused") {
            this.rig.hide()
            this.scene.pause()
        } else this.scene.resume()
        if (audible) navigateSound(this.encounter.phase === "paused" ? "uiOpen" : "uiClose")
        this.publish()
    }
    override finishRound(live = !this.isAdventureReplica) {
        if (this.encounter.phase !== "playing" || this.party.some((p) => p.unit.active||p.unit.adventureCombat?.revival)) return
        this.living.length = 0
        this.menu = false
        this.autosave?.cancel()
        this.expedition.defeat()
        this.dungeonAudio?.close()
        if (live) this.audioDirector?.terminal(this.party)
        else this.audioDirector?.suppressedResult("restore")
        this.audioDirector?.adventureMusic?.close()
        this.loading = false
        this.replication?.finish()
        this.rig.hide()
        this.state = "idle"
        this.encounter.finish(this.hero.active)
        this.syncIndicators()
        this.controls.clear()
        // A lethal cast can still construct its area FX after takeDamage returns.
        // Finish the current call stack before releasing effects and pausing.
        const attempt = this.encounter
        queueMicrotask(() => {
            if (this.sceneBindingsDisposed || attempt !== this.encounter) return
            this.changeState("idle")
            this.disposeRoundResources()
            this.scene.pause()
            this.publish()
        })
    }
    private switchPreview=(name:Pilot)=>{
        if(this.session||this.sceneBindingsDisposed||this.loading||this.encounter.phase!=='playing'||!pilots.includes(name))return
        this.pilot=name
        this.newAttempt()
    }
    private confirmRestart = false
    private restart = () => {
        if ((!this.menu && !this.economy.debugging && this.encounter.phase === "playing") || this.sceneBindingsDisposed || (this.session && !this.session.host)) return
        const audible = !this.economy.debugging
        this.newAttempt()
        this.confirmRestart = audible
    }
    private newAttempt(){
        if (this.roster.saved) {
            new AdventurePersistence(ItemRegistry).write(this.roster.saved)
        }
        this.autosave?.cancel()
        const lineup = this.roster.lineup
        this.roster = new AdventureRoster()
        // Starting over keeps the NPCs chosen in the lobby; recruits and replacements belong to the run that ended.
        this.roster.lineup = lineup
        this.settings = { ...this.settings, floor: 1 }
        if (this.session) {
            this.session.roster = this.roster
            this.session.lobby.config = this.settings
            this.session.restart()
        }
        this.reload()
    }
    private arrival?:{floor:number;attempt?:string}
    private floorAttempt?:string
    private reload = () => {
        if (this.session) this.settings = this.session.lobby.config
        const attempt=this.session?.lobby.attempt
        const floor=this.settings.floor
        const descending=this.expedition.destination===floor && floor===this.floor+1 && (!this.session || attempt!==this.floorAttempt)
        this.cleanup()
        if(descending)this.arrival={floor,attempt}
        this.scene.restart()
    }
    private advanceCombat = () => {
        if (this.state !== 'fighting') return
        if(!this.isAdventureReplica)for(const hero of this.playerTeam.getChildren()){
            hero.bond?.explore(this.expedition.phase==="battle",this.economy.gear)
            hero.army?.explore(this.expedition.phase==="battle")
        }
        for (const u of this.playerTeam.getChildren(true)) {
            const state = u.adventureCombat
            if (!state) continue
            if (state.revival && state.revival <= this.combatClock.nowMs) u.emit('adventure-revive')
            state.advance()
            state.resolveRecasts(this.combatClock.nowMs)
        }
    }
    private cleanup = () => {
        this.dungeonAudio?.close()
        this.dungeonAudio=undefined
        this.arrival=undefined
        for(const door of this.geometry.doors)door.onOpen=undefined
        this.audioDirector?.dispose()
        this.audioDirector=undefined
        this.autosave?.cancel()
        this.autosave=undefined
        window.removeEventListener('pagehide',this.flushSave)
        EventBus.off('adventure-save-exit',this.saveExit)
        this.events.off('preupdate', this.advanceCombat)
        this.expedition.dispose()
        this.formation.dispose()
        this.defenders.length = 0
        this.adventureHud?.dispose()
        this.adventureHud=undefined
        this.inventoryHud?.dispose()
        this.inventoryHud = undefined
        this.economy.dispose()
        this.replication?.dispose()
        this.replication = undefined
        this.party.length = this.living.length = 0
        this.state = "idle"
        clearDamagePool(this)
        this.controls.dispose()
        this.groups.length = 0
        this.lighting.dispose()
        this.fog.dispose()
        this.cathedralFloor=undefined
        this.minimap.dispose()
        this.marker.destroy()
        this.rig.dispose()
        this.bodies.clear()
        EventBus.off("dungeon-apply", this.applySettings)
        EventBus.off("dungeon-jump", this.jump)
        EventBus.off('a08-hero',this.switchPreview)
        this.events.off("preupdate", this.sample)
        this.events.off(Phaser.Scenes.Events.POST_UPDATE, this.syncIndicators)
        this.rangeRing.destroy()
        this.events.off("shutdown", this.cleanup)
        this.events.off("destroy", this.cleanup)
        EventBus.off("adventure-toggle", this.toggle)
        EventBus.off("adventure-query", this.query)
        this.disposeSceneBindings()
    }
}
import { AdventureLifeTide } from '../systems/Adventure/Heroes/AdventureLifeTide'
