import { Game } from "../../scenes/Game"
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
import { DRANHO_ALLY_FLOW_REFRESH_MS, DranhoChannelFxPlan, isDranhoDecorDue, planDranhoChannelFx, quadraticPoint, writeQuadraticPath } from "./DranhoChannelFx"
import { graphicsProfileOf } from "../../systems/Graphics/SceneGraphics"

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

    private channelGraphic?: Phaser.GameObjects.Graphics
    private channelDecorGraphic?: Phaser.GameObjects.Graphics
    private decorDrawnAt?: number
    private allyFlowSources: Creature[] = []
    private allyFlowRefreshedAt?: number
    /** How many times the ally AP-flow list was rebuilt (visual cache, observed by tests). */
    allyFlowRefreshCount = 0
    /** Reused path buffer: no point objects are allocated per frame. */
    private readonly pathBuffer: number[] = []
    private readonly flowPoint = { x: 0, y: 0 }
    private channeling = false
    private lastUpdateTime = 0
    private lastUpdateDelta = 0
    private readonly channel = new DranhoChannelController<Creature>()

    constructor(scene: Game, id: string) {
        super(scene, "dranho", id)
        this.once("destroy", () => this.cleanupChannel())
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

            const step = this.channel.advance(target, this.lastUpdateDelta, {
                dealDamage: (channelTarget) => this.dealChannelDamage(channelTarget),
                isCurrentTarget: (channelTarget) => this.target === channelTarget,
                isCasterAlive: () => this.active && this.health > 0,
            })

            if (step.status === "lost") {
                this.cleanupChannel()
                if (this.active && this.health > 0 && this.scene.state === "fighting") {
                    this.newTarget()
                }
                return
            }

            this.drawChannelFx(step.target)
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

        if (!this.channelGraphic && this.scene.state === "fighting") {
            this.channelDecorGraphic = this.scene.add.graphics().setDepth(this.depth + 8).setBlendMode(Phaser.BlendModes.ADD)
            this.channelGraphic = this.scene.add.graphics().setDepth(this.depth + 8).setBlendMode(Phaser.BlendModes.ADD)
            this.decorDrawnAt = undefined
        }
    }

    private dealChannelDamage(target: Creature): void {
        const rawDamage = calculateDranhoChannelDamage(this.abilityPower, this.getAlliedAverageAbilityPowerExcludingSelf())
        const { value, crit } = this.calculateDamage(rawDamage)
        target.takeDamage(value, this, "dark", crit, true, this.abilityName)
    }

    /** Average AP of the other active allies; the order of the allies does not matter here. */
    private getAlliedAverageAbilityPowerExcludingSelf(): number {
        const alliedAbilityPowers: number[] = []
        for (const ally of this.getActiveAlliesExcludingSelf()) alliedAbilityPowers.push(ally.abilityPower)

        return calculateDranhoAlliedAverageAp(alliedAbilityPowers)
    }

    private getActiveAlliesExcludingSelf(): Creature[] {
        if (!this.team) return []

        return this.team.getChildren(false, true).filter((ally) => ally !== this && ally.active)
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

    /**
     * Beam layer: redrawn every frame and always anchored to the current channel target.
     * Decorative layer (halo, orbiting motes, ally AP flow): redrawn at most once per
     * `decorIntervalMs` of the graphics profile.
     */
    private drawChannelFx(target: Creature): void {
        const graphic = this.channelGraphic
        if (!graphic || !isDranhoChannelTargetValid(target)) return

        const plan = planDranhoChannelFx(graphicsProfileOf(this.scene))
        const time = this.lastUpdateTime
        const depth = Math.max(this.depth, target.depth) + 8
        const pulse = (Math.sin(time * 0.012) + 1) * 0.5

        graphic.clear()
        graphic.setDepth(depth)
        this.drawBeam(graphic, target, plan, time, pulse)

        const decor = this.channelDecorGraphic
        if (decor && isDranhoDecorDue(this.decorDrawnAt, time, plan.decorIntervalMs)) {
            decor.clear()
            decor.setDepth(depth)
            this.drawDecor(decor, plan, time, pulse)
            this.decorDrawnAt = time
        }
    }

    private drawBeam(graphic: Phaser.GameObjects.Graphics, target: Creature, plan: DranhoChannelFxPlan, time: number, pulse: number): void {
        const startX = this.x
        const startY = this.y - 18
        const endX = target.x
        const endY = target.y - 18
        const dx = endX - startX
        const dy = endY - startY
        const distance = Math.max(1, Math.hypot(dx, dy))
        const normalX = -dy / distance
        const normalY = dx / distance
        const strands = plan.beamStrands
        const center = (strands - 1) / 2

        for (let i = 0; i < strands; i++) {
            const offset = (i - center) * 9
            const jitter = Math.sin(time * 0.025 + i * 2.31) * 10
            const controlX = (startX + endX) * 0.5 + normalX * (offset + jitter)
            const controlY = (startY + endY) * 0.5 + normalY * (offset + jitter) - 22 - pulse * 10
            const alpha = 0.18 + pulse * 0.12 + i * 0.025

            writeQuadraticPath(this.pathBuffer, startX, startY, controlX, controlY, endX, endY, plan.pathSteps)
            if (plan.beamLayers >= 3) this.strokeBuffer(graphic, 8, 0x4c1d95, alpha * 0.35)
            if (plan.beamLayers >= 2) this.strokeBuffer(graphic, 4, 0x8b5cf6, alpha)
            this.strokeBuffer(graphic, 1.4, 0xf8f4ff, Math.min(0.92, alpha + 0.18))
        }
    }

    private drawDecor(graphic: Phaser.GameObjects.Graphics, plan: DranhoChannelFxPlan, time: number, pulse: number): void {
        graphic.fillStyle(0x7c3aed, 0.14 + pulse * 0.08)
        graphic.fillCircle(this.x, this.y - 18, 14 + pulse * 3)
        graphic.lineStyle(2, 0xc4b5fd, 0.36 + pulse * 0.2)
        graphic.strokeCircle(this.x, this.y - 18, 9 + pulse * 4)

        this.drawAlliedApFlowFx(graphic, plan, time)

        for (let i = 0; i < plan.orbitMotes; i++) {
            const orbit = time * 0.004 + i * 0.9
            const radius = 16 + Math.sin(time * 0.006 + i) * 5
            const gather = (Math.sin(time * 0.008 + i * 1.7) + 1) * 0.5
            const x = this.x + Math.cos(orbit) * radius * (1 - gather * 0.45)
            const y = this.y - 18 + Math.sin(orbit) * radius * 0.65 * (1 - gather * 0.45)
            graphic.fillStyle(i % 2 === 0 ? 0xddd6fe : 0x8b5cf6, 0.36 + gather * 0.34)
            graphic.fillCircle(x, y, 1.6 + gather * 1.3)
        }
    }

    private drawAlliedApFlowFx(graphic: Phaser.GameObjects.Graphics, plan: DranhoChannelFxPlan, time: number): void {
        const visibleAllies = this.getAllyFlowSources(plan.allyFlowSources)
        if (visibleAllies.length === 0) return

        const destinationX = this.x
        const destinationY = this.y - 20
        const point = this.flowPoint

        for (let allyIndex = 0; allyIndex < visibleAllies.length; allyIndex++) {
            const ally = visibleAllies[allyIndex]
            if (!ally.active) continue
            const sourceX = ally.x
            const sourceY = ally.y - 18
            const dx = destinationX - sourceX
            const dy = destinationY - sourceY
            const distance = Math.max(1, Math.hypot(dx, dy))
            const normalX = -dy / distance
            const normalY = dx / distance
            const arcOffset = Math.min(52, Math.max(18, distance * 0.18)) * (allyIndex % 2 === 0 ? 1 : -1)
            const controlX = (sourceX + destinationX) * 0.5 + normalX * arcOffset
            const controlY = (sourceY + destinationY) * 0.5 + normalY * arcOffset - 12

            writeQuadraticPath(this.pathBuffer, sourceX, sourceY, controlX, controlY, destinationX, destinationY, Math.max(2, plan.pathSteps - 3))
            this.strokeBuffer(graphic, 1.2, 0x8b5cf6, 0.1)

            for (let particleIndex = 0; particleIndex < plan.allyFlowParticles; particleIndex++) {
                const progress = (time * 0.00042 + allyIndex * 0.19 + particleIndex * 0.31) % 1
                quadraticPoint(sourceX, sourceY, controlX, controlY, destinationX, destinationY, progress, point)
                const shimmer = (Math.sin(time * 0.018 + allyIndex * 1.7 + particleIndex * 2.2) + 1) * 0.5
                const alpha = 0.24 + progress * 0.46 + shimmer * 0.12
                const radius = 1.25 + progress * 1.35 + shimmer * 0.35

                graphic.fillStyle(0x4c1d95, alpha * 0.35)
                graphic.fillCircle(point.x, point.y, radius * 1.8)
                graphic.fillStyle(particleIndex % 2 === 0 ? 0xc4b5fd : 0x8b5cf6, alpha)
                graphic.fillCircle(point.x, point.y, radius)
                graphic.fillStyle(0xf8f4ff, Math.min(0.85, alpha + 0.12))
                graphic.fillCircle(point.x, point.y, Math.max(0.8, radius * 0.38))
            }
        }
    }

    /** Strokes the path currently held in `pathBuffer`. */
    private strokeBuffer(graphic: Phaser.GameObjects.Graphics, width: number, color: number, alpha: number): void {
        const path = this.pathBuffer
        graphic.lineStyle(width, color, alpha)
        graphic.beginPath()
        graphic.moveTo(path[0], path[1])
        for (let i = 2; i < path.length; i += 2) {
            graphic.lineTo(path[i], path[i + 1])
        }
        graphic.strokePath()
    }

    private cleanupChannel(): void {
        if (this.channeling) {
            this.stopChanneling()
            this.channeling = false
        }

        this.manaLocked = true
        this.channel.reset()

        if (this.channelGraphic) {
            this.channelGraphic.destroy()
            this.channelGraphic = undefined
        }
        if (this.channelDecorGraphic) {
            this.channelDecorGraphic.destroy()
            this.channelDecorGraphic = undefined
        }
        this.decorDrawnAt = undefined
        this.allyFlowSources = []
        this.allyFlowRefreshedAt = undefined
    }
}
