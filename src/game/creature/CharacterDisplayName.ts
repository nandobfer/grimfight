/**
 * Name the player sees for a character, apart from its registry key. The key stays the identity
 * everywhere (saves, portraits, atlases, Adventure logic and network); only displayed text goes
 * through these functions. Pure module: no Phaser, no character classes.
 */
export const CHARACTER_DISPLAY_NAMES: Readonly<Record<string, string>> = Object.freeze({
    megumin: "Megamin",
    lalatina: "Lalatrina",
    banguela: "Banguelo",
    arthas: "Jarbas",
    ragnaros: "Magmaros",
    fandral: "Fendral",
    rukia: "Rubia",
    chichi: "Titi",
    melisandre: "Melisande",
    jadis: "Jadia",
    statikk: "Statik",
})

/** The new name of a renamed character, or `undefined` for every other key. */
export function renamedCharacter(key: string): string | undefined {
    return Object.prototype.hasOwnProperty.call(CHARACTER_DISPLAY_NAMES, key) ? CHARACTER_DISPLAY_NAMES[key] : undefined
}

/** Displayed name of a character key: its new name, or the key with an uppercase initial. */
export function characterDisplayName(key: string): string {
    return renamedCharacter(key) ?? (key ? key[0].toUpperCase() + key.slice(1) : key)
}

/** Recount source of a player minion: renamed characters show their new name, others keep their key. */
export function minionSourceName(key: string, source: string): string {
    return `${renamedCharacter(key) ?? key.replace("_", " ")}: ${source}`
}

/**
 * Names an older game version showed before the renaming (the capitalized key and Statik's former ability).
 * Text built by another player's game, such as an Adventure host on an older version, may still carry them.
 */
const FORMER_TEXT: ReadonlyArray<readonly [RegExp, string]> = [
    [/\bGuinsoo's Rage\b/g, "Gnu's Rage"],
    ...Object.entries(CHARACTER_DISPLAY_NAMES).map(([key, name]) => [new RegExp(`\\b${key[0].toUpperCase()}${key.slice(1)}\\b`, "g"), name] as const),
]

/** Shows replicated text (ability name, ability description) with this version's names. */
export function localizeCharacterText(text: string): string {
    return FORMER_TEXT.reduce((result, [former, current]) => result.replace(former, current), text)
}
