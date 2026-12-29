import type { AudioMixer } from "./AudioMixer"
import { music, type Track } from "./MusicCatalog"
import { MusicPlayer } from "./MusicPlayer"
import { MusicLoader } from "./MusicLoader"
import type { ThemeMusicEntry } from "./ThemeMusicEntry"

export type MusicMetric = "attempt" | "start" | "interrupt" | "cache" | "decode" | "load" | "bytes"
type Intent = {
    entry?:ThemeMusicEntry
    recover?:boolean
    position:number
    started?:(position:number,ms:number)=>void
    interrupted?:(position:number)=>void
    overlap?:()=>void
    ended?:()=>void
    short?:boolean
    failed?:()=>void
    gap?:()=>void
}
interface MusicOwner {
    close():void
    availability(enabled:boolean):void
}
export class MusicDirector {
    private intent?:Intent
    private owner?: MusicOwner
    attach(owner:MusicOwner) {
        this.owner?.close()
        this.owner=owner
    }
    detach(owner:MusicOwner) {
        if (this.owner!==owner) return
        this.owner=undefined
        this.stop()
    }
    disconnect() {
        this.owner?.close()
        this.owner=undefined
        this.stop()
    }
    playing(key:Track) { return this.current?.key===key }
    get enabled() { return !this.gamePaused && !this.asleep && this.mixer.ctx.state==="running" }
    prepareResults() {
        if (this.enabled) for (const key of ["ascent","breath"] as const) this.loader.prepare(music[key].chunks[0])
    }
    prepareEntry(key:Track) {
        if(this.enabled) this.loader.prepare(music[key].chunks[0])
    }
    discardEntry(key:Track) { this.loader.discard(music[key].chunks[0]) }
    ready(key:Track) { return this.enabled && !!this.loader.ready(music[key].chunks[0]) }
    preload(key?:Track,position=0) {
        const block=key && music[key].chunks.find(b=>(b.start+b.frames)/music[key].rate>position)
        if (block && this.enabled) this.loader.anticipate(block)
        else this.loader.clear()
    }
    private level = 1
    sounding(key:Track) { return this.enabled && this.current?.key===key && this.current.playing }
    intensity(value:number) {
        this.level=value
        this.pending?.intensity(value)
        if(this.current?.key===this.target) this.current?.intensity(value)
    }
    cursor(key:Track) {
        if (this.current?.key===key) return this.current.position()
        if (this.target===key) return this.saved
    }
    private current?: MusicPlayer
    private pending?: MusicPlayer
    private outgoing?: MusicPlayer
    private timer?: ReturnType<typeof setTimeout>
    private recovery?: ReturnType<typeof setTimeout>
    private retryDelay=1000
    private saved = 0
    private asleep = false
    private paused = false
    private gamePaused = false
    private target?: Track
    private loop = true
    private error = false
    private loader: MusicLoader
    constructor(private mixer: AudioMixer, private notify: (key: MusicMetric, ms?: number) => void = () => {},
        private anticipate = false) {
        this.loader = new MusicLoader(mixer.ctx)
    }
    get snapshot() {
        return { key: this.target, position: this.current?.position() ?? this.saved,
            state: this.error ? "Falha ao carregar" : this.paused ? "Pausada" : this.asleep ? "Suspensa" :
                this.pending ? "Carregando" : this.current ? "Tocando" : "Parada" }
    }
    private clearOutgoing() {
        clearTimeout(this.timer)
        this.outgoing?.dispose()
        this.outgoing = undefined
    }
    private retire(seconds: number) {
        if (!this.current) return
        this.clearOutgoing()
        this.outgoing = this.current
        this.current = undefined
        this.outgoing.fade(seconds)
        this.timer = setTimeout(() => this.clearOutgoing(), seconds * 1000 + 20)
    }
    select(key: Track, repeat = true, intent?:Intent) {
        if (this.target === key && !intent) {
            this.loop = repeat
            if (this.current?.key === key) this.current.repeat = repeat
            if (this.pending?.key === key) this.pending.repeat = repeat
            return
        }
        this.intent=intent
        this.retryDelay=1000
        this.target = key
        this.loop = repeat
        this.paused = this.error = false
        this.saved = intent?.position ?? 0
        this.begin()
    }
    private begin() {
        clearTimeout(this.recovery)
        this.pending?.dispose()
        this.pending = undefined
        const key = this.target
        if (!key || this.asleep || this.paused || this.gamePaused) return
        if(this.enabled) this.intent?.entry?.begin()
        if (this.outgoing?.key===key) this.clearOutgoing()
        if (this.current?.key === key) {
            this.current.repeat = this.loop
            this.intent?.entry?.start(this.current.key)
            this.intent?.started?.(this.current.position(),0)
            return
        }
        const since = performance.now()
        this.notify("attempt")
        const intent = this.intent
        const player = new MusicPlayer(key, this.mixer.ctx, this.mixer.musicInput, scheduled => {
            if (this.pending !== player) return
            this.retire(music[key].fade)
            this.current = player
            this.pending = undefined
            const elapsed = Math.round(performance.now() - since)
            this.notify("start", elapsed)
            intent?.entry?.start(player.key)
            intent?.started?.(scheduled,elapsed)
            if (this.anticipate && !intent && (key==="grimfight" || key==="gathering")) this.loader.anticipate(music[key === "grimfight" ? "gathering" : "grimfight"].chunks[0])
        }, error => {
            const active = this.current === player || this.pending === player
            // Returning to the playing track can reuse the source with a new intent.
            const latest = this.intent
            if (this.current === player && this.target === key) {
                this.saved = player.position()
                latest?.interrupted?.(this.saved)
            }
            player.dispose()
            if (this.current === player) this.current = undefined
            if (this.pending === player) this.pending = undefined
            if (!active || this.target !== key) return
            latest?.entry?.error()
            this.error = true
            latest?.gap?.()
            if (latest?.ended) {
                this.stop()
                latest.ended()
            } else if (latest?.failed && !latest.recover) {
                // The owner reports the failure; recovery waits for an explicit or online retry.
                this.retire(.45)
                latest.failed()
            } else if (latest && this.intent===latest) {
                latest.failed?.()
                this.retire(.25)
                this.recovery=setTimeout(()=>{
                    if (this.intent===latest && this.enabled && !this.paused) this.retry()
                },this.retryDelay)
                this.retryDelay=Math.min(this.retryDelay*2,30000)
            }
            this.notify(error instanceof Error && (error.message === "cache" || error.message === "decode") ? error.message : "load")
        }, () => {
            if (this.current !== player) return
            // The next preparation block may already be in the loader.
            if (intent?.ended) {
                player.dispose()
                this.current=undefined
                this.target=undefined
                this.intent=undefined
            } else this.stop()
            intent?.ended?.()
        }, this.loop, () => {
            this.notify("interrupt")
            if (this.current===player && this.target===key) {
                intent?.entry?.error()
                intent?.gap?.()
                intent?.failed?.()
            }
        }, this.loader,intent?.short,intent?.overlap)
        player.intensity(this.level)
        this.pending = player
        player.start(this.saved)
    }
    retry() {
        if (!this.target || !this.error) return
        this.error = false
        this.begin()
    }
    gamePause(value: boolean) {
        if (this.gamePaused === value) return
        this.gamePaused = value
        if (value) {
            if (this.current && this.current.key===this.target) this.saved = this.current.position()
            this.release()
        } else if (!this.error) this.begin()
        else if(this.intent?.recover && this.enabled) this.retry()
        this.owner?.availability(this.enabled)
    }
    pause(value: boolean, system = false) {
        if (system ? this.asleep === value : this.paused === value) return
        if (system) this.asleep = value
        else this.paused = value
        if (value) {
            if (this.current?.key === this.target && this.current) this.saved = this.current.position()
            if (system && this.current) this.notify("interrupt")
            this.release()
        } else if (!this.error) this.begin()
        else if(this.intent?.recover && this.enabled) this.retry()
        this.owner?.availability(this.enabled)
    }
    private release() {
        this.intent?.entry?.pause()
        clearTimeout(this.recovery)
        this.loader.dispose()
        this.clearOutgoing()
        this.pending?.dispose()
        this.current?.dispose()
        this.current = this.pending = undefined
    }
    stop(fade = false, seconds=.45) {
        clearTimeout(this.recovery)
        this.intent=undefined
        this.level=1
        this.loader.clear()
        if (fade) this.anticipate = false
        this.target = undefined
        this.paused = this.error = false
        this.saved = 0
        if (fade) this.retire(seconds)
        else this.release()
        this.pending?.dispose()
        this.pending = undefined
    }
}
