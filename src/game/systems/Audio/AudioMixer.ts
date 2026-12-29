import { physicalPack } from "./PhysicalHeroAudioCatalog"
import { versionRuntimeAsset } from "../../creature/visual/runtimeAssetUrl"
import { sounds, type Channel, type Cue, type Point } from "./AudioCatalog"
import type { Settings } from "./AudioSettings"
import { dungeonPack } from "./DungeonAudioCatalog"
import { isPoison } from "./PoisonAudioCatalog"
import { navigationSounds } from "./NavigationSounds"
import { arcane } from "./ArcaneAudioCatalog"
import type { Resolution } from "./ArcaneAudio"

export const budget = { total: 16, combat: 12, interface: 4, ambient: 3, music: 2, bytes: 24 * 1024 * 1024, late: 100, merchantLate: 200, radius: 96 }
export type DungeonMetric = import("./TempleAbyssAudioCatalog").RealmMetric | `${"dungeon"|"ice"|"wood"}_${"entries"|"active"|"announced"|"timely"|"exits"|"residual"}` | `${"ice"|"wood"}_ms`
export type Metric = DungeonMetric | "attempt" | "activated" | "played" | "volume" | "load" | "decode" | "requests" | "dropped" | "impact_played" | "impact_grouped" | "impact_dropped"
    | `artifact_${"played"|"grouped"|"dropped"|"suppressed"|"duplicate"|"residual"|"evicted"}`
    | "result_confirmed" | "result_duplicate" | "result_conflict" | "result_played" | "result_dropped" | "level_grouped"
    | "result_restored" | "result_repeat_suppressed" | "skill_early"
    | `poison_${"eligible"|"played"|"grouped"|"dropped"}`
export class BufferCache {
    /** One observer per physical load, including warm-ups, never cache hits or waiters. */
    observeLoad?:(file:string)=>((ms:number)=>void)|undefined
    private pending = new Map<string, Promise<AudioBuffer | undefined>>()
    private buffers = new Map<string, AudioBuffer>()
    readonly failures = new Map<string, string>()
    private abort = new AbortController()
    private bytes = 0
    private reserved?: string
    constructor(
        private ctx: AudioContext,
        private metric: (key: Metric) => void,
    ) {}
    ready(file: string) {
        const buffer = this.buffers.get(file)
        if (buffer) {
            this.buffers.delete(file)
            this.buffers.set(file, buffer)
        }
        return buffer
    }
    status(file: string) {
        return this.failures.get(file) ?? (this.pending.has(file) ? "carregando" : this.buffers.has(file) ? "pronto" : "sob demanda")
    }
    available(file:string) {
        return (this.retryAt.get(file)??0)<=performance.now()
    }
    needsRecovery(file: string) {
        // Keep recognizing retries while a shared request is still in flight.
        return this.retryAt.has(file)
    }
    get(file: string, retry = false) {
        const hit = this.ready(file)
        if (hit) return Promise.resolve(hit)
        const job = this.pending.get(file)
        if (job) return job
        if (!retry && !this.available(file)) return Promise.resolve(undefined)
        this.failures.delete(file)
        const next = this.load(file).finally(() => this.pending.delete(file))
        this.pending.set(file, next)
        return next
    }
    private retryAt = new Map<string, number>()
    private async load(file: string) {
        const signal = this.abort.signal
        const complete=this.observeLoad?.(file)
        const began=performance.now()
        let stage: Metric = "load"
        try {
            const response = await fetch(versionRuntimeAsset(`assets/${file}`), { signal })
            if (!response.ok) throw Error()
            const bytes = await response.arrayBuffer()
            stage = "decode"
            const b = await this.ctx.decodeAudioData(bytes)
            if (signal.aborted) return
            this.retryAt.delete(file)
            this.store(file,b)
            complete?.(Math.round(performance.now()-began))
            return b
        } catch {
            if (!signal.aborted) {
                this.failures.set(file, stage === "load" ? "falha de rede" : "falha de decodificação")
                this.retryAt.set(file, performance.now() + 3000)
                this.metric(stage)
            }
        }
    }
    /** One launch buffer survives LRU pressure, charged to the same byte budget. */
    reserve(file:string,buffer:AudioBuffer){
        if(this.abort.signal.aborted || buffer.length*buffer.numberOfChannels*4>budget.bytes)return
        this.reserved=file
        if(!this.buffers.has(file))this.store(file,buffer)
    }
    private store(file:string,buffer:AudioBuffer){
        this.bytes+=buffer.length*buffer.numberOfChannels*4
        this.buffers.set(file,buffer)
        for(const [k,v] of this.buffers){
            if(this.bytes<=budget.bytes)break
            if(k===this.reserved)continue
            this.bytes-=v.length*v.numberOfChannels*4
            this.buffers.delete(k)
        }
    }
    dispose() {
        this.abort.abort()
        this.buffers.clear()
        this.pending.clear()
    }
}

