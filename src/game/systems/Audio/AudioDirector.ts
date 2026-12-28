import type { Game } from "../../scenes/Game"
import type { Creature } from "../../creature/Creature"
import { Lifetime } from "../../tools/Lifetime"
import { sounds, Variations, type Cue, type Point } from "./AudioCatalog"
import { AudioMixer, budget, type Metric, type Voice } from "./AudioMixer"
import { audioSettings } from "./AudioSettings"

type Listener = { focus: () => Point; sees: (p: Point) => boolean; hero: Creature }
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
    readonly life = new Lifetime()
    private variants = new Variations()
    private recent = new Map<Cue, { at: number; point: Point; priority: number; volley: boolean }>()
    private results = new Set<string>()
    private epoch = 0
    private audition = 0
    private blurred = false
    private paused = false
    debug = false
    grouped = 0
    dropped = 0
    mixer?: AudioMixer
    static current?: AudioDirector
    constructor(
        private scene: Game,
        private listener?: Listener,
    ) {
        const life = this.life
        AudioDirector.current = this
        life.add(() => {
            if (AudioDirector.current === this) AudioDirector.current = undefined
        })
        life.bindTo(scene.events, ["shutdown", "destroy"])
        life.on(scene.events, "gamestate", (state: string) => {
            this.recent.clear()
            if (state === "fighting") {
                this.results.clear()
                this.warm()
            } else this.clear()
        })
        const suspended = new Set<unknown>()
        for (const events of [scene.events, scene.game.events]) {
            life.on(events, "pause", () => {
                suspended.add(events)
                this.paused = true
                this.clear()
            })
            life.on(events, "resume", () => {
                suspended.delete(events)
                this.paused = suspended.size > 0
            })
        }
        const manager = scene.sound as Phaser.Sound.WebAudioSoundManager
        if (!manager?.context || !manager.destination) return
        try {
            const ctx = manager.context
            const mixer = (this.mixer = new AudioMixer(ctx, manager.destination, this.metric))
            life.add(() => mixer.dispose())
            const old = manager.pauseOnBlur
            manager.pauseOnBlur = false
            life.add(() => {
                manager.pauseOnBlur = old
            })
            const sync = () => {
                const prefs = audioSettings.read()
                mixer.apply(prefs)
                if (this.silent()) this.clear()
            }
            const state = () => {
                if (ctx.state !== "running") this.clear()
                else this.metric("activated")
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
            this.warm()
        } catch {
            life.dispose()
            this.mixer = undefined
        }
    }
    private metric = (key: Metric) => {
        if (!this.debug && !this.life.disposed) this.scene.events.emit("audio-metric", key)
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
    private warm() {
        const mixer = this.mixer
        if (!mixer || this.silent()) return
        const needed = new Set<Cue>(["gold", "chest", "death", "heal"])
        const roster: Record<string, Cue[]> = {
            maximus: ["slash", "steel", "block"],
            laherce: ["arrow", "arrowHit"],
            megumin: ["fireball", "fireHit", "explosion"],
            jadis: ["freeze", "shatter"],
            statikk: ["lightning"],
        }
        for (const u of this.scene.playerTeam?.getChildren() ?? []) for (const k of roster[u.name] ?? []) needed.add(k)
        for (const k of needed) for (const file of sounds[k].files) void mixer.cache.get(file)
    }
    private clear() {
        this.epoch++
        this.stopPreview()
        this.mixer?.stop()
        this.recent.clear()
    }
    dispose() {
        this.clear()
        this.life.dispose()
    }
    result(id: string, key: Cue) {
        if (this.results.has(id)) return
        this.results.add(id)
        this.play(key)
    }
    emit(key: Cue, point: Point, actor: Creature, volley = false) {
        if (this.life.disposed || this.scene.isAdventureReplica || this.scene.state !== "fighting") return
        const p = { x: point.x, y: point.y }
        if (this.listener && (!this.listener.sees(p) || !this.listener.sees(actor))) return
        if (this.listener) this.scene.events.emit("adventure-action", actor, key, p, volley)
        this.play(key, p, actor, volley)
    }
    play(key: Cue, point?: Point, actor?: Creature, volley = false) {
        const def = sounds[key]
        if (this.life.disposed || this.debug || this.paused || this.silent() || !audioSettings.read()[def.channel]) return
        if (point && this.listener && !this.listener.sees(point)) return
        this.metric("requests")
        const mixer = this.mixer
        if (!mixer || mixer.ctx.state !== "running") return this.drop()
        const local = actor && (this.listener ? actor === this.listener.hero : actor.team === this.scene.playerTeam)
        const camera = this.scene.cameras.main
        const { pan, volume } =
            point && def.spatial
                ? spatial(point, this.listener?.focus() ?? camera.midPoint, camera.worldView.width / 2, !!this.listener)
                : { pan: 0, volume: 1 }
        const priority = local && key === "death" ? 1 : volley || local ? 2 : volume < 0.35 ? 4 : def.priority
        const at = performance.now(),
            last = this.recent.get(key)
        if (
            last &&
            last.volley === volley &&
            priority >= last.priority &&
            at - last.at < def.groupMs &&
            (!point || Math.hypot(point.x - last.point.x, point.y - last.point.y) < budget.radius)
        ) {
            this.grouped++
            return this.drop()
        }
        this.recent.set(key, { at, priority, point: point ?? { x: 0, y: 0 }, volley })
        const file = this.variants.next(key),
            epoch = this.epoch
        const voice: Voice = { key, file, priority, channel: def.channel, preview: false, stop: () => {} }
        const start = (buffer?: AudioBuffer) => {
            if (
                !buffer ||
                this.life.disposed ||
                epoch !== this.epoch ||
                this.debug ||
                this.silent() ||
                !audioSettings.read()[def.channel] ||
                mixer.ctx.state !== "running" ||
                performance.now() - at > budget.late ||
                (point && this.listener && !this.listener.sees(point))
            )
                return this.drop()
            try {
                if (
                    !mixer.start(
                        voice,
                        buffer,
                        pan,
                        volume * def.gain * (volley ? 1.35 : 1),
                        def.impact,
                        undefined,
                        def.mode === "persistent",
                    )
                )
                    return this.drop()
                this.metric("played")
            } catch {
                this.drop()
            }
        }
        const cached = mixer.cache.ready(file)
        if (cached) start(cached)
        else
            void mixer.cache
                .get(file)
                .then(start)
                .catch(() => this.drop())
    }
    private drop() {
        this.dropped++
        this.metric("dropped")
    }
    /** Only the wind-up may run speculatively. Damage confirmation owns the transient. */
    prepare(actor: Creature, delay: number, scope: Lifetime) {
        const mixer = this.mixer
        if (!mixer || actor.name !== "megumin" || this.silent() || this.debug || mixer.ctx.state !== "running") return
        const clock = this.scene.combatClock,
            due = clock.nowMs + delay,
            epoch = this.epoch
        const file = sounds.explosion.files[0]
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
                            mixer.ctx.state === "running" &&
                            due > clock.nowMs
                        ) {
                            const timing = preparation(due - clock.nowMs, clock.speed)
                            mixer.start(voice, b, 0, 0.6, timing.offset, timing.duration)
                        }
                    })
                    .catch(cancel)
            }
        })
        let started = false
    }
    stopPreview() {
        this.audition++
        this.mixer?.stop(true)
    }
    preview(key: Cue, index: number, repeat: boolean) {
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
                false,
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
