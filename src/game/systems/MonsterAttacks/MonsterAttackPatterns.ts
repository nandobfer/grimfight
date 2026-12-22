import type { Point, Strike } from "./StrikeGeometry"

/**
 * Boss strikes shared by the Adventure and the Infinite Tower. Each strike declares its own
 * geometry (shape, centers, layout, charge, control); controllers never decide it by the
 * strike's position in the pattern.
 */
/** Crowd control a strike applies to every survivor it hits; the strike declares it, never the caster's species. */
export type BindKind = "freeze" | "root" | "web"

export type BossAttack = {
    preparation?: "aegis" | "gravity"
    solar?: boolean
    recovery?: number
    name: string
    radius: number
    duration: number
    approach?: number
    animation: "attacking1" | "attacking2" | "casting"
    basic: boolean
    attribute: "attackDamage" | "abilityPower"
    factor: number
    limit?: (floor: number) => number
} & (
    | { shape: "circles"; centers: "origin" | "targets"; spikes?: boolean; control?: BindKind }
    | { shape: "cone" }
    | { shape: "strip"; length: number; arenaLimit: number; charge: boolean; freeDestination?: boolean; layout?: "grid" | "fan"; wide?: boolean }
)

export type BossPattern = readonly [BossAttack, ...BossAttack[]]

export const royalStrikes = [
    { name: "Golpe real", shape: "circles", centers: "origin", radius: 97, duration: 680, approach: 92, animation: "attacking1",
        basic: true, attribute: "attackDamage", factor: 4.8 },
    { name: "Decreto do Rei", shape: "cone", radius: 191, duration: 880, approach: 156, animation: "attacking2",
        basic: false, attribute: "abilityPower", factor: 4 },
    { name: "Sepultura profana", shape: "circles", centers: "targets", spikes: true, radius: 68, duration: 1200, animation: "casting",
        basic: false, attribute: "abilityPower", factor: 4.8 },
    { name: "Execução real", shape: "strip", length: 396, arenaLimit: 218, charge: true, radius: 47, duration: 760, animation: "attacking1",
        basic: false, attribute: "abilityPower", factor: 4.4 },
] as const satisfies readonly BossAttack[]

function sanctuaryPattern(ice: boolean): BossPattern {
    const spell = {
        basic: false,
        attribute: "abilityPower",
        animation: "casting",
    } as const
    return [
        {
            name: ice ? "Martelo Glacial" : "Esmagamento",
            basic: true,
            shape: "cone",
            factor: 4.2,
            attribute: "attackDamage",
            approach: 110,
            radius: 160,
            duration: 840,
            animation: "attacking1",
        },
        {
            ...spell,
            name: ice ? "Galerias de Gelo" : "Raízes Rastejantes",
            shape: "strip",
            length: 480,
            arenaLimit: 246,
            charge: false,
            layout: ice ? "grid" : "fan",
            radius: 34,
            duration: 1080,
            factor: 3.3,
        },
        {
            ...spell,
            name: ice ? "Prisão Cristalina" : "Emaranhado",
            shape: "circles",
            centers: "targets",
            control: ice ? "freeze" : "root",
            radius: 59,
            duration: 1280,
            factor: 3.1,
        },
        {
            ...spell,
            name: ice ? "Sentença Invernal" : "Ira da Floresta",
            shape: "strip",
            length: 480,
            arenaLimit: 246,
            charge: false,
            layout: ice ? "grid" : "fan",
            wide: true,
            radius: 40,
            duration: 1240,
            factor: 4,
            animation: "attacking2",
        },
    ]
}

export const glacialStrikes = sanctuaryPattern(true)
export const ancientStrikes = sanctuaryPattern(false)

/** Boss species whose pattern comes from the dungeons, with the theme that owns its effect atlas. */
const ritual = { basic: false, attribute: "abilityPower", animation: "casting" } as const
export const infernalStrikes: BossPattern = [
    { ...royalStrikes[0], name: "Garra do Abismo", shape: "cone", approach: 112, radius: 154, duration: 830, factor: 4.2 },
    { ...royalStrikes[3], name: "Investida Infernal", freeDestination:true, length: 368, radius: 42, duration: 920 },
    { ...ritual, name: "Erupção Magmática", shape: "circles", centers: "targets", radius: 65, duration: 1230, factor: 3.7 },
    { ...ritual, name: "Ira Vulcânica", shape: "strip", layout: "grid", charge: false, wide: true, length: 480, arenaLimit: 246, radius: 37, duration: 1340, factor: 4 },
]
export const funeraryStrikes: BossPattern = [
    { ...royalStrikes[0], name: "Toque da Morte", radius: 96, duration: 730 },
    { ...ritual, name: "Selo Funerário", shape: "circles", centers: "targets", radius: 60, duration: 1160, factor: 3.3 },
    { ...ritual, name: "Cortejo dos Mortos", shape: "strip", layout: "fan", charge: false, length: 480, arenaLimit: 246, radius: 35, duration: 1200, factor: 3.5 },
    { ...ritual, name: "Julgamento das Almas", shape: "cone", approach: 165, radius: 208, duration: 1090, factor: 4.1 },
]

