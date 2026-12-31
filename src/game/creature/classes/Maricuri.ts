import { accessiblePoint, canReach } from "../../systems/Adventure/Heroes/AdventureRangedGeometry"
import { Dot } from "../../objects/StatusEffect/Dot"
import { Game } from "../../scenes/Game"
import { combatDelta } from "../../systems/CombatClock"
import { FxLifecycle } from "../../fx/FxLifecycle"
import { MaricuriFlaskFx, type FlaskSize } from "../../fx/MaricuriFlaskFx"
import { MaricuriGasCloudFx } from "../../fx/MaricuriGasCloudFx"
import { consumePeriodicTicks } from "../../tools/PeriodicTicks"
import { EventBus } from "../../tools/EventBus"
import { RNG } from "../../tools/RNG"
import { Character } from "../character/Character"
import { Creature } from "../Creature"
import { follow,signal } from "../../systems/Audio/PoisonAbilityAudio"
import { occurrenceId } from "../../systems/Audio/CombatAudio"
import {
    calculateMaricuriCloudDotTotalRawDamage,
    calculateMaricuriCloudTickDamage,
    calculateMaricuriFlaskTickDamage,
    calculateMaricuriFlaskTotalRawDamage,
    clampMaricuriPointToBounds,
    MARICURI_BIG_FLASK_AP_RATIO_PER_TICK,
    MARICURI_BIG_FLASK_CLOUD_DURATION_MS,
    MARICURI_BIG_FLASK_CLOUD_RADIUS,
    MARICURI_BIG_FLASK_CLOUD_TICK_RATE_MS,
    MARICURI_BIG_FLASK_DOT_DURATION_MS,
    MARICURI_BIG_FLASK_DOT_TICK_RATE_MS,
    MARICURI_BIG_FLASK_FLIGHT_MS,
    MARICURI_BIG_FLASK_PRIME_MS,
    MARICURI_FLASK_AP_RATIO_PER_TICK,
    MARICURI_FLASK_DOT_DURATION_MS,
    MARICURI_FLASK_DOT_TICK_RATE_MS,
    MARICURI_RELEASE_POINTS,
    MARICURI_SMALL_FLASK_RADIUS,
    MARICURI_SMALL_FLASK_SCALE,
    type MaricuriBounds,
    type MaricuriPoint,
} from "./MaricuriAlchemy"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

const flaskBurstMs = 200

function trackAlchemy(scene: Game, owner: Maricuri, update: (time: number, delta: number) => void, end: () => void) {
    const lifetime = new FxLifecycle(EventBus, end)
    lifetime.start()
    lifetime.addDisposer(scene.onRoundDispose(end))
    scene.events.on("update", update)
    lifetime.addDisposer(() => scene.events.off("update", update))
    for (const event of ["shutdown", "destroy"]) {
        scene.events.once(event, end)
        lifetime.addDisposer(() => scene.events.off(event, end))
    }
    owner.once("destroy", end)
    lifetime.addDisposer(() => owner.off("destroy", end))
    return lifetime
}

interface MaricuriFlaskConfig {
    size: FlaskSize
    flightMs: number
    primeMs: number
    scale: number
}

interface MaricuriCloudConfig {
    armedByLaunch?: Creature["pendingAttackBonuses"]
    radius: number
    dotTickDamage: number
    dotDurationMs: number
    dotTickRateMs: number
    cloudDurationMs: number
    cloudTickRateMs: number
    abilityName: string
}

/** Thrown flask: flies to a point, primes, detonates and hands off to a poison cloud. */
class MaricuriFlaskThrow {
    private readonly fx: MaricuriFlaskFx
    private readonly lifetime: FxLifecycle
    private point: MaricuriPoint
    private elapsed = 0
    private phase: "flying" | "priming" | "bursting" = "flying"
    private burstElapsed = 0
    private detonated = false
    private cleaned = false

    private readonly update = (_time: number, rawDelta: number) => {
        if (this.cleaned || this.scene.state !== "fighting") {
            this.cleanup()
            return
        }

        const delta = combatDelta(this.scene, rawDelta)
        if (this.phase === "flying" && this.owner.control) {
            const c = this.owner.control
            // The arc is visual. Sweep only this step on the dungeon floor.
            const from = this.groundPosition(this.elapsed)
            const next = this.groundPosition(this.elapsed + delta)
            if (!c.clearLine(from, next)) {
                const start = { x: this.startX, y: this.startY }
                // A door can also close around the flask itself.
                this.point = accessiblePoint(c.clearLine(from, from) ? from : start, next, (a, b) => c.clearLine(a, b))
                this.elapsed = this.config.flightMs
                this.prime()
                this.draw()
                return
            }
        }
        this.elapsed += delta
        this.advance(delta)
        if (this.cleaned) return
        this.draw()
    }

