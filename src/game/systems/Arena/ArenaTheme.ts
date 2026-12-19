import { validateInteractives, type ArenaInteractives } from './ArenaInteractives.ts'
export interface ArenaTheme {
    interactives: ArenaInteractives
    id: string
    label: string
    stones: number
    crown?: string
    crownLight?: string
    riverGlow?: string
    column?: string
    garland?: string
    river?: string
    riverBed?: string
}

export const ATMOSPHERE_FRAMES = 16

/** Validate every variant before committing a resize, including pieces the current seed omits. */
export function validatePieces(theme: ArenaTheme, has: (frame: string, size?:number) => boolean) {
    validateInteractives(theme.id,theme.interactives,has)
    function requireFrame(name: string) {
        if (!has(name)) throw Error(`Peça ausente em ${theme.label}: ${name}`)
    }
    function sequence(prefix: string, length: number) {
        for (let i = 0; i < length; i++) requireFrame(prefix + i)
    }
    if (!Number.isSafeInteger(theme.stones) || theme.stones < 3) throw Error("São necessárias ao menos três lajes.")
    sequence("stone", theme.stones)
    sequence("dust", ATMOSPHERE_FRAMES)
    sequence("crack", 4)
    if (theme.river) sequence(theme.river, ATMOSPHERE_FRAMES)
    if (theme.riverBed) {
        if (!theme.river) throw Error("Leito sem canal")
        requireFrame(theme.riverBed)
    }
    if (theme.crownLight) {
        if (!theme.crown) throw Error("Luz sem fachada")
        sequence(theme.crownLight, ATMOSPHERE_FRAMES)
    }
    for (const side of ["n", "s", "e", "w"]) sequence(side, 4)
    for (const piece of ["nw", "ne", "sw", "se", "wear", theme.crown, theme.column, theme.garland]) {
        if (piece) requireFrame(piece)
    }
}
