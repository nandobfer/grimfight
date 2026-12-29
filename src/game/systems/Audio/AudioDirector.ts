import { ExplorationAudio } from "./ExplorationAudio"
import { explorationPack } from "./ExplorationAudioCatalog"
import { PhysicalHeroAudio } from "./PhysicalHeroAudio"
import { physicalKeys, technique } from "./PhysicalHeroAudioCatalog"
import { ArtifactAudio } from "./ArtifactAudio"
import { artifactPack, isGear, targeted } from "./ArtifactAudioCatalog"
import { TraitAudio } from "./TraitAudio"
import { traitCue, traitPack, type TraitCue } from "./TraitSounds"
import type { SynergyMetric } from "./TraitAudioMetrics"
import { heroCue, heroSounds, heroScopes, type HeroCue } from "./HeroAbilityAudioCatalog"
import type { AbilityMetric } from "./HeroAbilityMetrics"
import { fireKeys, firePack, fireSounds, signature as fireSignature } from "./FireAudioCatalog"
import { FireAbilityAudio } from "./FireAbilityAudio"
import { signature, scopedCues } from "./BestiaryAudio"
import { arcaneFlights, arcaneScopes, type Resolution } from "./ArcaneAudio"
import { arcane, arcaneSounds } from "./ArcaneAudioCatalog"
import { arcaneMetrics, executionKey } from "./ArcaneMetrics"
import { bestiaryPack } from "./BestiaryAudioCatalog"
import { BestiaryMetrics, type BestMetric } from "./BestiaryMetrics"
import type { Game } from "../../scenes/Game"
import type { AdventureMusic } from "./AdventureMusic"
import type { Creature } from "../../creature/Creature"
import { Lifetime } from "../../tools/Lifetime"
import { sounds, progressionSounds, Variations, type Cue, type Point } from "./AudioCatalog"
import { ProgressionAudio } from "./ProgressionAudio"
import { AudioMixer, budget, type Metric, type Voice, type DungeonMetric } from "./AudioMixer"
import { audioSettings } from "./AudioSettings"
import { audioSession } from "./AudioSession"
import type { TowerMusic } from "./TowerMusic"
import { navigation } from "./NavigationAudio"
import { navigationSounds } from "./NavigationSounds"
import { CommerceAudio, type tradeMetrics } from "./CommerceAudio"
import { fatal, impact } from "./CombatAudioResolver"
import { profile } from "./CombatAudioProfiles"
import { DEFAULT_PROJECTILE_SPEED, flightDistance, projectileFlightLimitMs } from "../../objects/Projectile/ProjectileLifecycle"
import { combatNow } from "../CombatClock"
import { IceLightningAudio } from "./IceLightningAudio"
import { occurrenceId } from "./CombatAudio"
import { iceOwners, signature as iceSignature, skillMetrics } from "./IceLightningSounds"
import { forestPack,isStrike13 } from "./FrostForestAudioCatalog"
import { legacyAttacks } from "../Adventure/Expedition/AdventureBossCatalog"
import { BOSS_SPECIES } from "../MonsterAttacks/MonsterAttackPatterns"
import { nativeStrike, templeStrike, templePack, strikeNames } from "./TempleAbyssAudioCatalog"
import { royalNames } from "./DungeonAudioCatalog"
import { announcedAttack } from "./InfernoNecropolisAudio"
import { lairAttack, lairPack } from "./DragonsLairCatalog"
import { underworldPack, underworldStrikeIds, infernal } from "./InfernoNecropolisCatalog"
import { regionFor, type RegionalMetric, type WarningSample } from "./InfernoNecropolisMetrics"
import { PoisonAbilityAudio } from "./PoisonAbilityAudio"
import { isPoison, poisonSounds, type PoisonCue } from "./PoisonAudioCatalog"

