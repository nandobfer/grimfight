import type { AudioMixer } from "./AudioMixer"
import { adventureCatalog } from "./AdventureMusicCatalog"
import { audioSettings } from "./AudioSettings"
import type { Track } from "./MusicCatalog"
import { MusicDirector, type MusicMetric } from "./MusicDirector"
import { navigation, type NavigationAudio } from "./NavigationAudio"

export class AudioSession {
    private mixer?: AudioMixer
    private screen?: Track
    private gameMixer?: AudioMixer
    private contextEvents?: AbortController
    private inGame = false
    private transition?: ReturnType<typeof setTimeout>
    private opening = false
    private openingUntil = 0
    music?: MusicDirector
    report?: (key: MusicMetric, ms?: number) => void
    constructor(private audio: NavigationAudio = navigation) {}
    private sync = () => {
        const prefs = audioSettings.read()
        this.mixer?.apply(prefs)
        this.music?.pause(!prefs.master || !prefs.music || prefs.muted || this.mixer?.ctx.state !== "running" ||
            (prefs.muteBlur && (document.hidden || !document.hasFocus())), true)
    }
    private bind = (mixer?: AudioMixer) => {
        if (mixer === this.mixer) return
        this.contextEvents?.abort()
        this.music?.disconnect()
        this.music = undefined
        this.mixer = mixer
        if (!mixer) return
        this.contextEvents = new AbortController()
        mixer.ctx.addEventListener("statechange", this.sync, {signal: this.contextEvents.signal})
        this.music = new MusicDirector(mixer, (key, ms) => {
            if (this.opening && (key === "start" || key === "decode" || key === "load" || key === "cache")) {
                this.opening = false
                this.openingUntil = key === "start" ? performance.now() + 2400 : 0
                if (this.screen === "gathering") {
                    clearTimeout(this.transition)
                    this.transition = setTimeout(() => this.music?.select("gathering"), key === "start" ? 2400 : 0)
                }
            }
            if (!this.inGame) this.report?.(key, ms)
        }, true)
        this.sync()
        this.opening = this.screen === "grimfight"
        if (this.screen) this.music.select(this.screen)
    }
    mount() {
        const abort = new AbortController()
        const opts = {signal:abort.signal, capture:true}
        this.audio.onMixer = this.bind
        for (const event of ["focus","blur"]) window.addEventListener(event,this.sync,opts)
        document.addEventListener("visibilitychange",this.sync,opts)
        window.addEventListener("online",this.retry,opts)
        const off = audioSettings.subscribe(this.sync)
        return () => {
            abort.abort()
            adventureCatalog.clear()
            off()
            this.audio.onMixer = undefined
            this.screen = undefined
            this.inGame = false
            clearTimeout(this.transition)
            this.bind()
        }
    }
    retry = () => { this.music?.retry() }
    menu(key: Track) {
        if (this.inGame) {
            adventureCatalog.clear()
            this.inGame = false
            // The match's context is about to close; wait for the menu's own mixer.
            if (this.mixer === this.gameMixer) this.bind()
        }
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
        if (!this.mixer && navigator.userActivation?.isActive) this.audio.enable()
    }
    enterGame() {
        this.openingUntil = 0
        clearTimeout(this.transition)
        this.opening = false
        this.inGame = true
        this.screen = undefined
        this.gameMixer = this.mixer
        this.music?.stop(true)
    }
}
export const audioSession = new AudioSession()
