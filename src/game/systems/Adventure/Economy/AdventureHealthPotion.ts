import { economy } from "./AdventureEconomyBalance"

export type Patient = { name?: string; shield?: number; active: boolean; health: number; maxHealth: number; heal(value: number): void }
export class AdventureHealthPotion {
    static readonly drinking=new WeakSet<Patient>()
    static readonly key = "healthpotion"
    static readonly name = "Poção de vida"
    static readonly descriptionLines = [`Recupera ${economy.potion.heal * 100}% da vida máxima. Arraste até um aliado ou seu retrato para curá-lo.`]

    static amount(hp: number, max: number) {
        return Number.isFinite(hp) && Number.isFinite(max) && hp > 0 && hp < max ? Math.min(max - hp, max * economy.potion.heal) : 0
    }

    static dose(target: Patient) {
        return target.name === "abel" && target.health > 0 ? target.maxHealth * economy.potion.heal : this.amount(target.health, target.maxHealth)
    }

    static consume(target?: Patient) {
        if (!target) return "Aliado indisponível."
        const before = target.health
        if (!target.active || before <= 0) return "Aliado caído."
        const amount = this.dose(target), shield = target.shield ?? 0
        if (!amount) return "Vida cheia."
        this.drinking.add(target)
        try {target.heal(amount)} finally {this.drinking.delete(target)}
        return (target.name === "abel" ? (target.shield ?? 0) > shield : target.health > before) ? "" : "Cura indisponível."
    }
}