type Listener = { focus: () => Point; sees: (p: Point, surface?:boolean) => boolean; hero: Creature; isPartyHero?:(actor:Creature)=>boolean; group?:(actor?:Creature,victim?:Creature,step?:boolean)=>object|undefined }
type Playback = {
    readyOnly?: boolean
    finalImpact?: boolean
    resolution?:Resolution
    stale?:boolean
    unavailable?:()=>void
    resumed?: boolean
    layer?: Voice["layer"]
    step?: number
    victim?: Creature; loop?: string; result?: boolean; occurrence?:number
    summon?: Phaser.GameObjects.Sprite; summonId?: string
    valid?:()=>boolean; started?:()=>void; priority?:number
    rejected?:()=>void
    grouped?:()=>void
    doorVisible?:()=>boolean
    confirmation?:object
    timing?:()=>{offset:number;duration?:number}
    gesture?:object
    merchantOpen?:()=>boolean
    trade?:(status:"muted"|"dropped",key:Cue)=>void
}
type Batch = {
    groupedFalls?: Array<{grouped:()=>void; rejected?:()=>void}>
    artifactVoice?: Voice
    poisonGroup?:boolean; poisonFollowers?:number; replicaEnd?:number
    at: number; point: Point; priority: number; volley: boolean; started: boolean; followers: number
    rank: number; pending: boolean; flightEnd?:number; playing?:boolean
    bestFollowers: number; best:boolean; abilities:number
    skillFollowers?:number
    join?: (scope:number, actor?:Creature, summon?:Phaser.GameObjects.Sprite, point?:Point, victim?:Creature, encounter?:object)=>void
}
export const replicaAudioWindowMs=200
function emphasis(key:Cue){
    if(key==="block" || key==="aegisBlock" || key==="absorb" || key==="breach") return 2
    return key.startsWith("critical-") || key==="gelCrit" ? 1 : 0
}
export function spatial(p: Point, center: Point, halfWidth: number, world: boolean) {
    const dx = p.x - center.x
    return {
        pan: Math.max(-1, Math.min(1, dx / Math.max(1, halfWidth))),
        volume: world ? 1 / (1 + (Math.hypot(dx, p.y - center.y) / 420) ** 2) : 1,
    }
}
export function preparation(remainingMs: number, speed: number) {
    const duration = Math.min(sounds.explosion.impact, remainingMs / 1000 / speed)
    return { duration, offset: sounds.explosion.impact - duration }
}
export class AudioDirector {
    adventureMusic?:AdventureMusic
    tower?:TowerMusic
    readonly ice: IceLightningAudio
    private seenSkills = new Set<string>()
    readonly artifacts = new ArtifactAudio()
    private retryLoop = new Map<string,number>()
    readonly life = new Lifetime()
    private variants = new Variations()
    private lastAbilityFile=new Map<Cue,string>()
    private recent = new Map<string, Batch>()
    private collective = new Map<number, Batch>()
    private scoped = new Map<number,Set<()=>void>>()
    private attachedVoices = new Set<()=>void>()
    private round = {}
    private barriers=new Map<number,{point:Point;actor:Creature;id:string;hidden:boolean;retryAt:number}>()
    private barrierVoices=new WeakMap<Voice,{actor:Creature;token:number}>()
    private moveBarriers=()=>{
        for(const barrier of this.barriers.values()){
            const {id,point}=barrier
            const voice=this.loops.get(id)
            if(!this.sees(point)){
                barrier.hidden=true
                this.loops.delete(id)
                voice?.stop()
            }else if(barrier.hidden || (!voice && performance.now()>=barrier.retryAt && this.audible("combat"))){
                barrier.hidden=false
                if(!voice && this.audible("combat"))this.sustained.get(id)?.()
            }else if(voice?.move){
                const pos=this.layerPosition(point)
                voice.move(pos.pan,pos.volume*sounds.aegisHum.gain)
            }
        }
    }
    private forgetBarriers(){
        for(const {id} of this.barriers.values())this.stopPersistent(id)
        this.barriers.clear()
    }
    renewal(actor:Creature,token:number){
        if(!this.audible("combat"))return
        this.metric("ability_renewals")
        for(const voice of this.mixer!.voices){
            const old=this.barrierVoices.get(voice)
            if(old?.actor===actor && old.token===token){
                this.metric("ability_overlap")
                break
            }
        }
    }
    cancelCue(id:number) {
        const barrier=this.barriers.get(id)
        if(barrier){
            this.stopPersistent(barrier.id)
            this.barriers.delete(id)
        }
        if(this.listener && !this.scene.isAdventureReplica) this.scene.events.emit("adventure-audio-stop",id)
        for(const stop of this.scoped.get(id)??[]) stop()
        this.scoped.delete(id)
    }
    resetRemoteAudio(defeat = false){
        if(!this.scene.isAdventureReplica) return
        this.forgetBarriers()
        // The final frame can beat the end of a hero's death voice; terminal() picks the result right after.
        const death = defeat ? this.lastDeath : undefined
        if(death) {
            death.voice.result = true
            this.resultVoice = death.voice
        }
        this.clear(true)
        this.lastDeath = death
    }
    readonly progression = new ProgressionAudio(this)
    readonly poison = new PoisonAbilityAudio(this)
    finishFlight(id:number){
        if(this.scene.isAdventureReplica){
            const batch=this.collective.get(id)
            if(batch) batch.replicaEnd=Infinity
            return
        }
        // Keep the final physics step together, including a point-blank volley.
        queueMicrotask(()=>{if(!this.poison.flying(id)) this.collective.delete(id)})
    }
    revealedFlights(){
        const now=performance.now()
        for(const [id,batch] of this.collective){
            if(batch.replicaEnd===undefined) continue
            if(this.poison.flying(id)) batch.replicaEnd=undefined
            else if(batch.replicaEnd===Infinity) batch.replicaEnd=now+replicaAudioWindowMs
            else if(now>=batch.replicaEnd) this.collective.delete(id)
        }
    }
    private primes=new Map<number,{voice:Voice;owner?:Creature}>()
    stopPrime(id?:number,owner?:Creature){
        if(id===undefined){
            for(const {voice} of this.primes.values()) voice.stop()
            this.primes.clear()
            return
        }
        const prime=this.primes.get(id)
        if(owner && prime?.owner!==owner) return
        this.primes.delete(id)
        prime?.voice.stop()
    }
    private results = new Map<string, Cue | "music">()
    private lastDeath?: { voice: Voice; at: number; actor?: Creature }
    // The killing hit and a simultaneous prize can both precede synchronous idle.
    private readonly spellTails=new Map<Voice,number>()
    private resultVoice?: Voice
    private terminalVoice?: Voice
    private finalImpactPause = false
    private loops = new Map<string, Voice>()
    private sustained = new Map<string, () => void>()
    private prepared?: { actor: Creature; file: string }
    private epoch = 0
    private forestEpoch=0
    leaveForestTheme(){
        this.forestEpoch++
        for(const voice of this.mixer?.voices??[])
            if(!voice.preview && sounds[voice.key].pack===forestPack)voice.stop()
    }
    private themeEpoch = 0
    invalidateTheme(){
        this.themeEpoch++
    }
    get generation(){return this.epoch}
    private progressionEpoch = 0
    private audition = 0
    private blurred = false
    private paused = false
    private auditionActive = false
    get debug() { return this.auditionActive }
    set debug(value: boolean) {
        this.auditionActive = value
        if (value) {
            this.resetProgression()
            this.clear()
        } else this.resumePersistent()
    }
    grouped = 0
    dropped = 0
    mixer?: AudioMixer
    static current?: AudioDirector
    readonly physical=new PhysicalHeroAudio(this)
    private restoring=false
    restore(actions:()=>void){
        this.restoring=true
        try {actions()} finally {this.restoring=false}
    }
    physicalMetric(key:"played"|"grouped"|"dropped"|"motion"|"orphan",count=1){
        if(!this.debug && !this.life.disposed)this.scene.events.emit("audio-metric",`skill_physical_${key}`,count)
    }
    fadePhysical(id:string){
        const voice=this.loops.get(id)
        if(!voice?.fade)return this.stopPersistent(id)
        this.loops.delete(id)
        voice.fade()
    }
    movePhysical(id:string,point:Point,gain:number){
        const voice=this.loops.get(id)
        if(!voice)return false
        if(voice.move){
            const {pan,volume}=this.layerPosition(point)
            voice.move(pan,volume*gain)
        }
        return true
    }
    readonly fire:FireAbilityAudio
    constructor(
        private scene: Game,
        private listener?: Listener,
    ) {
        const life = this.life
        this.fire = new FireAbilityAudio(scene,this)
        this.ice = new IceLightningAudio(scene)
        life.on(scene.events,"postupdate",()=>this.traits.sync())
        life.add(()=>this.traits.clear())
        life.add(()=>this.exploration.clear())
        life.on(scene.events,"postupdate",()=>this.ice.sync())
        life.add(()=>this.ice.clear())
        life.add(()=>this.artifacts.reset())
        AudioDirector.current = this
        life.on(scene.events,"postupdate",this.physical.tick)
        life.add(this.physical.reset)
        life.on(scene.events,"postupdate",()=>{
            if(scene.state==="fighting" || scene.isAdventureReplica) this.poison.update()
        })
        life.on(scene.events,"update",this.moveBarriers)
        life.add(() => {
            this.adventureMusic?.close()
            this.adventureMusic=undefined
            this.stopPrime()
            this.poison.clear()
            this.forgetBarriers()
            this.progression.cancel()
            this.bestiary.finish()
            for(const stop of this.attachedVoices) stop()
            this.collective.clear()
            this.sustained.clear()
            this.loops.clear()
            if (AudioDirector.current === this) AudioDirector.current = undefined
        })
        life.bindTo(scene.events, ["shutdown", "destroy"])
        life.on(scene.events, "gamestate", (state: string) => {
            this.physical.reset()
            this.recent.clear()
            this.collective.clear()
            if (state === "fighting") {
                for(const voice of this.spellTails.keys()) voice.stop()
                this.spellTails.clear()
                this.resetProgression()
                this.round = {}
                this.resultVoice?.stop()
                this.resultVoice = undefined
                this.terminalVoice = undefined
                this.lastDeath = undefined
                this.results.clear()
                this.warm()
            } else {
                this.poison.clear()
                this.ice.clear()
                this.traits.clear()
                this.seenSkills.clear()
                this.bestiary.finish()
                this.forgetBarriers()
                this.sustained.clear()
                if(!this.resultVoice && this.lastDeath && performance.now()-this.lastDeath.at<=budget.late){
                    this.resultVoice=this.lastDeath.voice
                    this.resultVoice.result=true
                    this.resultVoice.priority=1
                }
                this.clear(true,false,true,!this.listener && !!scene.roundFlow?.isEnding,this.finalImpactPause)
            }
        })
        const suspended = new Set<unknown>()
        for (const events of [scene.events, scene.game.events]) {
            life.on(events, "pause", () => {
                suspended.add(events)
                this.adventureMusic?.pause()
                this.paused = true
                if (!this.debug && AudioDirector.current===this) audioSession.music?.gamePause(true)
                this.clear(events === scene.events && !!this.terminalVoice && this.resultVoice === this.terminalVoice, true,
                    false,false,events===scene.events && this.finalImpactPause)
                this.finalImpactPause=false
            })
            life.on(events, "resume", () => {
                suspended.delete(events)
                this.paused = suspended.size > 0
                if (!this.debug && AudioDirector.current===this) audioSession.music?.gamePause(this.paused)
                this.resumePersistent()
            })
        }
        const manager = scene.sound as Phaser.Sound.WebAudioSoundManager
        if (!manager?.context || !manager.destination) return
        try {
            const ctx = manager.context
            life.add(() => navigation.detach(this))
            const mixer = (this.mixer = navigation.attach(this, ctx, manager.destination, this.metric))
            life.add(() => mixer.dispose())
            const music=audioSession.music
            if(music){
                const report:NonNullable<typeof music.reportTheme>=(...args)=>scene.events.emit("music-s26",...args)
                music.reportTheme=report
                life.add(()=>{if(music.reportTheme===report)music.reportTheme=undefined})
            }
            const observe=(file:string)=>{
                if(this.debug)return
                const region=regionFor(scene.appearance?.theme)
                if(!region || !file.startsWith(`audio/${region==="covil"?lairPack:underworldPack}/`))return
                const epoch=this.regionalEpoch
                return (ms:number)=>{
                    if(epoch!==this.regionalEpoch || life.disposed)return
                    this.dungeonMetric(`${region}_loads`)
                    this.dungeonMetric(`${region}_ms`,ms)
                }
            }
            mixer.cache.observeLoad=observe
            life.add(()=>{if(mixer.cache.observeLoad===observe)mixer.cache.observeLoad=undefined})
            const old = manager.pauseOnBlur
            manager.pauseOnBlur = false
            life.add(() => {
                manager.pauseOnBlur = old
            })
            let available = false
            let interfaceEnabled = false
            let combatEnabled = false
            const prepare = () => {
                const audible = !this.silent() && audioSettings.read().interface > 0 && ctx.state === "running"
                if (audible && !available) this.warm()
                available = audible
            }
            const sync = () => {
                const prefs = audioSettings.read()
                mixer.apply(prefs)
                prepare()
                const enabled = !this.silent() && prefs.interface > 0
                if(!prefs.combat && combatEnabled) {
                    for(const [id,voice] of this.loops) if(isPoison(voice.key)) this.stopPersistent(id)
                }
                if(prefs.combat && !combatEnabled && !this.silent()) this.warmPoison()
                combatEnabled=!!prefs.combat
                if (this.listener && enabled && !interfaceEnabled) this.warmPanel(["merchant"])
                interfaceEnabled = enabled
                if (this.silent()) this.clear()
                else {
                    if (!prefs.combat) this.artifacts.reset()
                    if (!prefs.interface) this.resetProgression(false)
                    this.resumePersistent()
                }
            }
            const state = () => {
                prepare()
                if (ctx.state !== "running") {
                    navigation.invalidate()
                    this.clear()
                }
                else {
                    this.metric("activated")
                    this.resumePersistent()
                }
            }
            const focus = () => {
                this.blurred = document.hidden || !document.hasFocus()
                sync()
            }
            const abort = new AbortController()
            life.add(() => abort.abort())
            const opts = { signal: abort.signal, capture: true }
            for (const event of ["keydown", "pointerdown", "touchend"]) window.addEventListener(event, this.unlock, opts)
            for (const event of ["blur", "focus"]) window.addEventListener(event, focus, opts)
            document.addEventListener("visibilitychange", focus, opts)
            ctx.addEventListener("statechange", state, opts)
            life.add(audioSettings.subscribe(sync))
            audioSettings.onCommit = this.volume
            life.add(() => {
                if (audioSettings.onCommit === this.volume) audioSettings.onCommit = undefined
            })
            focus()
            if (!available) this.warm()
        } catch {
            life.dispose()
            this.mixer = undefined
        }
    }
    private regionalEpoch=0
    private samples=new Set<WarningSample>()
    trackWarning(sample:WarningSample){
        this.samples.add(sample)
        sample.onFinish=()=>this.samples.delete(sample)
    }
    finishWarnings(){
        for(const sample of this.samples)sample.finish()
    }
    endUnderworld(){
        this.regionalEpoch++
        this.finishWarnings()
        for(const voice of this.mixer?.voices??[])
            if(!voice.preview && (sounds[voice.key].pack===underworldPack || sounds[voice.key].pack===lairPack))voice.stop()
    }
    dungeonMetric(key:DungeonMetric|RegionalMetric,count=1){
        if(!this.debug) this.scene.events.emit("audio-metric",key,count)
    }
    audible(channel:"combat"|"ambient", requireRunning=true){
        return !this.life.disposed && !this.paused && !this.debug && !this.silent() &&
            !!audioSettings.read()[channel] && (!requireRunning || this.mixer?.ctx.state==="running")
    }
    get hero(){ return this.listener?.hero }
    sees(point:Point,key?:Cue){return !this.listener || this.listener.sees(point,key==="silverWall")}
    private layerPosition(point?:Point){
        const camera=this.scene.cameras.main
        return point ? spatial(point,this.listener?.focus()??camera.midPoint,camera.worldView.width/2,!!this.listener) : {pan:0,volume:1}
    }
    layer(id:string,key:Cue,point:Point|undefined,level:number,started?:(elapsedMs:number)=>void,valid?:()=>boolean,unavailable?:()=>void){
        if(!this.audible(sounds[key].channel==="combat"?"combat":"ambient") || (point && !this.sees(point))) return this.stopPersistent(id)
        const voice=this.loops.get(id)
        if(!voice){
            const requested=performance.now()
            this.play(key,point,undefined,false,{loop:id,started:started && (()=>started(performance.now()-requested)),layer:{point,level},valid,unavailable})
            return
        }
        voice.layer={point,level}
        if(voice.move){
            const pos=this.layerPosition(point)
            voice.move(pos.pan,pos.volume*level*sounds[key].gain)
        }
    }
    private metric = (key: Metric | typeof tradeMetrics[number] | typeof skillMetrics[number] | typeof arcaneMetrics[number] | BestMetric | AbilityMetric | SynergyMetric, count=1, confirmation?:object) => {
        if (key === "dropped") this.dropped++
        if (this.debug || this.life.disposed) return
        if (confirmation) this.scene.events.emit("audio-metric",key,count,confirmation)
        else this.scene.events.emit("audio-metric",key,count)
    }
    readonly commerce = new CommerceAudio(this, this.metric)
    readonly exploration=new ExplorationAudio(this,()=>this.scene.combatClock.nowMs,
        (key,n)=>{if(!this.debug)this.scene.events.emit("audio-metric",key,n)})
    readonly traits = new TraitAudio(this,this.metric)
    warmTraits(keys:readonly TraitCue[]){
        if(!this.mixer || !this.audible("combat"))return
        for(const key of keys)for(const file of sounds[key].files)void this.mixer.cache.get(file)
    }
    readonly bestiary = new BestiaryMetrics(this.metric)
    warmPanel(keys: Cue[]) {
        if (this.life.disposed || this.silent() || !audioSettings.read().interface || !this.mixer) return
        for (const key of keys) for (const file of sounds[key].files) void this.mixer.cache.get(file)
    }
    setAudition(active: boolean) {
        if (AudioDirector.current!==this || this.life.disposed) return
        this.adventureMusic?.audition(active)
        if (active) this.tower?.audition(true)
        this.debug = active
        audioSession.music?.gamePause(!active && this.paused)
        if (!active) this.tower?.audition(false)
        if (!active) this.resumePersistent()
    }
    private volume = () => this.metric("volume")
    unlock = () => {
        const ctx = this.mixer?.ctx
        if (ctx && ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {})
    }
    private silent() {
        const s = audioSettings.read()
        return s.muted || !s.master || (this.blurred && s.muteBlur)
    }
    private warnings:readonly string[]=[]
    warmImpact(key:Cue){
        if(!this.mixer || !this.audible("combat"))return
        const cache=this.mixer.cache
        const file=this.variants.candidates(key).find(f=>cache.available(f))
        if(file)void cache.get(file)
    }
    warmWarnings(attacks:readonly string[]){
        this.warnings=attacks
        const mixer=this.mixer
        if(!mixer || this.silent() || !audioSettings.read().combat) return
        for(const id of attacks) if(announcedAttack(id) || isStrike13(id) || templeStrike(id)){
            for(const file of sounds[`${id}-warning`].files) void mixer.cache.get(file)
            if(lairAttack(id))for(const file of sounds[`${id}-burst`].files) void mixer.cache.get(file)
        }
    }
    private warmPoison(){
        const mixer=this.mixer
        if(!mixer || !audioSettings.read().combat) return
        const owners=new Set(this.scene.playerTeam?.getChildren?.().map(u=>u.name))
        for(const key of Object.keys(poisonSounds) as PoisonCue[])
            if(owners.has(poisonSounds[key].owner)) void mixer.cache.get(this.variants.peek(key))
    }
    private warm() {
        this.traits.warm()
        const mixer = this.mixer
        if (!mixer) return
        if(!this.listener){
            const names=new Set(this.scene.enemyTeam?.getChildren?.().map(u=>u.name))
            const warnings=names.has("skeleton_king")?Object.keys(royalNames):[]
            for(const id of Object.keys(strikeNames)){
                if(nativeStrike(id)?names.has(id):names.has(["solar-blade","sky-aegis","light-judgment","wings"].includes(id)?"seraph":"devourer"))
                    warnings.push(id)
            }
            for(const id of underworldStrikeIds)if(names.has(infernal.has(id)?"archdemon":"lich"))warnings.push(id)
            for(const u of this.scene.enemyTeam?.getChildren?.()??[])
                if(u.name==="glacial_guardian" || u.name==="ancient_ent" || u.name==="elder_dragon")warnings.push(...legacyAttacks(BOSS_SPECIES[u.name].theme))
                else if(announcedAttack(u.name))warnings.push(u.name)
            this.warmWarnings(warnings)
        }
        if(this.silent()) return
        this.warmPoison()
        const needed = new Set<Cue>(["gold", "chest", "death", "heal"])
        for (const key of Object.keys(progressionSounds) as Cue[]) {
            if (this.listener && key === "roundDefeat") continue
            void mixer.cache.get(this.variants.peek(key))
        }
        const roster: Record<string, Cue[]> = {
            maximus: ["slash", "steel", "block"],
            laherce: ["arrow", "arrowHit"],
            megumin: ["fireball", "fireHit", "explosion"],
            jadis: ["freeze", "shatter","iceShell"],
            ymir: ["freeze","shatter","iceShell","novaWave"],
            jacrost: ["freeze","shatter","iceShell"],
            reno: ["shatter"],
            statikk: ["lightning"],
        }
        const party=this.scene.playerTeam?.getChildren() ?? []
        for (const u of party) for (const k of roster[u.name] ?? []) needed.add(k)
        for(const k of Object.keys(heroSounds) as HeroCue[]){
            const s=heroSounds[k]
            if(s.signature && party.some(u=>u.name===s.hero && this.sees(u)))
                void mixer.cache.get(this.variants.peek(k))
        }
        for (const u of this.scene.playerTeam?.getChildren() ?? []) {
            for(const k of fireKeys) if(fireSounds[k].owner===u.name) needed.add(k)
            for(const [k,name] of Object.entries(iceOwners)) if(name===u.name)
                void mixer.cache.get(sounds[k as Cue].files[0])
            for(const def of Object.values(arcaneSounds)) if(def.owner===u.name)
                void mixer.cache.get(def.files[0])
        }
        for (const k of needed) for (const file of sounds[k].files) void mixer.cache.get(file)
        for(const team of [this.scene.playerTeam,this.scene.enemyTeam]){
            for(const u of team?.getChildren?.()??[]){
                if (audioSettings.read().combat && (!this.listener || this.sees(u))) for(const item of u.items ?? []) {
                    if(isGear(item.key)) needed.add(item.key)
                    if(item.key==="prowlersclaw") needed.add("clawArrival")
                }
                const w=profile(u).weapon
                for(const key of physicalKeys)if(technique(key)?.hero===u.name)void mixer.cache.get(this.variants.peek(key))
                const s=signature(u.name)
                if(s && (!this.listener || this.listener.sees(u))) {
                    for(const k of [s.step,s.attack,s.effects[0]]) if(k) void mixer.cache.get(sounds[k].files[0])
                }
                if(w) void mixer.cache.get(sounds[`ready-${w}`].files[0])
            }
        }
        for(const k of needed) if(isGear(k)) void mixer.cache.get(this.variants.peek(k))
    }
    private clear(keepResult = false, keepNavigation = false, finishSpells = false, finishing = false, keepImpact = false) {
        this.finishWarnings()
        if(finishing) this.artifacts.finish()
        else if(!keepImpact) {
            this.finalImpactPause=false
            this.artifacts.reset()
        }
        const now=performance.now()
        for(const [voice,at] of this.spellTails)
            if(!finishSpells || now-at>budget.late) this.spellTails.delete(voice)
        this.progression.cancel()
        this.epoch++
        this.exploration.clear()
        this.stopPrime()
        for(const stop of this.attachedVoices) stop()
        this.scoped.clear()
        this.loops.clear()
        this.lastDeath = undefined
        if (!keepResult) this.resultVoice = this.terminalVoice = undefined
        this.stopPreview()
        this.mixer?.stop(undefined, this.resultVoice, keepNavigation,this.spellTails,this.artifacts.terminal)
        for(const v of this.mixer?.voices ?? []) if(v!==this.artifacts.terminal && sounds[v.key]?.pack===artifactPack)
            this.metric("artifact_residual")
        this.recent.clear()
        this.collective.clear()
    }
    dispose() {
        this.bestiary.finish()
        this.clear()
        this.life.dispose()
    }
    resetProgression(resetCombat = true) {
        this.progressionEpoch++
        if (resetCombat) {
            this.finalImpactPause=false
            this.artifacts.reset()
        }
        for (const v of this.mixer?.voices ?? [])
            if (!v.preview && v.channel==="interface" && sounds[v.key]?.pack===artifactPack) v.stop()
        this.progression.cancel()
    }
    canSignal() {
        return !this.life.disposed && !this.debug && !this.paused && !this.silent() &&
            audioSettings.read().interface > 0 && this.mixer?.ctx.state === "running"
    }
    level(count = 1) {
        if (this.progression.level(count)) this.metric("level_grouped")
    }
    terminal(humans: readonly {unit: Creature}[]) {
        const death = this.lastDeath
        const eligible = death && performance.now() - death.at <= budget.late &&
            humans.some(p => p.unit === death.actor)
        const key = eligible ? "death" : "gameOver"
        if (this.result("defeat", key) && this.resultVoice?.key === key)
            this.terminalVoice = this.resultVoice
    }
    suppressedResult(reason: "restore" | "repeat") {
        this.metric(reason === "restore" ? "result_restored" : "result_repeat_suppressed")
    }
    /** First confirmed signal owns the result across combat, interface and music. */
    claimResult(id:string, start:()=>boolean) {
        if (this.results.has(id) || this.life.disposed) return false
        this.results.set(id,"music")
        if (!start()) {
            this.results.delete(id)
            return false
        }
        if (this.resultVoice && fatal(this.resultVoice.key)) {
            const death=this.resultVoice
            this.resultVoice=undefined // A pending decode checks this identity before playback.
            death.stop()
        }
        return true
    }
    result(id: string, key: Cue) {
        if (this.life.disposed) return false
        const previous = this.results.get(id)
        if (previous && previous !== "music") {
            this.metric(previous === key ? "result_duplicate" : "result_conflict")
            return false
        }
        this.results.set(id, key)
        this.metric("result_confirmed")
        // Music already is the cue; the caller still adds its independent reward sounds.
        if (previous === "music") {
            this.metric("result_played")
            return true
        }
        if (key === "death" && this.lastDeath && performance.now() - this.lastDeath.at <= budget.late) {
            this.resultVoice = this.lastDeath.voice
            this.resultVoice.result = true
            this.resultVoice.priority = 1
            if (this.mixer?.voices.has(this.resultVoice)) this.metric("result_played")
        } else if (key !== "death" || !this.scene.isAdventureReplica) {
            // A full snapshot can end the replica without a live death event.
            this.play(key, undefined, undefined, false, { result: true })
        }
        return true
    }
    private resumePersistent() {
        if (this.paused || this.debug || this.silent() || this.mixer?.ctx.state !== "running") return
        this.warmWarnings(this.warnings)
        for (const [id, resume] of this.sustained) if (!this.loops.has(id)) resume()
    }
    startPersistent(id: string, key: Cue, point?: Point, actor?: Creature, victim?:Creature) {
        if (this.life.disposed || sounds[key].mode !== "persistent" || this.sustained.has(id)) return
        this.sustained.set(id, () => {
            if (actor && !actor.active) return this.stopPersistent(id)
            this.play(key, point, actor, false, { loop: id,victim,
                valid:()=>!victim || (victim.active && !!actor?.active && !actor.frozen && this.canHear(actor,victim)) })
        })
        this.resumePersistent()
    }
    stopPersistent(id: string,fade=false) {
        this.retryLoop.delete(id)
        this.sustained.delete(id)
        const voice = this.loops.get(id)
        this.loops.delete(id)
        if(fade && voice?.fade) voice.fade()
        else voice?.stop()
    }
    moveFire(id:string,point:Point,key:Cue){
        const voice=this.loops.get(id)
        if(!voice)return false
        if(voice.move){
            const pos=this.layerPosition(point)
            voice.move(pos.pan,pos.volume*sounds[key].gain)
        }
        return true
    }
    movePersistent(id:string, point:Point, gain:number){
        const voice=this.loops.get(id)
        if(!voice){
            if(!this.audible("combat")) return
            const now=performance.now()
            if(!this.retryLoop.has(id)) this.retryLoop.set(id,now+1000)
            else if(now>=this.retryLoop.get(id)!){
                this.retryLoop.set(id,now+1000)
                this.sustained.get(id)?.()
            }
            return
        }
        const {pan,volume}=this.layerPosition(point)
        const level=volume*gain*sounds[voice.key].gain
        if(!voice.move) {
            voice.layer={point,level:gain}
            return
        }
        if(voice.position?.pan===pan && voice.position.volume===level) return
        voice.position={pan,volume:level}
        voice.move(pan,level)
    }
    canHear(actor: Creature, point: Point, key?:Cue) {
        return this.sees(point,key) && this.sees(actor)
    }
    private premature(key:Cue, occurrence?:number, result?:Resolution){
        if(arcane(key)?.role!=="result") return false
        if(result && result.key===key && occurrence && result.occurrence===occurrence &&
            Number.isFinite(result.at) && result.at<=performance.now()) return false
        this.metric("skill_early_blocked")
        return true
    }
    emit(key: Cue, point: Point, actor: Creature, volley = false, victim?: Creature, occurrence?:number, step?:number, recipients?:Creature[], valid?:()=>boolean, result?:Resolution) {
        if(this.restoring)return
        if (key in navigationSounds) return
        const placement=!this.listener && heroCue(key) && key.endsWith("Aura")
        const loot=key.startsWith("loot") && arcane(key) && this.scene.roundFlow?.isEnding
        if (this.life.disposed || this.scene.isAdventureReplica || (!placement && !loot && this.scene.state !== "fighting")) return
        const p = { x: point.x, y: point.y }
        if(this.premature(key,occurrence,result)) return
        if(iceSignature.has(key) || arcane(key)) occurrence??=occurrenceId(p)
        if (!this.canHear(actor, p, key) || (victim && this.listener && !this.listener.sees(victim))) return
        if(victim && (key==="fireHit" || key==="orbIgnite" || (sounds[key].pack===firePack && impact(key))))
            this.traits.fireContact(actor,victim)
        if (this.listener) {
            if(result) {
                // Dice and loot travel with the visual result and economy receipt respectively.
                if(key==="massCollapse" || key==="fateBlast")
                    this.scene.events.emit("adventure-action",actor,key,p,volley,victim,occurrence,step,undefined,result)
            } else if(recipients)this.scene.events.emit("adventure-action",actor,key,p,volley,victim,occurrence,step,recipients)
            else if(step!==undefined) this.scene.events.emit("adventure-action",actor,key,p,volley,victim,occurrence,step)
            else if(occurrence) this.scene.events.emit("adventure-action",actor,key,p,volley,victim,occurrence)
            else this.scene.events.emit("adventure-action", actor, key, p, volley, victim)
        }
        return this.play(key, p, actor, volley, { victim,occurrence,step,valid,resolution:result })
    }
    private rememberSkill(id:string) {
        if(this.seenSkills.has(id)) return false
        this.seenSkills.add(id)
        if(this.seenSkills.size>1024) this.seenSkills.delete(this.seenSkills.values().next().value!)
        return true
    }
    play(key: Cue, point?: Point, actor?: Creature, volley = false, options: Playback = {}) {
        if(this.restoring)return
        if (key in navigationSounds) return
        const def = sounds[key]
        const regional=def.pack===underworldPack || def.pack===lairPack
        const regionalEpoch=this.regionalEpoch
        const { loop, victim } = options
        const artifact = def.pack===artifactPack
        const spatialWorld=def.spatial || (!!this.listener && (key==="gold" || key==="chest"))
        const exploring=def.pack===explorationPack || (!!this.listener && (key==="gold" || key==="chest" || key==="stoneStep"))
        const rotate=regional || def.pack===firePack || def.pack===traitPack || def.pack===forestPack || artifact || exploring
        const gearId = artifact && options.occurrence ? `gear:${key}:${options.occurrence}` : undefined
        if(gearId && !this.rememberSkill(gearId)) return this.metric("artifact_suppressed")
        if(key==="aegisHum" && !loop && actor && point && options.occurrence && !this.life.disposed){
            const token=options.occurrence
            if(this.barriers.has(token))return
            const id=`aegis:${token}`
            const barrier={point,actor,id,hidden:false,retryAt:0}
            this.barriers.set(token,barrier)
            // The zone can outlive its caster. Retry only the local layer, never the announcement.
            this.sustained.set(id,()=>{
                if(!this.sees(point) || !this.mixer?.hasFreeSlot(key))return
                barrier.retryAt=performance.now()+500
                this.play(key,point,undefined,false,{loop:id})
                const voice=this.loops.get(id)
                if(voice)this.barrierVoices.set(voice,{actor,token})
            })
            this.resumePersistent()
            return
        }
        if(key==="lavaBody"){
            // Reserve slots during decoding too. Keep existing sources until they leave.
            let occupied=0
            for(const voice of this.loops.values())
                if(voice.key===key && ++occupied>=def.limit)return
        }
        if (def.mode === "persistent" && loop === undefined) return
        if (this.life.disposed || this.debug || this.paused) {
            options.rejected?.()
            return options.trade?.("dropped", key)
        }
        if(actor && victim && this.adventureMusic && !options.stale && !options.resumed)
            this.adventureMusic.action(combatNow(this.scene),key,actor,victim,options.occurrence)
        if (this.silent() || !audioSettings.read()[def.channel]) {
            options.rejected?.()
            return options.trade?.("muted", key)
        }
        if (point && this.listener && !(options.doorVisible?.()??this.sees(point,key))){
            options.rejected?.()
            return options.trade?.("dropped", key)
        }
        this.metric("requests")
        const measureSkill=fireSignature(key) && !options.resumed
        let settled=false
        const settleSkill=(played=false)=>{
            if(!measureSkill || settled)return
            settled=true
            this.scene.events.emit("audio-metric",played?"skill_fire_played":"skill_fire_dropped")
        }
        const step=options.step
        const spell=arcane(key)
        if(this.premature(key,options.occurrence,options.resolution)) return
        const skill=spell?executionKey(key,spell.role):iceSignature.has(key) && !step
        const forestEpoch=this.forestEpoch
        const tracked=options.occurrence && (traitCue(key) || spell || iceSignature.has(key) || key==="sparkJump" || (key==="shatter" && step===0) ||
            (def.pack===forestPack && (key.startsWith("warn-") || key.startsWith("land-"))))
        const identity=tracked?`${key}:${options.occurrence}:${step??0}`:undefined
        if(identity && !this.rememberSkill(identity)){
            if(spell) this.metric("skill_suppressed")
            if(key==="sparkJump") this.metric("skill_jump_blocked")
            if(key==="shatter") this.metric("skill_break_blocked")
            return
        }
        const best = def.pack === bestiaryPack
        const hero=heroCue(key)
        const ability=!!hero?.signature
        const encounter = best && this.listener?.group ? this.listener.group(actor,victim,key.startsWith("step")) : this.round
        if(best) this.bestiary.request(encounter)
        const mixer = this.mixer
        if (!mixer || mixer.ctx.state !== "running") {
            if(artifact) this.metric("artifact_dropped")
            options.rejected?.()
            if(ability)this.metric("ability_dropped")
            settleSkill()
            if(technique(key)?.phase==="signature")this.physicalMetric("dropped")
            if(best) this.metric("best_dropped")
            if(skill) this.metric("skill_dropped")
            if (options.result) this.metric("result_dropped")
            options.trade?.("dropped", key)
            return this.drop()
        }
        const measured=impact(key) && !!victim && step===undefined
        const tech=technique(key)
        const physicalSignature=tech?.phase==="signature"
        const poison=isPoison(key)?poisonSounds[key]:undefined
        const primary=poison?.role==="cast"
        if(primary) this.metric("poison_eligible")
        const local = actor && (this.listener ? actor === this.listener.hero : actor.team === this.scene.playerTeam)
        const camera = this.scene.cameras.main
        const { pan, volume } =
            point && spatialWorld
                ? spatial(point, this.listener?.focus() ?? camera.midPoint, camera.worldView.width / 2, !!this.listener)
                : { pan: 0, volume: 1 }
        const danger = victim && (this.listener ? victim === this.listener.hero : victim.team === this.scene.playerTeam)
        const gearThreat = danger && isGear(key) && targeted.has(key) && key!=="hextechgunblade"
        const detail=key.startsWith("ready-")||key==="pulse"||key==="drain"||key==="frostDrain"||key==="sparkJump"||(def.priority===4 && !poison)
        const wall=key==="bubblePop" && !victim
        const priority = options.priority ?? (
            options.result || gearThreat || (danger && (!detail || key==="sparkJump") && !(loop && arcane(key))) || (local && fatal(key)) ? 1 :
            wall ? 4 :
            detail || poison?.role==="loop" || poison?.role==="detail" ? def.priority :
            volley || local ? 2 : volume < 0.35 ? 4 : def.priority
        )
        const group=measured && key.startsWith("hit-") ? `contact-${key.split("-")[1]}-${priority}` : `${key}:${measured}`
        const at = performance.now()
        const bound=scopedCues.has(key)||arcaneScopes.has(key)||heroScopes.has(key)||key==="prowlersclaw"
        const scope=bound?options.occurrence:undefined
        const id=(measured && !primary) || poison?.role==="contact" ? options.occurrence : undefined
        const flightTime=this.scene.isAdventureReplica ? at : combatNow(this.scene,at)
        if(id!==undefined){
            // Live Nova and serpent members hold the group across physics steps.
            // Untracked projectiles keep S02's arrow-flight fallback.
            for(const [other,b] of this.collective){
                if(b.replicaEnd!==undefined ? at>=b.replicaEnd :
                    !b.playing && flightTime>=b.flightEnd! && !this.poison.flying(other)) this.collective.delete(other)
            }
        }
        const last=id===undefined ? (poison && options.occurrence ? undefined : this.recent.get(group)) : this.collective.get(id)
        const rank=wall ? -1 : emphasis(key)
        let followers=0
        let poisonFollowers=0
        const poisonGroup=!!poison || (id!==undefined && (this.poison.flying(id) || !!last?.poisonGroup))
        let bestFollowers=0
        if (
            !(options.grouped && (key==="chest" || key==="gold")) &&
            (!skill || key==="skyWard" || key==="skyWave") && !(key==="sparkJump" && identity) && loop === undefined && !options.result && !options.trade && last &&
            last.volley === volley && (scope===undefined ? !last.join : !!last.join) &&
            !fatal(key) &&
            (id!==undefined && !tech || key==="frostShield" || !point || Math.hypot(point.x-last.point.x,point.y-last.point.y)<budget.radius) &&
            (id!==undefined || (priority >= last.priority && at - last.at < def.groupMs))
        ) {
            // Choose one representative across timbres in the same physics step.
            // After dispatch only a newly threatened local player can break through.
            if(id!==undefined && last.pending && (priority<last.priority || (priority===last.priority && rank>last.rank))){
                followers=last.followers+1
                if(poisonGroup) poisonFollowers=(last.poisonFollowers??0)+1
                bestFollowers=(last.bestFollowers??0)+Number(last.best)
                last.pending=false
                this.grouped++
            } else if(id===undefined || priority!==1 || last.priority===1){
                // A coleta de uma queda agrupada também aguarda a voz representante.
                if(options.grouped && def.pack===explorationPack && key.startsWith("fall") && !last.started)
                    (last.groupedFalls??=[]).push({grouped:options.grouped,rejected:options.rejected})
                else options.grouped?.()
                settleSkill()
                if(scope!==undefined) last.join?.(scope,actor,options.summon,point,victim,encounter)
                if(ability){
                    if(last.started)this.metric("ability_grouped")
                    else last.abilities++
                }
                this.grouped++
                if(skill){
                    if(last.started) this.metric("skill_grouped")
                    else last.skillFollowers=(last.skillFollowers??0)+1
                }
                if(poisonGroup){
                    if(last.started) this.metric("poison_grouped")
                    else last.poisonFollowers=(last.poisonFollowers??0)+1
                }
                if(best) {
                    if(last.started) this.metric("best_grouped")
                    else last.bestFollowers=(last.bestFollowers??0)+1
                }
                if(artifact) {
                    if(last.artifactVoice) this.artifacts.bind(options.occurrence,last.artifactVoice)
                    if(last.started) this.metric("artifact_grouped")
                    else last.followers++
                }
                if(measured) {
                    if(last.started) this.metric("impact_grouped")
                    else last.followers++
                }
                if(physicalSignature){
                    if(last.started)this.physicalMetric("grouped")
                    else last.followers++
                }
                return
            }
        }
        const batch:Batch={at,priority,point:point??{x:0,y:0},volley,started:false,followers,rank,pending:id!==undefined,
            poisonGroup,poisonFollowers,replicaEnd:last?.replicaEnd,bestFollowers,best,abilities:Number(ability)}
        if(id===undefined) this.recent.set(group,batch)
        else {
            batch.flightEnd=this.poison.flying(id) ? flightTime :
                flightTime+projectileFlightLimitMs(DEFAULT_PROJECTILE_SPEED,flightDistance(this.scene))
            this.collective.delete(id)
            this.collective.set(id,batch)
        }
        const prepared = key === "explosion" && actor && this.prepared?.actor === actor ? this.prepared.file : undefined
        const epoch = this.epoch, progressionEpoch = this.progressionEpoch, themeEpoch=this.themeEpoch
        const voice: Voice = { key, file: "", priority, channel: def.channel, preview: false, stop: () => {}, layer:options.layer }
        if(artifact) {
            batch.artifactVoice=voice
            this.artifacts.bind(options.occurrence,voice)
            if(options.finalImpact && this.scene.isAdventureReplica && isGear(key)) {
                this.artifacts.terminal=voice
                this.finalImpactPause=true
            }
        }
        if(spell?.role==="result"){
            voice.occurrence=options.occurrence
            voice.resolution=options.resolution
        }
        if(spell?.role==="result" || spell?.role==="contact" || key==="fateChain"){
            if(this.spellTails.size>=budget.combat) this.spellTails.delete(this.spellTails.keys().next().value!)
            this.spellTails.set(voice,at)
        }
        const primeId=key==="alchemyPrime" || key==="flaskPrime" ? options.occurrence : undefined
        if(primeId!==undefined){
            this.stopPrime(primeId)
            this.primes.set(primeId,{voice,owner:actor})
            voice.onRelease=()=>{if(this.primes.get(primeId)?.voice===voice) this.primes.delete(primeId)}
        }
        if(id!==undefined) voice.onRelease=()=>{batch.playing=false}
        const observeStart = this.commerce.observer(key, options.gesture)
        if (fatal(key)) {
            // A summon still uses its master's transport index after its sprite disappears.
            const partyDeath = actor && !options.summonId && !options.summon &&
                (this.listener?.isPartyHero?.(actor) ?? actor === this.listener?.hero)
            if (!this.scene.isAdventureReplica || partyDeath) {
                this.lastDeath = { voice, at, actor }
                voice.onRelease = () => { if (this.lastDeath?.voice === voice) this.lastDeath = undefined }
            }
        }
        if (options.result) {
            this.resultVoice = voice
            voice.result = true
        }
        if (loop !== undefined) {
            voice.loopId=loop
            this.loops.set(loop, voice)
            voice.onRelease = () => {
                settleSkill()
                if (this.loops.get(loop) === voice) this.loops.delete(loop)
            }
        }
        const attached = key.startsWith("step") || key.startsWith("ready-") || key==="shadeDash" || key==="lichGuard" ||
            key==="gelBloom" || key==="plateWard" || (bound && key!=="pumpkinFuse" && !arcaneFlights.has(key))
        const source = options.summon ?? actor
        const members = scope===undefined ? undefined : new Map<number, {point?:Point; encounter?:object; detach:()=>void; valid:()=>boolean}>()
        let canceled=false
        const cancel=()=>{
            canceled=true
            if(this.recent.get(group)===batch) this.recent.delete(group)
            detach()
            voice.stop()
        }
        const release=voice.onRelease
        const detach=()=>{
            this.attachedVoices.delete(cancel)
            if(members) {
                for(const member of members.values()) member.detach()
                members.clear()
                batch.join=undefined
                if(this.recent.get(group)===batch) this.recent.delete(group)
            } else if(attached && source) {
                for(const e of ["frozen","destroy","died"]) source.off?.(e,cancel)
            }
        }
        if(members) batch.join=(token, caster, summon, center, target, groupEncounter)=>{
            if(members.has(token)) return
            const owner=summon ?? caster
            const stops=this.scoped.get(token) ?? new Set<()=>void>()
            const leave=()=>{
                members.get(token)?.detach()
                members.delete(token)
                if(!members.size) cancel()
            }
            members.set(token,{
                point:center, encounter:groupEncounter,
                valid:()=> (!attached || (summon ? summon.active && summon.visible : !caster || (caster.active && !caster.frozen))) &&
                    (!this.listener || ((!caster || this.listener.sees(caster)) && (!center || this.listener.sees(center)) &&
                        (!target || this.listener.sees(target)))),
                detach:()=>{
                    if(attached && owner) for(const e of ["frozen","destroy","died"]) owner.off?.(e,leave)
                    stops.delete(leave)
                    if(!stops.size) this.scoped.delete(token)
                }
            })
            stops.add(leave)
            this.scoped.set(token,stops)
            if(attached && owner) for(const e of ["frozen","destroy","died"]) owner.once?.(e,leave)
        }
        voice.onRelease=(evicted)=>{
            if(artifact && batch.started && evicted) this.metric("artifact_evicted")
            this.spellTails.delete(voice)
            detach()
            release?.()
            if(best && batch.started) {
                this.bestiary.release()
                if(evicted) this.metric("best_dropped")
            }
        }
        const failed = (capacity=false) => {
            options.rejected?.()
            batch.groupedFalls?.splice(0).forEach(fall=>fall.rejected?.())
            options.unavailable?.()
            if(artifact) this.metric("artifact_dropped",1+batch.followers)
            if(capacity && poison) this.metric("poison_dropped")
            if(batch.abilities && !canceled && epoch===this.epoch && !this.silent() && audioSettings.read().combat)
                this.metric("ability_dropped",batch.abilities)
            settleSkill()
            if(skill) this.metric("skill_dropped",1+(batch.skillFollowers??0))
            if (voice.result) this.metric("result_dropped")
            options.trade?.(this.silent() || !audioSettings.read()[def.channel] ? "muted" : "dropped", key)
            if(this.recent.get(group)===batch) this.recent.delete(group)
            if(id!==undefined && this.collective.get(id)===batch) this.collective.delete(id)
            if(measured) this.metric("impact_dropped",1+batch.followers)
            if(physicalSignature)this.physicalMetric("dropped",1+batch.followers)
            const count=Number(best)+(batch.bestFollowers??0)
            if(count) this.metric("best_dropped",count)
            voice.onRelease?.()
            this.drop()
        }
        const start = (buffer?: AudioBuffer):void => {
            if(primeId!==undefined && this.primes.get(primeId)?.voice!==voice) return settleSkill()
            if (loop !== undefined && this.loops.get(loop) !== voice) return settleSkill()
            if(tech && buffer && !this.variants.candidates(key).includes(voice.file)){
                // Concurrent casts can share a decode. Select a different take after the first starts.
                const alternatives=this.variants.candidates(key)
                const other=alternatives.find(f=>mixer.cache.ready(f)) ?? alternatives.find(f=>!mixer.cache.failures.has(f))
                if(!other || this.life.disposed || epoch!==this.epoch)return failed()
                voice.file=other
                buffer=mixer.cache.ready(other)
                if(!buffer){
                    void mixer.cache.get(other).then(start).catch(failed)
                    return
                }
            }
            // Another barrier may have taken the last slot while this one decoded.
            if(key==="aegisHum" && buffer && !mixer.hasFreeSlot(key)){
                voice.onRelease?.()
                return
            }
            // Concurrent requests can share a decode. Recheck rotation at the mixer boundary.
            if(buffer && rotate){
                const available=this.variants.candidates(key)
                if(!available.includes(voice.file)){
                    const alternative=available.find(file=>mixer.cache.ready(file))
                    if(!alternative)return failed()
                    voice.file=alternative
                    buffer=mixer.cache.ready(alternative)
                }
            }
            const representative=members && Array.from(members.values()).find(member=>member.valid())
            const heard=voice.layer ? voice.layer.point : point
            if (
                !buffer || this.life.disposed || canceled || (regional && regionalEpoch!==this.regionalEpoch) || (hero && this.lastAbilityFile.get(key)===voice.file) ||
                (def.pack===forestPack && forestEpoch!==this.forestEpoch) ||
                (def.pack===templePack && themeEpoch!==this.themeEpoch) ||
                (poison && !this.scene.isAdventureReplica && this.scene.state!=="fighting") ||
                (options.valid && !options.valid()) || (members ? !representative :
                    attached && (options.summon ? !options.summon.active || !options.summon.visible : actor && (!actor.active || actor.frozen))) ||
                (key==="feralEnter" && options.occurrence && !this.sustained.has(`feral:${options.occurrence}`) && !this.scene.isAdventureReplica) ||
                (key==="deathMark" && !options.summonId && !options.summon && actor?.active) ||
                (key.startsWith("ready-") && actor && (!actor.active || actor.frozen || (victim && !victim.active) ||
                    (!this.scene.isAdventureReplica && !actor.attacking && !actor.casting && actor.team===this.scene.playerTeam))) ||
                (this.paused && voice !== this.terminalVoice && voice !== this.artifacts.terminal) ||
                (progressionEpoch !== this.progressionEpoch && (key in progressionSounds || key === "gold" || (artifact && def.channel==="interface"))) ||
                (voice.result ? this.resultVoice !== voice : epoch !== this.epoch && this.artifacts.terminal!==voice && !this.spellTails.has(voice)) ||
                this.debug ||
                this.silent() ||
                !audioSettings.read()[def.channel] ||
                mixer.ctx.state !== "running" ||
                (key === "merchant" && options.merchantOpen
                    ? !options.merchantOpen() || performance.now() - at > budget.merchantLate
                    : loop === undefined && performance.now() - at > budget.late) ||
                (!members && !voice.result && !(options.finalImpact && this.artifacts.terminal===voice) &&
                    heard && this.listener && (!(options.doorVisible?.()??this.sees(heard,key)) ||
                    (actor && !this.listener.sees(actor)) || (victim && !this.listener.sees(victim))))
            )
                return failed()
            try {
                // Two concurrent loads may have selected the same cold file.
                if(spell && !this.variants.candidates(key).includes(voice.file)){
                    const next=this.variants.candidates(key)[0]
                    voice.file=next
                    void mixer.cache.get(next).then(start).catch(failed)
                    return
                }
                const timing=options.timing?.()
                const position = voice.layer || (loop && def.pack===firePack) ? this.layerPosition(heard) : representative?.point && spatialWorld
                    ? spatial(representative.point, this.listener?.focus() ?? camera.midPoint, camera.worldView.width / 2, !!this.listener)
                    : {pan,volume}
                if (
                    !mixer.start(
                        voice,
                        buffer,
                        position.pan,
                        position.volume * def.gain * (voice.layer?.level ?? 1) * (volley ? 1.35 : wall ? .55 : 1),
                        timing?.offset??def.impact,
                        timing?.duration,
                        def.mode === "persistent",
                    )
                )
                    return failed(true)
                this.metric("played")
                if(tech){
                    this.variants.played(key,voice.file)
                    void mixer.cache.get(this.variants.peek(key))
                }
                if(physicalSignature){
                    this.physicalMetric("played")
                    if(batch.followers)this.physicalMetric("grouped",batch.followers)
                }
                if(artifact) {
                    this.metric("artifact_played")
                    if(batch.followers) this.metric("artifact_grouped",batch.followers)
                    if(gearId && !this.rememberSkill(`started:${gearId}`)) this.metric("artifact_duplicate")
                    void mixer.cache.get(this.variants.peek(key))
                }
                if(poison) this.lastPoison.set(key,voice.file)
                if(primary) this.metric("poison_played")
                if(hero)this.lastAbilityFile.set(key,voice.file)
                if(key==="novaWave" || spell || rotate) this.variants.played(key,voice.file)
                if(exploring || (regional && !loop) || (def.pack===templePack && !loop))void mixer.cache.get(this.variants.peek(key))
                if(batch.skillFollowers) this.metric("skill_grouped",batch.skillFollowers)
                if(traitCue(key))this.traits.started(key,options.confirmation)
                settleSkill(true)
                if(skill) this.metric("skill_played")
                if(identity && !this.rememberSkill(`started:${identity}`)){
                    if(spell) this.metric("skill_duplicate")
                    if(key==="sparkJump") this.metric("skill_jump_duplicate")
                    if(key==="shatter") this.metric("skill_break_duplicate")
                }
                if (voice.result) this.metric("result_played")
                options.started?.()
                observeStart?.(voice.key)
                batch.started=true
                batch.groupedFalls?.splice(0).forEach(fall=>fall.grouped())
                if(batch.poisonFollowers) this.metric("poison_grouped",batch.poisonFollowers)
                if(batch.abilities){
                    this.metric("ability_signed")
                    if(batch.abilities>1)this.metric("ability_grouped",batch.abilities-1)
                }
                if(best) this.bestiary.start(representative ? representative.encounter : encounter)
                if(batch.bestFollowers) this.metric("best_grouped",batch.bestFollowers)
                if(id!==undefined) batch.playing=true
                if(measured){
                    this.metric("impact_played")
                    if(batch.followers) this.metric("impact_grouped",batch.followers)
                }
            } catch {
                failed()
            }
        }
        const dispatch=()=>{
            if(id!==undefined && !batch.pending) return
            batch.pending=false
            if(this.life.disposed || (!voice.result && epoch!==this.epoch)) return failed()
            if(attached || bound) this.attachedVoices.add(cancel)
            if(scope!==undefined) batch.join?.(scope,actor,options.summon,point,victim,encounter)
            else if(attached && source) for(const e of ["frozen","destroy","died"]) source.once?.(e,cancel)
            if(hero && this.lastAbilityFile.get(key)===this.variants.peek(key))this.variants.next(key)
            // At high speed the entire wave can end before a cold variant decodes.
            const wave = key==="novaWave" ? this.variants.candidates(key) : undefined
            const alternative=spell?this.variants.candidates(key).find(file=>mixer.cache.available(file)):undefined
            const candidates=rotate || tech?this.variants.candidates(key):undefined
            if(options.readyOnly){
                // The strike has resolved. A pending decode can only serve a future strike.
                for(const file of candidates??def.files){
                    const buffer=mixer.cache.ready(file)
                    if(!buffer)continue
                    voice.file=file
                    return start(buffer)
                }
                this.warmImpact(key)
                return failed()
            }
            const ordered=def.pack===forestPack || def.pack===lairPack
            let file = wave
                ? wave.find(f=>mixer.cache.ready(f)) ?? def.files.find(f=>mixer.cache.ready(f)) ?? wave[0]
                : prepared ?? (candidates
                    ? (!ordered ? candidates.find(f=>mixer.cache.ready(f)) : undefined) ??
                        candidates.find(f=>ordered ? mixer.cache.available(f) : !mixer.cache.failures?.has(f)) ?? candidates[0]
                    : alternative ?? (spell?this.variants.peek(key):this.variants.next(key)))
            if(poison && file===this.lastPoison.get(key)) file=this.variants.next(key)
            if(ordered && candidates && mixer.cache.needsRecovery(file) && mixer.cache.available(file)){
                const alternative=candidates.find(f=>mixer.cache.ready(f))
                if(alternative){
                    void mixer.cache.get(file)
                    file=alternative
                }else{
                    // Race eligible decodes on recovery. Only the winner owns this voice.
                    const eligible=candidates.filter(f=>mixer.cache.available(f))
                    let pending=eligible.length
                    for(const candidate of eligible){
                        void mixer.cache.get(candidate).then(buffer=>{
                            if(!pending)return
                            if(!buffer || !this.variants.candidates(key).includes(candidate)){
                                if(--pending===0)start()
                                return
                            }
                            pending=0
                            voice.file=candidate
                            start(buffer)
                        })
                    }
                    return
                }
            }
            voice.file=file
            const cached = mixer.cache.ready(file)
            if (cached) start(cached)
            else if(ordered && candidates){
                // Keep the same voice and deadline across decode failures.
                const load=async()=>{
                    let buffer=await mixer.cache.get(file)
                    for(const alternative of candidates){
                        if(buffer || canceled || this.life.disposed || epoch!==this.epoch ||
                            (regional ? regionalEpoch!==this.regionalEpoch : forestEpoch!==this.forestEpoch) ||
                            (loop===undefined ? performance.now()-at>budget.late : this.loops.get(loop)!==voice))break
                        if(alternative===file || !mixer.cache.available(alternative) ||
                            !this.variants.candidates(key).includes(alternative))continue
                        voice.file=alternative
                        buffer=await mixer.cache.get(alternative)
                    }
                    start(buffer)
                }
                void load().catch(()=>failed())
            }
            else void mixer.cache.get(file).then(start).catch(()=>failed())
            // The cursor advanced even if this buffer misses the playback deadline.
            if (key in progressionSounds || poison) void mixer.cache.get(this.variants.peek(key))
        }
        if(id===undefined) dispatch()
        else queueMicrotask(dispatch)
        return voice
    }
    private lastPoison=new Map<Cue,string>()
    private drop() {
        this.metric("dropped")
    }
    /** Only the wind-up may run speculatively. Damage confirmation owns the transient. */
    prepare(actor: Creature, delay: number, scope: Lifetime) {
        const mixer = this.mixer
        if (!mixer || actor.name !== "megumin" || this.silent() || this.debug || mixer.ctx.state !== "running") return
        const clock = this.scene.combatClock,
            due = clock.nowMs + delay,
            epoch = this.epoch
        const file = this.variants.next("explosion")
        const voice: Voice = { key: "explosion", file, priority: 2, channel: "combat", preview: false, stop: () => {} }
        const life = new Lifetime()
            .bindTo(actor, ["died", "destroy", "frozen"])
            .bindTo(this.scene.events, ["gamestate", "shutdown", "destroy"])
        const cancel = () => life.dispose()
        scope.add(cancel)
        life.add(() => scope.release(cancel))
        this.life.add(cancel)
        life.add(() => this.life.release(cancel))
        life.add(() => voice.stop())
        life.on(this.scene.events, "preupdate", () => {
            const remaining = due - clock.nowMs
            if (remaining <= 0 || this.epoch !== epoch || !actor.active || actor.frozen) return cancel()
            if (!actor.target || !actor.target.active || (this.listener && !this.listener.sees(actor))) return cancel()
            if (remaining / clock.speed > sounds.explosion.impact * 1000) return
            if (!started) {
                started = true
                void mixer.cache
                    .get(file)
                    .then((b) => {
                        if (
                            b &&
                            !life.disposed &&
                            this.epoch === epoch &&
                            !this.debug &&
                            audioSettings.read()[voice.channel] > 0 &&
                            mixer.ctx.state === "running" &&
                            due > clock.nowMs
                        ) {
                            const timing = preparation(due - clock.nowMs, clock.speed)
                            this.metric("requests")
                            try {
                                if (mixer.start(voice, b, 0, 0.6, timing.offset, timing.duration)) this.metric("played")
                                else this.drop()
                            } catch {
                                this.drop()
                            }
                        }
                    })
                    .catch(cancel)
            }
        })
        let started = false
        return () => {
            cancel()
            const previous = this.prepared
            this.prepared = { actor, file }
            return () => { this.prepared = previous }
        }
    }
    stopPreview() {
        this.audition++
        this.mixer?.stop(true)
    }
    async example(keys:readonly Cue[],repeat:boolean) {
        audioSession.music?.stop()
        this.stopPreview()
        const mixer=this.mixer,id=this.audition
        if(!mixer || !keys.length || this.silent()) return
        let i=0
        const next=async ():Promise<void>=>{
            if(id!==this.audition || this.life.disposed || (i===keys.length && !repeat)) return
            const key=keys[i++%keys.length],def=sounds[key]
            const file=def.files[Math.floor((i-1)/keys.length)%def.files.length]
            if(mixer.ctx.state!=="running") await mixer.ctx.resume()
            const buffer=await mixer.cache.get(file,true)
            if(!buffer || id!==this.audition || this.life.disposed || this.silent()) return
            mixer.start({key,file,priority:0,preview:true,channel:def.channel,stop:()=>{}},buffer,
                key==="sparkJump"?(i%2?.55:-.55):0,def.gain,0,undefined,false,()=>void next().catch(()=>{}))
        }
        await next().catch(()=>{})
    }
    preview(key: Cue, index: number, repeat: boolean) {
        audioSession.music?.stop()
        this.stopPreview()
        const mixer = this.mixer,
            id = this.audition
        if (!mixer || this.silent()) return
        const def = sounds[key]
        const play = async (i: number): Promise<void> => {
            const file = def.files[i]
            if (mixer.ctx.state !== "running") await mixer.ctx.resume()
            const buffer = await mixer.cache.get(file, true)
            if (!buffer || id !== this.audition || this.life.disposed || this.silent()) return
            mixer.start(
                { key, file, priority: 0, preview: true, channel: def.channel, stop: () => {} },
                buffer,
                0,
                1,
                0,
                undefined,
                repeat && index>=0 && def.mode==="persistent",
                () => {
                    if (id !== this.audition) return
                    if (index < 0 && i + 1 < def.files.length) void play(i + 1).catch(() => {})
                    else if (repeat) void play(Math.max(index, 0)).catch(() => {})
                },
            )
        }
        void play(Math.max(index, 0)).catch(() => {})
    }
}
