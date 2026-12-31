import { Character, type CharacterDto } from "../character/Character"
import type { CharacterSheet } from "../character/CharacterSheet"
import type { Game } from "../../scenes/Game"
import { NatureBolt } from "../../objects/Projectile/NatureBolt"
import { SilvanoFx } from "../../fx/SilvanoFx"
import { WildBond } from "./silvano/WildBond"

const callPower = (ap: number) => 30 + ap * 0.5
export class Silvano extends Character {
    static override readonly profile = {
        baseAttackSpeed: 0.8,
        baseAttackDamage: 15,
        baseMaxMana: 100,
        baseAttackRange: 4,
        baseMaxHealth: 320,
        abilityName: "Chamado da Alcateia",
    }
    override readonly bond = new WildBond(this)
    constructor(scene: Game, id: string) {
        super(scene, "silvano", id)
        this.on("died", () => this.bond.mourn())
        this.once("destroy", () => this.bond.clear())
    }
    static override describeAbility(s: CharacterSheet) {
        const pair = s.placement && { front: "Ursos Guardiões", middle: "Lobos Predadores", back: "Corvos Agourentos" }[s.placement]
        return `[primary.main:Vínculo Selvagem${pair ? ` · ${pair}` : ""}]: Silvano atrai duas feras à sua posição: [success.main:Ursos Guardiões] à frente, [error.main:Lobos Predadores] no meio ou [primary.main:Corvos Agourentos] atrás. Elas herdam seus itens e sinergias. A velocidade de ataque dos corvos acelera sua regeneração de energia. [primary.main:Chamado da Alcateia] concede [info.main:${callPower(s.abilityPower)}% (30% + 0,5 p.p. por AP)] de velocidade de ataque e geração de recurso por 5 s. Ao cair, desperta [error.main:Luto Selvagem]: +50% de AD, velocidade de ataque e geração de recurso e +25% de movimento até o fim do combate.`
    }
    override getDto(): CharacterDto {
        return { ...super.getDto(), formation: this.bond.formation }
    }
    override loadFromDto(dto: CharacterDto) {
        this.bond.formation = dto.formation
        super.loadFromDto(dto)
    }
    override refreshStats() {
        super.refreshStats()
        this.bond?.sync()
    }
    override landAttack() {
        if (!this.target?.active || !this.combat.canLandAttack(this.target)) return
        const side = this.facing === "left" ? -1 : 1
        new NatureBolt(this).fire(this.target, this.x + side * 16 * this.scaleX, this.y - 16 * this.scaleY)
    }
    override canStartAbility() {
        return this.bond.beasts.some((u) => u.active && u.health > 0)
    }
    override castAbility(multiplier = 1) {
        if (!this.active || this.health <= 0 || !this.canStartAbility()) return false
        this.adventureCombat?.engage()
        const key = `${this.getAnimationTextureName()}-casting-${this.facing}`
        if (!this.attacking && this.getAnimation(key)) this.play({ key, frameRate: 16, repeat: 0 }, true)
        const wave = new SilvanoFx(this, "call")
        const radius = Math.max(64, ...this.bond.beasts.filter((u) => u.active).map((u) => Math.hypot(this.x - u.x, this.y - u.y)))
        wave.setScale(radius / 54)
        const species = this.bond.beasts.find((u) => u.active)?.name
        this.scene.audioDirector?.emit(
            species === "pastor_bear" ? "bearCall" : species === "pastor_wolf" ? "wolfCall" : "ravenCall",
            this,
            this,
        )
        for (const u of this.bond.beasts) if (u.active && u.health > 0) u.enrage(callPower(this.abilityPower) * multiplier)
        return true
    }
}
