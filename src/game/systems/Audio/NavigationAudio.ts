import { sounds, Variations } from "./AudioCatalog"
import { AudioMixer, budget, type Metric } from "./AudioMixer"
import { audioSettings } from "./AudioSettings"
import { navigationSounds, type NavigationCue } from "./NavigationSounds"
import { sweepStereo16 } from "./TailSweepSamples"

export const navigationFields = ["accepted","responded","duplicates","unlock_attempt","unlock_failed","dropped","muted"] as const
export type NavigationMetric = typeof navigationFields[number]

/** Only the menu owns a context. A scene borrows it from Phaser after launch. */
export class NavigationAudio {
    private menu?: AudioMixer
    private context?: AudioContext
    private transferred = false
    private sweep?: {file:string;buffer:AudioBuffer}
    private scene?: { mixer?: AudioMixer; debug: boolean }
    private variants = new Variations()
    private recent = new Map<NavigationCue, number>()
    private attempted = false
    private finishUnlock?: (success: boolean) => void
    private exit?: { finish: () => void; destroy?: () => void }
    private generation = 0
    private pending?: { at: number; priority: number }
    private resuming?: Promise<void>
    metric?: (key: NavigationMetric) => void
    /** The music follows whichever mixer is live; this class stays its only owner. */
    onMixer?: (mixer?: AudioMixer) => void

