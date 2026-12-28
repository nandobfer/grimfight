import { Game } from "../../scenes/Game"
import { during } from "../../systems/Audio/CombatAudio"
import { windup } from "../../systems/Audio/ArcaneAudio"
import { sustain } from "../../systems/Audio/IceLightningAudio"
import { Creature } from "../Creature"
import { Character } from "../character/Character"
import {
    calculateDranhoAlliedAverageAp,
    calculateDranhoChannelDamage,
    DRANHO_CHANNEL_SELF_AP_RATIO,
    DRANHO_CHANNEL_TEAM_AP_RATIO,
    DranhoChannelController,
    isDranhoChannelTargetValid,
} from "./DranhoChannel"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"
import { DRANHO_ALLY_FLOW_REFRESH_MS } from "./DranhoChannelFx"
import { DranhoArcaneChannelFx } from "../../fx/DranhoArcaneChannelFx"

type DranhoSheet = CharacterSheet & { alliedAverageAbilityPower?: number }

export class Dranho extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 0.45,
        baseAttackDamage: 0,
        baseAttackRange: 4,
        baseMaxHealth: 260,
        baseMaxMana: 0,
        baseManaPerSecond: 0,
        abilityName: "Arcane Communion",
    }

    manaLocked = true

    private channelFx?: DranhoArcaneChannelFx
    private sounding?:Creature
    private stopFlow?:()=>void
    private allyFlowSources: Creature[] = []
    private allyFlowRefreshedAt?: number
    /** How many times the ally AP-flow list was rebuilt (visual cache, observed by tests). */
    allyFlowRefreshCount = 0
    private channeling = false
    private lastUpdateTime = 0
    private lastUpdateDelta = 0
    readonly channel = new DranhoChannelController<Creature>()

    constructor(scene: Game, id: string) {
        super(scene, "dranho", id)
        this.once("destroy", () => this.cleanupChannel())
        if(!scene.usesBoard)this.on('interrupt-channel',this.cleanupChannel,this)
    }

    static override describeAbility(sheet: DranhoSheet): string {
        // Without a team (store offer) there are no allies to average.
        const alliedAverageAp = sheet.alliedAverageAbilityPower ?? calculateDranhoAlliedAverageAp([])
        const damage = calculateDranhoChannelDamage(sheet.abilityPower, alliedAverageAp)

        return `[primary.main:Passiva]: Dranho [warning.main:não ataca] nem conjura. Enquanto tiver um alvo válido em alcance, canaliza energia arcana continuamente, causando [info.main:${Math.round(
            damage
        )} (${Math.round(DRANHO_CHANNEL_SELF_AP_RATIO * 100)}% AP + ${Math.round(
            DRANHO_CHANNEL_TEAM_AP_RATIO * 100
        )}% da média de AP dos aliados)] de dano sombrio periodicamente.`
    }

    override abilitySheet(): DranhoSheet {
        return { ...super.abilitySheet(), alliedAverageAbilityPower: this.getAlliedAverageAbilityPowerExcludingSelf() }
    }

    override castAbility(): false {
        return false
    }

    override landAttack(): void {}

    protected override onFrozen(): void {
        this.cleanupChannel()
    }

    override withTargetUpdate(): void {
        if (!this.target?.active || !this.target.canBeTargeted) {
            this.cleanupChannel()
            this.newTarget()
            return
        }

        if (this.isInAttackRange()) {
            const target = this.target
            this.stopMoving()
            this.updateFacingDirection()
            this.ensureChanneling()
            if(!this.frozen && this.active && this.health>0 && this.sounding!==target){
                this.stopFlow?.()
                this.sounding=target
                const stopStart=this.channel.target===target?undefined:windup(this,"flowStart",target)
                const stopBeam=sustain(this,"flowBeam",this,undefined,target)
                this.stopFlow=()=>{
                    stopStart?.()
                    stopBeam()
                    this.sounding=undefined
                    this.stopFlow=undefined
                    if(this.active && this.scene?.state==="fighting") this.scene.audioDirector?.emit("flowCut",this,this)
                }
            }

            const step = this.channel.advance(target, this.lastUpdateDelta, {
                dealDamage: (channelTarget) => this.dealChannelDamage(channelTarget),
                isCurrentTarget: (channelTarget) => this.target === channelTarget,
                isCasterAlive: () => this.active && !this.frozen && this.health > 0,
            })

            if (step.status === "lost") {
                this.cleanupChannel()
                if (this.active && this.health > 0 && this.scene.state === "fighting") {
                    this.newTarget()
                }
                return
            }

            if (!this.frozen) this.drawChannelFx(step.target)
            return
        }

        this.cleanupChannel()
        if (!this.attacking && !this.moveLocked && !this.frozen) {
            this.moveToTarget()
            this.avoidOtherCharacters()
            this.emit("move", this)
        }
    }

    override refreshStats(): void {
        super.refreshStats()
        this.cleanupChannel()
        this.manaLocked = true
    }

    override die(): void {
        this.cleanupChannel()
        super.die()
    }

    override update(time: number, delta: number): void {
        this.lastUpdateTime = time
        this.lastUpdateDelta = delta

        // Creature.update searches a new enemy without passing through withTargetUpdate
        // when the target was cleared between frames, so the channel ends here too.
        if (this.scene.state === "idle" || !this.active || this.health <= 0 || !isDranhoChannelTargetValid(this.target)) {
            this.cleanupChannel()
        }

        super.update(time, delta)
    }

    private ensureChanneling(): void {
        if (!this.channeling || !this.attackLocked || !this.moveLocked || !this.manaLocked) {
            this.startChanneling()
            this.channeling = true
        }

        const animationKey = `${this.getAnimationTextureName()}-casting-${this.facing}`
        if (this.anims.currentAnim?.key !== animationKey) {
            this.play({ key: animationKey, frameRate: 8, repeat: -1 }, true)
        }
    }

    private drawChannelFx(target: Creature): void {
        if (!isDranhoChannelTargetValid(target) || this.scene.state !== "fighting") return
        if (this.channelFx?.target !== target) {
            this.channelFx?.destroy()
            this.channelFx = new DranhoArcaneChannelFx(this, target, limit => this.getAllyFlowSources(limit), () => {
                this.channelFx = undefined
            })
        }
        this.channelFx.time = this.lastUpdateTime
    }

    private dealChannelDamage(target: Creature): void {
        const rawDamage = calculateDranhoChannelDamage(this.abilityPower, this.getAlliedAverageAbilityPowerExcludingSelf())
        const { value, crit } = this.calculateDamage(rawDamage)
        during(this,{specific:"flowPulse",victim:target},()=>target.takeDamage(value, this, "dark", crit, true, this.abilityName))
    }

    /** Average AP of the other active allies; the order of the allies does not matter here. */
    private getAlliedAverageAbilityPowerExcludingSelf(): number {
        const alliedAbilityPowers: number[] = []
        for (const ally of this.getActiveAlliesExcludingSelf()) alliedAbilityPowers.push(ally.abilityPower)

        return calculateDranhoAlliedAverageAp(alliedAbilityPowers)
    }

    private getActiveAlliesExcludingSelf(): Creature[] {
        if (!this.team) return []

        return this.team.getChildren(false, true).filter((ally) => ally !== this && ally.active && this.control?.local?.(ally)!==false)
    }

    /**
     * Allies feeding the AP-flow decoration, strongest first. Cached and refreshed at a fixed
     * interval instead of filtering and sorting the team every frame.
     */
    private getAllyFlowSources(limit: number): Creature[] {
        if (limit <= 0) return []

        const now = this.lastUpdateTime
        const due = this.allyFlowRefreshedAt === undefined || now - this.allyFlowRefreshedAt >= DRANHO_ALLY_FLOW_REFRESH_MS || now < this.allyFlowRefreshedAt
        if (due || this.allyFlowSources.length > limit) {
            this.allyFlowSources = this.getActiveAlliesExcludingSelf()
                .sort((a, b) => b.abilityPower - a.abilityPower)
                .slice(0, limit)
            this.allyFlowRefreshedAt = now
            this.allyFlowRefreshCount += 1
        }

        return this.allyFlowSources
    }

    private cleanupChannel(): void {
        this.stopFlow?.()
        if (this.channeling) {
            this.stopChanneling()
            this.channeling = false
        }

        this.manaLocked = true
        this.channel.reset()

        this.channelFx?.destroy()
        this.channelFx = undefined
        this.allyFlowSources.length = 0
        this.allyFlowRefreshedAt = undefined
    }
}