    constructor(
        private readonly scene: Game,
        private readonly owner: Maricuri,
        private readonly startX: number,
        private readonly startY: number,
        point: MaricuriPoint,
        private readonly config: MaricuriFlaskConfig,
        private readonly onDetonate: (x: number, y: number) => void,
        private readonly onCleanup: () => void,
    ) {
        this.point = { ...point }
        this.fx = new MaricuriFlaskFx(scene, startX, startY, owner.depth + 12, config.size, config.scale)
        this.lifetime = trackAlchemy(scene, owner, this.update, () => this.cleanup())

        this.draw()
    }

    cleanup(): void {
        if (this.cleaned) return
        this.cleaned = true
        if(this.phase==="priming") this.endPrime()

        this.lifetime.release()
        this.fx.destroy()
        this.onCleanup()
    }

    state() {
        return {
            startX: this.startX,
            startY: this.startY,
            point: this.point,
            elapsed: this.elapsed,
            phase: this.phase,
            burstElapsed: this.burstElapsed,
        }
    }
    restore(s: ReturnType<MaricuriFlaskThrow["state"]>) {
        this.phase = s.phase
        this.elapsed = s.elapsed
        this.burstElapsed = s.burstElapsed
        this.detonated = s.phase === "bursting"
        this.draw()
    }
    private draw() {
        const { x, y } = this.currentPosition()
        const { flightMs, primeMs } = this.config
        const progress =
            this.phase === "flying"
                ? this.elapsed / flightMs
                : this.phase === "priming"
                  ? (this.elapsed - flightMs) / primeMs
                  : this.burstElapsed / flaskBurstMs
        this.fx.sample(x, y, this.phase, progress, this.elapsed)
    }

    launch(victim:Creature){
        signal(this.owner,this.config.size==="large"?"alchemyShot":"flaskShot",{x:this.startX,y:this.startY},victim,this,
            ()=>!this.cleaned && this.phase==="flying")
    }
    private endPrime(){
        const id=occurrenceId(this)
        this.scene.audioDirector?.stopPrime?.(id)
        this.scene.events.emit("adventure-end-prime",this.owner,id)
    }
    private prime(){
        this.phase="priming"
        signal(this.owner,this.config.size==="large"?"alchemyPrime":"flaskPrime",this.point,undefined,this,
            ()=>!this.cleaned && this.phase==="priming")
    }
    private advance(delta: number): void {
        if (this.phase === "flying" && this.elapsed >= this.config.flightMs) {
            this.prime()
        }

        if (this.phase === "priming" && this.elapsed >= this.config.flightMs + this.config.primeMs) {
            this.endPrime()
            this.phase = "bursting"
            this.burstElapsed = 0
        }

        if (this.phase === "bursting") {
            if (!this.detonated) {
                this.detonated = true
                signal(this.owner,this.config.size==="large"?"alchemyBurst":"flaskBurst",this.point,undefined,this)
                this.onDetonate(this.point.x, this.point.y)
                // This step ended priming. Render the break at age zero before advancing the spray.
                return
            }

            this.burstElapsed += delta
            if (this.burstElapsed >= flaskBurstMs) {
                this.cleanup()
            }
        }
    }

    private groundPosition(elapsed: number) {
        const eased = Phaser.Math.Easing.Quadratic.Out(Phaser.Math.Clamp(elapsed / this.config.flightMs, 0, 1))
        return { x: Phaser.Math.Linear(this.startX, this.point.x, eased), y: Phaser.Math.Linear(this.startY, this.point.y, eased) }
    }

    private currentPosition(): MaricuriPoint {
        if (this.phase === "flying") {
            const t = Phaser.Math.Clamp(this.elapsed / this.config.flightMs, 0, 1)
            const p = this.groundPosition(this.elapsed)
            p.y -= Math.sin(t * Math.PI) * 26 * this.config.scale
            return p
        }

        return this.point
    }
}

/** Lingering poison cloud that periodically applies a stackable poison Dot to enemies inside. */
class MaricuriGasCloud {
    private readonly fx: MaricuriGasCloudFx
    private readonly lifetime: FxLifecycle
    state() {
        return { x: this.x, y: this.y, age: this.age, remainder: this.damageElapsed }
    }
    restore(s: ReturnType<MaricuriGasCloud["state"]>) {
        this.age = s.age
        this.damageElapsed = s.remainder
        this.fx.sample(this.age, this.config.cloudDurationMs)
    }
    private age = 0
    private damageElapsed = 0
    private cleaned = false

