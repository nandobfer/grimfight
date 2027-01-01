import { legionSounds } from "./FallenLegionAudioCatalog.ts"
import { physicalSounds } from "./PhysicalHeroAudioCatalog.ts"
import { templeSounds } from "./TempleAbyssAudioCatalog.ts"
import { explorationSounds } from "./ExplorationAudioCatalog.ts"
import { artifactSounds } from "./ArtifactAudioCatalog.ts"
import { lairSounds } from "./DragonsLairCatalog.ts"
import { underworldSounds } from "./InfernoNecropolisCatalog.ts"
import { traitSounds } from "./TraitSounds.ts"
import { arcaneSounds } from "./ArcaneAudioCatalog.ts"
import { forestSounds } from "./FrostForestAudioCatalog.ts"
import { poisonSounds } from "./PoisonAudioCatalog.ts"
import { abilitySounds as heroSounds, type HeroCue } from "./HeroAbilityAudioCatalog.ts"
import { fireSounds } from "./FireAudioCatalog.ts"
import { bestiarySounds } from "./BestiaryAudioCatalog.ts"
import { commerceSounds } from "./CommerceSounds.ts"
import { iceSounds } from "./IceLightningSounds.ts"
import { combatSounds } from "./CombatAudioCatalog.ts"
import { dungeonSounds } from "./DungeonAudioCatalog.ts"
import { navigationSounds } from "./NavigationSounds.ts"

export type Channel = "combat" | "interface" | "music" | "ambient"
export type Point = { x: number; y: number }
export interface SoundDefinition {
    loopMargin?: number
    pack: string
    title: string
    channel: Channel
    files: string[]
    duration: number
    priority: number
    gain: number
    limit: number
    groupMs: number
    impact: number
    mode: "instant" | "persistent"
    spatial: boolean
}

const pack = "piloto-01"
function pilot(slug: string, title: string, duration: number, options: Partial<SoundDefinition> = {}): SoundDefinition {
    return {
        pack,
        title,
        duration,
        channel: "combat",
        priority: 3,
        gain: 0.7,
        limit: 3,
        groupMs: 72,
        impact: 0,
        mode: "instant",
        spatial: true,
        files: ["a", "b", "c"].map((v) => `audio/${pack}/${slug}-${v}.mp3`),
        ...options,
    }
}
const ui = { channel: "interface", spatial: false, limit: 2 } as const
function progression(slug: string, title: string, duration: number, priority: number, gain: number): SoundDefinition {
    const pack = "progressao-20"
    return {
        ...ui, pack, title, duration, priority, gain, limit: 1, groupMs: 180, impact: 0, mode: "instant",
        files: ["a", "b", "c"].map(v => `audio/${pack}/${slug}-${v}.mp3`),
    }
}
export const progressionSounds = {
    roundStart: progression("inicio", "Início de combate", .73, 2, .79),
    levelUp: progression("nivel", "Subida de nível", 1.05, 2, .74),
    reward: progression("premio", "Recompensa", .64, 3, .44),
    floorClear: progression("andar", "Andar concluído", 1.36, 3, .42),
    roundVictory: progression("vitoria", "Vitória de rodada", 1.09, 1, .91),
    roundDefeat: progression("derrota", "Derrota de rodada", .79, 1, .88),
    gameOver: progression("fim", "Fim da partida", 1.86, 1, .95),
}
function wild(key:string,title:string,duration:number):SoundDefinition{
    const pack="alcateia-264"
    return {...pilot(key,`Silvano · ${title}`,duration),pack,files:["a","b","c"].map(v=>`audio/${pack}/${key}-${v}.mp3`)}
}
export const wildSounds={
    natureShot:wild("natureShot","Broto lançado",.41),natureHit:wild("natureHit","Espinhos",.32),
    bearCall:wild("bearCall","Chamado dos ursos",1.16),wolfCall:wild("wolfCall","Chamado dos lobos",1.16),ravenCall:wild("ravenCall","Chamado dos corvos",1.16),
    packGrief:wild("packGrief","Luto Selvagem",1.18),wingDive:wild("wingDive","Rasante",.48),talons:wild("talons","Garras",.32),
    packBite:wild("packBite","Rake",.38),packClaw:wild("packClaw","Patada Brutal",.54)
}
export const sounds = {
    ...wildSounds,
    ...explorationSounds,
    ...physicalSounds,
    ...legionSounds,
    ...artifactSounds,
    ...traitSounds,
    ...forestSounds,
    ...heroSounds as Record<HeroCue,SoundDefinition>,
    ...progressionSounds,
    slash: pilot("01-espada", "Corte de espada · Maximus", 0.64),
    steel: pilot("02-aco", "Impacto no aço · Maximus", 0.83),
    block: pilot("03-escudo", "Bloqueio · Maximus", 1.07, { priority: 2, groupMs: 150 }),
    arrow: pilot("04-disparo", "Disparo · Laherce · Volley of arrows", 0.82),
    arrowHit: pilot("05-flechada", "Flecha no alvo · Laherce", 0.65),
    fireball: pilot("06-bola-de-fogo", "Bola de fogo · Megumin · Fireball", 1.05),
    fireHit: pilot("07-impacto-de-fogo", "Impacto de fogo · Megumin · FireHit", 1.19),
    explosion: pilot("08-explosao", "Explosão arcana · Megumin · Explosion", 3.35, { impact: 0.332, priority: 2, limit: 2, groupMs: 0 }),
    freeze: pilot("09-congelamento", "Congelamento · Jadis · Blizzard", 1.55, { priority: 2 }),
    shatter: pilot("10-estilhacos", "Gelo se partindo · Jadis · IceShard", 1.36),
    lightning: pilot("11-relampago", "Relâmpago · Statikk", 2.04, { priority: 2 }),
    gold: pilot("12-ouro", "Coleta de ouro", 0.83, ui),
    chest: pilot("13-bau", "Abertura de baú", 1.78, ui),
    heal: pilot("14-cura", "Cura", 1.97, { groupMs: 300, limit: 2 }),
    death: pilot("15-morte", "Morte", 2.12, { priority: 2 }),
    ...navigationSounds,
    ...combatSounds,
    ...dungeonSounds,
    ...commerceSounds,
    ...fireSounds,
    ...iceSounds,
    ...arcaneSounds,
    ...poisonSounds,
    ...bestiarySounds,
    ...templeSounds,
    ...underworldSounds,
    ...lairSounds,
}
export type Cue = keyof typeof sounds
export const cues = Object.keys(sounds) as Cue[]
export const audioPaths = cues.flatMap((k) => sounds[k].files)
export class Variations {
    private cursor = new Map<Cue, number>()
    peek(key: Cue) {
        return sounds[key].files[this.cursor.get(key) ?? 0]
    }
    /** Ordered alternatives excluding the last successful voice. */
    candidates(key: Cue) {
        const files = sounds[key].files
        const next = this.cursor.get(key)
        if (next === undefined) return files
        return [...files.slice(next), ...files.slice(0, next)].slice(0, -1)
    }
    played(key: Cue, file: string) {
        const files = sounds[key].files
        this.cursor.set(key, (files.indexOf(file) + 1) % files.length)
    }
    next(key: Cue) {
        const index = this.cursor.get(key) ?? 0
        this.cursor.set(key, (index + 1) % sounds[key].files.length)
        return sounds[key].files[index]
    }
}
