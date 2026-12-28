import { Dot } from "../../objects/StatusEffect/Dot"
import { Hot } from "../../objects/StatusEffect/Hot"
import { Game } from "../../scenes/Game"
import { combatDelta } from "../../systems/CombatClock"
import { Character } from "../character/Character"
import { Creature } from "../Creature"
import { follow, signal } from "../../systems/Audio/PoisonAbilityAudio"
import {
    calculateSauloOverdriveHealing,
    calculateSauloPoisonGasTickDamage,
    calculateSauloSpeedBoost,
    chooseSauloInitialPatrolEndpoint,
    clampSauloMovementPoint,
    getSauloInwardRunawayDirection,
    getSauloMovementBounds,
    hasSauloReachedMovementPoint,
    getSauloRunawayWallPoint,
    planSauloGasPulses,
    getSauloSingleTargetPatrolEndpoints,
    getSauloTargetCellCrossingEndpoints,
    SAULO_GAS_CLOUD_DURATION_MS,
    SAULO_GAS_DOT_DURATION_MS,
    SAULO_GAS_DOT_TICK_RATE_MS,
    SAULO_GAS_EMIT_DISTANCE,
    SAULO_GAS_EMIT_INTERVAL_MS,
    SAULO_GAS_RADIUS,
    SAULO_OVERDRIVE_DURATION_MS,
} from "./SauloPoisonGas"
import type { SauloGridMetrics, SauloPoint, SauloVector } from "./SauloPoisonGas"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"
import { SauloPoisonGasFx } from "../../fx/SauloPoisonGasFx"
import type { SauloGasCloud } from "../../fx/SauloPoisonGasGeometry"

