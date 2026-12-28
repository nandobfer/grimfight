import type { Game } from "../game/scenes/Game"
import type { AdventureView, Launch } from "../game/systems/Adventure/AdventureTypes"
import { ROUND_RESOLVED_EVENT, type SoakOutcome } from "../game/systems/Performance/SoakRunner"
import { Lifetime, type LifetimeEmitter } from "../game/tools/Lifetime"
import { desktop } from "./desktop"
import { bestMetrics } from "../game/systems/Audio/BestiaryMetrics"
import { tradeMetrics } from "../game/systems/Audio/CommerceAudio"

const website = "f155df5b-ba2f-40bf-939c-9f8235203911"
const hostname = "grimfight.com.br"
const origin = `https://${hostname}`
const paths = { menu: "/", mode: "/modes", arena: "/tower/setup", heroes: "/adventure/setup", tower: "/tower", adventure: "/adventure" }
type Screen = keyof typeof paths
type Event = { name: "play_start" | "play_summary"; data: Record<string, string | number> }
type Payload = { website: string; hostname: string; url: string; title: string } & Partial<Event>
type Tracker = { track(payload: Payload): Promise<unknown> }

// Use Umami's explicit object form. Its default payload would include the current URL and referrer.
function loadTracker() {
    const script = document.createElement("script")
    script.src = "https://analytics.nandoburgos.dev/script.js"
    script.async = true
    script.referrerPolicy = "no-referrer"
    script.dataset.websiteId = website
    script.dataset.autoTrack = "false"
    script.dataset.excludeSearch = "true"
    script.dataset.excludeHash = "true"
    script.dataset.doNotTrack = "true"
    let pending: Payload[] | undefined = []
    let tracker: Tracker | undefined
    const send = (payload: Payload) => {
        if (!navigator.onLine) return
        if (pending && pending.length < 10) pending.push(payload)
        if (tracker) {
            try {
                void tracker.track(payload).catch(() => {})
            } catch { /* A blocked tracker must never interrupt gameplay. */ }
        }
    }
    const finish = () => {
        script.onload = script.onerror = null
        const queue = pending
        pending = undefined
        tracker = (window as Window & { umami?: Tracker }).umami
        queue?.forEach(send)
    }
    script.onload = script.onerror = finish
    document.head.appendChild(script)
    return send
}

const audioFields = ["attempt","activated","played","volume","load","decode","requests","dropped","impact_played","impact_grouped","impact_dropped", ...tradeMetrics,...bestMetrics] as const
type AudioField = typeof audioFields[number]
class GameAnalytics {
    private readonly send = loadTracker()
    private screen?: Screen

    view(screen: Screen) {
        if (this.screen === screen) return
        this.screen = screen
        this.report(screen)
    }

    private report(screen: Screen, event?: Event) {
        this.send({ website, hostname, url: origin + paths[screen], title: `Grim Fight · ${screen}`, ...event })
    }