    mount() {
        const abort = new AbortController()
        const opts = { signal: abort.signal, capture: true }
        // Phaser resumes on body.touchstart. Measure first; menu unlock stays on touchend.
        window.addEventListener("touchstart", event => {
            if (event.isTrusted && this.transferred) this.finishUnlock?.(this.context?.state === "running")
        }, opts)
        const gesture = (event: Event) => {
            if (!event.isTrusted) return
            // A pointer/key activation also generates a click. Do not count it as a retry.
            if (event.type === "click" && this.finishUnlock) return
            if (event.type === "pointerdown" && (event as PointerEvent).pointerType === "touch") return
            // Capture the previous outcome before Phaser handles this gesture, even after launch.
            this.finishUnlock?.(this.context?.state === "running")
            this.exit?.finish()
            if (!this.scene && !this.transferred) this.enable()
        }
        for (const event of ["keydown","pointerdown","touchend","click"]) window.addEventListener(event, gesture, opts)
        for (const event of ["focus","blur"]) window.addEventListener(event, this.sync, opts)
        document.addEventListener("visibilitychange", this.sync, opts)
        const unsubscribe = audioSettings.subscribe(this.sync)
        return () => {
            abort.abort()
            unsubscribe()
            const owned = !this.transferred && this.context
            this.exit?.finish()
            this.release()
            if (owned) void owned.close().catch(() => {})
        }
    }
    private muted() {
        const s = audioSettings.read()
        return s.muted || !s.master || !s.interface || (s.muteBlur && (document.hidden || !document.hasFocus()))
    }
    private sync = () => {
        this.menu?.apply(audioSettings.read())
        if (this.muted() || this.context?.state !== "running") {
            this.invalidate()
            this.menu?.stop()
        }
    }
    invalidate() {
        this.generation++
        this.pending = undefined
        this.recent.clear()
    }
    enable(fromLaunch = false) {
        if (this.transferred || this.scene) return
        if (fromLaunch && this.finishUnlock) return
        if (!this.context && typeof navigator !== "undefined" && navigator.userActivation?.isActive === false) return
        const first = !this.attempted
        this.attempted = true
        if (first) {
            this.metric?.("unlock_attempt")
            const timer = setTimeout(() => this.finishUnlock?.(this.context?.state === "running"), budget.late)
            this.finishUnlock = success => {
                clearTimeout(timer)
                this.finishUnlock = undefined
                if (!success) this.metric?.("unlock_failed")
            }
        } else this.finishUnlock?.(this.context?.state === "running")
        try {
            const ctx = this.context ??= new AudioContext()
            if (ctx.state === "running") this.finishUnlock?.(true)
            else this.resuming = ctx.resume().then(
                () => this.finishUnlock?.(ctx.state === "running"),
                () => this.finishUnlock?.(false),
            )
            if (this.menu) return
            this.menu = new AudioMixer(ctx, ctx.destination, () => {})
            ctx.addEventListener("statechange", this.sync)
            this.menu.apply(audioSettings.read())
            this.onMixer?.(this.menu)
            if (!this.muted()) {
                const mixer = this.menu
                for (const def of [navigationSounds.uiPress, navigationSounds.uiMode, navigationSounds.uiOpen,
                    navigationSounds.uiClose, navigationSounds.uiConfirm, navigationSounds.uiReject]) {
                    const [first, ...rest] = def.files
                    void mixer.cache.get(first).then(() => {
                        if (this.menu !== mixer && this.scene?.mixer !== mixer) return
                        for (const file of rest) void mixer.cache.get(file)
                    })
                }
            }
        } catch { this.finishUnlock?.(false) }
    }
    launch() {
        this.transferred = true
        return this.context
    }
    private reserveMutedSweep(mixer:AudioMixer,file:string){
        if(mixer.cache.ready(file))return
        try{
            // Interleaved signed PCM from the original A. No decoder or voice
            // is needed while muted, even if combat resumes just before impact.
            const bytes=atob(sweepStereo16)
            const buffer=mixer.ctx.createBuffer(2,bytes.length/4,44100)
            for(let channel=0;channel<2;channel++){
                const samples=buffer.getChannelData(channel)
                for(let i=0,j=channel*2;i<samples.length;i++,j+=4){
                    const raw=bytes.charCodeAt(j) | (bytes.charCodeAt(j+1)<<8)
                    samples[i]=(raw>=32768?raw-65536:raw)/32768
                }
            }
            mixer.cache.reserve(file,buffer)
        }catch{
            // If the device cannot allocate a buffer, retain the regular MP3 requests.
        }
    }
    prepareSweep(){
        const mixer=this.menu
        const prefs=audioSettings.read()
        if(!this.transferred || !mixer)return
        // The menu mixer passes to Phaser on launch. Keep one original variant
        // for the first sweep, including when a floor restart replaces the mixer.
        const files=sounds["tail-sweep-burst"].files
        const silent=prefs.muted || !prefs.master || !prefs.combat
        if(silent)this.reserveMutedSweep(mixer,files[0])
        const ready=new Promise<void>(done=>{
            let pending:number=files.length
            for(const file of files)void mixer.cache.get(file).then(buffer=>{
                if(!pending)return
                if(!buffer && --pending)return
                pending=0
                if(buffer && this.context===mixer.ctx && this.transferred){
                    this.sweep={file,buffer}
                    const current=this.menu??this.scene?.mixer
                    current?.cache.reserve(file,buffer)
                }
                done()
            })
        })
        // Muted launches never wait, but the player may enable combat mid-strike.
        if(!silent)return ready
    }
    /** Phaser suspends its context on destroy. An asynchronous refusal has no new gesture. */
    returnToMenu(key: "uiBack" | "uiReject" | "uiConfirm") {
        if (this.exit) return
        if (this.transferred && key === "uiReject" && this.context?.state === "running" && !this.scene?.debug) {
            const finish = () => {
                if (this.exit?.finish !== finish) return
                clearTimeout(timer)
                const { destroy } = this.exit
                this.exit = undefined
                this.scene = undefined
                this.release()
                destroy?.()
            }
            // Also release if decode stalls, the tab is hidden or onended never arrives.
            const timer = setTimeout(finish, navigationSounds.uiReject.duration * 1000 + 2 * budget.late)
            this.exit = { finish }
            this.play(key, () => queueMicrotask(finish))
            return
        }
        if (this.transferred) {
            this.scene = undefined
            this.release()
            this.enable()
        }
        this.play(key)
    }
    destroyGame(game: { pause(): void; destroy(removeCanvas: boolean): void }) {
        if (!this.exit) return game.destroy(true)
        this.exit.destroy = () => game.destroy(true)
        game.pause()
    }
    attach(scene: { mixer?: AudioMixer; debug: boolean }, ctx: AudioContext, destination: AudioNode, metric: (key: Metric) => void) {
        this.scene = scene
        if (this.menu && this.context === ctx) {
            const mixer = this.menu
            mixer.transfer(destination, metric)
            this.menu = undefined
            ctx.removeEventListener("statechange", this.sync)
            return mixer
        }
        const mixer = new AudioMixer(ctx, destination, metric)
        if(this.sweep && this.context===ctx)mixer.cache.reserve(this.sweep.file,this.sweep.buffer)
        this.onMixer?.(mixer)
        return mixer
    }
    detach(scene: object) {
        if (scene !== this.scene) return
        this.scene = undefined
        this.invalidate()
    }
    release(context: AudioContext | undefined = this.context) {
        if (context !== this.context) return
        this.finishUnlock?.(context?.state === "running")
        this.context?.removeEventListener("statechange", this.sync)
        this.onMixer?.(undefined)
        this.menu?.dispose()
        this.context = this.menu = undefined
        this.sweep=undefined
        this.resuming = undefined
        this.transferred = false
        this.invalidate()
    }
    play = (key: NavigationCue, onRelease?: () => void) => {
        if (this.scene?.debug || typeof document === "undefined") return
        const mixer = this.scene?.mixer ?? this.menu
        const def = navigationSounds[key]
        const now = performance.now()
        if (now - (this.recent.get(key) ?? -Infinity) < def.groupMs) {
            onRelease?.()
            this.metric?.("duplicates")
            return
        }
        this.recent.set(key, now)
        this.metric?.("accepted")
        if (this.muted()) {
            onRelease?.()
            return this.metric?.("muted")
        }
        const drop = () => {
            onRelease?.()
            this.metric?.("dropped")
        }
        if (!mixer) return drop()
        const generation = this.generation
        if (this.pending && now - this.pending.at <= budget.late && this.pending.priority < def.priority) return drop()
        const request = this.pending = { at: now, priority: def.priority }
        const choices = this.variants.candidates(key)
        const start = (file: string, buffer?: AudioBuffer) => {
            if (generation !== this.generation || request !== this.pending) return drop()
            this.pending = undefined
            if (!buffer || this.scene?.debug ||
                this.muted() || mixer.ctx.state !== "running" || performance.now() - now > budget.late) return drop()
            try {
                const ok = mixer.start({ key, file, channel: "interface", priority: def.priority, preview: false, stop: () => {}, onRelease },
                    buffer, 0, def.gain, 0, undefined)
                if (!ok) return drop()
                this.variants.played(key, file)
                this.metric?.("responded")
            } catch { drop() }
        }
        const resume = mixer.ctx.state !== "running" ? this.resuming : undefined
        for (const file of choices) {
            const hit = mixer.cache.ready(file)
            if (!hit) continue
            if (resume) void resume.then(() => start(file, hit), drop)
            else start(file, hit)
            return
        }
        // A failed download resolves to undefined. Only the first decoded alternative wins.
        let remaining = choices.length
        const loaded = (file: string, buffer?: AudioBuffer) => {
            if (!remaining) return
            remaining--
            if (!buffer && remaining > 0) return
            remaining = 0
            if (resume && buffer) void resume.then(() => start(file, buffer), drop)
            else start(file, buffer)
        }
        for (const file of choices) {
            void mixer.cache.get(file).then(buffer => loaded(file, buffer), () => loaded(file))
        }
    }
}

export const navigation = new NavigationAudio()
export const navigateSound = navigation.play