export const solarStrikes: BossPattern = [
    { ...royalStrikes[0], name: "Lâmina Solar", radius: 92, duration: 760 },
    { ...ritual, name: "Égide Celestial", preparation: "aegis", shape: "circles", centers: "origin", approach: 118, radius: 135, duration: 1550, factor: 3 },
    { ...ritual, name: "Juízo da Luz", solar: true, shape: "strip", layout: "grid", charge: false, length: 512, arenaLimit: 246, radius: 30, duration: 1350, factor: 3.6 },
    { ...ritual, name: "Asas do Julgamento", recovery: 650, shape: "cone", approach: 145, radius: 196, duration: 1120, factor: 3.9 },
]
export const voidStrikes: BossPattern = [
    { ...royalStrikes[0], name: "Mandíbula do Vazio", radius: 99, duration: 780 },
    { ...ritual, name: "Colapso Gravitacional", preparation: "gravity", shape: "circles", centers: "origin", approach: 135, radius: 160, duration: 1850, factor: 3.2 },
    { ...ritual, name: "Ondas do Abismo", shape: "strip", layout: "fan", wide: true, charge: false, length: 480, arenaLimit: 246, radius: 29, duration: 1380, factor: 3.6 },
    { ...ritual, name: "Ruptura Devoradora", shape: "cone", approach: 153, radius: 205, duration: 1150, factor: 3.8 },
]

export const dragonStrikes: BossPattern = [
    { ...royalStrikes[0], name: 'Mordida Ancestral', shape: 'cone', approach: 126, radius: 145, duration: 760 },
    { ...ritual, name: 'Sopro do Ancião', shape: 'strip', charge: false, length: 462, arenaLimit: 245, radius: 54, duration: 1450, factor: 4.1 },
    { ...ritual, name: 'Varredura Caudal', animation: 'attacking2', shape: 'cone', approach: 151, radius: 212, duration: 1250, factor: 3.7 },
    { ...ritual, name: 'Chuva de Brasas', shape: 'circles', centers: 'targets', radius: 61, duration: 1480, factor: 3.6 },
]

export const BOSS_SPECIES = {
    elder_dragon: { pattern: dragonStrikes, theme: 'dragons-lair' },
    seraph: { pattern: solarStrikes, theme: 'celestial-temple' },
    devourer: { pattern: voidStrikes, theme: 'abyssal-void' },
    archdemon: { pattern: infernalStrikes, theme: "infernal-throne" },
    lich: { pattern: funeraryStrikes, theme: "necropolis" },
    skeleton_king: { pattern: royalStrikes as BossPattern, theme: "dark-dungeon" },
    glacial_guardian: { pattern: glacialStrikes, theme: "frozen-cathedral" },
    ancient_ent: { pattern: ancientStrikes, theme: "forgotten-forest" },
} as const satisfies Record<string, { pattern: BossPattern; theme: string }>

export type BossSpecies = keyof typeof BOSS_SPECIES
export const isBossSpecies = (name: string): name is BossSpecies => Object.prototype.hasOwnProperty.call(BOSS_SPECIES, name)

/** Geometry of the parallel/radial lanes of a strip pattern with a layout, around the given lengths. */
export interface LaneSpan {
    /** Half extent of the grid (the lanes run 2 × span). */
    span: number
    /** Distance between parallel lanes. */
    spacing: number
    /** Offset of the extra rage lane. */
    rageOffset: number
    /** Length of each radial lane. */
    reach: number
}

export const SANCTUARY_LANES: LaneSpan = { span: 252, spacing: 160, rageOffset: 80, reach: 290 }

// Immutable world segments: the guest, navigator and damage resolver use the same union.
export function lanes(s: Strike, center: Point, ice: boolean, rage: boolean, cycle: number, last = false, size: LaneSpan = SANCTUARY_LANES) {
    const lines: Strike[] = []
    const add = (o: Point, angle: number, length: number) => {
        const end = {
            x: o.x + Math.cos(angle) * length,
            y: o.y + Math.sin(angle) * length,
        }
        lines.push({ ...s, angle, length, origin: o, points: [end] })
    }
    if (ice) {
        const vertical = last !== !!(cycle % 2)
        for (const d of [-size.spacing, 0, size.spacing])
            add(
                {
                    x: center.x + (vertical ? d : -size.span),
                    y: center.y + (vertical ? -size.span : d),
                },
                vertical ? Math.PI / 2 : 0,
                size.span * 2,
            )
        if (rage && !s.solar)
            add(
                {
                    x: center.x + (vertical ? -size.span : size.rageOffset),
                    y: center.y + (vertical ? size.rageOffset : -size.span),
                },
                vertical ? 0 : Math.PI / 2,
                size.span * 2,
            )
    } else {
        const n = last ? (rage ? 6 : 4) : rage ? 3 : 2
        for (let i = 0; i < n; i++) add(s.origin, s.angle + (last ? (i * 2 * Math.PI) / n : (i - Math.floor(n / 2)) * 0.85), size.reach)
    }
    return lines
}
