import { Variations } from "./AudioCatalog"
import { AudioMixer, budget, type Metric } from "./AudioMixer"
import { audioSettings } from "./AudioSettings"
import { navigationSounds, type NavigationCue } from "./NavigationSounds"

export const navigationFields = ["accepted","responded","duplicates","unlock_attempt","unlock_failed","dropped","muted"] as const
export type NavigationMetric = typeof navigationFields[number]

/** Only the menu owns a context. A scene borrows it from Phaser after launch. */
export class NavigationAudio {
    private menu?: AudioMixer
    private context?: AudioContext
    private transferred = false
    private scene?: { mixer?: AudioMixer; debug: boolean }
    private variants = new Variations()
    private recent = new Map<NavigationCue, number>()
    private attempted = false
    private generation = 0
    private pending?: { at: number; priority: number }
    private resuming?: Promise<void>
    metric?: (key: NavigationMetric) => void

    mount() {
        const abort = new AbortController()
        const opts = { signal: abort.signal, capture: true }
        const gesture = (event: Event) => {
            if (event.isTrusted && !this.scene && !this.transferred) this.enable()
        }
        for (const event of ["keydown","pointerdown","touchend","click"]) window.addEventListener(event, gesture, opts)
        for (const event of ["focus","blur"]) window.addEventListener(event, this.sync, opts)
        document.addEventListener("visibilitychange", this.sync, opts)
        const unsubscribe = audioSettings.subscribe(this.sync)
        return () => {
            abort.abort()
            unsubscribe()
            const owned = !this.transferred && this.context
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
    enable() {
        if (this.transferred || this.scene) return
        if (!this.context && typeof navigator !== "undefined" && navigator.userActivation?.isActive === false) return
        const first = !this.attempted
        this.attempted = true
        if (first) this.metric?.("unlock_attempt")
        const fail = () => { if (first) this.metric?.("unlock_failed") }
        try {
            const ctx = this.context ??= new AudioContext()
            if (ctx.state !== "running") this.resuming = ctx.resume().then(() => {
                if (ctx.state !== "running") fail()
            }, fail)
            if (this.menu) return
            this.menu = new AudioMixer(ctx, ctx.destination, () => {})
            ctx.addEventListener("statechange", this.sync)
            this.menu.apply(audioSettings.read())
            if (!this.muted()) {
                for (const def of [navigationSounds.uiPress, navigationSounds.uiMode, navigationSounds.uiOpen, navigationSounds.uiConfirm])
                    void this.menu.cache.get(def.files[0])
            }
        } catch { fail() }
    }
    launch() {
        this.transferred = true
        return this.context
    }
    /** Phaser suspends its context on destroy. Begin the next menu in the exit gesture. */
    returnToMenu(key: "uiBack" | "uiReject" | "uiConfirm") {
        if (this.transferred) {
            this.scene = undefined
            this.release()
            this.enable()
        }
        this.play(key)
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
        return new AudioMixer(ctx, destination, metric)
    }
    detach(scene: object) {
        if (scene !== this.scene) return
        this.scene = undefined
        this.invalidate()
    }
    release(context: AudioContext | undefined = this.context) {
        if (context !== this.context) return
        this.context?.removeEventListener("statechange", this.sync)
        this.menu?.dispose()
        this.context = this.menu = undefined
        this.resuming = undefined
        this.transferred = false
        this.invalidate()
    }
    play = (key: NavigationCue) => {
        if (this.scene?.debug || typeof document === "undefined") return
        const mixer = this.scene?.mixer ?? this.menu
        const def = navigationSounds[key]
        const now = performance.now()
        if (now - (this.recent.get(key) ?? -Infinity) < def.groupMs) {
            this.metric?.("duplicates")
            return
        }
        this.recent.set(key, now)
        this.metric?.("accepted")
        if (this.muted()) return this.metric?.("muted")
        const drop = () => this.metric?.("dropped")
        if (!mixer) return drop()
        const file = this.variants.next(key)
        const generation = this.generation
        if (this.pending && now - this.pending.at <= budget.late && this.pending.priority < def.priority) return drop()
        const request = this.pending = { at: now, priority: def.priority }
        const start = (buffer?: AudioBuffer) => {
            if (generation !== this.generation || request !== this.pending) return drop()
            this.pending = undefined
            if (!buffer || this.scene?.debug ||
                this.muted() || mixer.ctx.state !== "running" || performance.now() - now > budget.late) return drop()
            try {
                const ok = mixer.start({ key, file, channel: "interface", priority: def.priority, preview: false, stop: () => {} },
                    buffer, 0, def.gain, 0, undefined)
                this.metric?.(ok ? "responded" : "dropped")
            } catch { drop() }
        }
        if (mixer.ctx.state !== "running" && this.resuming) {
            void Promise.all([mixer.cache.get(file), this.resuming]).then(([buffer]) => start(buffer), drop)
            return
        }
        const hit = mixer.cache.ready(file)
        if (hit) start(hit)
        else void mixer.cache.get(file).then(start, drop)
    }
}

export const navigation = new NavigationAudio()
export const navigateSound = navigation.play