export class Saulo extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 0.5,
        baseAttackDamage: 0,
        baseAttackRange: 1,
        baseMaxHealth: 460,
        baseArmor: 10,
        baseSpeed: 110,
        baseMaxMana: 80,
        baseManaPerSecond: 12.5,
        baseManaPerAttack: 0,
        abilityName: "Toxic Overdrive",
    }

    private readonly gasClouds: SauloGasCloud[] = []
    private readonly gasAudio=new WeakMap<SauloGasCloud,()=>void>()
    private gasFx?: SauloPoisonGasFx
    private releaseGasDisposal?: () => void
    private gasEmitElapsed = 0
    private gasDamageElapsed = 0
    private lastGasPosition?: SauloPoint
    private singleTargetPatrolEndpointIndex?: 0 | 1
    private singleTargetPatrolTarget?: Creature
    private singleTargetPatrolCell?: { col: number; row: number }
    private singleTargetPatrolEndpoints?: [SauloPoint, SauloPoint]
    private runawayTarget?: Creature
    private runawayDirection?: SauloVector
    private runawayDestination?: SauloPoint
    private crossingTarget?: Creature
    private crossingDestination?: SauloPoint
    private speedBoostBonus = 0
    private speedBoostTimer?: Phaser.Time.TimerEvent
    private overdriveHot?: Hot
    private arenaWallMetrics?: SauloGridMetrics
    private previousMovementPosition?: SauloPoint

    private readonly onGasLifecycle = (_time: number, delta: number) => {
        if (this.gasClouds.length === 0) return

        if (this.scene.state !== "fighting") {
            this.cleanupGasClouds()
            return
        }

        // Scene listeners receive Phaser's raw frame delta; the clouds age in combat time.
        // Pulses run first, each against the clouds alive at its own instant; then the clouds age.
        const combatFrameDelta = combatDelta(this.scene, delta)
        this.applyGasDamage(combatFrameDelta)
        this.updateGasClouds(combatFrameDelta)
    }

    constructor(scene: Game, id: string) {
        super(scene, "saulo", id)

        // Gas clouds outlive Saulo: they keep aging, drawing and applying poison until
        // they expire on their own or the round ends, even after he dies.
        scene.events.on("update", this.onGasLifecycle)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        const tickDamage = calculateSauloPoisonGasTickDamage(sheet.abilityPower)
        const healing = calculateSauloOverdriveHealing(sheet.maxHealth)
        const speedBoost = calculateSauloSpeedBoost(sheet.speed)

        return `Saulo não ataca. Ele atravessa o combate perseguindo sempre o inimigo mais distante e deixa para trás nuvens de gás venenoso que permanecem por [primary.main:${SAULO_GAS_CLOUD_DURATION_MS / 1000} segundos], aplicando veneno em inimigos dentro da área por [info.main:${Math.round(
            tickDamage
        )} (11% AP)] de dano por tick.

Ao conjurar [primary.main:${sheet.abilityName}], Saulo cura a si mesmo em [success.main:${Math.round(
            healing
        )} (22% vida máxima)] ao longo de 5 segundos, ganha [primary.main:${Math.round(speedBoost)} de velocidade] temporária e provoca o alvo atual.`
    }

    override newTarget(): void {
        if (this.frozen) return
        this.previousMovementPosition = undefined
        this.stopMoving()
        this.idle()
        this.clearCrossing()
        this.clearRunaway()
        this.target = this.getFartestEnemy()
        this.resetPatrolIfTargetChanged()
        this.updateFacingDirection()
    }

    override startAttack(): void {}

    override landAttack(): void {}

    override avoidOtherCharacters(): void {}

    override castAbility(): boolean | void {
        this.applyOverdriveHot()
        signal(this,"overdrive")
        this.applySpeedBoost()

        if (this.target?.active && this.target.canBeTargeted) {
            this.taunt(this.target)
        }
    }

    override refreshStats(): void {
        this.cleanupSauloState()
        super.refreshStats()
    }

    override withTargetUpdate(): void {
        if (!this.target?.active || !this.target.canBeTargeted) {
            this.newTarget()
            return
        }

        const validEnemies = this.getValidEnemies()
        if (validEnemies.length === 0) {
            this.target = undefined
            this.stopMoving()
            this.idle()
            return
        }

        if (validEnemies.length === 1) {
            this.clearCrossing()
            this.target = validEnemies[0]

            if (validEnemies[0].target === this) {
                this.clearSingleTargetPatrol()
                this.moveAwayFromSingleTarget(validEnemies[0])
                return
            }

            this.clearRunaway()
            this.moveThroughSingleTarget(validEnemies[0])
            return
        }

        this.clearRunaway()
        this.clearSingleTargetPatrol()

        if (this.moveToCrossingDestination()) {
            return
        }

        if (this.isInAttackRange()) {
            this.startCrossingTarget(this.target)
            return
        }

        if (!this.moveLocked && !this.frozen) {
            this.moveToPoint(this.target)
            this.emit("move", this)
        }
    }

    override update(time: number, delta: number): void {
        if (this.frozen) {
            this.previousMovementPosition = undefined
            return super.update(time, delta)
        }
        if (this.scene.state === "fighting" && this.active && this.health > 0) {
            const point = clampSauloMovementPoint(this.getMovementBounds(), { x: this.x, y: this.y })
            if (point.x !== this.x || point.y !== this.y) this.body.reset(point.x, point.y)
        }
        super.update(time, delta)

        if (this.frozen || this.scene.state !== "fighting" || !this.active || this.health <= 0) {
            // Existing clouds keep aging and expiring through the scene lifecycle listener;
            // a dead or idle Saulo only stops emitting new ones.
            this.lastGasPosition = undefined
            this.previousMovementPosition = undefined
            return
        }

        this.previousMovementPosition = { x: this.x, y: this.y }
        this.gasEmitElapsed += delta
        this.tryEmitGasCloud()
    }

    override destroy(fromScene?: boolean): void {
        this.scene?.events.off("update", this.onGasLifecycle)
        this.cleanupSauloState()
        super.destroy(fromScene)
    }

    private getValidEnemies(): Creature[] {
        return this.getEnemyTeam()
            .getChildren(true, true)
            .filter((enemy) => enemy.active && enemy.canBeTargeted) as Creature[]
    }

    private getFarthestEnemyExcept(excluded: Creature): Creature | undefined {
        let chosen: Creature | undefined
        let chosenDistance = Number.NEGATIVE_INFINITY

        for (const enemy of this.getValidEnemies()) {
            if (enemy === excluded) continue

            const distance = Phaser.Math.Distance.Between(this.x, this.y, enemy.x, enemy.y)
            if (!chosen || distance > chosenDistance) {
                chosen = enemy
                chosenDistance = distance
            }
        }

        return chosen
    }

    private moveThroughSingleTarget(target: Creature): void {
        if (this.moveLocked || this.frozen) return

        const targetCell = this.scene.grid.worldToCell(target.x, target.y)
        if (!targetCell) {
            this.moveToPoint(target)
            this.emit("move", this)
            return
        }

        if (this.shouldResetSingleTargetPatrol(target, targetCell)) {
            this.singleTargetPatrolTarget = target
            this.singleTargetPatrolCell = { col: targetCell.col, row: targetCell.row }
            this.singleTargetPatrolEndpoints = getSauloSingleTargetPatrolEndpoints(this.getGridMetrics(), targetCell, { x: this.x, y: this.y })
            const bounds = this.getMovementBounds()
            this.singleTargetPatrolEndpoints = [clampSauloMovementPoint(bounds, this.singleTargetPatrolEndpoints[0]), clampSauloMovementPoint(bounds, this.singleTargetPatrolEndpoints[1])]
            this.previousMovementPosition = undefined
            this.singleTargetPatrolEndpointIndex = chooseSauloInitialPatrolEndpoint({ x: this.x, y: this.y }, this.singleTargetPatrolEndpoints)
        }

        if (!this.singleTargetPatrolEndpoints || this.singleTargetPatrolEndpointIndex === undefined) return

        const destination = this.singleTargetPatrolEndpoints[this.singleTargetPatrolEndpointIndex]
        if (this.hasReachedPoint(destination, this.calculateSingleTargetPatrolArrivalDistance())) {
            this.singleTargetPatrolEndpointIndex = this.singleTargetPatrolEndpointIndex === 0 ? 1 : 0
        }

        this.moveToPoint(this.singleTargetPatrolEndpoints[this.singleTargetPatrolEndpointIndex])
        this.emit("move", this)
    }

    private moveAwayFromSingleTarget(target: Creature): void {
        if (this.moveLocked || this.frozen) return

        if (this.shouldResetRunaway(target)) {
            this.runawayTarget = target
            this.runawayDirection = getSauloInwardRunawayDirection(this.getMovementBounds(), { x: this.x, y: this.y }, this.createRandomRunawayDirection())
            this.runawayDestination = this.getRunawayWallPoint(this.runawayDirection)
            this.previousMovementPosition = undefined
        }

        if (!this.runawayDirection || !this.runawayDestination) return

        const remainingProjection = (this.runawayDestination.x - this.x) * this.runawayDirection.x + (this.runawayDestination.y - this.y) * this.runawayDirection.y
        if (this.hasReachedPoint(this.runawayDestination, this.calculateRunawayArrivalDistance()) || remainingProjection <= 0) {
            this.body.reset(this.runawayDestination.x, this.runawayDestination.y)
            this.runawayDirection = getSauloInwardRunawayDirection(this.getMovementBounds(), { x: this.x, y: this.y }, { x: -this.runawayDirection.x, y: -this.runawayDirection.y })
            this.runawayDestination = this.getRunawayWallPoint(this.runawayDirection)
        }

        this.moveToPoint(this.runawayDestination)
        this.emit("move", this)
    }

    private shouldResetRunaway(target: Creature): boolean {
        return this.runawayTarget !== target || !this.runawayDirection || !this.runawayDestination
    }

    private clearRunaway(): void {
        this.runawayTarget = undefined
        this.runawayDirection = undefined
        this.runawayDestination = undefined
    }

    private calculateRunawayArrivalDistance(): number {
        return Math.max(8, Math.min(this.scene.grid.cellW, this.scene.grid.cellH) * 0.12)
    }

    private createRandomRunawayDirection(): SauloVector {
        const angle = Phaser.Math.FloatBetween(0, Math.PI * 2)
        return { x: Math.cos(angle), y: Math.sin(angle) }
    }

    private getRunawayWallPoint(direction: SauloVector): SauloPoint {
        return getSauloRunawayWallPoint(this.getMovementBounds(), { x: this.x, y: this.y }, direction)
    }

    private getMovementBounds(): SauloGridMetrics {
        this.arenaWallMetrics ??= this.getArenaWallMetrics()
        // Arcade may advance the body before synchronizing the sprite this frame.
        const left = this.x + this.scaleX * (this.body.offset.x - this.displayOriginX)
        const top = this.y + this.scaleY * (this.body.offset.y - this.displayOriginY)
        return getSauloMovementBounds(this.arenaWallMetrics, {
            left, right: left + this.body.width, top, bottom: top + this.body.height,
        }, { x: this.x, y: this.y })
    }

    private hasReachedPoint(point: SauloPoint, radius: number): boolean {
        return hasSauloReachedMovementPoint({ x: this.x, y: this.y }, point, radius, this.previousMovementPosition)
    }

    private getArenaWallMetrics(): SauloGridMetrics {
        const {left,right,top,bottom}=this.scene.arenaBounds
        return {
            left,
            top,
            cellW: right - left,
            cellH: bottom - top,
            cols: 1,
            rows: 1,
        }
    }

    private shouldResetSingleTargetPatrol(target: Creature, targetCell: { col: number; row: number }): boolean {
        return (
            this.singleTargetPatrolTarget !== target ||
            !this.singleTargetPatrolCell ||
            this.singleTargetPatrolCell.col !== targetCell.col ||
            this.singleTargetPatrolCell.row !== targetCell.row ||
            !this.singleTargetPatrolEndpoints ||
            this.singleTargetPatrolEndpointIndex === undefined
        )
    }

    private clearSingleTargetPatrol(): void {
        this.singleTargetPatrolEndpointIndex = undefined
        this.singleTargetPatrolTarget = undefined
        this.singleTargetPatrolCell = undefined
        this.singleTargetPatrolEndpoints = undefined
    }

    private calculateSingleTargetPatrolArrivalDistance(): number {
        return Math.max(4, Math.min(this.scene.grid.cellW, this.scene.grid.cellH) * 0.08)
    }

    private startCrossingTarget(target: Creature): void {
        const targetCell = this.scene.grid.worldToCell(target.x, target.y)
        if (!targetCell) {
            this.target = this.getFarthestEnemyExcept(target) ?? this.getFartestEnemy()
            this.updateFacingDirection()
            return
        }

        const [, destination] = getSauloTargetCellCrossingEndpoints(this.getGridMetrics(), targetCell, { x: this.x, y: this.y })
        this.crossingTarget = target
        this.crossingDestination = clampSauloMovementPoint(this.getMovementBounds(), destination)
        this.previousMovementPosition = undefined
        this.moveToCrossingDestination()
    }

    private moveToCrossingDestination(): boolean {
        if (!this.crossingTarget || !this.crossingDestination) return false

        if (!this.crossingTarget.active || !this.crossingTarget.canBeTargeted) {
            this.clearCrossing()
            this.newTarget()
            return true
        }

        if (this.moveLocked || this.frozen) return true

        if (this.hasReachedPoint(this.crossingDestination, this.calculateCrossingArrivalDistance())) {
            const crossedTarget = this.crossingTarget
            this.clearCrossing()
            this.target = this.getFarthestEnemyExcept(crossedTarget) ?? this.getFartestEnemy()
            this.updateFacingDirection()
            return true
        }

        this.moveToPoint(this.crossingDestination)
        this.emit("move", this)
        return true
    }

    private clearCrossing(): void {
        this.crossingTarget = undefined
        this.crossingDestination = undefined
    }

    private calculateCrossingArrivalDistance(): number {
        return Math.max(8, Math.min(this.scene.grid.cellW, this.scene.grid.cellH) * 0.18)
    }

    private getGridMetrics() {
        const firstCellCenter = this.scene.grid.cellToCenter(0, 0)
        return {
            left: firstCellCenter.x - this.scene.grid.cellW / 2,
            top: firstCellCenter.y - this.scene.grid.cellH / 2,
            cellW: this.scene.grid.cellW,
            cellH: this.scene.grid.cellH,
            cols: this.scene.grid.cols,
            rows: this.scene.grid.rows,
        }
    }

    private moveToPoint(point: SauloPoint): void {
        if (this.rooted) return this.stopMoving()
        point = clampSauloMovementPoint(this.getMovementBounds(), point)
        const angle = Phaser.Math.Angle.Between(this.x, this.y, point.x, point.y)
        this.scene.physics.velocityFromAngle(Phaser.Math.RadToDeg(angle), this.movementSpeed, this.body.velocity)
        this.updateFacingToward(point.x, point.y)
        this.play(`${this.getAnimationTextureName()}-walking-${this.facing}`, true)
    }

    private updateFacingToward(x: number, y: number): void {
        const degrees = Phaser.Math.RadToDeg(Phaser.Math.Angle.Between(this.x, this.y, x, y))

        if (degrees >= -45 && degrees < 45) {
            this.facing = "right"
        } else if (degrees >= 45 && degrees < 135) {
            this.facing = "down"
        } else if (degrees >= 135 || degrees < -135) {
            this.facing = "left"
        } else {
            this.facing = "up"
        }
    }

    private resetPatrolIfTargetChanged(): void {
        if (this.singleTargetPatrolTarget === this.target) return

        this.clearSingleTargetPatrol()
    }

    private applyOverdriveHot(): void {
        if (this.overdriveHot && this.statusEffects.has(this.overdriveHot)) {
            this.overdriveHot.resetDuration()
            return
        }

        this.overdriveHot = new Hot({
            abilityName: this.abilityName,
            duration: SAULO_OVERDRIVE_DURATION_MS,
            target: this,
            tickRate: 1000,
            user: this,
            value: calculateSauloOverdriveHealing(this.maxHealth),
            valueType: "total",
        })
        this.overdriveHot.start()
    }

    resumeOverdrive(effect:Hot){ this.overdriveHot=effect }
    rebuildOverdrive(){
        if(!this.speedBoostTimer)return
        this.speedBoostBonus=calculateSauloSpeedBoost(this.speed)
        this.speed+=this.speedBoostBonus
    }
    private applySpeedBoost(duration=SAULO_OVERDRIVE_DURATION_MS): void {
        this.cleanupSpeedBoost()

        this.speedBoostBonus = calculateSauloSpeedBoost(this.speed)
        this.speed += this.speedBoostBonus
        this.speedBoostTimer = this.scene.time.delayedCall(duration, () => this.cleanupSpeedBoost())
    }

    private cleanupSpeedBoost(): void {
        if (this.speedBoostTimer) {
            this.speedBoostTimer.remove(false)
            this.speedBoostTimer = undefined
        }

        if (this.speedBoostBonus > 0) {
            this.speed = Math.max(0, this.speed - this.speedBoostBonus)
            this.speedBoostBonus = 0
        }
    }

    private tryEmitGasCloud(): void {
        if (this.gasEmitElapsed < SAULO_GAS_EMIT_INTERVAL_MS) return

        const movedEnough =
            !this.lastGasPosition || Phaser.Math.Distance.Between(this.x, this.y, this.lastGasPosition.x, this.lastGasPosition.y) >= SAULO_GAS_EMIT_DISTANCE
        if (!movedEnough && this.gasClouds.length > 0) return

        this.gasEmitElapsed %= SAULO_GAS_EMIT_INTERVAL_MS
        this.lastGasPosition = { x: this.x, y: this.y }
        if(!this.gasClouds.length) signal(this,"escapeGas")
        this.createGasCloud(this.x, this.y)
    }

    gasState(){
        return {clouds:this.gasClouds.map(({x,y,age})=>({x,y,age})),last:this.lastGasPosition,emit:this.gasEmitElapsed,pulse:this.gasDamageElapsed,boost:this.speedBoostTimer?.getRemaining()}
    }
    restoreGas(state:ReturnType<Saulo['gasState']>){
        this.gasDamageElapsed=state.pulse
        this.gasEmitElapsed=state.emit
        this.lastGasPosition=state.last
        for(const c of state.clouds)this.createGasCloud(c.x,c.y,c.age)
        if(state.boost)this.applySpeedBoost(state.boost)
    }
    private createGasCloud(x: number, y: number,age=0): void {
        const cloud: SauloGasCloud = { x, y, age, alive: true }
        this.gasClouds.push(cloud)
        if (!this.gasFx) {
            this.gasFx = new SauloPoisonGasFx(this.scene)
            this.releaseGasDisposal = this.scene.onRoundDispose(() => this.cleanupGasClouds())
        }
        this.gasAudio.set(cloud,follow(this,"trailGas",this,cloud,this.gasFx.add(cloud)))
    }

    private updateGasClouds(delta: number): void {
        for (let index = this.gasClouds.length - 1; index >= 0; index--) {
            const cloud = this.gasClouds[index]
            cloud.age += delta

            if (cloud.age >= SAULO_GAS_CLOUD_DURATION_MS || !cloud.alive) {
                cloud.alive = false
                this.gasClouds.splice(index, 1)
                this.gasAudio.get(cloud)?.()
                this.gasFx?.remove(cloud)
            }
        }
        this.gasFx?.sync(this.gasClouds)
    }

    private applyGasDamage(delta: number): void {
        const clouds = [...this.gasClouds]
        const plan = planSauloGasPulses(
            clouds.map((cloud) => cloud.age),
            this.gasDamageElapsed,
            delta
        )
        this.gasDamageElapsed = plan.remainderMs

        for (const aliveIndexes of plan.pulses) {
            this.applyGasPulse(aliveIndexes.map((index) => clouds[index]))
        }
    }

    private applyGasPulse(clouds: SauloGasCloud[]): void {
        // A pulse can end the round and clear the clouds; only logically alive clouds of this Saulo take part.
        if (this.scene.state !== "fighting") return
        const aliveClouds = clouds.filter((cloud) => cloud.alive && this.gasClouds.includes(cloud))
        if (aliveClouds.length === 0) return

        for (const enemy of this.getValidEnemies()) {
            if (this.scene.state !== "fighting" || !aliveClouds.some((cloud) => cloud.alive)) return
            if (!this.isEnemyInsideGas(enemy, aliveClouds)) continue

            new Dot({
                abilityName: "Poison Gas",
                damageType: "poison",
                duration: SAULO_GAS_DOT_DURATION_MS,
                target: enemy,
                tickDamage: calculateSauloPoisonGasTickDamage(this.abilityPower),
                tickRate: SAULO_GAS_DOT_TICK_RATE_MS,
                user: this,
            }).start()
        }
    }

    private isEnemyInsideGas(enemy: Creature, clouds: SauloGasCloud[]): boolean {
        for (const cloud of clouds) {
            if (Phaser.Math.Distance.Between(cloud.x, cloud.y, enemy.x, enemy.y) <= SAULO_GAS_RADIUS&&this.control?.clearLine(cloud,enemy)!==false) return true
        }

        return false
    }

    private cleanupGasClouds(): void {
        this.releaseGasDisposal?.()
        this.releaseGasDisposal = undefined
        for (const cloud of this.gasClouds) {
            cloud.alive = false
            this.gasAudio.get(cloud)?.()
        }
        this.gasClouds.length = 0
        this.gasFx?.destroy()
        this.gasFx = undefined
        this.gasEmitElapsed = 0
        this.gasDamageElapsed = 0
    }

    private cleanupSauloState(): void {
        this.arenaWallMetrics = undefined
        this.previousMovementPosition = undefined
        this.cleanupGasClouds()
        this.cleanupSpeedBoost()
        this.clearSingleTargetPatrol()
        this.clearRunaway()
        this.clearCrossing()
        this.lastGasPosition = undefined
        this.overdriveHot = undefined
    }
}
