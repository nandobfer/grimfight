import type { Game } from "../../scenes/Game"
import { Lifetime } from "../../tools/Lifetime"
import { BolorInfestationFx } from "../../fx/BolorInfestationFx"
import { bloom } from "../../fx/BolorHarvestFx"
import { signal } from "../../systems/Audio/PoisonAbilityAudio"
import type { Creature } from "../Creature"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import { Character } from "../character/Character"
import type { CharacterSheet } from "../character/CharacterSheet"
import { bolorDamage, convertedPower, harvest, harvestFrameRate, healingRatio, poisonRatio, type HarvestPose, type SporeSave } from "./BolorSpores"

type Colony = { count: number; life: Lifetime; fx: BolorInfestationFx }
const display = (n: number) => Number(n.toFixed(2)).toLocaleString("pt-BR")

export class Bolor extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseMaxHealth: 500,
        baseArmor: 10,
        baseAttackDamage: 14,
        baseAbilityPower: 16,
        baseAttackSpeed: 0.8,
        baseAttackRange: 1,
        baseSpeed: 100,
        baseMaxMana: 100,
        baseManaPerSecond: 5,
        baseManaPerAttack: 8,
        baseManaOnHit: 2,
        baseCritChance: 10,
        abilityName: "Colheita Macabra",
    }
    private readonly colonies = new Map<Creature, Colony>()
    private round?: Lifetime

    constructor(scene: Game, id: string) {
        super(scene, "bolor", id)
    }
    override get attackDamage() {
        return bolorDamage(this.attributes)
    }
    override get abilityPower() {
        return 0
    }
    override abilitySheet(): CharacterSheet {
        return { ...super.abilitySheet(), convertedPower: convertedPower(this.attributes.power.effective, this.attributes.druidBonus) }
    }
    static override describeAbility(sheet: CharacterSheet) {
        const power = display(sheet.convertedPower ?? 0)
        const { poison, heal } = harvest(sheet.attackDamage, sheet.maxHealth, 1)
        return `[primary.main:Simbiose Fúngica] · Bolor converte todo o AP em AD (1:1): [info.main:${power} AP] → [error.main:+${power} AD] · [error.main:${display(sheet.attackDamage)} AD total]. Cada ataque básico que acerta ou recebe implanta um [primary.main:Esporo] no inimigo até a colheita.

[primary.main:Colheita Macabra] · Bolor finca o braço no chão. Todos os seus esporos eclodem juntos, a qualquer distância. Cada um causa [error.main:${display(poison)} de veneno (${poisonRatio * 100}% AD)] e restaura [success.main:${display(heal)} de vida (${display(healingRatio * 100)}% da vida máxima)].

Bolor dedicou a vida ao estudo da decomposição. Quando morreu, a colônia que cultivava tomou seu corpo. Ainda existe um druida ali dentro, ou os fungos apenas aprenderam a imitá-lo?`
    }
    private readonly clear = () => this.releaseSpores()
    private releaseSpores(){
        for (const c of this.colonies.values()) c.life.dispose()
        this.round?.dispose()
        this.round = undefined
    }
    private host(t: Creature) {
        return t.active && t.health > 0 && t.scene === this.scene && t.getEnemyTeam() !== this.getEnemyTeam()
    }
    private plant(t: Creature, n: number) {
        if (!this.host(t)) return
        if (!this.round) {
            const life = (this.round = new Lifetime())
            life.add(this.scene.onRoundDispose(this.clear))
            life.once(this.scene.events, "shutdown", this.clear)
            life.on(this.scene.events, "gamestate", (state: string) => {
                if (state === "idle") this.clear()
            })
            life.once(this, "destroy", this.clear)
        }
        let colony = this.colonies.get(t)
        if (!colony) {
            const life = new Lifetime().bindTo(t, ["died", "destroy"])
            life.add(() => this.colonies.delete(t))
            colony = { life, count: 0, fx: new BolorInfestationFx(t, life) }
            this.colonies.set(t, colony)
        }
        colony.count += n
        colony.fx.grow(colony.count)
        return colony
    }
    override onBasicContact(t: Creature) {
        if (this.active && this.scene.state === "fighting" && this.plant(t, 1) && t.visible && this.visible) signal(this, "sporePlant", t, t)
    }
    spores(ids: Map<Creature, string>): SporeSave[] {
        const result: SporeSave[] = []
        for (const [t, c] of this.colonies) {
            const target = ids.get(t)
            if (target && this.host(t)) result.push({ target, count: c.count })
        }
        return result
    }
    resumeSpores(entries: SporeSave[], units: Map<string, Creature>) {
        this.clear()
        for (const e of entries) {
            const target = units.get(e.target)
            if (target) this.plant(target, e.count)
        }
    }
    override canStartAbility() {
        if (!this.casting && this.active && this.health > 0 && !this.frozen && !this.manaLocked && this.scene.state === "fighting")
            for (const t of this.colonies.keys()) if (this.host(t)) return true
        return false
    }
    override newTarget() {
        if (!this.casting) super.newTarget()
    }

    override withTargetUpdate() {
        if (!this.casting) super.withTargetUpdate()
    }

    harvestPose(): HarvestPose | undefined {
        const { currentAnim, currentFrame, accumulator } = this.anims
        if (this.casting && currentFrame && currentAnim?.key === this.animator.keyFor("casting"))
            return { frame: currentFrame.index - 1, accumulator }
    }

    resumeHarvest(saved: HarvestPose) {
        if (!this.active || this.casting) return
        this.casting = !!this.playHarvest(saved)
        if (this.casting && this.frozen) this.anims.pause()
    }

    private playHarvest(saved?: HarvestPose) {
        const key = this.animator.keyFor("casting")
        this.stopMoving()
        this.play({ key, frameRate: harvestFrameRate, repeat: 0, startFrame: saved?.frame ?? 0 }, true)
        if (!this.anims.isPlaying || this.anims.currentAnim?.key !== key) return
        if (saved) this.anims.accumulator = saved.accumulator

        // Attach after play: replacing the basic attack emits its own animationstop.
        const pose = new Lifetime().bindTo(this, ["animationcomplete", "animationstop", "died", "destroy"])
        pose.bindTo(this.scene.events, ["shutdown"])
        pose.listen(this.scene.events, "gamestate", (state: string) => state === "idle")
        pose.add(this.scene.onRoundDispose(() => pose.dispose()))
        pose.add(() => { this.casting = false })
        return pose
    }

    override castAbility(multiplier = 1): boolean {
        if (!this.canStartAbility()) return false
        this.casting = true
        let pose: Lifetime | undefined
        try {
            const { poison, heal } = harvest(this.attackDamage, this.maxHealth, 1, multiplier)
            const victims = [...this.colonies].filter(([t]) => this.host(t))
            this.clear()
            pose = this.playHarvest()
            const before = this.health
            this.heal(heal * victims.reduce((sum, [, c]) => sum + c.count, 0), { healer: this, source: this.abilityName })
            signal(this, "sporeHarvest", this, this)
            if (this.health > before) {
                bloom(this, "pulse")
                signal(this, "sporeHeal", this, this)
            }
            let threads = 4
            for (const [t, c] of victims) {
                if (!this.host(t)) continue
                bloom(t, "burst")
                if (t.visible && threads > 0) {
                    bloom(t, "return", this)
                    threads--
                }
                t.takeDamage(poison * c.count, this, "poison", false, true, this.abilityName)
            }
            return true
        } finally {
            if (!pose || pose.disposed) this.casting = false
        }
    }
}
