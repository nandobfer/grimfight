import { technique, type PhysicalCue } from "../../Audio/PhysicalHeroAudioCatalog"
import {abilityCasters} from "../../../creature/components/AbilityCaster"
import type { AdventureA10Events } from "./AdventureA10Events"
import { AdventurePoisonAudio,type Attribution } from "./AdventurePoisonAudio"
import { replicaAudioWindowMs } from "../../Audio/AudioDirector"
import { isPoison,poisonSounds } from "../../Audio/PoisonAudioCatalog"
import { validLine, type Line } from "./AdventureLines"
import { gear, isGear, targeted, type Gear } from "../../Audio/ArtifactAudioCatalog"
import { fireSounds, type FireCue } from "../../Audio/FireAudioCatalog"
import { sounds, type Cue } from "../../Audio/AudioCatalog"
import { traitCue } from "../../Audio/TraitSounds"
import { manifestations } from "../../Audio/TraitAudioMap"
import { iceOwners, signature } from "../../Audio/IceLightningSounds"
import { bodyAction } from "../../Audio/TempleAbyssAudio"
import { templePack } from "../../Audio/TempleAbyssAudioCatalog"
import { acceptsSpeciesCue, nativeSpecies, preparation14 } from "../../Audio/InfernoNecropolisAudio"
import { underworldPack } from "../../Audio/InfernoNecropolisCatalog"
import { lairPack } from "../../Audio/DragonsLairCatalog"
import { dungeonPack } from "../../Audio/DungeonAudioCatalog"
import { forestPack } from "../../Audio/FrostForestAudioCatalog"
import { animal } from "../../Audio/FrostForestAudio"
import { fatal } from "../../Audio/CombatAudioResolver"
import { combatNow } from "../../CombatClock"
import { heroScopes, heroGroups, needsRecipient, heroCue, solarPack } from "../../Audio/HeroAbilityAudioCatalog"
import { lunarCue } from "../../Audio/LunaAudio"
import { syncLunarTrail } from "../../../fx/LunarTrail"
import { LunarArrow } from "../../../objects/Projectile/LunarArrow"
import { HolyHit } from "../../../fx/HolyHit"
import { quiverHolyRows } from "./AdventureProtocol"
import { scopedCues } from "../../Audio/BestiaryAudio"
import { arcaneScopes, resolution, type Resolution } from "../../Audio/ArcaneAudio"
import { arcane, faces } from "../../Audio/ArcaneAudioCatalog"
import {
    rokmoraVisuals,
    robiltonVisuals,
    maricuriVisuals,
    nalaVisuals,
    poisonVisuals,
    lightningVisuals,
    necromancyVisuals,
    iagoWhirlwindVisual,
    chichiVisuals,
    vaniaVisuals,
} from "../../../fx/visual/EffectVisualRegistry"
import Phaser from "phaser"
import type { VisualEmitter } from "../../Graphics/SceneGraphics"
import type { Game } from "../../../scenes/Game"
import type { Creature } from "../../../creature/Creature"
import { FxSprite } from "../../../fx/FxSprite"
import { LifeTideImpactFx } from "../../../fx/LifeTideFx"
import { BolorInfestationFx } from "../../../fx/BolorInfestationFx"
import { fireVisuals, iceVisuals, ednoVisuals, cassioVisuals, silkVisuals } from "../../../fx/visual/EffectVisualRegistry"
import { Projectile } from "../../../objects/Projectile/Projectile"
import type { AdventureSession } from "./AdventureSession"
import { Sequence } from "./AdventurePrediction"
import { showDamageText } from "../../../ui/DamageNumbers"
import { SoritaDiceFx } from "../../../fx/SoritaDiceFx"
import { ChainLightningFx } from "../../../fx/ChainLightningFx"
import type { Point } from "../AdventureTypes"
import {shadowFx} from "../../../fx/SerginhoFx"
import {isBladeSprite,playBlade,validBlade,type BladeCue} from "../../../fx/KiridoFx"
type Outcome =
    | {kind:"extraction";victim:number;result:string;floor:number}
    | BladeCue
    | { kind: "dice"; roll: number; x: number; y: number }
    | { kind: "fate" | "reward" | "summon"; roll?: number; face?: number; variant?: string }

type Hit = Parameters<Game["onHitFx"]>[0]
export const stateFrequency = 20
const quiverBatchSize = 16
export const bindingTimeoutMs = 4 * 1000 / stateFrequency
type Binding={id:number; key:PhysicalCue; owner:number; shot?:number; summon?:string; victim?:number|string}
const flightTextures:Partial<Record<PhysicalCue,string>>={
    silverFlight:vaniaVisuals.bolt.textureKey,
    cleaveWave:necromancyVisuals.cleave.textureKey,
    kiFlight:chichiVisuals.razor.textureKey,
    tempestWind:iagoWhirlwindVisual.textureKey,
}
// Extraction results and the army snapshot already present these effects on the peer.
const shadowEventFx = new Set(["absorb","transform","extract","rise","return"].map(name=>`fx-serginho-${name}`))
// These are ordinary sprites owned by the parent effect, outside perRoundFx.
const companionParts = new Set([
    ...[
        rokmoraVisuals,
        robiltonVisuals,
        maricuriVisuals,
        nalaVisuals,
        poisonVisuals,
        lightningVisuals,
        vaniaVisuals,
        cassioVisuals,
        silkVisuals,
        iceVisuals,
        fireVisuals,
    ].flatMap((group) => Object.values(group).map((v) => v.textureKey)),
    ednoVisuals.impact.textureKey,
    ednoVisuals.shield.textureKey,
    fireVisuals.raySegment.textureKey,
    fireVisuals.rayTip.textureKey,
    iceVisuals.froststrikeRim.textureKey,
])
type CombatEvent = {
    seq: number
    index: number
    action: "attack" | "launch" | "cast" | "death" | "impact" | "door" | "result" | "lightning" | "action" | "endPrime"
    event?: Cue
    sound?: number
    point?: Point
    volley?: boolean
    victim?: number
    attacker?: number
    recipients?:number[]
    summon?: string
    victimSummon?: string
    occurrence?:number
    step?:number
    stopCue?:boolean
    floor?:number
    world?: number
    sentAt?: number
    route?: (Point & { actor: number })[]
    outcome?: Outcome
    decision?: Resolution
    frame?: string
    kind?: Hit
    value?: number
}
type Emission = ReturnType<VisualEmitter["emissionOf"]>
export type Shot = [
    number,
    string,
    string,
    number,
    number,
    number,
    number,
    number,
    boolean,
    boolean,
    number,
    number,
    number,
    number,
    Emission?,
    Attribution?,
]

