import { realm, realmMetrics } from "../game/systems/Audio/TempleAbyssAudioCatalog"
import type { Game } from "../game/scenes/Game"
import { ExplorationAudioMetrics, exploreMetrics, type ExploreMetric } from "../game/systems/Audio/ExplorationAudioMetrics"
import { TraitAudioMetrics, synergyMetrics, type SynergyMetric } from "../game/systems/Audio/TraitAudioMetrics"
import type { AdventureView, Launch } from "../game/systems/Adventure/AdventureTypes"
import { ROUND_RESOLVED_EVENT, type SoakOutcome } from "../game/systems/Performance/SoakRunner"
import { Lifetime, type LifetimeEmitter } from "../game/tools/Lifetime"
import { desktop } from "./desktop"
import { abilityMetrics } from "../game/systems/Audio/HeroAbilityMetrics"
import { bestMetrics } from "../game/systems/Audio/BestiaryMetrics"
import type { MusicMetric } from "../game/systems/Audio/MusicDirector"
import { adventureFields } from "../game/systems/Audio/AdventureMusic"
import { categories as thematicCategories, type ThematicReport } from "../game/systems/Audio/ThematicMusicMetrics"
import { themeContexts, type ThemeReport } from "../game/systems/Audio/ThemeMusicEntry"
import { navigationFields, type NavigationMetric } from "../game/systems/Audio/NavigationAudio"
import { tradeMetrics } from "../game/systems/Audio/CommerceAudio"
import { skillMetrics } from "../game/systems/Audio/IceLightningSounds"
import { arcaneMetrics } from "../game/systems/Audio/ArcaneMetrics"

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

import { regionalMetrics, regions, regionFor } from "../game/systems/Audio/InfernoNecropolisMetrics"
const audioFields = [...exploreMetrics,...synergyMetrics,"attempt","activated","played","volume","load","decode","requests","dropped","impact_played","impact_grouped","impact_dropped",
    "skill_physical_played","skill_physical_grouped","skill_physical_dropped","skill_physical_motion","skill_physical_orphan",
    ...regionalMetrics,
    ...realmMetrics,
    "poison_eligible","poison_played","poison_grouped","poison_dropped",
    "ice_entries","ice_active","ice_ms","ice_announced","ice_timely","ice_exits","ice_residual",
    "wood_entries","wood_active","wood_ms","wood_announced","wood_timely","wood_exits","wood_residual",
    "skill_fire_played","skill_fire_dropped","skill_fire_channels","skill_fire_residual",
    "artifact_played","artifact_grouped","artifact_dropped","artifact_duplicate","artifact_suppressed","artifact_residual","artifact_evicted",
    "result_confirmed","result_played","result_duplicate","result_conflict","result_dropped","level_grouped",
    "result_restored","result_repeat_suppressed",
    "dungeon_entries","dungeon_active","dungeon_announced","dungeon_timely","dungeon_exits","dungeon_residual", ...tradeMetrics,...skillMetrics,...arcaneMetrics,...bestMetrics,...abilityMetrics] as const
