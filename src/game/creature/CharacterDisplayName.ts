/**
 * Name the player sees for a character, apart from its registry key. The key stays the identity
 * everywhere (saves, portraits, atlases, Adventure logic and network); only displayed text goes
 * through these functions. Pure module: no Phaser, no character classes.
 */
export const CHARACTER_DISPLAY_NAMES: Readonly<Record<string, string>> = Object.freeze({
    pastor_bear:"Urso Guardião",
    pastor_wolf:"Lobo Predador",
    pastor_raven:"Corvo Agourento",
    cassio: "Cássio",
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
const RENAMED_TEXT: ReadonlyArray<readonly [former: string, current: string]> = [
    ["Guinsoo's Rage", "Gnu's Rage"],
    ...Object.entries(CHARACTER_DISPLAY_NAMES).map(([key, name]) => [`${key[0].toUpperCase()}${key.slice(1)}`, name] as const),
]
const word = (text: string) => new RegExp(`\\b${text}\\b`, "g")
const TO_CURRENT = [
    // Older hosts included titles in ability text. Never add them back to outgoing text.
    [word("Abel, o Flagelante"), "Abel"],
    [word("Bolor, o Decompositor"), "Bolor"],
    [word("Kirido, o Espadachim Negro"), "Kirido"],
    [/Godric, the War Bishop,/g, "Godric"],
    [/Maximus, o Último Centurião\],/g, "Maximus]"],
    ...RENAMED_TEXT.map(([former, current]) => [word(former), current] as const),
] as const
const TO_FORMER = RENAMED_TEXT.map(([former, current]) => [word(current), former] as const)

/** Shows replicated text (ability name, ability description) with this version's names. */
export function localizeCharacterText(text: string): string {
    return text ? TO_CURRENT.reduce((result, [name, replacement]) => result.replace(name, replacement), text) : text
}

/**
 * Replicated text in the form older versions expect: the former names. Fields that older Adventure
 * clients render directly keep that form, and this version shows them through `localizeCharacterText`.
 */
export function formerCharacterText(text: string): string {
    return text ? TO_FORMER.reduce((result, [name, replacement]) => result.replace(name, replacement), text) : text
}
