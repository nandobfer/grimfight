import type { AudioMixer } from "./AudioMixer"
import { music, type Track } from "./MusicCatalog"
import { MusicPlayer } from "./MusicPlayer"
import { MusicLoader } from "./MusicLoader"

export type MusicMetric = "attempt" | "start" | "interrupt" | "cache" | "decode" | "load" | "bytes"
export class MusicDirector {
    private intent?: {interrupted:()=>void}
    private level = 1
    get enabled() { return !this.asleep && !this.gamePaused && this.mixer.ctx.state==="running" }
    sounding(key:Track) { return this.enabled && this.current?.key===key && this.current.playing }
    cursor(key:Track) {
        return this.current?.key===key ? this.current.position() : this.target===key ? this.saved : undefined
    }
    preload(key?:Track,position=0) {
        const block=key && music[key].chunks.find(b=>(b.start+b.frames)/music[key].rate>position)
        if (block && this.enabled) this.loader.anticipate(block)
        else this.loader.clear()
    }
    intensity(value:number) {
        this.level=value
        this.pending?.intensity(value)
        if(this.current?.key===this.target) this.current?.intensity(value)
    }
    private current?: MusicPlayer
    private pending?: MusicPlayer
    private outgoing?: MusicPlayer
    private timer?: ReturnType<typeof setTimeout>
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
        this.clearOutgoing()
        if (!this.current) return
        this.outgoing = this.current
        this.current = undefined
        this.outgoing.fade(seconds)
        this.timer = setTimeout(() => this.clearOutgoing(), seconds * 1000 + 20)
    }
    select(key: Track, repeat = true, intent?: {position:number; interrupted:()=>void}) {
        if (this.target === key) {
            this.loop = repeat
            if (this.current?.key === key) this.current.repeat = repeat
            if (this.pending?.key === key) this.pending.repeat = repeat
            return
        }
        this.target = key
        this.loop = repeat
        this.paused = this.error = false
        this.intent=intent
        this.saved = intent?.position ?? 0
        this.begin()
    }
    private begin() {
        this.pending?.dispose()
        this.pending = undefined
        const key = this.target
        if (!key || this.asleep || this.paused || this.gamePaused) return
        this.clearOutgoing()
        if (this.current?.key === key) {
            this.current.repeat = this.loop
            return
        }
        const since = performance.now()
        const intent=this.intent
        this.notify("attempt")
        const player = new MusicPlayer(key, this.mixer.ctx, this.mixer.musicInput, () => {
            if (this.pending !== player) return
            this.retire(music[key].fade)
            this.current = player
            this.pending = undefined
            this.notify("start", Math.round(performance.now() - since))
            if (this.anticipate && !intent && (key==="grimfight" || key==="gathering")) this.loader.anticipate(music[key === "grimfight" ? "gathering" : "grimfight"].chunks[0])
        }, error => {
            if (this.current === player && this.target === key) this.saved = player.position()
            player.dispose()
            if (this.current === player) this.current = undefined
            if (this.pending === player) this.pending = undefined
            if (this.target !== key) return
            this.error = true
            if (intent) {
                this.retire(.45)
                intent.interrupted()
            }
            this.notify(error instanceof Error && (error.message === "cache" || error.message === "decode") ? error.message : "load")
        }, () => { if (this.current === player) this.stop() }, this.loop, () => {
            this.notify("interrupt")
            if (this.current===player && this.target===key) intent?.interrupted()
        }, this.loader)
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
    }
    private release() {
        this.loader.clear()
        this.clearOutgoing()
        this.pending?.dispose()
        this.current?.dispose()
        this.current = this.pending = undefined
    }
    stop(fade = false, seconds=.45) {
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