function validEmission(value: Emission): value is NonNullable<Emission> {
    if (!value || !Number.isFinite(value.elapsed) || value.elapsed < 0) return false
    const p = value.params
    return (
        !!p &&
        Number.isInteger(p.color) &&
        p.color >= 0 &&
        p.color <= 0xffffff &&
        [p.radius, p.intensity].every(Number.isFinite) &&
        [p.radius, p.intensity, p.minRadius, p.maxRadius, p.minIntensity, p.maxIntensity, p.duration].every(
            (n) => n === undefined || (Number.isFinite(n) && n >= 0 && n <= 1e6),
        )
    )
}

// actions-12: only the sound index crosses the wire. Changing this order requires a protocol bump.
const gearCues = Object.keys(gear) as Gear[]
const regionalCue=(event:Cue)=>sounds[event]?.pack===underworldPack || sounds[event]?.pack===lairPack
const timedSkill = (event:Cue, step?:number) => sounds[event]?.pack==="legiao-maximus" || sounds[event]?.pack===templePack || sounds[event]?.pack===forestPack || regionalCue(event) ||
    isGear(event) || traitCue(event) || !!arcane(event) || !!iceOwners[event] || (event==="shatter" && step===0)

/** Observe sprites when added to the display list. Some ability effects (e.g.
 * Explosion) own their lifetime and are not in perRoundFx. Peers only create
 * render sprites, never colliders, spell callbacks or resource consumers. */
