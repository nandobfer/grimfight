import type { CreatureAttributes } from "../components/CreatureAttributes"

export const poisonRatio = 0.35
export const healingRatio = 0.015
export const convertedPower = (power: number, druid = 0) => power * (1 + druid)
export function bolorDamage({ damage, power, druidBonus }: CreatureAttributes) {
    return damage.amplify(damage.subtotal + convertedPower(power.effective, druidBonus))
}
export function harvest(ad: number, hp: number, count: number, multiplier = 1) {
    return { poison: ad * poisonRatio * count * multiplier, heal: hp * healingRatio * count * multiplier }
}
export type SporeSave = { target: string; count: number }
export function validSpores(entries: SporeSave[], hostile: (id: string) => boolean) {
    const seen = new Set<string>()
    return (
        Array.isArray(entries) &&
        entries.every((e) => {
            if (!e || typeof e.target !== "string" || !Number.isSafeInteger(e.count) || e.count <= 0 || seen.has(e.target) || !hostile(e.target))
                return false
            seen.add(e.target)
            return true
        })
    )
}
