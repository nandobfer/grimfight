import { Heal } from "../../fx/Heal"
import { during, pulse } from "../../systems/Audio/CombatAudio"
import { windup } from "../../systems/Audio/ArcaneAudio"
import { RokmoraConstellationFx } from "../../fx/RokmoraConstellationFx"
import { RokmoraStarFlightFx } from "../../fx/RokmoraStarFlightFx"
import { RokmoraChaliceWaveFx } from "../../fx/RokmoraChaliceWaveFx"
import { Game } from "../../scenes/Game"
import { acquireDynamicLight, releaseDynamicLight, shouldAnimateDynamicLights } from "../../systems/Graphics/SceneGraphics"
import { Character } from "../character/Character"
import { Creature } from "../Creature"
import {
    calculateRokmoraArcherDamage,
    calculateRokmoraChaliceHealingPerAlly,
    calculateRokmoraDragonShield,
    getNextRokmoraConstellation,
    ROKMORA_ARCHER_STAR_DELAY_MS,
    RokmoraConstellation,
    stepRokmoraConstellations,
} from "./RokmoraConstellations"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

interface ConstellationStarDefinition {
    angle: number
    radiusX: number
    radiusY: number
    size: number
}

interface OrbitingArcherStar extends ConstellationStarDefinition {
    stopCharge?:()=>void
    id: number
    target: Creature
    timer?: Phaser.Time.TimerEvent
}

const constellationColors: Record<RokmoraConstellation, number> = {
    archer: 0x8a6cff,
    dragon: 0xcd7f32,
    chalice: 0x88ffbb,
}

function interpolateColor(from: number, to: number, progress: number) {
    const amount = Phaser.Math.Clamp(progress, 0, 1)
    const fromRed = (from >> 16) & 0xff
    const fromGreen = (from >> 8) & 0xff
    const fromBlue = from & 0xff
    const toRed = (to >> 16) & 0xff
    const toGreen = (to >> 8) & 0xff
    const toBlue = to & 0xff

    const red = Math.round(Phaser.Math.Linear(fromRed, toRed, amount))
    const green = Math.round(Phaser.Math.Linear(fromGreen, toGreen, amount))
    const blue = Math.round(Phaser.Math.Linear(fromBlue, toBlue, amount))

    return (red << 16) | (green << 8) | blue
}

const archerStarProjectileSpeed = 500
const archerStarHitboxSize = 18
const archerStarAngleOffset = 0.92

const constellationStars: ConstellationStarDefinition[] = [
    { angle: 0, radiusX: 28, radiusY: 10, size: 4.5 },
    { angle: 0.86, radiusX: 40, radiusY: 15, size: 3.5 },
    { angle: 1.92, radiusX: 32, radiusY: 12, size: 5 },
    { angle: 2.74, radiusX: 46, radiusY: 18, size: 3 },
    { angle: 3.88, radiusX: 34, radiusY: 13, size: 4 },
    { angle: 4.86, radiusX: 43, radiusY: 16, size: 3.5 },
]