export class AdventureCombatEvents {
    private readonly poison:AdventurePoisonAudio
    // Full frames carry only living layers. A resumed client must never hear the cast again.
    private barriers=new Map<number,{index:number;point:Point}>()
    private recovering=new Map<number,{index:number;point:Point}>()
    captureBarriers(){
        const layers=[]
        for(const [token,{index,point}] of this.barriers){
            const owner=this.actors[index]
            if(owner?.visible && this.game.audioDirector?.canHear(owner,point))
                layers.push({token,index,point})
        }
        return layers
    }
    restoreBarriers(layers:ReturnType<AdventureCombatEvents["captureBarriers"]>){
        if(!Array.isArray(layers))return
        for(const layer of layers){
            if(!layer)continue
            const {token,index,point}=layer
            if(Number.isSafeInteger(token) && token>0 && Number.isSafeInteger(index) && this.actors[index]?.name==="edno" &&
               point && Number.isFinite(point.x) && Number.isFinite(point.y) && Math.max(Math.abs(point.x),Math.abs(point.y))<=1e5)
                this.recovering.set(token,{index,point})
        }
    }
    private seen = new Sequence()
    private sequence = 0
    private announced = new Set<number>()
    private stopped = new Set<number>()
    private presented = new Set<number>()
    private next = 0
    private links: Phaser.GameObjects.Graphics[] = []
    private sampled = new Set<number>()
    private brief: Shot[] = []
    private tracked = new Map<Phaser.GameObjects.Sprite, number>()
    private listeners: (() => void)[] = []
    private displayed = new Map<number, Phaser.GameObjects.Sprite>()
    private lunarFlight = new Set<Phaser.GameObjects.Sprite>()
    private trails = () => {
        for (const arrow of this.lunarFlight) if (arrow.active) syncLunarTrail(arrow)
    }
    private pending = new Map<number, { event: CombatEvent; expires: number }>()
    private extractions=new Map<number,{world:number;floor:number;rise:boolean;expires:number}>()
    private extractionFrame=new WeakMap<Creature,number>()
    private world = 0
    private readonly recentFrames = new Map<number,number>()
    private expiredThrough=0
    private observed?: ReadonlySet<Creature>
    private resync = 0
    private lastGear?: CombatEvent
    private lethal?: {hit:CombatEvent; victim:Creature}
    get finalImpact() { return this.lethal?.hit }
    get finalVictim() { return this.lethal?.victim }
    private get emitter() {
        return (this.game as Game & { visualEmitter?: VisualEmitter }).visualEmitter
    }
    constructor(
        private game: Game,
        private session: AdventureSession,
        private actors: Creature[],
        private targets: Map<Phaser.GameObjects.Sprite, { x: number; y: number }>,
        private openDoor: (index: number) => void,
        private nextWorld: () => number = () => 1,
        private summonVisible?: (id:string,owner:number,terminal:boolean,recent:boolean,removedOnly?:boolean)=>boolean,
        private summonSprite?: (id:string)=>Phaser.GameObjects.Sprite | undefined,
    ) {
        this.poison=new AdventurePoisonAudio(game,actors)
        if (!session.host) return
        for (const o of game.children?.list ?? []) this.add(o)
        for (const [i, u] of actors.entries()) this.watch(i, u)
        game.events.on("adventure-impact", this.impact)
        game.events.on("adventure-action", this.action)
        game.events.on("adventure-end-prime",this.endPrime)
        game.events.on("adventure-audio-stop",this.stopCue)
        game.events.on("adventure-result", this.result)
        game.events.on("adventure-lightning", this.lightning)
        game.events.on("adventure-attack", this.attack)
        game.events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, this.add)
        game.events.on(Phaser.Scenes.Events.REMOVED_FROM_SCENE, this.remove)
    }
    watch(i: number, u: Creature) {
        if (this.session.host) {
            for (const [event, action] of [
                ["cast", "cast"],
                ["died", "death"],
                ["afterAttack", "launch"],
            ] as const) {
                const send = () => this.send({ action, index: i, frame: u.frame.name })
                u.on(event, send)
                const detach = () => u.off(event, send)
                this.listeners.push(detach)
                u.once("destroy", () => {
                    const index = this.listeners.indexOf(detach)
                    if (index >= 0) this.listeners.splice(index, 1)
                })
            }
        }
    }
    private add = (o: Phaser.GameObjects.GameObject) => {
        if (
            o instanceof FxSprite ||
            o instanceof Projectile ||
            (o instanceof Phaser.GameObjects.Sprite && companionParts.has(o.texture.key))
        )
            this.tracked.set(o, ++this.next)
    }
    private remove = (o: Phaser.GameObjects.Sprite) => {
        const id = this.tracked.get(o)
        if (id !== undefined && !this.sampled.delete(id) && o.visible && o.texture && o.frame && companionParts.has(o.texture.key)) {
            this.brief.push([
                id,
                o.texture.key,
                o.frame.name,
                o.x,
                o.y,
                o.rotation,
                o.scaleX,
                o.scaleY,
                o.flipX,
                o.flipY,
                o.depth,
                o.originX,
                o.originY,
                o.alpha,
            ])
        }
        this.tracked.delete(o)
    }
    // The host resolves every hit. A guest sees the accumulated number and hears
    // each distinct contact once per target and state frame.
    private readonly quiver = new Map<string, Omit<CombatEvent, "seq">>()
    private flushQuiver() {
        if (!this.quiver.size) return
        let batch: CombatEvent[] = []
        for (const event of this.quiver.values()) {
            batch.push({ ...event, seq: ++this.sequence })
            if (batch.length === quiverBatchSize) {
                this.session.send("combat", batch)
                batch = []
            }
        }
        this.quiver.clear()
        if (batch.length) this.session.send("combat", batch)
    }
    private send(event: Omit<CombatEvent, "seq">) {
        const packet = { ...event, seq: ++this.sequence }
        if (event.sound !== undefined && event.occurrence === this.game.audioDirector?.artifacts?.currentOccurrence)
            this.lastGear = packet
        this.session.send("combat", packet)
    }
    private readonly publishedPrimes=new Map<number,{actor:Creature;index:number;links:WeakSet<object>}>()
    private stopCue = (occurrence:number, completed=false) => {
        this.barriers.delete(occurrence)
        if(!this.announced.delete(occurrence) || completed) return
        this.send({action:"action",index:0,stopCue:true,occurrence,world:this.nextWorld(),floor:this.game.floor})
    }
    private action = (actor: Creature, event:Cue, point:Point, volley:boolean, target?: Creature, occurrence?:number,step?:number,allies?:Creature[],decision?:Resolution,outcome?:Outcome) => {
        const summon=actor.master && /^summon:\d+$/.test(actor.id)?actor.id:undefined
        const victimSummon=target?.master && /^summon:\d+$/.test(target.id)?target.id:undefined
        const source=summon?actor.master!:actor
        const recipient=victimSummon?target!.master!:target
        const index = this.actors.indexOf(abilityCasters.get(source)??source)
        const victim = target?.visible && recipient ? this.actors.indexOf(abilityCasters.get(recipient)??recipient) : -1
        if(target && victim<0) return
        if (index<0 || !actor.visible) return
        if(event==="aegisHum" && occurrence)this.barriers.set(occurrence,{index,point})
        if(occurrence && (sounds[event].pack==="legiao-maximus"||scopedCues.has(event)||arcaneScopes.has(event)||heroScopes.has(event)||event==="prowlersclaw"))
            this.announced.add(occurrence)
        const recipients=allies?.filter(u=>u.visible && !u.master).map(u=>this.actors.indexOf(u)).filter(i=>i>=0)
        const cue = isGear(event) ? {sound:gearCues.indexOf(event)} : {event}
        const pack = sounds[event].pack
        const packet={action:"action" as const,index,...cue,point,volley,recipients,decision,outcome,
            ...(pack===solarPack || pack==="legiao-maximus" || pack===templePack || regionalCue(event) || event==="divineFervor"?{floor:this.game.floor}:{}),
            sentAt: timedSkill(event,step) ? performance.now() : undefined,
            world: this.nextWorld(), summon,victimSummon,occurrence,step,victim: victim >= 0 ? victim : undefined}
        // Gunblade's recipient is the wounded ally, independent of the arrow's victim.
        const quiverSound = event === "hextechgunblade"
            ? LunarArrow.resolvingFrom(actor)
            : target && !isGear(event) && LunarArrow.resolving(target, actor, event === "drain")
        if (target && quiverSound && !recipients && !decision && !outcome) {
            this.quiver.set(`sound:${index}:${victim}:${victimSummon}:${event}`, packet)
            return
        }
        if ((event==="flaskPrime" || event==="alchemyPrime") && occurrence) {
            const links=new WeakSet<object>()
            this.session.send("combat",{...packet,seq:++this.sequence},false,undefined,{record:links})
            this.publishedPrimes.set(occurrence,{actor,index,links})
        } else this.send(packet)
    }
    private endPrime=(actor:Creature,occurrence:number)=>{
        const start=this.publishedPrimes.get(occurrence)
        if(!start || start.actor!==actor) return
        this.publishedPrimes.delete(occurrence)
        this.session.send("combat",{action:"endPrime",index:start.index,occurrence,seq:++this.sequence},
            false,undefined,{only:start.links})
    }

    /** Full frames drop the layers before the world rebuilds them. */
    resetLayers() {
        this.poison.clear()
    }
    resetAudio(seq = this.world, defeat = false, clearLayers = true) {
        if(!this.session.host)this.game.audioDirector?.physical?.reset()
        this.lastGear = this.lethal = undefined
        this.game.audioDirector?.resetRemoteAudio?.(defeat)
        if(!this.session.host) this.game.audioDirector?.stopPrime?.()
        if(clearLayers) this.resetLayers()
        this.pending.clear()
        this.extractions.clear()
        this.stopped.clear()
        this.presented.clear()
        this.recovering.clear()
        this.recentFrames.clear()
        this.observed = undefined
        this.resync = Math.max(this.resync, seq)
    }
    /** The reliable final frame carries the same action as the combat stream.
     * Validate it through receive, then retain only that pending hit across reset. */
    finishAudio(seq:number, observed:ReadonlySet<Creature>, hit:CombatEvent) {
        if (hit.action==="action" && hit.sound!==undefined && hit.world===seq && !hit.stopCue)
            this.receive(hit)
        const queued = this.pending.get(hit.seq)
        this.resetAudio(seq,true,false)
        this.world = seq
        if (!queued || queued.expires<=performance.now()) return
        const e = queued.event
        if (e.world!==seq || e.sound===undefined || e.sound!==hit.sound || e.occurrence!==hit.occurrence) return
        this.observed = observed
        const actor = this.actors[e.index]
        if (actor) this.tryAction(e,actor,true)
    }
    /** State packets can overtake reliable combat packets between two renders. */
    noteAudioFrame(seq:number){
        const now=performance.now()
        for(const [frame,expires] of this.recentFrames){
            if(expires>now) break
            this.expiredThrough=frame
            this.recentFrames.delete(frame)
        }
        this.recentFrames.set(seq,now+replicaAudioWindowMs)
    }
    // The first state that covers a missing frame starts its deadline.
    // Later packets must never extend it.
    private recentAction(world: number) {
        if (world <= this.expiredThrough) return false
        for (const [frame, expires] of this.recentFrames) {
            if (frame >= world) return expires > performance.now()
        }
        return false
    }
    /** Called after reveal(), when both the world snapshot and local sight agree. */
    revealAudio(seq: number, observed: ReadonlySet<Creature>) {
        if(seq>this.world && !this.recentFrames.has(seq)) this.noteAudioFrame(seq)
        this.world = seq
        this.observed = observed
        for(const index of this.extractions.keys())this.presentExtraction(index)
        this.poison.reveal(observed)
        this.game.audioDirector?.revealedFlights?.()
        for(const [occurrence,{index,point}] of this.recovering){
            const owner=this.actors[index]
            if(owner && this.audible(owner,point)){
                this.game.audioDirector?.play("aegisHum",point,owner,false,{occurrence})
                this.recovering.delete(occurrence)
            }
        }
        if (!this.pending.size) return
        const now = performance.now()
        for (const [id, {event, expires}] of this.pending) {
            if (now < expires && event.world! > seq) continue
            this.pending.delete(id)
            const actor = this.actors[event.index]
            if (now < expires && actor) this.tryAction(event, actor)
        }
    }
    private audible(actor: Creature, point: Point, key?:Cue) {
        return actor.visible && this.observed?.has(actor) && this.game.audioDirector?.canHear(actor, point, key)
    }
    private tryAction(e: CombatEvent, actor: Creature, finalImpact = false) {
        const local=this.game.audioDirector?.hero
        if(local && Array.isArray(e.recipients) && animal(actor.name)?.effects.includes(e.event!) &&
            e.victim!==undefined && this.actors[e.victim]?.team===local.team && actor.team!==local.team &&
            e.recipients.some(i=>Number.isSafeInteger(i) && i>=0 && this.actors[i]===local) && this.audible(local,e.point!))
            e={...e,victim:this.actors.indexOf(local),victimSummon:undefined}
        if(e.event && e.event===preparation14(actor.name) && Array.isArray(e.recipients) && local){
            const index=this.actors.indexOf(local)
            if(index>=0 && e.recipients.includes(index) && local.team!==actor.team && this.audible(local,e.point!))
                e={...e,victim:index,victimSummon:undefined}
        }
        if(heroGroups.has(e.event!) && Array.isArray(e.recipients) && e.victim!==undefined){
            const original=this.actors[e.victim]
            if(!original || original.team!==actor.team)return false
            const preferred=e.recipients.find(i=>Number.isSafeInteger(i) && i>=0 && local && this.actors[i]===local &&
                local.team===actor.team && this.audible(local,local))
            if(preferred!==undefined && local)
                e={...e,victim:preferred,point:{x:local.x,y:local.y},victimSummon:undefined}
        }
        if(traitCue(e.event!) && e.world!>this.world)return false
        if(!this.actionReady(e,actor))return false
        if(e.action==="impact"){
            const attacker=this.actors[e.attacker!]
            this.game.audioDirector?.adventureMusic?.contact(combatNow(this.game),attacker,actor)
            return true
        }
        const victim = e.victim === undefined ? undefined : this.actors[e.victim]
        // finishRound hides the attackers after the final visibility check.
        // Only this hit may reuse that decision, until resetAudio or expiry.
        const finalView = finalImpact ? this.observed : undefined
        // Private snapshots also advance world. Check the host clock after
        // visibility resolves and again when the decoded voice can start.
        const spell=arcane(e.event!)
        // resync rejects history by world; live S10 uses estimated transit, not the full probe RTT.
        const valid = timedSkill(e.event!,e.step)
            ? () => isGear(e.event!)
                ? this.session.hostAge(e.sentAt,"upper") < 200 &&
                    (finalView ? this.observed===finalView && this.world===e.world && this.game.isAdventureReplica
                        : this.actionReady(e,actor))
                : e.world!>this.resync &&
                    this.session.hostAge(e.sentAt,spell?"estimate":"upper") < 200 &&
                    (sounds[e.event!].pack!==templePack || this.actionReady(e,actor)) &&
                    (!traitCue(e.event!) || (this.actors[e.index]===actor &&
                        this.actors[e.victim!]===victim && this.actionReady(e,actor)))
            : undefined
        // A late voice must not suppress a visible die in a current world frame.
        const timely = !valid || valid()
        if(!timely && e.outcome?.kind!=="dice") return false
        let result:Resolution|undefined
        if(spell?.role==="result"){
            const id=e.occurrence!
            if(this.presented.has(id)) return true
            this.presented.add(id)
            if(this.presented.size>1024)this.presented.delete(this.presented.values().next().value!)
            if(e.outcome?.kind==="dice"){
                const o=e.outcome
                new SoritaDiceFx(actor,o.roll,o.x,o.y)
                this.game.events.emit("adventure-result",actor,o)
                if(!timely) return true
            }
            result=resolution(e.event!,id)
        }
        // Late reliable effects can still play, but cannot restart a finished encounter.
        const stale=e.world!<this.world && (this.recentFrames.get(e.world!)??0)<=performance.now()
        const summon = e.summon && !fatal(e.event!) ? this.summonSprite?.(e.summon) : undefined
        const options = {
            victim, occurrence:e.occurrence, step:e.step, valid, summon, summonId:fatal(e.event!) || e.event==="deathMark" ? e.summon : undefined,
            ...(finalImpact && {finalImpact:true}),
            resolution:result,
            ...(stale ? {stale:true} : {}),
        }
        this.game.audioDirector?.play(e.event!, e.point, actor, e.event === "arrow" && e.volley === true,
            isPoison(e.event!) || regionalCue(e.event!)
                ?{...options,valid:()=>e.world!>this.resync && (!valid || valid()) && this.actionReady(e,actor)}:options)
        return true
    }
    private actionReady(e:CombatEvent, actor:Creature){
        if(e.action==="impact"){
            const attacker=this.actors[e.attacker!]
            return e.world!<=this.world && this.recentAction(e.world!) &&
                !!attacker && this.audible(actor,actor) && this.audible(attacker,actor)
        }
        if(sounds[e.event!].pack===forestPack){
            const s=animal(actor.name)
            const target=e.victim===undefined?undefined:this.actors[e.victim]
            const key=e.event!
            if(!(target && animal(target.name)?.reaction===key) &&
                (e.summon || !(key===s?.step || (key===s?.death && target===actor) ||
                (key===s?.attack && target) || (s?.effects.includes(key) && e.occurrence))))return false
        }
        const cue=e.event!
        if(traitCue(cue)){
            if(!this.game.playerTeam.activeTraits.some(t=>t.activeStage>0 && t.comp.includes(actor.name) &&
                manifestations[t.name]?.includes(cue)))return false
            if(e.summon && (actor.name!=="zairon" || !["deathSummon","deathMark","deathRebirth"].includes(cue)))return false
            if(cue==="deathSummon" && !e.summon)return false
            if(cue!=="holyMend" && cue!=="clericSouls" && cue!=="incendiaryIgnite" &&
                (e.index!==e.victim || e.summon!==e.victimSummon))return false
            if(cue==="clericSouls" && e.victimSummon)return false
        }
        if(sounds[e.event!].pack===templePack && (e.floor!==this.game.floor || e.summon || e.victimSummon ||
            !bodyAction(e.event!,actor.name,e.victim===undefined?undefined:this.actors[e.victim]?.name) ||
            fatal(e.event!) && e.index!==e.victim)) return false
        const owner=arcane(e.event!)?.owner??iceOwners[e.event!]
        if(owner && (actor.name!==owner || e.summon)) return false
        const regional=regionalCue(e.event!)
        if(regional){
            if(!Number.isSafeInteger(e.floor) || e.floor!==this.game.floor)return false
            const victim=e.victim===undefined?undefined:this.actors[e.victim]
            if(e.summon && (!victim || nativeSpecies(victim.name)?.reaction!==e.event))return false
            if(!acceptsSpeciesCue(e.event!,actor.name,victim?.name,e.occurrence))return false
            if(e.event==="lichGuard" && (!victim?.id.startsWith("king:summon:") || victim.master!==actor || actor.id!=="king"))return false
            if(e.event==="spectralReturn" && victim!==actor)return false
            if(fatal(e.event!) && victim!==actor)return false
        }
        if(isPoison(e.event!) || regional){
            // The first accepted state at or beyond the event bounds its lifetime,
            // even if the unreliable channel skipped the requested sequence.
            if(e.world!>this.world || e.world!<=this.expiredThrough) return false
            let deadline=0
            for(const [frame,expires] of this.recentFrames){
                if(frame>=e.world! && frame<=this.world){deadline=expires;break}
            }
            if(deadline<=performance.now()) return false
        }
        const point=e.point!
        const ability=heroCue(e.event!)
        if(ability){
            if(ability.pack===solarPack && e.floor!==this.game.floor)return false
            const key=e.event!
            if(heroScopes.has(key) && !e.occurrence)return false
            if(needsRecipient(key) && e.victim===undefined)return false
            if(key==="divineFervor" && (e.victim!==e.index || e.victimSummon || e.floor!==this.game.floor))return false
            if(key==="graveRaise" && (!e.victimSummon || e.victim!==e.index))return false
            if(key==="aegisBlock" ? this.actors[e.victim!]?.name!=="edno" : (actor.name!==ability.hero && !lunarCue(actor.name,key)) || !!e.summon)return false
        }
        const death=fatal(e.event!)
        if(!this.audible(actor,point,e.event) && !(death && !e.summon && actor.visible && this.game.audioDirector?.canHear(actor,point))) return false
        const selfDeath=death && (sounds[e.event!].pack===templePack || sounds[e.event!].pack===lairPack) && e.victim===e.index
        if(!selfDeath && e.victim!==undefined && (!this.actors[e.victim] || !this.audible(this.actors[e.victim],point,e.event))) return false
        // A death identifies the same summon and master on both sides. The state
        // channel may already have removed it, even before its first snapshot.
        const mark=cue==="deathMark" && !!e.summon
        const terminal=(death || mark) && !!e.summon && e.summon===e.victimSummon && e.index===e.victim ||
            (e.event==="kiLeaves" && !!e.summon)
        if(death && (e.summon || e.victimSummon) && !terminal) return false
        const recent=e.world!>this.world || (this.recentFrames.get(e.world!)??0)>performance.now()
        if(e.summon && !this.summonVisible?.(e.summon,e.index,terminal,recent,mark)) return false
        return terminal || !e.victimSummon || !!this.summonVisible?.(e.victimSummon,e.victim!,false,false)
    }
    private lightning = (follow: Creature[], points: Point[]) => {
        const route = points.map(({ x, y }, i) => ({ x, y, actor: this.actors.indexOf(follow[i]) }))
        this.send({ action: "lightning", index: route[0].actor, route })
    }
    // Reliable results and fast world frames can arrive in either order. Use the same
    // frame deadline and post-reveal visibility as the other replicated combat cues.
    private presentExtraction(index:number){
        const {world,floor,rise,expires}=this.extractions.get(index)!
        if(floor!==this.game.floor||world<=this.resync||performance.now()>=expires||
            (world<=this.world&&!this.recentAction(world))){
            this.extractions.delete(index)
            return
        }
        // A Slime half may only be registered when a later frame reconciles extras.
        const victim=this.actors[index]
        if(world>this.world||!victim||!this.observed?.has(victim)||!victim.visible)return
        this.extractions.delete(index)
        if(victim.team!==this.game.enemyTeam||world<=(this.extractionFrame.get(victim)??0))return
        this.extractionFrame.set(victim,world)
        shadowFx(victim,'extract')
        if(rise)shadowFx(victim,'rise')
    }
    private result = (u: Creature, outcome: Outcome, victim?:Creature, occurrence?:number) => {
        if(outcome.kind==="dice"){
            const {x,y,roll}=outcome
            if(victim && occurrence) this.action(u,faces[roll-1],{x,y},false,victim,occurrence,undefined,undefined,undefined,outcome)
            return
        }
        if(outcome.kind==='extraction'){
            if(!victim||u.name!=='serginho'||!victim.visible||!this.actors.includes(victim))return
            outcome={...outcome,victim:this.actors.indexOf(victim)}
            this.send({action:'result',index:this.actors.indexOf(u),outcome,world:this.nextWorld()})
            return
        }
        this.send({ action: "result", index: this.actors.indexOf(u), outcome })
    }
    private impact = (u: Creature, kind: Hit, value: number, source?:Creature) => {
        if (u.health<=0 && u.team===this.game.playerTeam) {
            const id = this.game.audioDirector?.artifacts?.currentOccurrence
            this.lethal = id && this.lastGear?.occurrence===id ? {hit:this.lastGear,victim:u} : undefined
        }
        const attacker=source?.visible && u.visible ? this.actors.indexOf(source) : -1
        const index = this.actors.indexOf(u)
        const packet = {action:"impact" as const,index,kind,value,
            ...(attacker>=0 ? {attacker,world:this.nextWorld()} : {})}
        if (LunarArrow.resolving(u, source)) {
            const key = `hit:${index}:${attacker}:${kind}`
            packet.value += this.quiver.get(key)?.value ?? 0
            this.quiver.set(key, packet)
        } else this.send(packet)
    }
    private attack = (u: Creature) => this.send({ action: "attack", index: this.actors.indexOf(u), frame: u.frame.name })
    door(index: number) {
        this.send({ action: "door", index, floor:this.game.floor })
    }
    receive(data: unknown) {
        if (Array.isArray(data)) {
            if (data.length <= quiverBatchSize) for (const row of data)
                if (!Array.isArray(row) && (row?.action === "impact" || row?.action === "action")) this.receive(row)
            return
        }
        let e = data as CombatEvent
        if (!e || !Number.isSafeInteger(e.index) || !this.seen.accept(e.seq)) return
        if (e.action === "door") {
            if(e.floor===this.game.floor)this.openDoor(e.index)
            return
        }
        const u = this.actors[e.index]
        if(e.action==="endPrime"){
            if(u?.name!=="maricuri" || !Number.isSafeInteger(e.occurrence) || e.occurrence!<=0) return
            for(const [id,{event}] of this.pending){
                if(event.index===e.index && event.occurrence===e.occurrence &&
                    (event.event==="alchemyPrime" || event.event==="flaskPrime")) this.pending.delete(id)
            }
            this.game.audioDirector?.stopPrime?.(e.occurrence,u)
            return
        }
        if (e.action==="action") {
            if(e.floor!==undefined && e.floor!==this.game.floor)return
            if(e.stopCue===true) {
                if(!Number.isSafeInteger(e.occurrence) || e.occurrence!<=0 || !Number.isSafeInteger(e.world) || e.world!<=this.resync) return
                for(const [id,p] of this.pending) if(p.event.occurrence===e.occurrence && p.event.event!=="clawArrival") this.pending.delete(id)
                this.stopped.add(e.occurrence!)
                if(this.stopped.size>256) this.stopped.delete(this.stopped.values().next().value!)
                this.game.audioDirector?.cancelCue?.(e.occurrence!)
                this.recovering.delete(e.occurrence!)
                return
            }
            if(typeof e.event==="string" && isGear(e.event)) return
            if(e.sound!==undefined){
                if(e.event!==undefined || !Number.isSafeInteger(e.sound) || !gearCues[e.sound]) return
                e={...e,event:gearCues[e.sound]}
            }
            const {event,point}=e
            if(event&&sounds[event]?.pack==='legiao-maximus'&&(
                u?.name!=='maximus'||e.floor!==this.game.floor||!e.occurrence||e.summon||
                (event==='legionThrust'||event==='legionCrush')!==(e.victim!==undefined)))return
            const tech=typeof event==="string" && technique(event)
            if(tech && (u?.name!==tech.hero || sounds[event!].mode==="persistent" ||
                (["contact","arrival"].includes(tech.phase) || ["shadowOut","silverShot","tempestCast","cleaveCast","frostChain","kiLaunch"].includes(event!)) && e.victim===undefined ||
                (["kiLeaves","kiGuard","kiSpawn"].includes(event!)!==!!e.summon)))return
            if(typeof event==="string" && isGear(event) &&
                (!e.occurrence || targeted.has(event)!==(e.victim!==undefined) || e.volley || e.step!==undefined)) return
            if(event && Object.prototype.hasOwnProperty.call(fireSounds,event)){
                const sound=fireSounds[event as FireCue]
                if(!u || sound.mode==="persistent" || event==="flameSlashDraw" ||
                   (event!=="empowerHit" && u.name!==sound.owner) ||
                   (event!=="orbIgnite" && event!=="empowerCast" && event!=="orbHit" && e.victim===undefined))return
            }
            if (typeof event !== "string" || !Object.prototype.hasOwnProperty.call(sounds,event) || !sounds[event].spatial || sounds[event].channel !== "combat" || sounds[event].pack===dungeonPack ||
                !point || !Number.isFinite(point.x) || !Number.isFinite(point.y) || Math.max(Math.abs(point.x),Math.abs(point.y))>1e5 ||
                !Number.isSafeInteger(e.world) || e.world! <= this.resync ||
                (e.occurrence!==undefined && (!Number.isSafeInteger(e.occurrence)||e.occurrence<=0)) ||
                (e.victim !== undefined && (!Number.isSafeInteger(e.victim) || e.victim < 0))) return
            // Removed summons also have their own, independently dated visibility record.
            if(!(e.summon && fatal(event)) && e.world!<=this.world && !this.recentAction(e.world!)) return
            if([e.summon,e.victimSummon].some(id=>id!==undefined && (typeof id!=="string" || !/^summon:\d{1,16}$/.test(id))) ||
                (e.victimSummon && e.victim===undefined)) return
            const spell=arcane(event)
            if(e.outcome && (spell?.role!=="result" || spell.owner!=="sorita")) return
            if(spell?.role==="result"){
                if(spell.owner==="sorita"){
                    const o=e.outcome
                    if(o?.kind!=="dice" || !Number.isInteger(o.roll) || faces[o.roll-1]!==event ||
                        o.x!==point.x || o.y!==point.y) return
                } else if(e.outcome || e.decision?.key!==event || e.decision.occurrence!==e.occurrence ||
                    !Number.isFinite(e.decision.at) || e.decision.at<0 || e.decision.at>e.sentAt!) return
            }
            if(e.occurrence && event!=="clawArrival" && this.stopped.has(e.occurrence)) return
            if(spell && (!e.occurrence || e.summon || e.volley || (u && u.name!==spell.owner) || (spell.target && e.victim===undefined))) return
            if ((event==="sporeHarvest" || event==="sporeHeal") && (e.victim!==e.index || e.victimSummon)) return
            if (event==="sporePlant" && e.victim===e.index) return
            if(isPoison(event) && (!u || u.name!==poisonSounds[event].owner || !e.occurrence || e.summon || e.volley ||
                poisonSounds[event].mode==="persistent" ||
                (["sporePlant","sporeHeal","sporeHarvest","venom","catalysis","snakeCast","snakeBite","eggPlant","hatch","bubbleShot","flaskShot","alchemyShot"].includes(event) && e.victim===undefined))) return
            if((sounds[event].mode==="persistent" && event!=="aegisHum") || (iceOwners[event] && u && u.name!==iceOwners[event]) ||
                (signature.has(event) && !e.occurrence) ||
                (traitCue(event) && (this.session.host || !e.occurrence || e.victim===undefined || e.index<0)) ||
                (timedSkill(event,e.step) && (!Number.isFinite(e.sentAt) || e.sentAt!<0)) ||
                (e.step!==undefined && !["lightning","sparkJump","icePillar","frostCut","frostWide","shatter"].includes(event)) ||
                (e.step!==undefined && (!Number.isSafeInteger(e.step)||e.step<0)) ||
                (["lightning","sparkJump"].includes(event) && (!e.occurrence || e.step===undefined ||
                    (event==="lightning")!==(e.step===0))) ||
                (["lightning","sparkJump","frostShield","novaGuard","frostCut","frostWide","icePillar","frostContact","blizzardStart",
                    "snowThrow","renoLance","renoShot","jadisShard","frostDrain"].includes(event)
                    && e.victim===undefined) ||
                (event==="shatter" && e.step===0 && (e.index!==e.victim || !e.occurrence))) return
            if (u && (!isGear(event) || e.world!<=this.world) && this.tryAction(e,u)) return
            if (e.world! > this.world && this.pending.size < 128)
                this.pending.set(e.seq, { event: e, expires: performance.now() + replicaAudioWindowMs })
            return
        }
        if (!u) return
        if (e.action === "lightning") {
            const path = e.route
            if (u.name !== "rodolfo" || !Array.isArray(path) || path.length < 2 || path.length > this.actors.length ||
                path[0]?.actor !== e.index || !path.every(p => p && Number.isInteger(p.actor) && this.actors[p.actor] &&
                    Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x) <= 1e5 && Math.abs(p.y) <= 1e5)) return
            new ChainLightningFx(this.game, path[0], path.slice(1), { follow: path.map(p => this.actors[p.actor]) })
            return
        }
        if (e.action === "result" && e.outcome) {
            const o = e.outcome
            if(o.kind==='extraction'){
                const index=o.victim
                if(u.name==='serginho'&&o.floor===this.game.floor&&Number.isSafeInteger(index)&&index>=0&&
                    e.world!==undefined&&Number.isSafeInteger(e.world)&&e.world>this.resync&&
                    ['Falha','Comum','Elite','Soberana'].includes(o.result)&&e.world>(this.extractions.get(index)?.world??0)){
                    this.extractions.set(index,{world:e.world,floor:o.floor,rise:o.result!=='Falha',expires:performance.now()+replicaAudioWindowMs})
                    this.presentExtraction(index)
                }
                return
            }
            if(o.kind==='blade'){
                if(u.name==='kirido' && u.visible && u.active && validBlade(o))playBlade(u,o)
                return
            }
            if(o.kind==="dice") return
            this.game.events.emit("adventure-result", u, o)
            return
        }
        if (e.action === "impact" && typeof e.value === "number" && Number.isFinite(e.value)) {
            if(u.visible) showDamageText(this.game, u.x, u.y, Math.round(e.value), { source: u, type: e.kind })
            if(e.value<=0 || e.kind==="heal" || !Number.isSafeInteger(e.attacker) || !this.actors[e.attacker!] ||
                !Number.isSafeInteger(e.world) || e.world!<=this.resync) return
            if(!this.tryAction(e,u) && e.world!>this.world && this.pending.size<128)
                this.pending.set(e.seq,{event:e,expires:performance.now()+200})
        }
        if (e.action === "death" && u.active) {
            u.stopMoving()
            u.active = false
            u.body.enable = false
            u.hud?.setVisible(false)
        }
        if (e.frame && u.texture.has(e.frame)) u.setFrame(e.frame)
    }
    /** Bind to presentation identities already in this frame. No predicted paths. */
    bindings(){
        const result:Binding[]=[]
        const physical=this.game.audioDirector?.physical
        if(!physical)return result
        for(const [id,t] of physical.tracks){
            if(!physical.visible(t))continue
            const owner=this.actors.indexOf(t.actor.master??t.actor)
            if(owner<0)continue
            const summon=t.actor.master?t.actor.id:undefined
            const shot=t.source===t.actor?undefined:this.tracked.get(t.source as Phaser.GameObjects.Sprite)
            if(t.source!==t.actor && !shot)continue
            const victim=t.target && ("master" in t.target && t.target.master ? (t.target as Creature).id : this.actors.indexOf(t.target as Creature))
            if(victim===-1)continue
            result.push({id,key:t.key,owner,summon,shot,victim})
        }
        return result
    }
    reconcile(rows:Binding[]|undefined,special:AdventureA10Events,observed:ReadonlySet<Creature>){
        const audio=this.game.audioDirector?.physical
        if(!audio || this.session.host)return
        const live=new Set<number>()
        const expires=performance.now()+bindingTimeoutMs
        if(Array.isArray(rows))for(const row of rows){
            if(!row || !Number.isSafeInteger(row.id) || row.id<=0 || !Number.isSafeInteger(row.owner))continue
            const {id,key,owner,shot,summon,victim}=row
            const actor=this.actors[owner]
            if(!actor?.visible || !observed.has(actor) || typeof key!=="string" || technique(key)?.hero!==actor.name ||
                sounds[key]?.mode!=="persistent" || live.has(id))continue
            const clone=["kiMist","kiGather","kiDash"].includes(key)
            const flight=flightTextures[key]!==undefined
            if(clone!==(summon!==undefined) || flight!==(shot!==undefined))continue
            if(shot!==undefined && (!Number.isSafeInteger(shot) || shot<=0 ||
                this.displayed.get(shot)?.texture.key!==flightTextures[key]))continue
            if(summon!==undefined && (typeof summon!=="string" || !/^summon:\d{1,16}$/.test(summon) ||
                !this.summonVisible?.(summon,owner,false,false) || special.minions.get(summon)?.unit.name!=="chichi"))continue
            if(key==="kiMist" && special.minions.get(summon!)?.unit.mist!==victim)continue
            const source=shot!==undefined?this.displayed.get(shot):summon?special.minions.get(summon)?.sprite:actor
            const target=typeof victim==="string"?special.minions.get(victim)?.sprite:
                typeof victim==="number" && Number.isSafeInteger(victim) && observed.has(this.actors[victim])?this.actors[victim]:undefined
            if(!source?.active || !source.visible || !Number.isFinite(source.x) || !Number.isFinite(source.y) ||
                (victim!==undefined && (!target?.visible || !Number.isFinite(target.x) || !Number.isFinite(target.y))) ||
                ["kiMist","kiDash","frostRush"].includes(key)!==(victim!==undefined))continue
            audio.bind(id,key,actor,source,target,expires)
            live.add(id)
        }
        for(const id of audio.tracks.keys())if(!live.has(id))audio.stop(id)
    }
    capture(full = false) {
        this.flushQuiver()
        const shots: Shot[] = full ? [] : this.brief.splice(0)
        for (const o of this.game.perRoundFx.getChildren())
            if (o instanceof Phaser.GameObjects.Sprite && !this.tracked.has(o) && !isBladeSprite(o) && !shadowEventFx.has(o.texture?.key))
                this.tracked.set(o, ++this.next)
        for (const [o, id] of this.tracked) {
            if (o instanceof LifeTideImpactFx && !o.visibleToPeers) continue
            if (o.active && o.visible && !(o.cameraFilter & this.game.camera.id) && o.texture && o.frame) {
                if (!BolorInfestationFx.canCapture(o, this.game.camera.id)) continue
                const shot: Shot = [
                    id,
                    o.texture.key,
                    o.frame.name,
                    o.x,
                    o.y,
                    o.rotation,
                    o.scaleX,
                    o.scaleY,
                    o.flipX,
                    o.flipY,
                    o.depth,
                    o.originX,
                    o.originY,
                    o.alpha,
                ]
                const light = this.emitter?.emissionOf(o)
                if (light) shot[14] = light
                if (o instanceof HolyHit && o.fromQuiver) quiverHolyRows.add(shot)
                const attribution=this.poison.capture(o)
                if(attribution) shot[15]=attribution
                if (!full) this.sampled.add(id)
                shots.push(shot)
            }
        }
        return shots
    }
    apply(shots: Shot[], lines: Line[] = []) {
        const hadFlight = this.lunarFlight.size > 0
        this.lunarFlight.clear()
        const paths = Array.isArray(lines) ? lines.slice(0, 128).filter(validLine) : []
        while (this.links.length > paths.length) this.links.pop()?.destroy()
        paths.forEach((l, i) => {
            const g = (this.links[i] ??= this.game.add.graphics().setBlendMode(Phaser.BlendModes.ADD))
            g.clear().setDepth(l.depth).lineStyle(l.width, l.color, l.alpha)
            if (l.points.length > 1) g.strokePoints(l.points)
        })
        const seen = new Set<number>()
        for (const shot of shots) {
            if (!Array.isArray(shot) || shot.length<14 || shot.length>16) continue
            const [id, key, frame, x, y, rotation, sx, sy, fx, fy, depth, ox, oy, alpha] = shot
            if (
                typeof key !== "string" ||
                shadowEventFx.has(key) ||
                !this.game.textures.exists(key) ||
                !this.game.textures.get(key).has(frame) ||
                ![id, x, y, rotation, sx, sy, depth, ox, oy, alpha].every(Number.isFinite)
            )
                continue
            seen.add(id)
            this.poison.stage(id,key,x,y,Number.isSafeInteger(id) && id>0 && alpha>0 ? shot[15] : undefined)
            const sprite = this.displayed.get(id) ?? this.game.add.sprite(x, y, key, frame)
            const light = shot[14]
            if (validEmission(light)) this.emitter?.emitLight(sprite, light.params, light.elapsed)
            this.displayed.set(id, sprite)
            if (sprite.texture && sprite.texture.key !== key) sprite.setTexture(key, frame)
            else sprite.setFrame(frame)
            sprite.setRotation(rotation).setScale(sx, sy).setFlip(fx, fy).setOrigin(ox, oy).setDepth(depth).setAlpha(alpha)
            this.targets.set(sprite, { x, y })
            if (key === "luna-arcane" && alpha === 1) this.lunarFlight.add(sprite)
        }
        if (!hadFlight && this.lunarFlight.size) this.game.events.on("postupdate", this.trails)
        if (hadFlight && !this.lunarFlight.size) this.game.events.off("postupdate", this.trails)
        for (const [id, o] of this.displayed)
            if (!seen.has(id)) {
                this.poison.remove(id)
                this.targets.delete(o)
                o.destroy()
                this.displayed.delete(id)
            }
    }
    dispose() {
        this.quiver.clear()
        this.game.events.off("postupdate", this.trails)
        this.lunarFlight.clear()
        this.publishedPrimes.clear()
        this.announced.clear()
        this.barriers.clear()
        this.resetAudio()
        this.game.events.off("adventure-impact", this.impact)
        this.game.events.off("adventure-action", this.action)
        this.game.events.off("adventure-end-prime",this.endPrime)
        this.game.events.off("adventure-audio-stop",this.stopCue)
        this.game.events.off("adventure-result", this.result)
        this.game.events.off("adventure-lightning", this.lightning)
        this.game.events.off("adventure-attack", this.attack)
        this.game.events.off(Phaser.Scenes.Events.ADDED_TO_SCENE, this.add)
        this.game.events.off(Phaser.Scenes.Events.REMOVED_FROM_SCENE, this.remove)
        for (const detach of this.listeners) detach()
        for (const o of this.displayed.values()) o.destroy()
        for (const g of this.links) g.destroy()
        this.links.length = this.brief.length = 0
        this.sampled.clear()
        this.tracked.clear()
        this.displayed.clear()
        this.listeners.length = 0
    }
}
