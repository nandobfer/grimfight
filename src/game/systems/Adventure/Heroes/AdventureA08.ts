export const a08 = {
    mordred: "Teletransporte",
    lizwan: "Veneno",
    grok: "Fúria",
    arthas: "Gelo e roubo de vida",
    frank: "Drenagem",
    dracula: "Caçada",
    rukia: "Investidas",
    ymir: "Congelamento",
    lalatina: "Auras e proteção",
    fandral: "Corte flamejante",
    ragnaros: "Retaliação",
    clover: "Lâmina perfurante",
    iago: "Tornado",
    uriel: "Purificação",
    edno: "Barreira",
    abel: "Sacrifício e escudos",
    bolor: "Esporos e regeneração",
    godric: "Fervor Divino",
    serginho: "Monarca das Sombras",
    kirido: "Duas espadas",
} as const
export const melee = Object.keys(a08) as (keyof typeof a08)[]
export const stances = ["front", "middle", "back"] as const
export type Stance = (typeof stances)[number]
