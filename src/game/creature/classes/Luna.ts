import type { Game } from "../../scenes/Game"
import type { Creature } from "../Creature"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import { AlternatingAttackCharacter } from "../character/AlternatingAttackCharacter"
import type { CharacterPlacement, CharacterSheet } from "../character/CharacterSheet"
import { CreatureVisualRegistry } from "../visual/CreatureVisualRegistry"
import { ShapeshiftCreatureVisualDefinition } from "../visual/ShapeshiftCreatureVisualDefinition"
import { aspects, blessingShield, describe, eclipsePower, moonPower } from "./luna/LunaAspects"
import { inEclipse, radius, sameEncounter, wounded } from "./luna/LunaEclipse"
import { LunaProtection } from "./luna/LunaProtection"
import { LunaEclipseShield } from "./luna/LunaEclipseShield"
import { LunaQuiver } from "./luna/LunaQuiver"
import { FxSprite } from "../../fx/FxSprite"
import { lunarSounds } from "../../systems/Audio/LunaAudio"
import { collective, healingPlot } from "../../systems/Audio/HeroAbilityAudio"

export class Luna extends AlternatingAttackCharacter {
    static override readonly profile: CreatureProfileOverrides = { ...aspects.back, baseAttackDamage: 20, baseAbilityPower: 50 }
    aspect: CharacterPlacement = "back"
    quiver?: LunaQuiver
    readonly eclipseShield = new LunaEclipseShield(this)
    constructor(scene: Game, id: string) {
        super(scene, "luna", id)
    }
    static override describeAbility(sheet: CharacterSheet) {
        return describe(sheet)
    }
    override abilitySheet() {
        return { ...super.abilitySheet(), placement: this.stance || this.boardY ? this.aspect : null }
    }
    override getAnimationTextureName() {
        return this.aspect === "front" ? "luna_warrior" : this.aspect === "middle" ? "luna_huntress" : "luna"
    }
    private select() {
        const next = this.stance ?? (this.scene.state === "fighting" ? this.aspect : this.boardY ? this.getPlacement() : "back") ?? "back"
        const changed = next !== this.aspect
        this.aspect = next
        const p = aspects[next]
        this.baseMaxHealth = p.baseMaxHealth * (this.baseAttackDamage / Luna.profile.baseAttackDamage!)
        this.baseArmor = p.baseArmor
        this.baseMaxMana = p.baseMaxMana
        this.baseAttackRange = p.baseAttackRange
        this.baseAttackSpeed = p.baseAttackSpeed
        this.abilityName = p.abilityName
        if (changed) {
            this.manaLocked = !p.baseMaxMana
            this.mana = Math.min(this.mana, p.baseMaxMana)
            const visual = CreatureVisualRegistry.get(this.name)
            if (visual instanceof ShapeshiftCreatureVisualDefinition) {
                this.anims.stop()
                visual.setFormTexture(this, this.getAnimationTextureName())
                this.idle()
            }
        }
        return changed
    }
    override onPlacementChange() {
        if (!this.select()) return
        if (!this.stance) this.refreshStats()
        else if (this.scene.isAdventureReplica) {
            this.calculateStats()
        }
    }
    override calculateStats() {
        this.select()
        super.calculateStats()
    }
    override reset() {
        super.reset()
        if (!this.baseMaxMana) this.manaLocked = true
    }
    override refreshStats() {
        super.refreshStats()
        if (!this.baseMaxMana) {
            this.manaLocked = true
            this.maxMana = this.mana = 0
        }
        this.hud?.showResource(this.mana, this.maxMana)
    }
    override gainMana(value: number) {
        if (this.baseMaxMana) super.gainMana(value)
    }
    private get playingEclipse() {
        return this.aspect === "front" && this.anims.isPlaying === true && this.anims.currentAnim?.key.startsWith("luna_warrior-casting-")
    }
    override get canPlayWalkAnimation() {
        return !this.playingEclipse
    }
    override idle() {
        if (!this.playingEclipse) super.idle()
    }
    override startAttack() {
        // Both controllers request a basic attack before regenMana retries a full bar.
        if (this.playingEclipse) return
        if (
            this.aspect === "front" &&
            !this.manaLocked &&
            this.mana === this.maxMana &&
            this.canStartAbility() &&
            (!this.control || this.control.canCast())
        )
            return
        super.startAttack()
    }
    override landAttack() {
        if (!this.active || this.scene.state !== "fighting" || !this.target || !this.eligible(this.target)) return
        if (this.aspect === "front") return super.landAttack()
        this.ensureQuiver().launch(this.target, this.aspect === "middle")
    }
    ensureQuiver() {
        return (this.quiver ??= new LunaQuiver(this))
    }
    private recipient() {
        return wounded(this, this.team.getChildren(true, true))
    }
    private eligible(t: Creature) {
        return t.active && t.health > 0 && t.canBeTargeted && sameEncounter(this, t) && (!this.control || this.control.clearLine(this, t))
    }
    override canStartAbility() {
        if (this.casting || this.aspect === "middle") return false
        if (this.aspect === "back") return !!this.recipient()
        return (
            !this.attacking &&
            !!this.target &&
            this.eligible(this.target) &&
            Math.hypot(this.x - this.target.x, this.y - this.target.y) <= radius
        )
    }
    override gainShield(...args: Parameters<Creature["gainShield"]>) {
        this.eclipseShield.reconcile()
        LunaProtection.live.get(this)?.reconcile()
        super.gainShield(...args)
    }
    override loseShield(value: number) {
        if (!this.active || value <= 0 || this.shield <= 0) return
        this.eclipseShield.consume(value)
        LunaProtection.live.get(this)?.absorb(value)
        super.loseShield(value)
    }
    private protect(t: Creature, value: number) {
        const before = t.shield
        t.gainShield(value, { healer: this, source: this.abilityName })
        const granted = t.shield - before
        if (this.aspect === "front") this.eclipseShield.grant(granted)
        LunaProtection.show(t, granted)
    }
    override castAbility(multiplier = 1) {
        if (!this.canStartAbility()) return false
        this.casting = true
        try {
            if (!this.attacking) this.play({ key: `${this.getAnimationTextureName()}-casting-${this.facing}`, repeat: 0 })
            const ap = this.abilityPower * multiplier
            if (this.aspect === "back") {
                const ally = this.recipient()!
                ally.heal(
                    moonPower(ap),
                    healingPlot(this, this.abilityName, (t) => collective(this, lunarSounds.blessing, [t])),
                )
                this.protect(ally, blessingShield(ap))
                new FxSprite(this.scene, ally.x, ally.y, "luna-blessing", 1)
            } else {
                const { x, y } = this,
                    angle = Math.atan2(this.target!.y - y, this.target!.x - x)
                const damage = eclipsePower(this.attackDamage) * multiplier
                new FxSprite(this.scene, x, y, "luna-eclipse", 1).setRotation(angle).setScale(radius / 94)
                this.scene.audioDirector?.emit(lunarSounds.eclipse, this, this, false, this.target)
                this.protect(this, moonPower(ap))
                for (const t of new Set(this.getEnemyTeam().getChildren(true, true))) {
                    if (this.eligible(t) && inEclipse(t.x - x, t.y - y, angle))
                        t.takeDamage(damage, this, "holy", false, true, this.abilityName)
                }
            }
            return true
        } finally {
            this.casting = false
        }
    }
}