export class Rokmora extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 0.75,
        baseAttackDamage: 25,
        baseMaxMana: 0,
        baseMaxHealth: 400,
        baseArmor: 10,
        abilityName: "Círculo das Estrelas",
    }

    manaLocked = true

    private activeConstellation: RokmoraConstellation = "archer"
    private constellationElapsed = 0
    private chaliceElapsed = 0
    private constellationGraphic?: RokmoraConstellationFx
    private constellationOrbitTween?: Phaser.Tweens.Tween
    private constellationPulseTween?: Phaser.Tweens.Tween
    private constellationTransitionTween?: Phaser.Tweens.Tween
    private constellationFx = { orbit: 0, pulse: 0, transition: 1 }
    private constellationColorFrom = constellationColors.archer
    private constellationColorTo = constellationColors.archer
    private constellationOrbitDirection = 1
    private orbitingArcherStars: OrbitingArcherStar[] = []
    private nextOrbitingArcherStarId = 0

    constructor(scene: Game, id: string) {
        super(scene, "rokmora", id)
        if (scene.isAdventureReplica) return
        this.createConstellationFx()
        this.on("died", this.onDeath)
        scene.events.on("gamestate", this.onState)
        scene.events.once("shutdown", this.onDeath)
    }

    private readonly onDeath = () => this.cleanupConstellationFx()
    private readonly onState = (state: string) => {
        if (state === "idle") this.clearOrbitingArcherStars()
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Rokmora é um golias de pedra, andarilho e eremita, que lê o céu para manter o equilíbrio da natureza. Sob suas mãos antigas, os pequenos e indefesos encontram abrigo.

Passiva: Rokmora navega por constelações enquanto está ativa. Cada constelação dura [primary.main:3 segundos].

        [primary.main:Constelação do Arqueiro]: cada ataque adiciona uma estrela à constelação. Após um breve intervalo, ela se desprende e avança brilhando contra o alvo atual, causando [info.main:${Math.round(
            calculateRokmoraArcherDamage(sheet.maxHealth, sheet.abilityPower),
        )} (10% vida máxima + 50% AP)] de dano radiante.

[primary.main:Constelação do Dragão]: ao receber dano, ganha escudo equivalente ao dano pré-mitigação multiplicado por sua armadura atual. Com [primary.main:${Math.round(
            sheet.armor,
        )}%] de armadura, cada golpe recebido gera [success.main:${Math.round(Math.max(0, sheet.armor))}%] do dano como escudo.

        [primary.main:Constelação da Taça]: a cada segundo, uma aura verde suave emana de Rokmora. Ela distribui [success.main:${Math.round(
            sheet.maxHealth * 0.1,
        )} (10% da vida máxima)] de cura entre todos os aliados feridos, incluindo Rokmora.`
    }

    override landAttack() {
        const currentTarget = this.target

        super.landAttack()

        if (this.activeConstellation === "archer" && currentTarget?.active && this.active) {
            this.fireStarArrow(currentTarget)
        }
    }

    private readonly flights = new Map<
        Phaser.GameObjects.Zone,
        { angle: number; size: number; target: Creature; timer: Phaser.Time.TimerEvent }
    >()
    constellation(ids: Map<Creature, string>) {
        return {
            phase: this.activeConstellation,
            elapsed: this.constellationElapsed,
            pulse: this.chaliceElapsed,
            waiting: this.orbitingArcherStars.map((s) => ({ target: ids.get(s.target), remaining: s.timer?.getRemaining() ?? 1 })),
            flying: [...this.flights].map(([z, s]) => ({
                target: ids.get(s.target),
                remaining: s.timer.getRemaining(),
                angle: s.angle,
                size: s.size,
                x: z.x,
                y: z.y,
            })),
        }
    }
    resumeStars(state: ReturnType<Rokmora["constellation"]>, units: Map<string, Creature>) {
        this.activeConstellation = state.phase
        this.constellationColorFrom = this.constellationColorTo = constellationColors[state.phase]
        this.constellationElapsed = state.elapsed
        this.chaliceElapsed = state.pulse
        for (const s of state.waiting) {
            const t = units.get(s.target!)
            if (t?.active) this.fireStarArrow(t, s.remaining,true)
        }
        for (const s of state.flying) {
            const t = units.get(s.target!)
            if (t?.active) this.launchArcherStarProjectile(t, s.x, s.y, s.size, s)
        }
    }
    private fireStarArrow(target: Creature, remaining = ROKMORA_ARCHER_STAR_DELAY_MS, restored=false) {
        if (this.frozen || !target.active) return

        const star = this.createOrbitingArcherStar(target)
        if(!restored) star.stopCharge=windup(this,"skyCharge",target)
        star.timer = this.scene.time.delayedCall(remaining, () => {
            star.timer = undefined
            this.releaseOrbitingArcherStar(star)
        })
    }

    override takeDamage(...args: Parameters<Creature["takeDamage"]>) {
        const incomingDamage = Math.max(0, args[0])
        const damageTaken = super.takeDamage(...args)

        if (this.active && this.activeConstellation === "dragon" && incomingDamage > 0) {
            const shield = calculateRokmoraDragonShield(incomingDamage, this.armor)
            if (shield > 0) {
                const before=this.shield
                this.gainShield(shield, { healer: this, source: this.abilityName })
                if(this.shield>before) this.scene.audioDirector?.emit("skyWard",this,this)
            }
        }

        return damageTaken
    }

    protected override onFrozen(): void {
        this.clearOrbitingArcherStars()
    }

    override refreshStats(): void {
        super.refreshStats()

        this.clearOrbitingArcherStars()
        this.stopConstellationTransitionTween()
        this.maxMana = 0
        this.mana = 0
        this.manaLocked = true
        this.activeConstellation = "archer"
        this.constellationElapsed = 0
        this.chaliceElapsed = 0
        this.constellationFx.transition = 1
        this.constellationColorFrom = constellationColors.archer
        this.constellationColorTo = constellationColors.archer
        this.constellationOrbitDirection = 1
        this.restartConstellationOrbitTween()
    }

    override update(time: number, delta: number): void {
        super.update(time, delta)
        if (!this.active || this.scene.isAdventureReplica) return
        if (!this.constellationGraphic) this.createConstellationFx()
        else this.drawConstellationFx()

        // The frame is split at constellation boundaries so each one only gets its own share of it.
        const { state, events } = stepRokmoraConstellations(
            {
                constellation: this.activeConstellation,
                constellationElapsedMs: this.constellationElapsed,
                chaliceElapsedMs: this.chaliceElapsed,
            },
            delta,
            this.scene.state === "fighting",
        )

        for (const event of events) {
            if (!this.active) break
            if (event.type === "chalice-pulse") {
                this.emitChaliceAura()
            } else {
                this.advanceConstellation(event.constellation)
                const transitions={archer:"skyArcher",dragon:"skyDragon",chalice:"skyCup"} as const
                this.scene.audioDirector?.emit(transitions[event.constellation],this,this)
            }
        }

        this.constellationElapsed = state.constellationElapsedMs
        this.chaliceElapsed = state.chaliceElapsedMs
    }

    private createConstellationFx() {
        this.constellationGraphic = new RokmoraConstellationFx(this.scene)

        this.restartConstellationOrbitTween()

        this.constellationPulseTween = this.scene.tweens.add({
            targets: this.constellationFx,
            pulse: 1,
            duration: 850,
            yoyo: true,
            repeat: -1,
            ease: "Sine.easeInOut",
        })

        this.drawConstellationFx()
    }

    private advanceConstellation(nextConstellation = getNextRokmoraConstellation(this.activeConstellation)) {
        this.activeConstellation = nextConstellation
        this.chaliceElapsed = 0
        this.constellationOrbitDirection *= -1
        this.restartConstellationOrbitTween()
        this.animateConstellationTransition(nextConstellation)
    }

    private animateConstellationTransition(nextConstellation: RokmoraConstellation) {
        this.stopConstellationTransitionTween()
        this.constellationColorFrom = this.getCurrentConstellationColor()
        this.constellationColorTo = constellationColors[nextConstellation]
        this.constellationFx.transition = 0

        this.constellationTransitionTween = this.scene.tweens.add({
            targets: this.constellationFx,
            transition: 1,
            duration: 420,
            ease: "Sine.easeInOut",
            onComplete: () => {
                this.constellationColorFrom = this.constellationColorTo
                this.constellationFx.transition = 1
                this.constellationTransitionTween = undefined
            },
        })
    }

    private getCurrentConstellationColor() {
        return interpolateColor(this.constellationColorFrom, this.constellationColorTo, this.constellationFx.transition)
    }

    private restartConstellationOrbitTween() {
        this.stopConstellationOrbitTween()
        if (this.scene.isAdventureReplica) return

        this.constellationOrbitTween = this.scene.tweens.add({
            targets: this.constellationFx,
            orbit: this.constellationFx.orbit + Math.PI * 2 * this.constellationOrbitDirection,
            duration: 5200,
            repeat: -1,
            ease: "Linear",
        })
    }

    private createOrbitingArcherStar(target: Creature): OrbitingArcherStar {
        const lastStar =
            this.orbitingArcherStars.length > 0
                ? this.orbitingArcherStars[this.orbitingArcherStars.length - 1]
                : constellationStars[constellationStars.length - 1]
        const star: OrbitingArcherStar = {
            id: ++this.nextOrbitingArcherStarId,
            target,
            angle: lastStar.angle + archerStarAngleOffset,
            radiusX: 46,
            radiusY: 18,
            size: 4.4,
        }

        this.orbitingArcherStars.push(star)
        return star
    }

    private releaseOrbitingArcherStar(star: OrbitingArcherStar) {
        this.removeOrbitingArcherStar(star)

        if (!this.active || !star.target.active || this.scene.state !== "fighting") return

        const position = this.getConstellationStarPosition(star)
        this.launchArcherStarProjectile(star.target, position.x, position.y, star.size)
    }

    private removeOrbitingArcherStar(star: OrbitingArcherStar) {
        star.stopCharge?.()
        star.timer?.remove(false)
        star.timer = undefined
        this.orbitingArcherStars = this.orbitingArcherStars.filter((candidate) => candidate !== star)
    }

    private clearOrbitingArcherStars() {
        for (const star of this.orbitingArcherStars) {
            star.stopCharge?.()
            star.timer?.remove(false)
            star.timer = undefined
        }
        this.orbitingArcherStars = []
        this.constellationGraphic?.trim(constellationStars.length)
    }

    private getConstellationStarPosition(star: ConstellationStarDefinition) {
        const angle = star.angle + this.constellationFx.orbit
        return {
            x: this.x + Math.cos(angle) * star.radiusX,
            y: this.y - 28 + Math.sin(angle) * star.radiusY,
        }
    }

    private launchArcherStarProjectile(target: Creature, x: number, y: number, size: number, saved?: { remaining: number; angle: number }) {
        const hitbox = this.scene.add.zone(x, y, archerStarHitboxSize, archerStarHitboxSize)
        const angle = saved?.angle ?? Phaser.Math.Angle.Between(x, y, target.x, target.y)
        const scene = this.scene
        const color = constellationColors.archer
        // a preset switch may take the light back: the star keeps flying unlit
        let light = acquireDynamicLight(this.scene, x, y, 48, color, 3.5, () => {
            if (pulseTween) {
                pulseTween.stop()
                this.scene.tweens.remove(pulseTween)
                pulseTween = undefined
            }
            light = undefined
        })
        let cleaned = false
        let pulseTween: Phaser.Tweens.Tween | undefined
        let lifespanTimer: Phaser.Time.TimerEvent | undefined
        let overlap: { destroy(): void } | undefined
        let wallCollider: Phaser.Physics.Arcade.Collider | undefined

        this.scene.perRoundFx.add(hitbox)
        this.scene.physics.add.existing(hitbox)

        const body = (hitbox as Phaser.GameObjects.Zone & { body?: Phaser.Physics.Arcade.Body }).body
        if (!body) {
            hitbox.destroy(true)
            releaseDynamicLight(this.scene, light)
            return
        }

        body.allowGravity = false
        body.setCircle(archerStarHitboxSize / 2)
        const flight = new RokmoraStarFlightFx(scene, x, y, angle, size * 1.25, this.depth + 10)
        let stopFlight:(()=>void)|undefined

        const onZoneDestroy = () => cleanup(true)
        const end = () => cleanup(false)
        const cleanup = (zoneDestroying = false) => {
            if (cleaned) return
            cleaned = true

            stopFlight?.()
            scene.events.off("postupdate", updateProjectile)
            scene.events.off("gamestate", end)
            scene.events.off("shutdown", end)
            hitbox.off("destroy", onZoneDestroy)
            this.off("destroy", end)
            this.off("died", end)
            target.off("died", end)
            target.off("destroy", end)
            overlap?.destroy()
            wallCollider?.destroy()
            this.flights.delete(hitbox)
            lifespanTimer?.remove(false)
            lifespanTimer = undefined

            if (pulseTween) {
                pulseTween.stop()
                scene.tweens.remove(pulseTween)
                pulseTween = undefined
            }

            releaseDynamicLight(scene, light)
            flight.destroy()
            if (!zoneDestroying && hitbox.active) hitbox.destroy(true)
        }
        const hitTarget = () => {
            if (cleaned || !target.active || !this.active) {
                cleanup()
                return
            }

            const damage = calculateRokmoraArcherDamage(this.maxHealth, this.abilityPower)
            during(this,{weapon:"staff",victim:target,specific:"skyHit"},()=>target.takeDamage(damage, this, "holy", false, true, this.abilityName))
            this.onHit(target)
            cleanup()
        }
        const updateProjectile = () => {
            if (!hitbox.active) {
                cleanup()
                return
            }

            flight.follow(hitbox)
            light?.setPosition(hitbox.x, hitbox.y)
        }

        if (light && shouldAnimateDynamicLights(this.scene))
            pulseTween = this.scene.tweens.add({
                targets: light,
                radius: 64,
                intensity: 5,
                duration: 260,
                yoyo: true,
                repeat: -1,
                ease: "Sine.easeInOut",
            })
        if (this.control) overlap = sweepZone(this, body, target, hitTarget, end)
        else {
            overlap = this.scene.physics.add.overlap(hitbox, target, hitTarget)
            wallCollider = this.scene.physics.add.collider(hitbox, this.scene.walls, () => cleanup())
        }
        lifespanTimer = this.scene.time.delayedCall(saved?.remaining ?? 2200, () => cleanup())
        if (this.control) this.flights.set(hitbox, { angle, target, size, timer: lifespanTimer })
        hitbox.once("destroy", onZoneDestroy)
        scene.events.on("postupdate", updateProjectile)
        scene.events.once("shutdown", end)
        this.once("destroy", end)
        this.once("died", end)
        target.once("died", end)
        scene.events.once("gamestate", end)
        target.once("destroy", end)

        this.scene.physics.velocityFromRotation(angle, archerStarProjectileSpeed, body.velocity)
        if(!saved) stopFlight=windup(this,"skyShot",target,{x,y})
    }

    private drawConstellationFx() {
        if (!this.constellationGraphic || !this.active) return

        const color = this.getCurrentConstellationColor()
        const pulse = this.constellationFx.pulse
        const transitionFlare = Math.sin(this.constellationFx.transition * Math.PI)
        const alpha = 0.45 + pulse * 0.45 + transitionFlare * 0.18
        const lineAlpha = 0.12 + pulse * 0.16 + transitionFlare * 0.1

        this.constellationGraphic.begin(
            this.x,
            this.y - 28,
            this.depth + 8,
            this.activeConstellation,
            this.constellationFx.transition,
            color,
            lineAlpha * 1.7,
        )

        for (let index = 0; index < constellationStars.length; index++) {
            const star = constellationStars[index]
            const position = this.getConstellationStarPosition(star)
            const x = position.x
            const y = position.y
            const size = star.size + pulse * 1.7 + transitionFlare * 1.2

            this.constellationGraphic.point(x, y, size, alpha)
        }

        for (const star of this.orbitingArcherStars) {
            const position = this.getConstellationStarPosition(star)
            const x = position.x
            const y = position.y
            const size = star.size + pulse * 1.7 + transitionFlare * 1.2

            const charge = star.timer?.getProgress() ?? 0
            this.constellationGraphic.point(x, y, size + charge, 0.75 + charge * 0.25, true)
        }
        this.constellationGraphic.trim()
    }

    private cleanupConstellationFx() {
        this.clearOrbitingArcherStars()
        this.stopConstellationOrbitTween()

        this.stopConstellationTransitionTween()

        if (this.constellationPulseTween) {
            this.constellationPulseTween.stop()
            this.scene.tweens.remove(this.constellationPulseTween)
            this.constellationPulseTween = undefined
        }

        this.constellationGraphic?.destroy()
        this.constellationGraphic = undefined
    }

    private stopConstellationOrbitTween() {
        if (!this.constellationOrbitTween) return

        this.constellationOrbitTween.stop()
        this.scene.tweens.remove(this.constellationOrbitTween)
        this.constellationOrbitTween = undefined
    }

    private stopConstellationTransitionTween() {
        if (!this.constellationTransitionTween) return

        this.constellationTransitionTween.stop()
        this.scene.tweens.remove(this.constellationTransitionTween)
        this.constellationTransitionTween = undefined
    }

    private emitChaliceAura() {
        const woundedAllies = this.team
            .getChildren(true, true)
            .filter(
                (ally) =>
                    ally.active &&
                    ally.health < ally.maxHealth &&
                    (!this.control ||
                        (Math.hypot(ally.x - this.x, ally.y - this.y) <= training.detection && this.control.clearLine(this, ally))),
            )
        const healing = calculateRokmoraChaliceHealingPerAlly(this.maxHealth, woundedAllies.length)

        this.drawChaliceAura()
        this.scene.audioDirector?.emit("skyWave",this,this)

        if (healing <= 0) return

        for (const ally of woundedAllies) {
            new Heal(ally)
            ally.heal(healing, pulse({ healer: this, source: this.abilityName }))
        }
    }

    private drawChaliceAura() {
        new RokmoraChaliceWaveFx(this)
    }

    override destroy(fromScene?: boolean): void {
        this.scene?.events.off("gamestate", this.onState)
        this.scene?.events.off("shutdown", this.onDeath)
        this.off("died", this.onDeath)
        this.cleanupConstellationFx()
        super.destroy(fromScene)
    }
}
import { sweepZone } from "../../systems/Adventure/Heroes/AdventureRangedEffects"
import { training } from "../../systems/Adventure/AdventureTypes"
