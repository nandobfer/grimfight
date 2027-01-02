import {captureBlades,restoreBlades,type BladeSnapshot} from "../../../fx/KiridoFx"
import { Abel } from "../../../creature/classes/Abel"
import { AdventureFallenLegion } from './AdventureFallenLegion'
import Phaser from "phaser"
import { DivineFervor } from "../../../objects/StatusEffect/DivineFervor"
import { replicaFervor, type FervorState } from "../../../objects/StatusEffect/FervorState"
import { wireWarning } from "../../Audio/TempleAbyssAudio"
import { nativeStrike } from "../../Audio/TempleAbyssAudioCatalog"
import { lairCommon } from "../../MonsterAttacks/DragonStrike"
import { AdventureFireAudio } from "./AdventureFireAudio"
import { AdventureFrostForestAudio } from "./AdventureFrostForestAudio"
import type { Strike } from '../Expedition/AdventureStrike'
import type { ExpeditionRuntime } from '../Expedition/ExpeditionRuntime'
import {AdventureA10Events} from './AdventureA10Events'
import { AdventureUrielEffects } from "./AdventureUrielEffects"
import type { Game } from "../../../scenes/Game"
import type { Creature } from "../../../creature/Creature"
import { Character } from "../../../creature/character/Character"
import { Remulo } from "../../../creature/classes/Remulo"
import { characterDisplayName } from "../../../creature/CharacterDisplayName"
import { AdventureCombatEvents, stateFrequency, type Shot } from "./AdventureCombatEvents"
import type { AdventureSession } from "./AdventureSession"
import type { AdventureCommand, Point, Pilot, Rect } from "../AdventureTypes"
import { AdventureEncounter } from "../AdventureEncounter"
import { AdventureController, velocity } from "../AdventureController"
import { cameraView } from "../AdventureProjection"
import { training } from "../AdventureTypes"
import { fogSize, type DungeonVisibility } from "../Dungeon/DungeonVisibility"
import { validSurface } from "../Dungeon/DungeonSurfaceMask"
import { commandValid } from "./AdventureLobby"
import { AdventurePrediction, Sequence } from "./AdventurePrediction"
import type { Packet } from "./WebRtcTransport"
import { MonsterRegistry } from "../../../creature/monsters/MonsterRegistry"

// Boss halves and summons join after the spawn barrier. Their transport indices start past
// every companion serial, so they never shift a fixed actor or collide with a recruit.
const extraBase = 100001
type Extra = [number, string, string, "lineage" | "minion", number]

export class Participant {
    epoch = 0
    controller: AdventureController
    screen = { x: 1366, y: 768 }
    last = 0
    ack = 0
    view?: Rect
    constructor(
        readonly unit: Creature,
        readonly pilot: Pilot,
        readonly encounter: AdventureEncounter,
        sight: DungeonVisibility,
        readonly seat: Pilot,
    ) {
        this.controller = new AdventureController(unit, encounter, sight.geo)
        unit.control = this.controller
    }
}
type Actor = [
    number,
    number,
    number,
    number,
    number,
    number,
    string,
    number,
    boolean,
    number,
    boolean,
    number,
    Creature["facing"],
    number?,
    number?,
    number?,
    (ReturnType<Abel["replica"]> | boolean)?,
]
type Frame = {
    silk?:SilkFrame[]
    assimilated?:number[]
    dual?:number[]
    blades?:[number,BladeSnapshot][]
    fervor?:[number,FervorState][]
    vortices?:number[]
    suction?:Record<number,ReturnType<Remulo["suctionState"]>>
    essences?:Record<number,ReturnType<Remulo["assimilationState"]>>
    sentAt?:number
    floor?:number
    fire?:unknown
    binds?:ReturnType<AdventureFrostForestAudio["capture"]>
    risks?: [number,Creature['webbed'],boolean,Strike?][]
    bases?: [number,number,number][]
    groups?: ReturnType<ExpeditionRuntime['groups']>
    special?:ReturnType<AdventureA10Events['capture']>
    solar?:ReturnType<AdventureUrielEffects["capture"]>
    extras?: Extra[]
    forms?:[number,string,Creature['resourceType'],number,number,number,Creature['stance']][]
    companions?: [number, string, number][]
    seq: number
    actors: Actor[]
    doors: number[]
    shots: Shot[]
    techniques?:ReturnType<AdventureCombatEvents["bindings"]>
    stuns?:[number,number][]
    legions?:ReturnType<AdventureFallenLegion["capture"]>
    barriers?:ReturnType<AdventureCombatEvents["captureBarriers"]>
    ice?: import("../../Audio/IceLightningAudio").IceFrame[]
    feral?: import("../../Audio/TraitAudio").FeralFrame[]
    lines?:Line[]
    halt: boolean
    end: boolean
    liveEnd?: boolean
    finalImpact?: AdventureCombatEvents["finalImpact"]
    full: boolean
}
const frequency = { command: 30, state: stateFrequency }