export interface Voice {
    occurrence?:number
    resolution?:Resolution
    loopId?: string
    position?: {pan:number;volume:number}
    layer?: {point?:Point;level:number}
    fade?:()=>void
    move?: (pan:number,volume:number)=>void
    fade?:()=>void
    result?: boolean
    onRelease?: (evicted?: boolean) => void
    key: Cue
    file: string
    priority: number
    channel: Channel
    preview: boolean
    stop: (evicted?: boolean) => void
}
export class AudioMixer {
    // Physical beds have the lowest priority. Wait for a slot before requesting a decode.
    canStartPhysical(key:Cue){
        if(this.voices.size>=budget.total)return false
        let family=0,combat=0
        for(const voice of this.voices){
            if(voice.key===key && ++family>=sounds[key].limit)return false
            if(voice.channel==="combat" && ++combat>=budget.combat)return false
        }
        return true
    }
    readonly voices = new Set<Voice>()
    readonly cache: BufferCache
    get musicInput() { return this.channels.music }
    private master: GainNode
    private limiter: DynamicsCompressorNode
    private channels: Record<Channel, GainNode>
    private settings: Settings
    constructor(
        readonly ctx: AudioContext,
        destination: AudioNode,
        private metric: (key: Metric) => void,
    ) {
        this.cache = new BufferCache(ctx, key => this.metric(key))
        this.master = ctx.createGain()
        this.limiter = ctx.createDynamicsCompressor()
        this.limiter.threshold.value = -7
        this.limiter.knee.value = 3
        this.limiter.ratio.value = 18
        this.limiter.attack.value = 0.002
        this.limiter.release.value = 0.15
        this.master.connect(this.limiter)
        this.limiter.connect(destination)
        this.channels = { combat: ctx.createGain(), ambient: ctx.createGain(), interface: ctx.createGain(), music: ctx.createGain() }
        Object.values(this.channels).forEach((n) => n.connect(this.master))
    }
    transfer(destination: AudioNode, metric: (key: Metric) => void) {
        this.limiter.disconnect()
        this.limiter.connect(destination)
        this.metric = metric
    }
    apply(settings: Settings) {
        this.settings = settings
        this.master.gain.value = settings.muted ? 0 : settings.master * 0.004
        this.balance()
    }
    private warnings=new Set<object>()
    protectMusic(source:object,active:boolean){
        if(this.warnings.has(source)===active)return
        if(active)this.warnings.add(source)
        else this.warnings.delete(source)
        if(this.settings)this.balance()
    }
    private balance() {
        let duck = false
        for (const v of this.voices) if (v.priority <= 2 && !v.preview) duck = true
        for (const name of Object.keys(this.channels) as Channel[]) {
            const lower = (duck && name !== "combat") || (name==="music" && this.warnings.size>0)
            const gain = this.channels[name].gain
            gain.cancelScheduledValues(this.ctx.currentTime)
            if (!this.settings[name]) gain.value = 0
            else gain.setTargetAtTime((this.settings[name] / 100) * (lower ? 0.45 : 1), this.ctx.currentTime, lower ? 0.015 : 0.12)
        }
    }
    /** Whether a layer can start without evicting any existing voice. */
    hasFreeSlot(key:Cue) {
        if(this.voices.size>=budget.total)return false
        const {channel,limit}=sounds[key]
        let familyCount=0, channelCount=0
        for(const voice of this.voices){
            if(voice.key===key && ++familyCount>=limit)return false
            if(voice.channel===channel && ++channelCount>=budget[channel])return false
        }
        return true
    }
    start(
        voice: Voice,
        buffer: AudioBuffer,
        pan: number,
        volume: number,
        offset: number,
        duration?: number,
        loop = false,
        done?: () => void,
    ) {
        const active = [...this.voices]
        const family = active.filter((v) => v.key === voice.key)
        const channel = active.filter((v) => v.channel === voice.channel)
        const full =
            family.length >= sounds[voice.key].limit
                ? family
                : channel.length >= budget[voice.channel]
                  ? channel
                  : active.length >= budget.total
                    ? active
                    : []
        if (full.length) {
            const victim = full.reduce((a, b) => a.priority>b.priority ||
                (a.priority===b.priority && !a.key.endsWith("-warning")) ? a : b)
            if (victim.priority < voice.priority) return false
            if(loop && (sounds[voice.key].pack===physicalPack || isPoison(voice.key)) && victim.priority===voice.priority)return false
            if (loop && voice.channel==="combat" && victim.priority === voice.priority && victim.key===voice.key) return false
            if(victim.key.endsWith("-warning") && victim.priority===voice.priority && !voice.result) return false
            if (!victim.preview) this.metric("dropped")
            if (!victim.preview && isPoison(victim.key)) this.metric("poison_dropped")
            victim.stop(true)
        }
        const source = this.ctx.createBufferSource()
        const panner = this.ctx.createStereoPanner()
        const gain = this.ctx.createGain()
        source.buffer = buffer
        source.loop = loop
        const physicalLoop=loop && sounds[voice.key].pack===physicalPack
        const margin=loop && (sounds[voice.key].loopMargin ?? (isPoison(voice.key) ? .1 : undefined))
        if(margin){
            source.loopStart=margin
            source.loopEnd=sounds[voice.key].duration-margin
        }
        panner.pan.value = pan
        const fadeIn=margin && (physicalLoop || voice.channel==="ambient" || voice.key==="aegisHum" || isPoison(voice.key) || sounds[voice.key].pack===dungeonPack || !!arcane(voice.key))
        gain.gain.value = fadeIn?0:volume
        voice.move=(position,level)=>{
            panner.pan.setTargetAtTime(position,this.ctx.currentTime,.045)
            gain.gain.setTargetAtTime(level,this.ctx.currentTime,physicalLoop?.018:.095)
        }
        if(fadeIn) voice.move(pan,volume)
        if(margin) voice.fade=()=>{
            gain.gain.setTargetAtTime(0,this.ctx.currentTime,.022)
            source.stop(this.ctx.currentTime+.12)
        }
        source.connect(panner)
        panner.connect(gain)
        gain.connect(this.channels[voice.channel])
        const release = (evicted = false) => {
            if (!this.voices.delete(voice)) return
            voice.onRelease?.(evicted)
            voice.move=undefined
            source.onended = null
            source.disconnect()
            panner.disconnect()
            gain.disconnect()
            this.balance()
        }
        voice.stop = (evicted = false) => {
            release(evicted)
            try {
                source.stop()
            } catch {
                /* already stopped */
            }
        }
        source.onended = () => {
            release()
            done?.()
        }
        if(voice.key==="rageHeart" && loop)voice.fade=()=>{
            const now=this.ctx.currentTime
            gain.gain.setTargetAtTime(0,now,.014)
            source.stop(now+.075)
        }
        this.voices.add(voice)
        this.balance()
        try {
            source.start(0, offset, duration)
        } catch {
            release()
            return false
        }
        // Audit actual starts independently of the director's admission check.
        if(!voice.preview && arcane(voice.key)?.role==="result"){
            const result=voice.resolution
            if(!result || !voice.occurrence || result.key!==voice.key || result.occurrence!==voice.occurrence ||
                !Number.isFinite(result.at) || result.at>performance.now()) this.metric("skill_early")
        }
        return true
    }
    stop(preview?: boolean, preserve?: Voice, keepNavigation = false, tails?:ReadonlyMap<Voice,number>, impact?: Voice) {
        if(preview!==true && this.warnings.size){
            this.warnings.clear()
            if(this.settings)this.balance()
        }
        for (const v of this.voices) {
            if(tails?.has(v)) continue
            if (keepNavigation && !v.preview && v.key in navigationSounds) continue
            if (v !== preserve && v !== impact && (preview === undefined || preview === v.preview)) v.stop()
        }
    }
    dispose() {
        this.stop()
        this.cache.dispose()
        Object.values(this.channels).forEach((n) => n.disconnect())
        this.master.disconnect()
        this.limiter.disconnect()
    }
}