type AudioField = typeof audioFields[number]
class GameAnalytics {
    private readonly send = loadTracker()
    private screen?: Screen
    private nav: Record<string, number> = {}
    private music: Record<string, number> = {}
    private active?: () => boolean
    recordMusic = (key:MusicMetric, value = 0) => {
        if (!["attempt","start","load","cache","decode","interrupt","bytes"].includes(key) ||
            document.hidden || navigator.doNotTrack === "1" || !navigator.onLine || (this.active && !this.active()) ||
            !Number.isSafeInteger(value) || value < 0) return
        const add = (field:string, n:number) => {
            const sum = (this.music[field] ?? 0) + n
            if (sum > 2147483647) this.music.musicOverflow = Math.min(65535,(this.music.musicOverflow ?? 0)+1)
            else this.music[field] = sum
        }
        add(`music_${key}`,key === "bytes" ? value : 1)
        if (key === "start") add("musicMs",value)
    }
    private takeMusic() {
        const data = this.music
        this.music = {}
        return data
    }
    observeMenu() {
        window.addEventListener("pagehide", this.menuSummary)
        return () => {
            window.removeEventListener("pagehide", this.menuSummary)
            this.menuSummary()
        }
    }
    private menuSummary = () => {
        if (this.active || !(Object.keys(this.nav).length || Object.keys(this.music).length)) return
        const data = { ...this.nav, ...this.takeMusic() }
        this.nav = {}
        if (navigator.onLine && navigator.doNotTrack !== "1")
            this.report("menu", { name: "play_summary", data: { mode: "menu", samples: 0, averageFps: "unknown", ...data } })
    }
    navigation = (key: NavigationMetric) => {
        if (!navigationFields.includes(key) || document.hidden || !navigator.onLine || navigator.doNotTrack === "1" ||
            (this.active && !this.active())) return
        const field = `audio_nav_${key}`
        const counter = this.nav[field] >= 65535 ? "audio_nav_overflow" : field
        this.nav[counter] = Math.min(65535, (this.nav[counter] ?? 0) + 1)
    }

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
        this.active = () => !scene || !(scene.audioDirector?.debug || scene.arenaDebug?.active || scene.isDebugSessionActive())
        let sceneLifetime: Lifetime | undefined
        lifetime.add(() => sceneLifetime?.dispose())
        let wins = 0, losses = 0, samples = 0, fps = 0
        let impactSamples=0, impactFps=0, recentContact=false
        let skillSamples=0, skillFps=0, recentSkill=false
        let physicalSamples=0, physicalFps=0, recentPhysical=false
        let dungeonSamples=0,dungeonFps=0,recentWarning=false
        const frostRegions=["ice","wood"] as const
        const stats=()=>({samples:0,fps:0,recent:false})
        const forest={ice:stats(),wood:stats()}
        const realms={temple:{samples:0,fps:0},abyss:{samples:0,fps:0}}
        const performanceByRegion={inferno:{n:0,sum:0},necropole:{n:0,sum:0},covil:{n:0,sum:0}}
        let poisonSamples=0,poisonFps=0,recentPoison=false
        let fireSamples=0,fireFps=0,recentFire=false
        let artifactSamples=0,artifactFps=0,recentArtifact=false
        let paused = false, bossWon = false, defeated = false
        let audio:Record<string,number>={}
        const synergy=new TraitAudioMetrics()
        const exploration=new ExplorationAudioMetrics()
        let bestFps=0,bestSamples=0,bestActivity=false
        let abilityFps=0,abilitySamples=0,abilityActivity=false
        const once=new Set<AudioField>()
        const begin=performance.now()
        const audioMetric=(key:AudioField,count=1,confirmation?:object)=>{
            if ((key?.startsWith?.("trade_") || key?.startsWith?.("best_")) && (paused || scene?.game.isPaused || !scene?.sys.isActive())) return
            if(!scene || !audioFields.includes(key) || !navigator.onLine || document.hidden || navigator.doNotTrack==="1" ||
                scene.audioDirector?.debug || scene.arenaDebug?.active || scene.isDebugSessionActive()) return
            if (key==="attempt" || key==="activated" || key==="played") {
                if(once.has(key)) return
                once.add(key)
                if(key==="played") audio.audioFirstMs=Math.round(performance.now()-begin)
            }
            const name=`audio_${key}`
            if(key.startsWith("skill_physical_")){
                if(paused || scene.game.isPaused || !scene.sys.isActive() || !Number.isSafeInteger(count) || count<1)return
                recentPhysical=true
                const total=key==="skill_physical_motion" || key==="skill_physical_orphan"?name:"audio_skill_physical_eligible"
                const accepted=Math.min(count,65535-(audio[total]??0))
                if(accepted<count)audio.audioOverflow=Math.min(65535,(audio.audioOverflow??0)+count-accepted)
                audio[name]=(audio[name]??0)+accepted
                if(total!==name)audio[total]=(audio[total]??0)+accepted
                return
            }
            if(regions.some(region=>key.startsWith(`${region}_`))){
                const closing=key.endsWith("_exits") || key.endsWith("_residual") || key.endsWith("_missed")
                if(!closing && (paused || scene.game.isPaused || !scene.sys.isActive()))return
                if(!Number.isSafeInteger(count) || count<0)return
                const outcome=key.endsWith("_timely") || key.endsWith("_missed")
                const total=outcome?name.replace(/_(timely|missed)$/,"_eligible"):name
                const accepted=Math.min(count,(key.endsWith("_ms")?2147483647:65535)-(audio[total]??0))
                if(accepted<count)audio.audioOverflow=Math.min(65535,(audio.audioOverflow??0)+count-accepted)
                if(outcome)audio[total]=(audio[total]??0)+accepted
                audio[name]=(audio[name]??0)+accepted
                return
            }
            if(key.startsWith("explore_")){
                if(mode==="adventure" && !paused && !scene.game.isPaused && scene.sys.isActive() && document.hasFocus?.()!==false)
                    exploration.add(key as ExploreMetric,count)
                return
            }
            if(key.startsWith("synergy_")){
                if(!paused && !scene.game.isPaused && scene.sys.isActive())synergy.add(key as SynergyMetric,count,confirmation)
                return
            }
            if(key.startsWith("ability_")){
                if(paused || scene.game.isPaused || !scene.sys.isActive() || !Number.isSafeInteger(count) || count<1)return
                abilityActivity=true
                const execution=key!=="ability_renewals" && key!=="ability_overlap"
                const total=execution?"audio_ability_eligible":name
                const accepted=Math.min(count,65535-(audio[total]??0))
                if(accepted<count)audio.audioOverflow=Math.min(65535,(audio.audioOverflow??0)+count-accepted)
                if(execution)audio[total]=(audio[total]??0)+accepted
                audio[name]=(audio[name]??0)+accepted
                return
            }
            if(key.startsWith("skill_fire_") || key.startsWith("artifact_")){
                if(paused || scene.game.isPaused || !scene.sys.isActive() || !Number.isSafeInteger(count) || count<1)return
                const artifact=key.startsWith("artifact_")
                if(artifact) recentArtifact=true
                else recentFire=true
                const signature=key.endsWith("_played") || key.endsWith("_dropped") || key==="artifact_grouped"
                const total=signature?(artifact?"audio_artifact_eligible":"audio_skill_fire_eligible"):name
                const accepted=Math.min(count,65535-(audio[total]??0))
                if(accepted<count)audio.audioOverflow=Math.min(65535,(audio.audioOverflow??0)+count-accepted)
                if(signature)audio[total]=(audio[total]??0)+accepted
                audio[name]=(audio[name]??0)+accepted
                return
            }
            if(key.startsWith("skill_")){
                if(paused || scene.game.isPaused || !scene.sys.isActive() || !Number.isSafeInteger(count) || count<1) return
                const execution=key==="skill_played" || key==="skill_dropped" || key==="skill_grouped"
                const accepted=Math.min(count,65535-(audio[execution?"audio_skill_eligible":name]??0))
                if(accepted<count) audio.audioOverflow=Math.min(65535,(audio.audioOverflow??0)+count-accepted)
                if(execution){
                    recentSkill=true
                    audio.audio_skill_eligible=(audio.audio_skill_eligible??0)+accepted
                }
                audio[name]=(audio[name]??0)+accepted
                return
            }
            if(key.startsWith("best_")){
                if(!Number.isSafeInteger(count)||count<1) return
                if(key==="best_requests" || key==="best_played") bestActivity=true
                const current=audio[name]??0
                const next=key==="best_peak"?Math.max(current,count):current+count
                audio[name]=Math.min(65535,next)
                if(next>65535) audio.audioOverflow=Math.min(65535,(audio.audioOverflow??0)+next-65535)
                return
            }
            if(key.startsWith("temple_") || key.startsWith("abyss_")){
                if(!Number.isSafeInteger(count)||count<0 || paused || scene.game.isPaused || !scene.sys.isActive()) return
                const accepted=Math.min(count,65535-(audio[name]??0))
                const overflow=key.startsWith("temple_")?"audio_temple_overflow":"audio_abyss_overflow"
                if(accepted<count) audio[overflow]=Math.min(65535,(audio[overflow]??0)+count-accepted)
                audio[name]=(audio[name]??0)+accepted
                return
            }
            const region=frostRegions.find(r=>key.startsWith(`${r}_`))
            if(region){
                const closing=key.endsWith("_exits") || key.endsWith("_residual")
                if((!closing && (paused || scene.game.isPaused || !scene.sys.isActive())) || document.hasFocus?.()===false ||
                    !Number.isSafeInteger(count) || count<0)return
                if(!closing)forest[region].recent=true
            }
            if(region || key.startsWith("dungeon_") || key.startsWith("poison_")){
                if(!Number.isSafeInteger(count)||count<1) return
                if(key.startsWith("poison_")){
                    if(paused || scene.game.isPaused || !scene.sys.isActive()) return
                    recentPoison=true
                }
                if(key==="dungeon_announced") recentWarning=true
                const accepted=Math.min(count,65535-(audio[name]??0))
                if(accepted<count) audio.audioOverflow=Math.min(65535,(audio.audioOverflow??0)+count-accepted)
                audio[name]=(audio[name]??0)+accepted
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

        // Local identities span reporting windows. Never serialize them.
        let musicWindow={discarded:false}
        const eligibleMusic=new WeakMap<object,typeof musicWindow>()
        // Settle numerator and denominator together, even across summary windows.
        let themeEntry:{category:string;since:number;started:boolean;gaps:number}|undefined
        const thematicCount=(category:string,field:string,n=1)=>{
            const limit=field==="transition_ms"?2147483647:65535
            if(n>limit-(audio[`music_s25_${field}`]??0)){
                audio.music_s25_overflow=Math.min(65535,(audio.music_s25_overflow??0)+1)
                return
            }
            for(const prefix of ["music_s25_",`music_s25_${category}_`]){
                const key=prefix+field
                audio[key]=(audio[key]??0)+n
            }
        }
        const settleTheme=(entry:NonNullable<typeof themeEntry>)=>{
            thematicCount(entry.category,"eligible")
            if(entry.gaps) thematicCount(entry.category,"interruptions",entry.gaps)
        }
        const finishTheme=()=>{
            if(themeEntry && !themeEntry.started){
                settleTheme(themeEntry)
                thematicCount(themeEntry.category,"selection_failure")
            }
            themeEntry=undefined
        }
        const thematic=new WeakMap<object,{origin:typeof musicWindow; context:string;matched:boolean;failed:boolean}>()
        const flush = (final=false) => {
            const music = this.takeMusic()
            const synergyFields={...synergy.flush(final),...exploration.flush()}
            if (samples || wins || losses || Object.keys(audio).length || Object.keys(synergyFields).length || Object.keys(this.nav).length || Object.keys(music).length) {
                const mean = fps / samples
                const averageFps = !samples ? "unknown" : mean < 30 ? "<30" : mean < 50 ? "30-49" : mean < 60 ? "50-59" : "60+"
                const impacts:Record<string,string|number>={...synergyFields}
                for(const r of frostRegions){
                    const {samples:n,fps:sum,recent}=forest[r]
                    if(n || recent){
                        impacts[`audio_${r}_samples`]=n
                        impacts[`audio_${r}_fps`]=!n?"unknown":sum/n<30?"<30":sum/n<50?"30-49":sum/n<60?"50-59":"60+"
                    }
                    forest[r]=stats()
                }
                if(artifactSamples || Object.keys(audio).some(k=>k.startsWith("audio_artifact_"))){
                    const avg=artifactFps/artifactSamples
                    Object.assign(impacts,{audio_artifact_samples:artifactSamples,
                        audio_artifact_fps:!artifactSamples?"unknown":avg<30?"<30":avg<50?"30-49":avg<60?"50-59":"60+",
                        audio_artifact_eligible:0,audio_artifact_played:0,audio_artifact_grouped:0,audio_artifact_dropped:0,
                        audio_artifact_duplicate:0,audio_artifact_suppressed:0,audio_artifact_residual:0,audio_artifact_evicted:0})
                }
                for(const region of regions){
                    const stats=performanceByRegion[region]
                    const prefix=`audio_${region}_`
                    if(!stats.n && !Object.keys(audio).some(key=>key.startsWith(prefix)))continue
                    const avg=stats.sum/stats.n
                    impacts[prefix+"samples"]=stats.n
                    impacts[prefix+"fps"]=!stats.n?"unknown":avg<30?"<30":avg<50?"30-49":avg<60?"50-59":"60+"
                    stats.n=stats.sum=0
                }
                if(poisonSamples || recentPoison){
                    const avg=poisonFps/poisonSamples
                    Object.assign(impacts,{audio_poison_eligible:0,audio_poison_played:0,audio_poison_grouped:0,audio_poison_dropped:0,
                        audio_poison_samples:poisonSamples,audio_poison_fps:!poisonSamples?"unknown":avg<30?"<30":avg<50?"30-49":avg<60?"50-59":"60+"})
                }
                if(abilityMetrics.some(k=>audio[`audio_${k}`])){
                    const rate=abilityFps/abilitySamples
                    for(const k of abilityMetrics)impacts[`audio_${k}`]=0
                    impacts.audio_ability_samples=abilitySamples
                    impacts.audio_ability_fps=!abilitySamples?"unknown":rate<30?"<30":rate<50?"30-49":rate<60?"50-59":"60+"
                }
                if(fireSamples || Object.keys(audio).some(k=>k.startsWith("audio_skill_fire_"))){
                    const avg=fireFps/fireSamples
                    Object.assign(impacts,{audio_skill_fire_samples:fireSamples,
                        audio_skill_fire_fps:!fireSamples?"unknown":avg<30?"<30":avg<50?"30-49":avg<60?"50-59":"60+",
                        audio_skill_fire_eligible:0,audio_skill_fire_played:0,audio_skill_fire_dropped:0,
                        audio_skill_fire_channels:0,audio_skill_fire_residual:0})
                }
                if(bestMetrics.some(k=>audio[`audio_${k}`])){
                    const rate=bestFps/bestSamples
                    for(const k of bestMetrics) impacts[`audio_${k}`]=0
                    impacts.audio_best_samples=bestSamples
                    impacts.audio_best_fps=!bestSamples?"unknown":rate<30?"<30":rate<50?"30-49":rate<60?"50-59":"60+"
                }
                for(const [id,stats] of Object.entries(realms)){
                    if(!stats.samples && !Object.keys(audio).some(k=>k.startsWith(`audio_${id}_`))) continue
                    const avg=stats.fps/stats.samples
                    impacts[`audio_${id}_samples`]=stats.samples
                    impacts[`audio_${id}_fps`]=!stats.samples?"unknown":avg<30?"<30":avg<50?"30-49":avg<60?"50-59":"60+"
                    stats.samples=stats.fps=0
                }
                if(dungeonSamples || Object.keys(audio).some(k=>k.startsWith("audio_dungeon_"))){
                    const avg=dungeonFps/dungeonSamples
                    impacts.audio_dungeon_samples=dungeonSamples
                    impacts.audio_dungeon_fps=!dungeonSamples?"unknown":avg<30?"<30":avg<50?"30-49":avg<60?"50-59":"60+"
                }
                if(Object.keys(audio).some(k=>k.startsWith("audio_skill_physical_"))){
                    const avg=physicalFps/physicalSamples
                    Object.assign(impacts,{audio_skill_physical_samples:physicalSamples,
                        audio_skill_physical_played:0,audio_skill_physical_dropped:0,audio_skill_physical_grouped:0,audio_skill_physical_eligible:0,
                        audio_skill_physical_motion:0,audio_skill_physical_orphan:0,
                        audio_skill_physical_fps:!physicalSamples?"unknown":avg<30?"<30":avg<50?"30-49":avg<60?"50-59":"60+"})
                }
                const fightingMean=impactFps/impactSamples
                const skillMean=skillFps/skillSamples
                if(audio.audio_skill_eligible) Object.assign(impacts,{
                    audio_skill_played:0,audio_skill_dropped:0,audio_skill_grouped:0,audio_skill_early:0,
                    audio_skill_duplicate:0,audio_skill_suppressed:0,audio_skill_early_blocked:0,audio_skill_samples:skillSamples,
                    audio_skill_fps:!skillSamples?"unknown":skillMean<30?"<30":skillMean<50?"30-49":skillMean<60?"50-59":"60+"
                })
                if(audio.audio_impact_eligible) Object.assign(impacts,{
                    audio_impact_played:0,audio_impact_grouped:0,audio_impact_dropped:0,
                    audio_impact_samples:impactSamples,audio_impact_fps:!impactSamples?"unknown":fightingMean<30?"<30":fightingMean<50?"30-49":fightingMean<60?"50-59":"60+"
                })
                if(navigator.doNotTrack!=="1" && navigator.onLine) this.report(mode, { name: "play_summary", data: { mode, party, wins, losses, averageFps, samples,...impacts,...audio,...this.nav,...music } })
                else musicWindow.discarded=true
                musicWindow={discarded:false}
                this.nav = {}
                audio={}
                bestFps=bestSamples=0
                bestActivity=false
                abilityFps=abilitySamples=0
                abilityActivity=false
                wins = losses = samples = fps = 0
                impactFps=impactSamples=0
                skillFps=skillSamples=0
                physicalFps=physicalSamples=0
                recentPhysical=false
                recentSkill=false
                dungeonFps=dungeonSamples=0
                poisonFps=poisonSamples=0
                recentPoison=false
                fireFps=fireSamples=0
                artifactFps=artifactSamples=0
                recentArtifact=false
                recentFire=false
                recentWarning=false
                recentContact=false
            }
        }
        const sample = () => {
            if (!scene || !navigator.onLine || navigator.doNotTrack==="1" || document.hidden || paused || scene.game.isPaused || !scene.sys.isActive() || scene.isDebugSessionActive()) return
            if(scene.audioDirector?.debug || scene.arenaDebug?.active) return
            const value = scene.game.loop.actualFps
            if (!Number.isFinite(value) || value <= 0) return
            fps += value
            if(recentPhysical){physicalFps+=value;physicalSamples++;recentPhysical=false}
            const current=realm(scene.appearance?.theme)
            if(current){realms[current].samples++;realms[current].fps+=value}
            const region=regionFor(scene.appearance?.theme)
            if(region && navigator.doNotTrack!=="1"){
                performanceByRegion[region].n++
                performanceByRegion[region].sum+=value
            }
            synergy.sample(value)
            if(document.hasFocus?.()!==false && navigator.doNotTrack!=="1")exploration.sample(value)
            if(document.hasFocus?.()!==false && navigator.doNotTrack!=="1")for(const r of frostRegions){
                const s=forest[r]
                if(s.recent || scene.appearance?.theme===(r==="ice"?"frozen-cathedral":"forgotten-forest")){
                    s.fps+=value
                    s.samples++
                    s.recent=false
                }
            }
            if(recentPoison){
                poisonSamples++
                poisonFps+=value
                recentPoison=false
            }
            if(abilityActivity){abilitySamples++;abilityFps+=value;abilityActivity=false}
            if(recentArtifact){ artifactSamples++; artifactFps+=value; recentArtifact=false }
            if(recentFire){
                fireSamples++
                fireFps+=value
                recentFire=false
            }
            if(recentSkill){ skillFps+=value; skillSamples++; recentSkill=false }
            if(bestActivity){ bestSamples++; bestFps+=value; bestActivity=false }
            if(recentWarning || scene.appearance?.theme==="dark-dungeon"){
                dungeonSamples++
                dungeonFps+=value
            }
            recentWarning=false
            if(mode==="tower"?scene.state==="fighting":recentContact){
                impactFps+=value
                impactSamples++
            }
            recentContact=false
            if (++samples === 12) flush()
        }
        // Keep a pending fight across periodic summaries; settle both counters together.
        let pendingRound:number|undefined
        const settleRound = (played=false) => {
            if (pendingRound===undefined) return
            pendingRound=undefined
            if (audio.music_tower_eligible>=65535) {
                audio.music_tower_overflow=Math.min(65535,(audio.music_tower_overflow??0)+1)
                return
            }
            audio.music_tower_eligible=(audio.music_tower_eligible??0)+1
            if (played) audio.music_tower_played=(audio.music_tower_played??0)+1
        }
        const ready = (current: Game) => {
            if (!scene) {
                this.view(mode)
                this.report(mode, { name: "play_start", data: { mode, party, entry: resumed ? "continue" : "new" } })
                const timer = window.setInterval(sample, 5000)
                lifetime.add(() => window.clearInterval(timer))
            }
            scene = current
            // Phaser clears scene listeners at shutdown; rebind only for the new scene lifetime.
            sceneLifetime?.dispose()
            sceneLifetime = new Lifetime().bindTo(current.events, ["shutdown", "destroy"])
            sceneLifetime.on(current.events,"audio-metric",audioMetric)
            const contexts=new WeakMap<object,{window:typeof musicWindow;category:string;matched:boolean;failed:boolean}>()
            sceneLifetime.on(current.events,"music-s26",(category:string,event:string,entry:object,ms:number)=>{
                if((category!=="area" && category!=="boss") || !entry || typeof entry!=="object" ||
                    !Number.isSafeInteger(ms) || ms<0 || !navigator.onLine || navigator.doNotTrack==="1" ||
                    document.hidden || paused || current.game.isPaused || !current.sys.isActive() || current.audioDirector?.debug ||
                    current.arenaDebug?.active || current.isDebugSessionActive())return
                const add=(suffix:string,n=1)=>{
                    const field=`music_s26_${suffix}`
                    const accepted=Math.min(n,2147483647-(audio[field]??0))
                    audio[field]=(audio[field]??0)+accepted
                    if(accepted<n)audio.music_s26_overflow=Math.min(2147483647,(audio.music_s26_overflow??0)+n-accepted)
                    return accepted
                }
                const known=contexts.get(entry)
                if(event==="eligible"){
                    if(!known && add("eligible")){
                        contexts.set(entry,{window:musicWindow,category,matched:false,failed:false})
                        add(`${category}_eligible`)
                    }
                    return
                }
                if(!known || known.category!==category || known.window.discarded)return
                if(event==="matched" && !known.matched){
                    known.matched=true
                    add("matched")
                    add(`${category}_matched`)
                    add("transitions")
                    add("transition_ms",ms)
                } else if(event==="selection_failed" && !known.matched && !known.failed){
                    known.failed=true
                    add("selection_failed")
                } else if(event==="interruptions" && known.matched)add("interruptions")
            })
            sceneLifetime.add(finishTheme)
            const regionalReport:ThematicReport=(event,category)=>{
                if(!thematicCategories.has(category)) return
                if(!navigator.onLine || navigator.doNotTrack==="1" || document.hidden || paused ||
                    current.game.isPaused || !current.sys.isActive() || !this.active?.()){
                    themeEntry=undefined
                    return
                }
                if(event==="enter"){
                    if(themeEntry?.category===category) return
                    finishTheme()
                    themeEntry={category,since:performance.now(),started:false,gaps:0}
                } else if(themeEntry?.category===category){
                    if(event==="cancel") themeEntry=undefined
                    else if(event==="exit") finishTheme()
                    else if(event==="gap"){
                        if(themeEntry.started) thematicCount(category,"interruptions")
                        else themeEntry.gaps++
                    }
                    else if(event==="start" && !themeEntry.started){
                        themeEntry.started=true
                        settleTheme(themeEntry)
                        thematicCount(category,"matched")
                        const ms=Math.max(0,Math.round(performance.now()-themeEntry.since))
                        if(ms<=2147483647-(audio.music_s25_transition_ms??0) && (audio.music_s25_transitions??0)<65535){
                            thematicCount(category,"transitions")
                            thematicCount(category,"transition_ms",ms)
                        } else audio.music_s25_overflow=Math.min(65535,(audio.music_s25_overflow??0)+1)
                    }
                }
            }
            sceneLifetime.on(current.events,"music-s25",regionalReport)
            const themeReport:ThemeReport=(context,signal,entry,ms)=>{
                if(!themeContexts.includes(context) || !entry || typeof entry!=="object" ||
                    !Number.isSafeInteger(ms) || ms<0 || paused || current.game.isPaused || !current.sys.isActive() ||
                    !this.active?.() || !navigator.onLine || navigator.doNotTrack==="1" || document.hidden) return
                const prefix=`music_s24_${context}_`
                const add=(field:string,n=1)=>{
                    const key=prefix+field
                    const kept=Math.min(n,2147483647-(audio[key]??0))
                    audio[key]=(audio[key]??0)+kept
                    if(kept<n) audio.music_s24_overflow=Math.min(2147483647,(audio.music_s24_overflow??0)+(n-kept))
                    return kept
                }
                const state=thematic.get(entry)
                if(signal==="eligible"){
                    if(!state && add(signal)) thematic.set(entry,{context,origin:musicWindow,matched:false,failed:false})
                    return
                }
                if(!state || state.origin.discarded || state.context!==context) return
                if(signal==="matched" && !state.matched){
                    state.matched=true
                    add(signal)
                    add("transitions")
                    add("transition_ms",ms)
                }else if(signal==="selection_failed" && !state.matched && !state.failed){
                    state.failed=true
                    add(signal)
                }else if(signal==="interruptions" && state.matched) add(signal)
            }
            sceneLifetime.on(current.events,"music-s24",themeReport)
            if(mode==="adventure") sceneLifetime.on(current.events,"music-adventure",(field:typeof adventureFields[number],n=1,encounter?:object)=>{
                if(!adventureFields.includes(field) || !Number.isSafeInteger(n) || n<0 ||
                    !navigator.onLine || document.hidden || navigator.doNotTrack==="1" || current.game.isPaused ||
                    !current.sys.isActive() || current.audioDirector?.debug || current.arenaDebug?.active || current.isDebugSessionActive()) return
                const key=`music_adv_${field}`
                const accepted=Math.min(n,2147483647-(audio[key]??0))
                if(field==="eligible" || field==="matched"){
                    if(!encounter || typeof encounter!=="object" || n!==1) return
                    if(field==="eligible"){
                        if(eligibleMusic.has(encounter)) return
                        if(accepted) eligibleMusic.set(encounter,musicWindow)
                    } else {
                        const origin=eligibleMusic.get(encounter)
                        if(!origin || origin.discarded) return
                        eligibleMusic.delete(encounter)
                    }
                }
                if(accepted<n) audio.music_adv_overflow=Math.min(2147483647,(audio.music_adv_overflow??0)+n-accepted)
                audio[key]=(audio[key]??0)+accepted
            })
            if(current.audioDirector) {
                audioMetric("attempt")
                if(current.audioDirector.mixer?.ctx.state==="running") audioMetric("activated")
            }
            if (mode === "tower") {
                let lastRound=-1
                sceneLifetime.add(()=>settleRound())
                sceneLifetime.on(current.events,"tower-music",(key:string,value:number,round:number)=>{
                    if (key==="eligible") {
                        if (!Number.isSafeInteger(round) || round<=lastRound) return
                        lastRound=round
                        settleRound()
                    }
                    if (key==="played" && (pendingRound===undefined || pendingRound!==round)) return
                    if (!["eligible","played","intro_restart","overlap","transition"].includes(key) ||
                        !Number.isSafeInteger(value) || value<0 || paused || current.game.isPaused || !current.sys.isActive() ||
                        !this.active?.() || !navigator.onLine || navigator.doNotTrack==="1" || document.hidden) return
                    if (key==="eligible") {
                        pendingRound=round
                        return
                    }
                    if (key==="played") return settleRound(true)
                    const field="music_tower_"+(key==="transition"?"transitions":key)
                    const ms=(audio.music_tower_transition_ms??0)+(key==="transition"?value:0)
                    if (audio[field]>=65535 || ms>2147483647) {
                        audio.music_tower_overflow=Math.min(65535,(audio.music_tower_overflow??0)+1)
                        return
                    }
                    audio[field]=(audio[field]??0)+1
                    if (key==="transition") audio.music_tower_transition_ms=ms
                })
                sceneLifetime.on(current.events, ROUND_RESOLVED_EVENT, (result: SoakOutcome) => {
                    settleRound()
                    if (!navigator.onLine || current.isDebugSessionActive() || current.arenaDebug.active) return
                    if (result === "victory") wins++
                    if (result === "defeat") losses++
                })
            }
        }
        const hide = (event:PageTransitionEvent) => {
            if(!event.persisted)scene?.audioDirector?.finishWarnings?.()
            scene?.audioDirector?.bestiary?.finish()
            if (!event.persisted) settleRound()
            if (!event.persisted) finishTheme()
            // The browser may evict a cached page without another lifecycle event.
            flush(true)
        }
        window.addEventListener("pagehide", hide)
        lifetime.add(() => window.removeEventListener("pagehide", hide))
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
            scene?.audioDirector?.finishWarnings?.()
            scene?.audioDirector?.bestiary?.finish()
            lifetime.dispose()
            flush(true)
            this.active = undefined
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