    private readonly update = (_time: number, rawDelta: number) => {
        if (this.cleaned || this.scene.state !== "fighting") {
            this.cleanup()
            return
        }

        const delta = combatDelta(this.scene, rawDelta)
        // Pulses that fit before the cloud expires still happen in its last frame.
        const activeDelta = Math.max(0, Math.min(delta, this.config.cloudDurationMs - this.age))
        this.age += delta
        this.applyDamage(activeDelta)
        if (this.cleaned) return

        if (this.age >= this.config.cloudDurationMs) {
            this.cleanup()
            return
        }

        this.fx.sample(this.age, this.config.cloudDurationMs)
    }

    constructor(
        private readonly scene: Game,
        private readonly owner: Maricuri,
        private readonly x: number,
        private readonly y: number,
        private readonly config: MaricuriCloudConfig,
        private readonly onCleanup: () => void,
    ) {
        this.fx = new MaricuriGasCloudFx(scene, x, y, owner.depth - 1, config.radius)
        this.stopAudio=follow(owner,"acidGas",owner,{x,y},this.fx.sprite,undefined,config.abilityName===owner.abilityName?1:.72)
        this.lifetime = trackAlchemy(scene, owner, this.update, () => this.cleanup())

        // First application happens on the first tick after the cloud appears.
        this.damageElapsed = this.config.cloudTickRateMs
        this.fx.sample(this.age, config.cloudDurationMs)
    }
    private readonly stopAudio:()=>void

    cleanup(): void {
        if (this.cleaned) return
        this.cleaned = true

        this.lifetime.release()
        this.stopAudio()
        this.fx.destroy()
        this.onCleanup()
    }

    private applyDamage(delta: number): void {
        const { ticks, remainderMs } = consumePeriodicTicks(this.damageElapsed, delta, this.config.cloudTickRateMs)
        this.damageElapsed = remainderMs

        for (let pulse = 0; pulse < ticks && !this.cleaned; pulse++) {
            this.applyDamagePulse()
        }
    }

    private applyDamagePulse(): void {
        for (const enemy of this.owner.getValidEnemies()) {
            if (this.owner.control?.clearLine({ x: this.x, y: this.y }, enemy) === false) continue
            if (Phaser.Math.Distance.Between(this.x, this.y, enemy.x, enemy.y) > this.config.radius) continue

            const armedByLaunch = this.config.armedByLaunch
            if (armedByLaunch && this.owner.combat.canLandAttack(enemy)) {
                this.config.armedByLaunch = undefined
                enemy.onBasicContact(this.owner)
                this.owner.combat.consumeAttackBonuses(enemy, armedByLaunch)
                if (this.cleaned || this.scene.state !== "fighting") return
                if (!this.owner.combat.canLandAttack(enemy)) continue
            }

            new Dot({
                abilityName: this.config.abilityName,
                damageType: "poison",
                duration: this.config.dotDurationMs,
                target: enemy,
                tickDamage: this.config.dotTickDamage,
                tickRate: this.config.dotTickRateMs,
                user: this.owner,
            }).start()
        }
    }
}