import {AdventureSilk,type SilkFrame} from "./AdventureSilk"
export class AdventureReplication {
    private readonly silk=new AdventureSilk()
    private fire:AdventureFireAudio
    private forest:AdventureFrostForestAudio
    readonly special:AdventureA10Events
    private readonly solar:AdventureUrielEffects
    private actors: Creature[]
    private base: number
    private readonly spawnSignature:string
    private targets = new Map<Phaser.GameObjects.Sprite, Point>()
    private legions=new AdventureFallenLegion()
    private combat: AdventureCombatEvents
    private activated = new Set<number>()
    private observed = new Set<Creature>()
    private tick = 0
    private audioFrame = 0
    private iceFrame: Frame["ice"]
    private feralFrame: Frame["feral"]
    private beamFrame?:NonNullable<Frame["special"]>["beams"]
    private frames = new Sequence()
    private transitions = new Sequence()
    private prediction = new AdventurePrediction()
    private sent = 0
    private dirty = new Set<number>()
    private ready = false
    private ended = false
    private elapsed = 0
    private labels = new Map<Participant, Phaser.GameObjects.Text>()
    private extras = new Map<number, Extra>()
    private extraSerial = 0
    constructor(
        private session: AdventureSession,
        private game: Game,
        private party: Participant[],
        private sight: DungeonVisibility,
        private release: (r: Rect) => void,
        private resume: () => void,
        private pause: () => void,
        private restart: () => void,
        private defeat: (live?: boolean) => void,
        private economy: import("./AdventureEconomyReplication").AdventureEconomyReplication,
    ) {
        this.actors = [...party.map((p) => p.unit), ...game.enemyTeam.getChildren()]
        if(session.host)game.events.on("silk-pulse",this.silk.pulse)
        this.special=new AdventureA10Events(game,this.actors, point =>
            this.party.some(({unit}) => unit.active && unit.health > 0 && sight.sees(unit, point)))
        this.solar=new AdventureUrielEffects(this.actors)
        if(!session.host)game.events.on("adventure-postphysics",this.solar.sync)
        this.fire=new AdventureFireAudio(game,session,this.actors)
        this.forest=new AdventureFrostForestAudio(game,session,this.actors)
        this.base = this.actors.length
        this.spawnSignature=JSON.stringify(this.actors.map(a=>[a.name,a.x,a.y]))
        if (economy.formation)
            economy.formation.register = (serial, u) => {
                const index = this.base + serial
                if (u) {
                    this.actors[index] = u
                    this.combat.watch(index, u)
                } else {
                    this.targets.delete(this.actors[index])
                    delete this.actors[index]
                }
            }
        for (const p of party)
            if (p.encounter.playerId !== session.id)
                this.labels.set(
                    p,
                    game.add
                        .text(0, 0, `J${session.lobby.find(p.encounter.playerId)?.slot} · ${characterDisplayName(p.unit.name)}`, {
                            font: "bold 10px sans-serif",
                            color: "#99f7ff",
                            stroke: "#120d18",
                            strokeThickness: 3,
                        })
                        .setOrigin(0.5)
                        .setDepth(11000),
                )
        this.combat = new AdventureCombatEvents(game, session, this.actors, this.targets, (i) => sight.geo.doors[i]?.activate(), () => this.tick + 1,
            (id,owner,terminal,recent,removedOnly)=>{
                const master=this.actors[owner]
                const registered=this.party.some(p=>p.unit===master) ||
                    this.economy.formation?.npc.get(owner-this.base)?.unit===master
                return !!master && registered && this.special.summonAudible(id,owner,terminal,recent,removedOnly)
            }, id => this.special.minions.get(id)?.sprite)
        const group = economy.expedition?.group
        if (group && session.host) {
            group.onJoin = (u) => {
                if (u !== group.king) this.watchExtra(u,group.lineage.includes(u) ? "lineage" : "minion")
            }
        }
        if (!session.host)
            for (const u of this.actors) {
                u.anims.stop()
                u.body.enable = u === this.local.unit
            }
        session.onPacket = this.receive
        session.changed = () => {
            if (session.deadline) {
                this.economy.disconnect(this.local)
                this.ready = false
                this.combat.resetAudio()
                this.fire.reset()
                this.forest.receive()
                this.iceFrame=undefined
                this.feralFrame=undefined
                if(!this.session.host)this.game.audioDirector?.traits?.clear()
                if(!this.session.host) this.game.audioDirector?.ice?.clear()
                this.game.audioDirector?.adventureMusic?.reset()
                this.game.audioDirector?.exploration?.clear()
                if(this.economy.expedition)this.economy.expedition.destination=undefined
                this.game.dungeonAudio?.resetSteps()
                this.special.resetSummonAudio()
                this.local.unit.stopMoving()
                this.prediction.reset()
            }
            this.prune()
        }
    }
    get local() {
        return this.party.find((p) => p.encounter.playerId === this.session.id)!
    }
    watchExtra(u: Creature, kind: Extra[3] = "minion") {
        if (!this.session.host) return
        const index = this.base + extraBase + this.extraSerial++
        this.actors[index] = u
        this.extras.set(index, [index, u.name, u.id, kind, u.baseScale])
        this.combat.watch(index, u)
        u.once("destroy", () => this.drop(index))
    }
    private drop(index: number) {
        const u = this.actors[index]
        if (u) this.targets.delete(u)
        delete this.actors[index]
        this.extras.delete(index)
    }
    /** Guests mirror the host's boss halves and summons: only presentation, never simulation. */
    private reconcile(rows: unknown) {
        if (!Array.isArray(rows)) return
        const king = this.economy.expedition?.ruler
        const listed = new Set<number>()
        for (const row of rows) {
            if (!Array.isArray(row) || row.length !== 5) continue
            const [index, name, id, kind, scale] = row as Extra
            const guard = typeof id === 'string' && /^guard:(\d+:\d+):[12]$/.exec(id)
            const half = typeof id === 'string' && /^half:(\d+:\d+):[1-9]\d*$/.exec(id)
            const master = guard ? this.actors.find(a=>a?.name==='skeleton_necromancer' && a.id.endsWith(':enemy:'+guard[1])) : king
            if (!Number.isInteger(index) || index < this.base + extraBase || typeof id !== "string" ||
                (half ? name !== 'slime' || kind !== 'lineage' || !this.actors.some(a=>a?.name==='slime' && a.id.endsWith(':enemy:'+half[1])) :
                 guard ? !master || kind !== 'minion' || name !== 'skeleton' : !/^king:(slime|summon):\d+$/.test(id)) ||
                !MonsterRegistry.names().includes(name) || !Number.isFinite(scale) || scale <= 0 || !["lineage", "minion"].includes(kind)) continue
            listed.add(index)
            const known = this.actors[index]
            if (known?.id === id && known.name === name) {
                if (kind === 'lineage' && known.baseScale !== scale) {
                    known.baseScale = scale
                    known.setScale(scale)
                    known.hud?.placeAbove(30 * scale, 40 * scale)
                }
                continue
            }
            if (known) {
                known.destroy(true)
                this.drop(index)
            }
            const u = MonsterRegistry.create(name, this.game)
            u.id = id
            if (kind === "lineage") this.game.enemyTeam.add(u)
            else {
                u.master = master
                this.game.enemyTeam.minions.add(u)
            }
            u.baseScale = scale
            u.refreshStats()
            u.setScale(scale)
            u.disableInteractive()
            u.anims.stop()
            u.body.enable = false
            if (kind === "lineage") u.hud?.placeAbove(30 * scale, 40 * scale)
            if (!half && king?.tintTopLeft !== 0xffffff && king?.isTinted) u.setTint(king.tintTopLeft)
            this.actors[index] = u
            this.extras.set(index, row as Extra)
            u.once("destroy", () => this.drop(index))
        }
        for (const index of [...this.extras.keys()]) if (!listed.has(index)) this.actors[index]?.destroy(true)
    }
    start() {
        const { map } = this.sight.geo
        let hash = 0
        for (const x of map.cells) hash = Math.imul(hash ^ x, 16777619)
        // Companions arrive with the first reliable economy snapshot, after this barrier.
        // The boss composition joins the barrier: species, rotation order and title must agree.
        const boss = this.economy.expedition?.plan
        for (const c of JSON.stringify([this.session.lobby.config,map.doors,map.treasure,this.economy.layout,this.spawnSignature,boss && [boss.monster,boss.attacks,boss.title]]))
            hash = Math.imul(hash ^ c.charCodeAt(0), 16777619)
        this.prune()
        this.session.spawned(String(hash))
    }
    private prune() {
        for (const p of this.party) {
            const m = this.session.lobby.find(p.encounter.playerId)
            if (!m?.online) {
                this.economy.disconnect(p, !m)
                p.encounter.command = undefined
                p.unit.stopMoving()
            }
            if (!m) {
                p.unit.active = false
                p.unit.body.enable = false
                p.unit.setVisible(false)
                p.unit.hud?.setVisible(false)
            }
        }
        if (this.session.host && !this.party.some((p) => p.unit.active||p.unit.adventureCombat?.revival)) this.defeat()
    }
    visible(u: Creature) {
        return this.session.host || this.observed.has(u)
    }
    private receive = (id: string, msg: Packet, fast: boolean) => {
        const { kind, data } = msg,
            s = this.session
        if (s.host) {
            if (id === "host" && kind === "sync") {
                const to = typeof data === "string" ? data : undefined
                this.ready = true
                this.memory(true, to)
                this.economy.expedition?.sync(to, undefined, true, "restore")
                this.economy.sync(to)
                this.snapshot(true, to)
                if (!to && !s.suspended && !this.ended) this.resume()
                return
            }
            if (!this.ready || this.ended || s.suspended) return
            if (!fast && kind === "vote") return this.economy.expedition?.vote(id, data)
            if (!fast && kind === "economy") return this.economy.receive(id, kind, data)
            const p = this.party.find((m) => m.encounter.playerId === id)
            if (!p?.unit.active || !Array.isArray(data) || p.controller.browsing || data[3] !== p.epoch) return
            const [c, w, h] = data as [AdventureCommand, number, number]
            if (!commandValid(c, id, s.lobby.attempt) || ![w, h].every((n) => Number.isFinite(n) && n > 0 && n <= 16384)) return
            if (kind === "input" && fast && c.sequence > p.ack) {
                p.encounter.submit(c)
                p.screen = { x: w, y: h }
                p.last = performance.now()
            }
            return
        }
        if (kind === 'boss-bases' && !fast && this.economy.expedition) {
            const entry = data as { group: ExpeditionRuntime['bossGroup']; bases: [number,number,number] }
            if (entry && this.applyBases(this.economy.expedition.ruler,entry.bases)) this.economy.expedition.bossGroup = entry.group
            return
        }
        if (kind === "expedition" && !fast) return this.economy.expedition?.apply(data)
        if (kind === 'common-impact' && !fast) return this.economy.expedition?.applyCommonImpact(data)
        if (kind === "economy-state" && !fast) {
            const epoch = this.local.epoch
            this.economy.receive(id, kind, data)
            if (epoch !== this.local.epoch) {
                this.prediction.reset()
                this.game.dungeonAudio?.resetSteps()
            }
            return
        }
        if (kind === "start") return this.restart()
        if (kind === "reset-memory" && !fast) return this.sight.clearMemory()
        if (kind === "memory" && !fast && Array.isArray(data)) {
            for (const a of data) {
                if (!validSurface(a, this.sight.explored.length)) continue
                const k = a[0]
                this.sight.explored[k] = 1
                this.sight.floorMemory.set(a.slice(1, 1 + fogSize), k * fogSize)
                this.sight.faceMemory.set(a.slice(1 + fogSize), k * fogSize)
                this.sight.changes.push(k)
            }
            this.sight.revision++
            return
        }
        if (kind === "combat" && this.ready && !fast) this.combat.receive(data)
        if (kind === "fire" && id==="host" && this.ready && !fast && !s.suspended && !this.ended)this.fire.receive(data)
        if (kind === "frame") this.apply(data as Frame, fast)
    }
    private memory(full: boolean, to?: string) {
        const rows: number[][] = []
        const { explored, floorMemory } = this.sight
        const add = (k: number) => {
            const offset = k * fogSize
            rows.push([k, ...floorMemory.subarray(offset, offset + fogSize), ...this.sight.faceMemory.subarray(offset, offset + fogSize)])
            if (rows.length === 32) {
                this.session.send("memory", rows, false, to)
                rows.length = 0
            }
        }
        if (full) {
            this.session.send("reset-memory", null, false, to)
            for (let i = 0; i < explored.length; i++) if (explored[i]) add(i)
        } else for (const i of this.dirty) add(i)
        if (rows.length) this.session.send("memory", rows, false, to)
        if (!to) this.dirty.clear()
    }
    private applyBases(u: Creature, values: number[]) {
        if (!Array.isArray(values) || values.length !== 3 || !values.every(Number.isFinite) || values[0] <= 0) return false
        const [hp,ad,ap] = values
        if (u.baseMaxHealth !== hp || u.baseAttackDamage !== ad || u.baseAbilityPower !== ap) {
            // A faster combat frame may already have applied wounds, shields or death.
            u.maxHealth = hp
            u.addStatValue('attackDamage', ad - u.baseAttackDamage)
            u.addStatValue('abilityPower', ap - u.baseAbilityPower)
            u.baseMaxHealth = hp
            u.baseAttackDamage = ad
            u.baseAbilityPower = ap
        }
        return true
    }
    private snapshot(full: boolean, to?: string, liveEnd?: boolean) {
        const hit = this.combat.finalImpact
        const finalImpact = liveEnd && hit?.world===this.tick+1 ? hit : undefined
        const actors: Actor[] = [],
            shots = this.combat.capture(full)
        this.actors.forEach((u, i) => {
            const extra = this.extras.get(i)
            if (extra?.[3] === 'lineage') extra[4] = u.baseScale
            if (i >= this.party.length && !u.visible && u.active && u.name !== "cassio") {
                // Post-update hides all enemies once the last hero dies. Recheck
                // only the already announced attacker against the final geometry.
                const victim = this.combat.finalVictim
                if (i!==finalImpact?.index || !victim || !this.sight.sees(victim,u)) return
            }
            actors.push([
                i,
                u.x,
                u.y,
                u.health,
                u.shield,
                u.mana,
                u.frame.name,
                u.rotation,
                u.active,
                u.target ? this.actors.indexOf(u.target) : -1,
                u.rooted || movementBlocked(u) || AdventureFallenLegion.commands(u),
                this.party[i]?.ack ?? 0,
                u.facing,
            ])
            actors[actors.length - 1].push(u.maxHealth, u.maxMana, u.scale)
            if (u instanceof Abel) actors[actors.length - 1].push(u.replica())
            else if (u.name === "cassio") actors[actors.length - 1].push(!u.visible && u.active)
        })
        const risks:NonNullable<Frame['risks']>=[]
        const fervor:NonNullable<Frame["fervor"]>=[]
        for(const [i] of actors){
            const u=this.actors[i]
            const state=u.active && u.visible && DivineFervor.current(u)?.snapshot()
            if(state)fervor.push([i,state])
            if(u.control?.warning||u.webbed||u.rooted)risks.push([i,u.webbed,u.rooted,wireWarning(u.control?.warning)])
        }
        const frame: Frame = {
            sentAt:performance.now(),floor:this.game.floor,
            stuns:this.ended?[]:this.legions.captureStuns(this.actors),
            legions:this.ended?[]:this.legions.capture(this.actors),
            barriers:full && !this.ended ? this.combat.captureBarriers() : undefined,
            fire:this.fire.capture(full?"sync":"update"),
            binds:this.forest.capture(),
            bases: full ? this.actors.slice(this.party.length,this.base).map(u => [u.baseMaxHealth,u.baseAttackDamage,u.baseAbilityPower]) : undefined,
            groups: full ? this.economy.expedition?.groups() : undefined,
            risks,
            silk:this.ended?undefined:this.silk.capture(this.actors,actors.map(row=>row[0]),full),
            assimilated:actors.flatMap(([i])=>this.actors[i].army?.form.bonus?[i]:[]),
            dual:actors.flatMap(([i])=>this.actors[i].name==="kirido" && this.actors[i].texture.key==="kirido_dual"?[i]:[]),
            blades:full && !this.ended ? actors.filter(([i])=>this.actors[i].name==="kirido" && this.actors[i].active)
                .map(([i])=>[i,captureBlades(this.actors[i])]) : undefined,
            fervor:fervor.length?fervor:undefined,
            vortices:this.actors.flatMap((u,i)=>u instanceof Remulo&&u.devouring&&u.visible?[i]:[]),
            suction:Object.fromEntries(this.actors.flatMap((u,i)=>u instanceof Remulo&&u.visible?[[i,u.suctionState()] as const]:[])),
            essences:Object.fromEntries(this.actors.flatMap((u,i)=>u instanceof Remulo&&u.visible?[[i,u.assimilationState()] as const]:[])),
            special:this.special.capture(),
            solar:this.solar.capture(),
            extras: [...this.extras.values()],
            forms:this.actors.flatMap((u,i)=>u.stance||u.name==='saulo'?[[i,u.texture.key,u.resourceType,u.getCurrentResourceValue(),u.getCurrentResourceMax(),u.speed,u.stance]]:[]),
            companions: Array.from(this.economy.formation?.npc ?? [], ([k, n]) => [
                k,
                n.ai.state,
                n.ai.leader ? this.actors.indexOf(n.ai.leader) : -1,
            ]),
            seq: ++this.tick,
            actors,
            shots,
            techniques:this.combat.bindings(),
            ice: this.game.audioDirector?.ice?.capture(this.actors),
            feral: this.game.audioDirector?.traits?.capture(this.actors),
            lines:linesOf(this.game),
            doors: this.sight.geo.doors.map((d) => d.elapsed),
            end: this.ended,
            liveEnd,
            finalImpact,
            halt: this.session.suspended,
            full,
        }
        this.session.send("frame", frame, !full, to)
    }
    private apply(f: Frame, fast: boolean) {
        if (
            !f ||
            (f.floor!==undefined && f.floor!==this.game.floor) ||
            f.full !== !fast ||
            (!this.ready && fast) ||
            !Array.isArray(f.actors) ||
            !Array.isArray(f.shots) ||
            !Array.isArray(f.doors) ||
            f.doors.length !== this.sight.geo.doors.length ||
            (f.full && (typeof f.halt !== "boolean" || typeof f.end !== "boolean" || !this.transitions.accept(f.seq)))
        )
            return
        if (f.full && Array.isArray(f.bases) && f.bases.length === this.base - this.party.length) {
            f.bases.forEach((values,i) => this.applyBases(this.actors[this.party.length+i], values))
            if (this.economy.expedition) {
                this.economy.expedition.floorGroup = f.groups?.floorGroup
                this.economy.expedition.bossGroup = f.groups?.bossGroup
            }
        }
        // A state packet can overtake control. Never rewind movement to apply a transition.
        if(f.full && f.seq>this.audioFrame) this.combat.resetLayers()
        if (this.frames.accept(f.seq)) {
            this.applyWorld(f)
            this.forest.receive(f.end||f.halt?undefined:f.binds)
            if(!f.end && !f.halt)this.fire.receive(f.fire)
            this.audioFrame = f.seq
            this.combat.noteAudioFrame(f.seq)
        }
        if (f.full) {
            if (f.end && f.liveEnd===true && !f.halt && this.ready && !this.ended &&
                this.audioFrame===f.seq && f.finalImpact && this.party.every(p=>this.observed.has(p.unit) && !p.unit.active))
                this.combat.finishAudio(f.seq,this.observed,f.finalImpact)
            else this.combat.resetAudio(f.seq, f.end, false)
            // ExpeditionRuntime already reconciled the boss phase on the reliable channel.
            // A lost connection clears ready before any restoration frame arrives.
            const phase=this.economy?.expedition?.phase
            const continuous=this.ready && !f.end &&
                (this.session.suspended!==f.halt || phase==="battle" || phase==="won")
            if(!continuous) this.game.audioDirector?.adventureMusic?.reset()
            if(f.barriers && !f.end && !f.halt)this.combat.restoreBarriers(f.barriers)
            this.special.resetSummonAudio()
            this.ready = true
            this.session.suspended = f.halt
            if(f.end || f.halt)this.fire.reset()
            if (f.end) this.defeat(f.liveEnd === true)
            else if (f.halt) this.pause()
            else this.resume()
        }
    }
    private applyWorld(f: Frame) {
        if(f.full) this.game.dungeonAudio?.resetSteps()
        const native=this.economy.expedition?.nativeAudio
        if(f.full || f.end || f.halt) native?.clear(f.sentAt)
        const geo = this.sight.geo
        geo.applyDoors(f.doors, this.release,this.ready && !f.full && !f.halt && !f.end)
        this.observed.clear()
        if (f.full) {
            this.prediction.reset()
            this.targets.clear()
        }
        if (!this.session.host) this.reconcile(f.extras)
        if (Array.isArray(f.companions))
            for (const row of f.companions) {
                if (!Array.isArray(row)) continue
                const n = this.economy.formation?.npc.get(row[0])
                if (n && typeof row[1] === "string") {
                    n.ai.state = row[1]
                    n.ai.leader = this.party[row[2]]?.unit
                }
            }
        if(Array.isArray(f.forms))for(const row of f.forms){
            if(!Array.isArray(row))continue
            const [index,texture,type,value,max,speed,stance]=row,u=this.actors[index]
            if(!u||![value,max,speed].every(Number.isFinite)||!['mana','energy','rage'].includes(type))continue
            if(['front','middle','back'].includes(stance??''))u.stance=stance
            u.speed=speed
            if(u.name==='luna'){
                u.onPlacementChange()
                u.speed=speed
                u.mana=value
                u.maxMana=max
                continue
            }
            if(u.name!=='helyna')continue
            if(this.game.textures.exists(texture)&&u.texture.key!==texture)u.setTexture(texture)
            if(type==='energy'){u.energy=value;u.maxEnergy=max}
            if(type==='rage'){u.rage=value;u.maxRage=max}
            if(type!==u.resourceType)u.setResourceType(type)
        }
        for (const a of f.actors) {
            if (!Array.isArray(a) || (a.length !== 16 && a.length !== 17)) continue
            const [i, x, y, hp, shield, mana, frame, rotation, alive, target, blocked, ack, facing, maxHealth, maxMana, scale] = a,
                u = this.actors[i]
            if (
                !Number.isInteger(i) ||
                !u ||
                (a.length === 17) !== (u instanceof Abel || u.name === "cassio") ||
                (u.name === "cassio" && typeof a[16] !== "boolean") ||
                ![x, y, hp, shield, mana, rotation].every(Number.isFinite) ||
                typeof alive !== "boolean" ||
                typeof frame !== "string" ||
                !u.texture.has(frame) ||
                !Number.isInteger(target)
            )
                continue
            {
                if (
                    maxHealth === undefined ||
                    maxMana === undefined ||
                    scale === undefined ||
                    scale <= 0 ||
                    !Number.isFinite(maxHealth) ||
                    !Number.isFinite(maxMana) ||
                    !Number.isFinite(scale)
                )
                    continue
                if (u instanceof Abel && (!a[16] || typeof a[16] !== "object" || !u.acceptReplica(a[16], alive))) continue
                u.maxHealth = maxHealth
                u.maxMana = maxMana
                if (u.scale !== scale) u.scale = scale
                if (u.name === 'slime' && u.baseScale !== scale) {
                    u.baseScale = scale
                    u.hud?.placeAbove(30 * scale, 40 * scale)
                }
            }
            this.observed.add(u)
            const risk=f.risks?.find(r=>r[0]===i)
            if(u.control)u.control.warning=risk?.[3]
            if(native && (nativeStrike(u.name) || lairCommon(u.name)) && !f.end && !f.halt && f.floor===this.game.floor && Number.isFinite(f.sentAt))
                native.observe(u,risk?.[3],f.full,this.session.hostAge(f.sentAt))
            u.webbed=!!risk?.[1]
            u.rooted=!!risk?.[2]
            u.health = hp
            u.shield = shield
            u.mana = mana
            u.target = this.actors[target]
            u.facing = facing
            u.anims.stop()
            if(u.name==='serginho'){
                const texture=alive&&hp>0&&f.floor===this.game.floor&&Array.isArray(f.assimilated)&&f.assimilated.includes(i)?'serginho_assimilated':'serginho'
                if(u.texture.key!==texture)u.setTexture(texture,u.frame.name,false,false)
            }
            if(u.name==="kirido"){
                const texture=alive && hp>0 && Array.isArray(f.dual) && f.dual.includes(i)?"kirido_dual":"kirido"
                if(u.texture.key!==texture)u.setTexture(texture,frame)
            }
            if(u.name==="godric"){
                const phase=replicaFervor(f.fervor,i,alive && hp>0 && f.floor===this.game.floor)
                u.casting=phase==="prayer"
                const texture=phase==="active"?"godric_fervor":"godric"
                if(u.texture.key!==texture)u.setTexture(texture,frame)
            }
            if(u instanceof Remulo){
                if(alive&&hp>0){
                    u.replicaVortex(Array.isArray(f.vortices)&&f.vortices.includes(i))
                    u.replicaSuction(f.suction?.[i]??[])
                    u.replicaAssimilation(f.essences?.[i]??[])
                }else u.clearReplicaEffects()
            }
            u.setFrame(frame).setRotation(rotation)
            u.hud?.showHealth()
            u.hud?.showShield()
            u.hud?.showResource(u.getCurrentResourceValue(),u.getCurrentResourceMax())
            if (!alive && u.active) {
                u.hud?.setVisible(false)
                u.body.enable = false
                u.stopMoving()
            }
            if (alive && !u.active) {
                u.body.enable = u === this.local.unit
                u.resetUi()
                u.hud?.setVisible(true)
                if (u === this.local.unit) this.prediction.reset()
            }
            u.active = alive
            if (alive && u.name === "cassio" && u instanceof Character) {
                u.setPurchaseVisible(!a[16])
                u.canBeTargeted = !a[16]
                if (u === this.local.unit && blocked) this.prediction.reset()
            }
            if(i<this.party.length) this.game.dungeonAudio?.walk(u,x,y,f.full || blocked || f.halt || f.end)
            if (u === this.local.unit) {
                this.prediction.blocked = blocked || u.rooted
                const p =
                    f.full || this.prediction.blocked || !alive || this.economy.blocked || ((u.name==='mordred'||u.name==='cassio')&&Math.hypot(u.x-x,u.y-y)>40) ? { x, y } : this.prediction.reconcile({ x, y }, u, ack, u.body, geo)
                u.body.reset(p.x, p.y)
            } else if (f.full || blocked || u.name==='mordred' || (u.name==="cassio" && Math.hypot(x-u.x,y-u.y)>40) || !alive || Math.hypot(x - u.x, y - u.y) > 128) {
                this.targets.delete(u)
                u.setPosition(x, y)
            } else this.targets.set(u, { x, y })
        }
        this.silk.apply(this.actors,this.observed,!f.end&&f.floor===this.game.floor?f.silk:undefined,!!f.full)
        this.legions.applyStuns(!f.end&&f.floor===this.game.floor?f.stuns:undefined,this.actors,this.observed)
        this.legions.apply(!f.end&&f.floor===this.game.floor?f.legions:undefined,this.actors,this.observed,geo)
        this.combat.apply(f.shots,f.lines)
        if(f.full && !f.end && Array.isArray(f.blades))for(const row of f.blades){
            if(!Array.isArray(row)||!Number.isSafeInteger(row[0]))continue
            const u=this.actors[row[0]]
            if(u?.name==='kirido' && u.active && this.observed.has(u))restoreBlades(u,row[1])
        }
        this.iceFrame=f.ice??[]
        this.feralFrame=f.feral??[]
        this.beamFrame=f.special?.beams
        if(f.special)this.special.apply(f.special,f.full||!!f.end||!!f.halt)
        this.solar.apply(f.floor===this.game.floor&&!f.end?f.solar:undefined)
        if(!f.full)this.combat.reconcile(f.techniques,this.special,this.observed)
    }
    before(delta: number) {
        const { session: s, game: g } = this,
            local = this.local
        if (!this.ready || s.deadline || s.suspended || this.ended) return
        if (!s.host) {
            const t = Math.min(1, (delta * frequency.state) / 1000)
            for (const [u, p] of this.targets) u.setPosition(u.x + (p.x - u.x) * t, u.y + (p.y - u.y) * t)
            const c = local.encounter.command,
                u = local.unit
            if (!c || !u.active || this.economy.blocked || this.economy.expedition?.view?.ready?.includes(s.id)) return u.stopMoving()
            const v = velocity(c.moveX, c.moveY, u.speed*(u.webbed ? 0.4 : 1), this.prediction.blocked||u.rooted)
            u.setVelocity(v.x, v.y)
            this.prediction.push({ sequence: c.sequence, x: (v.x * delta) / 1000, y: (v.y * delta) / 1000 })
            const input = [c, g.camera.width, g.camera.height, local.epoch]
            this.sent += delta
            if (this.sent >= 1000 / frequency.command) {
                this.sent %= 1000 / frequency.command
                s.send("input", input, true)
            }
        } else
            for (const p of this.party)
                if (p !== local && p.unit.active) {
                    if (performance.now() - p.last > 300) p.encounter.command = undefined
                    const floor = this.sight.geo.floor
                    p.view = cameraView(p.unit, { x: floor.width, y: floor.height }, p.screen, training.halfLife, delta, p.view)
                    p.controller.prepare(p.view, p.pilot, true)
                    p.ack = p.encounter.command?.sequence ?? p.ack
                }
    }
    after(delta: number) {
        if (!this.session.host && this.ready && !this.ended) {
            this.legions.redraw(this.sight.revision)
            this.combat.revealAudio(this.audioFrame, this.observed)
            if(this.feralFrame!==undefined){
                this.game.audioDirector?.traits?.apply(this.feralFrame,this.actors,this.observed,
                    actor=>this.game.playerTeam.activeTraits.some(t=>t.activeStage>0 && t.name==="Feral" && t.comp.includes(actor.name)))
                this.feralFrame=undefined
            }
            if(!this.session.suspended)this.forest.reveal(this.observed)
            if(this.iceFrame!==undefined){
                this.game.audioDirector?.ice?.apply(this.iceFrame,this.actors,this.observed,this.beamFrame)
                this.beamFrame=undefined
                this.iceFrame=undefined
            }
        }
        if (!this.session.host && this.ready && !this.ended && !this.session.suspended)this.fire.reveal(this.observed)
        for (const [p, label] of this.labels) label.setVisible(p.unit.active && p.unit.visible).setPosition(p.unit.x, p.unit.y - 48)
        if (!this.session.host || !this.ready || this.ended) return
        // Defeat is committed on the next pre-update. Reserve the hit's world
        // number for that reliable frame instead of an empty sight update.
        if (this.combat.finalImpact?.world===this.tick+1 &&
            this.party.every(p=>!p.unit.active && !p.unit.adventureCombat?.revival)) return
        this.sight.geo.doors.forEach((d, i) => {
            if (!d.available() && !this.activated.has(i)) {
                this.activated.add(i)
                this.combat.door(i)
            }
        })
        for (const k of this.sight.changes) this.dirty.add(k)
        this.elapsed += delta
        if (this.elapsed >= 1000 / frequency.state) {
            this.elapsed %= 1000 / frequency.state
            this.memory(false)
            this.snapshot(false)
        }
    }
    suspend(halt: boolean) {
        this.session.suspended = halt
        for (const p of this.party) {
            if (halt) this.economy.disconnect(p)
            p.encounter.command = undefined
            p.unit.stopMoving()
        }
        if (this.ready) {
            if (halt) this.economy.sync()
            this.snapshot(true)
            if (halt) this.pause()
            else this.resume()
        }
    }
    finish() {
        this.ended = true
        if (this.session.host) this.snapshot(true, undefined, true)
    }
    dispose() {
        this.game.events.off("silk-pulse",this.silk.pulse)
        this.combat.dispose()
        this.fire.dispose()
        this.forest.receive()
        this.legions.dispose()
        this.special.dispose()
        this.game.events.off("adventure-postphysics",this.solar.sync)
        this.solar.dispose()
        for (const label of this.labels.values()) label.destroy()
        this.session.changed = () => {}
        this.session.onPacket = () => {}
    }
}
import { movementBlocked } from '../Heroes/AdventureA09'
import { linesOf,type Line } from './AdventureLines'
