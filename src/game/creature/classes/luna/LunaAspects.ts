import type { CharacterSheet } from "../../character/CharacterSheet"

export const aspects = {
    front: {
        baseAttackSpeed: 1.5,
        baseAttackRange: 1,
        baseMaxMana: 60,
        baseMaxHealth: 425,
        baseArmor: 10,
        abilityName: "Eclipse de Prata",
    },
    middle: { baseAttackSpeed: 1, baseAttackRange: 4, baseMaxMana: 0, baseMaxHealth: 250, baseArmor: 0, abilityName: "Aljava Celestial" },
    back: { baseAttackSpeed: 0.8, baseAttackRange: 4, baseMaxMana: 80, baseMaxHealth: 250, baseArmor: 0, abilityName: "Bênção do Luar" },
}
export const arrows = (ap: number) => 1 + Math.floor(Math.max(0, ap) / 50)
export const arrowPower = (ad: number) => ad * 0.35
export const eclipsePower = (ad: number) => ad * 2.5
export const ECLIPSE_SHIELD_DURATION_MS = 3000
export const moonPower = (ap: number) => ap * 2
export const blessingShield = (ap: number) => ap * 1.5
export function describe({ placement, attackDamage: ad, abilityPower: ap, maxMana }: CharacterSheet) {
    const lines = {
        front: `[primary.main:Lua Crescente · Guerreira] — Duas lâminas · 1 casa. Eclipse de Prata corta o semicírculo à frente em 2,5 casas, causando [error.main:${Math.round(eclipsePower(ad))} (250% AD)] de dano Holy e protegendo Luna com [success.main:${Math.round(moonPower(ap))} (200% AP)] de escudo por [primary.main:${ECLIPSE_SHIELD_DURATION_MS / 1000} segundos].`,
        middle: `[primary.main:Lua Cheia · Caçadora] — Arco espectral · 4 casas. Aljava Celestial (passiva): cada ataque invoca [primary.main:${arrows(ap)} flechas] extras de [error.main:${+arrowPower(ad).toFixed(1)} (35% AD)] de dano Holy cada. Cada [info.main:50 AP] acrescentam uma flecha. Atacar mais rápido cria mais salvas.`,
        back: `[primary.main:Lua Minguante · Sacerdotisa] — Cajado lunar · 4 casas. Bênção do Luar cura o aliado com menor percentual de vida em [success.main:${Math.round(moonPower(ap))} (200% AP)] e concede [success.main:${Math.round(blessingShield(ap))} (150% AP)] de escudo.`,
    }
    for (const key of ["front", "back"] as const) {
        lines[key] += ` [info.main:${placement === key ? maxMana : aspects[key].baseMaxMana} de mana].`
    }
    return placement ? lines[placement] : Object.values(lines).join("\n")
}