export class Maricuri extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 0.9,
        baseAttackDamage: 0,
        baseAttackRange: 4,
        baseMaxHealth: 300,
        baseArmor: 0,
        baseMaxMana: 85,
        baseManaPerSecond: 10,
        baseAbilityPower: 50,
        abilityName: "Alchemical Detonation",
    }

    private readonly attackFlaskSource = "Acid Flask"
    private readonly flasks = new Map<MaricuriFlaskThrow, MaricuriCloudConfig>()
    private readonly clouds = new Map<MaricuriGasCloud, MaricuriCloudConfig>()
    alchemy() {
        const config = (c: MaricuriCloudConfig) => ({
            basic: c.abilityName === this.attackFlaskSource,
            pending: !!c.armedByLaunch,
            damage: c.dotTickDamage,
            reserved: [...(c.armedByLaunch ?? [])].flatMap(([k, v]) => (this.pendingAttackBonuses.get(k) === v ? [k] : [])),
        })
        return {
            flasks: [...this.flasks].map(([f, c]) => ({ ...f.state(), ...config(c) })),
            clouds: [...this.clouds].map(([f, c]) => ({ ...f.state(), ...config(c) })),
        }
    }
    resumeAlchemy(s: ReturnType<Maricuri["alchemy"]>) {
        const config = (c: { basic: boolean; pending: boolean; damage: number; reserved: string[] }) => {
            const cfg = c.basic ? this.buildAttackCloudConfig() : this.buildCastCloudConfig(1)
            cfg.dotTickDamage = c.damage
            if (c.pending) cfg.armedByLaunch = new Map([...this.pendingAttackBonuses].filter(([k]) => c.reserved.includes(k)))
            return cfg
        }
        for (const f of s.flasks)
            this.throwFlask(f.point, f.basic ? Maricuri.attackFlaskConfig : Maricuri.castFlaskConfig, config(f), {
                x: f.startX,
                y: f.startY,
            }).restore(f)
        for (const c of s.clouds) this.spawnGasCloud(c.x, c.y, config(c)).restore(c)
    }
    private readonly effectCleanups = new Set<() => void>()

    private static readonly castFlaskConfig: MaricuriFlaskConfig = {
        size: "large",
        flightMs: MARICURI_BIG_FLASK_FLIGHT_MS,
        primeMs: MARICURI_BIG_FLASK_PRIME_MS,
        scale: 1,
    }

    private static readonly attackFlaskConfig: MaricuriFlaskConfig = {
        size: "small",
        flightMs: MARICURI_BIG_FLASK_FLIGHT_MS,
        primeMs: MARICURI_BIG_FLASK_PRIME_MS,
        scale: MARICURI_SMALL_FLASK_SCALE,
    }

    constructor(scene: Game, id: string) {
        super(scene, "maricuri", id)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        const flaskDamage = Math.round(calculateMaricuriFlaskTotalRawDamage(sheet.abilityPower))
        const flaskRatio = Math.round(
            MARICURI_FLASK_AP_RATIO_PER_TICK * (MARICURI_FLASK_DOT_DURATION_MS / MARICURI_FLASK_DOT_TICK_RATE_MS) * 100,
        )
        const cloudDamage = Math.round(calculateMaricuriCloudDotTotalRawDamage(sheet.abilityPower))
        const cloudRatio = Math.round(
            MARICURI_BIG_FLASK_AP_RATIO_PER_TICK * (MARICURI_BIG_FLASK_DOT_DURATION_MS / MARICURI_BIG_FLASK_DOT_TICK_RATE_MS) * 100,
        )
        const cloudSeconds = MARICURI_BIG_FLASK_CLOUD_DURATION_MS / 1000

        return `Attacks lob a small alchemy flask that detonates after a moment into a [primary.main:poison cloud], dealing no direct damage but applying [info.main:${flaskDamage} poison damage] over time ([info.main:${flaskRatio}% AP]) to enemies inside. When casting [primary.main:${sheet.abilityName}], Maricuri lobs a large flask into the surroundings of a random enemy. It primes, then detonates into a much larger [primary.main:poison cloud] that lingers for [primary.main:${cloudSeconds} seconds], applying [info.main:${cloudDamage} poison damage] over time ([info.main:${cloudRatio}% AP]) to enemies inside.`
    }

    override landAttack(): void {
        const target = this.target
        if (!target?.active || !this.active) return

        // Mana from this hit can synchronously replace the attack frame with casting.
        const origin = this.flaskOrigin()
        if (!this.combat.canLandAttack(target)) return
        const beforeHit = this.pendingAttackBonuses.size ? new Map(this.pendingAttackBonuses) : undefined
        this.onHit(target)

        // Only charges created by this onHit are reserved for a different attack.
        const armedByLaunch = new Map(this.pendingAttackBonuses)
        for (const [key, bonus] of armedByLaunch) {
            if (beforeHit?.get(key) === bonus) armedByLaunch.delete(key)
        }

        const point = this.destination(target)
        const cloud = this.buildAttackCloudConfig()
        cloud.armedByLaunch = armedByLaunch
        this.throwFlask(point, Maricuri.attackFlaskConfig, cloud, origin)?.launch(target)
    }

    override castAbility(multiplier = 1): boolean | void {
        if (!this.active) return false

        const enemies = this.getValidEnemies().filter((t) => canReach(this, t))
        if (enemies.length === 0) return false

        this.casting = true
        this.updateFacingDirection()
        this.playCastingAnimation()

        const enemy = RNG.pick(enemies)
        const point = this.destination(enemy)

        this.throwFlask(point, Maricuri.castFlaskConfig, this.buildCastCloudConfig(multiplier), this.flaskOrigin())?.launch(enemy)

        this.casting = false
    }

    override refreshStats(): void {
        this.cleanupEffects()
        super.refreshStats()
        this.gainMana(this.maxMana * 0.3)
    }

    override destroy(fromScene?: boolean): void {
        this.cleanupEffects()
        super.destroy(fromScene)
    }

    getValidEnemies(): Creature[] {
        return this.getEnemyTeam()
            .getChildren(true, true)
            .filter((enemy) => enemy.active && enemy.canBeTargeted) as Creature[]
    }

    private buildCastCloudConfig(multiplier: number): MaricuriCloudConfig {
        return {
            radius: MARICURI_BIG_FLASK_CLOUD_RADIUS,
            dotTickDamage: calculateMaricuriCloudTickDamage(this.abilityPower, multiplier),
            dotDurationMs: MARICURI_BIG_FLASK_DOT_DURATION_MS,
            dotTickRateMs: MARICURI_BIG_FLASK_DOT_TICK_RATE_MS,
            cloudDurationMs: MARICURI_BIG_FLASK_CLOUD_DURATION_MS,
            cloudTickRateMs: MARICURI_BIG_FLASK_CLOUD_TICK_RATE_MS,
            abilityName: this.abilityName,
        }
    }

    private buildAttackCloudConfig(): MaricuriCloudConfig {
        return {
            radius: MARICURI_SMALL_FLASK_RADIUS,
            dotTickDamage: calculateMaricuriFlaskTickDamage(this.abilityPower),
            dotDurationMs: MARICURI_FLASK_DOT_DURATION_MS,
            dotTickRateMs: MARICURI_FLASK_DOT_TICK_RATE_MS,
            cloudDurationMs: MARICURI_BIG_FLASK_CLOUD_DURATION_MS,
            cloudTickRateMs: MARICURI_BIG_FLASK_CLOUD_TICK_RATE_MS,
            abilityName: this.attackFlaskSource,
        }
    }

    private flaskOrigin(): MaricuriPoint {
        // Release poses have hand anchors; other poses use the default origin.
        const hand = MARICURI_RELEASE_POINTS[this.frame.name]
        if (!hand) return { x: this.x, y: this.y - 14 }
        return this.getWorldTransformMatrix().transformPoint(hand.x - this.displayOriginX, hand.y - this.displayOriginY)
    }

    private throwFlask(point: MaricuriPoint, flaskConfig: MaricuriFlaskConfig, cloudConfig: MaricuriCloudConfig, origin: MaricuriPoint) {
        let cleanup = () => {}
        const flask = new MaricuriFlaskThrow(
            this.scene,
            this,
            origin.x,
            origin.y,
            point,
            flaskConfig,
            (detonationX, detonationY) => {
                this.spawnGasCloud(detonationX, detonationY, cloudConfig)
            },
            () => {
                this.flasks.delete(flask)
                this.effectCleanups.delete(cleanup)
            },
        )
        cleanup = () => {
            flask.cleanup()
            this.effectCleanups.delete(cleanup)
        }
        this.effectCleanups.add(cleanup)
        if (this.control) this.flasks.set(flask, cloudConfig)
        return flask
    }

    private spawnGasCloud(x: number, y: number, cloudConfig: MaricuriCloudConfig) {
        let cleanup = () => {}
        const cloud = new MaricuriGasCloud(this.scene, this, x, y, cloudConfig, () => {
            this.clouds.delete(cloud)
            this.effectCleanups.delete(cleanup)
        })
        cleanup = () => {
            cloud.cleanup()
            this.effectCleanups.delete(cleanup)
        }
        this.effectCleanups.add(cleanup)
        if (this.control) this.clouds.set(cloud, cloudConfig)
        return cloud
    }

    private cleanupEffects(): void {
        for (const cleanup of [...this.effectCleanups]) {
            cleanup()
        }
        this.effectCleanups.clear()
    }

    private destination(enemy: Creature) {
        const p = enemy.randomPointAround(),
            c = this.control
        return c ? accessiblePoint(this, p, (a, b) => c.clearLine(a, b)) : clampMaricuriPointToBounds(this.getArenaBounds(), p)
    }
    private getArenaBounds(): MaricuriBounds {
        return this.scene.arena.gridBounds
    }

    private playCastingAnimation(): void {
        const key = `${this.getAnimationTextureName()}-casting-${this.facing}`
        this.play({ key, frameRate: 14, repeat: 0 }, true)
    }
}
