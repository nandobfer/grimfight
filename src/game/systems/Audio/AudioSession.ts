import { AudioMixer, type Metric } from "./AudioMixer"
import { audioSettings } from "./AudioSettings"
import type { Track } from "./MusicCatalog"
import { MusicDirector, type MusicMetric } from "./MusicDirector"

export class AudioSession {
    private mixer?: AudioMixer
    private screen?: Track
    private metric?: (key: Metric) => void
    private contextEvents?: AbortController
    private inGame = false
    private transition?: ReturnType<typeof setTimeout>
    private opening = false
    private openingUntil = 0
    music?: MusicDirector
    report?: (key: MusicMetric, ms?: number) => void
    private sync = () => {
        const prefs = audioSettings.read()
        this.mixer?.apply(prefs)
        this.music?.pause(!prefs.master || !prefs.music || prefs.muted || this.mixer?.ctx.state !== "running" ||
            (prefs.muteBlur && (document.hidden || !document.hasFocus())), true)
    }
    unlock = () => {
        if (this.inGame) return
        try {
            if (!this.mixer) {
                const ctx = new AudioContext()
                try {
                    this.mixer = new AudioMixer(ctx, ctx.destination, key => this.metric?.(key))
                } catch {
                    void ctx.close().catch(() => {})
                    return
                }
                this.contextEvents = new AbortController()
                ctx.addEventListener("statechange", this.sync, {signal: this.contextEvents.signal})
                this.music = new MusicDirector(this.mixer, (key, ms) => {
                    if (this.opening && (key === "start" || key === "decode" || key === "load" || key === "cache")) {
                        this.opening = false
                        this.openingUntil = key === "start" ? performance.now() + 2400 : 0
                        if (this.screen === "gathering") {
                            clearTimeout(this.transition)
                            this.transition = setTimeout(() => this.music?.select("gathering"), key === "start" ? 2400 : 0)
                        }
                    }
                    if (!this.inGame) this.report?.(key, ms)
                })
                this.sync()
                this.opening = this.screen === "grimfight"
                if (this.screen) this.music.select(this.screen)
            }
            const ctx = this.mixer.ctx
            if (ctx.state !== "running") void ctx.resume().then(this.sync).catch(() => {})
        } catch { /* No Web Audio on this device. */ }
    }
    mount() {
        const abort = new AbortController()
        const opts = {signal:abort.signal, capture:true}
        for (const event of ["pointerdown","touchend","keydown","click"]) window.addEventListener(event,this.unlock,opts)
        for (const event of ["focus","blur"]) window.addEventListener(event,this.sync,opts)
        document.addEventListener("visibilitychange",this.sync,opts)
        window.addEventListener("online",this.retry,opts)
        const off = audioSettings.subscribe(this.sync)
        return () => {
            abort.abort()
            off()
            this.screen = undefined
            this.close()
        }
    }
    retry = () => { this.unlock(); this.music?.retry() }
    menu(key: Track) {
        if (this.inGame) this.close()
        clearTimeout(this.transition)
        this.screen = key
        const remaining = this.openingUntil - performance.now()
        if (key === "gathering" && remaining > 0) {
            this.transition = setTimeout(() => this.music?.select(key), remaining)
            return
        }
        if (key === "gathering" && this.opening && this.music?.snapshot.state === "Carregando") {
            this.transition = setTimeout(() => {
                this.opening = false
                this.music?.select(key)
            }, 4000)
            return
        }
        this.opening = false
        this.music?.select(key)
        if (!this.mixer && navigator.userActivation?.isActive) this.unlock()
    }
    launch() {
        this.openingUntil = 0
        clearTimeout(this.transition)
        this.opening = false
        this.inGame = true
        this.screen = undefined
        this.music?.stop(true)
        return this.mixer?.ctx
    }
    attach(ctx: AudioContext, destination: AudioNode, metric: (key: Metric) => void) {
        if (this.mixer?.ctx !== ctx) return
        this.metric = metric
        this.mixer.route(destination)
        return this.mixer
    }
    detach(mixer: AudioMixer) {
        if (this.mixer !== mixer) return mixer.dispose()
        this.metric = undefined
        mixer.stop()
    }
    close(ctx = this.mixer?.ctx) {
        if (ctx !== this.mixer?.ctx) return
        clearTimeout(this.transition)
        this.contextEvents?.abort()
        this.music?.stop()
        this.mixer?.dispose()
        this.music = this.mixer = this.metric = undefined
        this.inGame = false
        if (ctx) void ctx.close().catch(() => {})
    }
}
export const audioSession = new AudioSession()