    /** One play session per mounted game, including scene restarts and dungeon descents. */
    observe(launch: Launch, bus: LifetimeEmitter) {
        const lifetime = new Lifetime()
        const mode = launch.kind === "adventure" ? "adventure" : "tower"
        const party = launch.kind === "adventure" && launch.session ? "coop" : "solo"
        const resumed = launch.kind === "continue" || (launch.kind === "adventure" && !!launch.roster?.saved)
        let scene: Game | undefined
        let sceneLifetime: Lifetime | undefined
        lifetime.add(() => sceneLifetime?.dispose())
        let wins = 0, losses = 0, samples = 0, fps = 0
        let impactSamples=0, impactFps=0, recentContact=false
        let paused = false, bossWon = false, defeated = false
        let audio:Record<string,number>={}
        let bestFps=0,bestSamples=0,bestActivity=false
        const once=new Set<AudioField>()
        const begin=performance.now()
        const audioMetric=(key:AudioField,count=1)=>{
            if ((key?.startsWith?.("trade_") || key?.startsWith?.("best_")) && (paused || scene?.game.isPaused || !scene?.sys.isActive())) return
            if(!scene || !audioFields.includes(key) || !navigator.onLine || document.hidden || navigator.doNotTrack==="1" ||
                scene.audioDirector?.debug || scene.arenaDebug?.active || scene.isDebugSessionActive()) return
            if (key==="attempt" || key==="activated" || key==="played") {
                if(once.has(key)) return
                once.add(key)
                if(key==="played") audio.audioFirstMs=Math.round(performance.now()-begin)
            }
            const name=`audio_${key}`
            if(key.startsWith("best_")){
                if(!Number.isSafeInteger(count)||count<1) return
                if(key==="best_requests" || key==="best_played") bestActivity=true
                const current=audio[name]??0
                const next=key==="best_peak"?Math.max(current,count):current+count
                audio[name]=Math.min(65535,next)
                if(next>65535) audio.audioOverflow=Math.min(65535,(audio.audioOverflow??0)+next-65535)
                return
            }
            if(key.startsWith("impact_")){
                if(!Number.isSafeInteger(count)||count<1) return
                recentContact=true
                const accepted=Math.min(count,65535-(audio.audio_impact_eligible??0))
                if(accepted<count) audio.audioOverflow=Math.min(65535,(audio.audioOverflow??0)+(count-accepted))
                audio.audio_impact_eligible=(audio.audio_impact_eligible??0)+accepted
                audio[name]=(audio[name]??0)+accepted
                return
            }
            if(audio[name]>=65535) audio.audioOverflow=Math.min(65535,(audio.audioOverflow??0)+1)
            else audio[name]=(audio[name]??0)+1
        }

        const flush = () => {
            if (samples || wins || losses || Object.keys(audio).length) {
                const mean = fps / samples
                const averageFps = !samples ? "unknown" : mean < 30 ? "<30" : mean < 50 ? "30-49" : mean < 60 ? "50-59" : "60+"
                const impacts:Record<string,string|number>={}
                if(bestMetrics.some(k=>audio[`audio_${k}`])){
                    const rate=bestFps/bestSamples
                    for(const k of bestMetrics) impacts[`audio_${k}`]=0
                    impacts.audio_best_samples=bestSamples
                    impacts.audio_best_fps=!bestSamples?"unknown":rate<30?"<30":rate<50?"30-49":rate<60?"50-59":"60+"
                }
                const fightingMean=impactFps/impactSamples
                if(audio.audio_impact_eligible) Object.assign(impacts,{
                    audio_impact_played:0,audio_impact_grouped:0,audio_impact_dropped:0,
                    audio_impact_samples:impactSamples,audio_impact_fps:!impactSamples?"unknown":fightingMean<30?"<30":fightingMean<50?"30-49":fightingMean<60?"50-59":"60+"
                })
                if(navigator.doNotTrack!=="1") this.report(mode, { name: "play_summary", data: { mode, party, wins, losses, averageFps, samples,...impacts,...audio } })
                audio={}
                bestFps=bestSamples=0
                bestActivity=false
                wins = losses = samples = fps = 0
                impactFps=impactSamples=0
                recentContact=false
            }
        }
        const sample = () => {
            if (!scene || !navigator.onLine || document.hidden || paused || scene.game.isPaused || !scene.sys.isActive() || scene.isDebugSessionActive()) return
            if(scene.audioDirector?.debug || scene.arenaDebug?.active) return
            const value = scene.game.loop.actualFps
            if (!Number.isFinite(value) || value <= 0) return
            fps += value
            if(bestActivity){ bestSamples++; bestFps+=value; bestActivity=false }
            if(mode==="tower"?scene.state==="fighting":recentContact){
                impactFps+=value
                impactSamples++
            }
            recentContact=false
            if (++samples === 12) flush()
        }
        const ready = (current: Game) => {
            if (!scene) {
                this.view(mode)
                this.report(mode, { name: "play_start", data: { mode, party, entry: resumed ? "continue" : "new" } })
                const timer = window.setInterval(sample, 5000)
                lifetime.add(() => window.clearInterval(timer))
                const close=()=>{scene?.audioDirector?.bestiary?.finish();flush()}
                window.addEventListener("pagehide", close)
                lifetime.add(() => window.removeEventListener("pagehide", close))
            }
            scene = current
            // Phaser clears scene listeners at shutdown; rebind only for the new scene lifetime.
            sceneLifetime?.dispose()
            sceneLifetime = new Lifetime().bindTo(current.events, ["shutdown", "destroy"])
            sceneLifetime.on(current.events,"audio-metric",audioMetric)
            if(current.audioDirector) {
                audioMetric("attempt")
                if(current.audioDirector.mixer?.ctx.state==="running") audioMetric("activated")
            }
            if (mode === "tower") {
                sceneLifetime.on(current.events, ROUND_RESOLVED_EVENT, (result: SoakOutcome) => {
                    if (!navigator.onLine || current.isDebugSessionActive() || current.arenaDebug.active) return
                    if (result === "victory") wins++
                    if (result === "defeat") losses++
                })
            }
        }
        lifetime.on(bus, "game-ready", ready)
        if (mode === "adventure") {
            lifetime.on(bus, "adventure-view", (view: AdventureView) => {
                paused = view.phase === "paused"
                // The scene publishes its initial snapshot before game-ready, including restored wins.
                const won = view.expedition?.phase === "won"
                if (scene && won && !bossWon && navigator.onLine) wins++
                if (scene && view.phase === "defeat" && !defeated && navigator.onLine) losses++
                bossWon = won
                defeated = view.phase === "defeat"
            })
        }
        return () => {
            scene?.audioDirector?.bestiary?.finish()
            lifetime.dispose()
            flush()
        }
    }
}

export function startAnalytics(production: boolean) {
    if (!production || typeof window === "undefined" || desktop() || location.origin !== origin || location.pathname !== "/" || !navigator.onLine) return
    if (navigator.doNotTrack === "1" || new URLSearchParams(location.search).has("preview")) return
    try {
        return new GameAnalytics()
    } catch { /* Optional even when script injection is blocked. */ }
}

export const analytics = startAnalytics(import.meta.env.PROD)
