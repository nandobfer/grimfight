import type Phaser from "phaser"
import { spectralContact } from "./EdnoSpectralGeometry"
import { EdnoSpectralImpactFx } from "./EdnoSpectralImpactFx"
import { EdnoSpectralShieldFx } from "./EdnoSpectralShieldFx"
import { ednoVisuals } from "./visual/EffectVisualRegistry"
import type { Game } from "../scenes/Game"
import type { Creature, Direction } from "../creature/Creature"
import type { Projectile } from "../objects/Projectile/Projectile"
import { EventBus } from "../tools/EventBus"
import { projectileContactPosition } from "./HolyCombatGeometry"
import { combatDelta } from "../systems/CombatClock"
import { occurrenceId } from "../systems/Audio/CombatAudio"
import {
    EDNO_AEGIS_DURATION_MS,
    EDNO_SHIELD_BULGE,
    EDNO_SHIELD_FRONT_DISTANCE,
    EDNO_SHIELD_STACK_OFFSET,
    EDNO_SHIELD_WIDTH,
    ednoShieldCount,
} from "../creature/classes/EdnoAegis"

const FACING_VECTORS: Record<Direction, { x: number; y: number }> = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
}

/** Rotation that maps the crescent's local +X (its bulge) onto the facing direction. */
const FACING_ANGLES: Record<Direction, number> = {
    right: 0,
    down: Math.PI / 2,
    left: Math.PI,
    up: -Math.PI / 2,
}

/**
 * A conjured spectral aegis: one translucent crescent shield per pip of Edno's
 * fate die, stacked one in front of the other, bulging toward the enemy. While
 * active it blocks every enemy projectile that collides with it. It is a
 * lingering effect: it lives for its own duration and is not torn down when the
 * caster dies.
 */
export class EdnoSpectralShield {
    private readonly scene: Game
    private readonly ownerTeam: Creature["team"]
    private readonly onCleanup: () => void
    private readonly visual?: EdnoSpectralShieldFx
    private readonly releaseRound?: () => void
    private readonly depth: number
    private readonly hitbox: Phaser.GameObjects.Zone
    private readonly shieldCenters: Array<{ x: number; y: number }>
    private readonly angle: number
    private overlap?: Phaser.Physics.Arcade.Collider
    private age = 0
    private cleaned = false
    private announced = false
    private sustain(){
        const audio=this.scene.audioDirector
        if(!audio || !audio.canHear(this.owner,this.shieldCenters[0]))return
        this.announced=true
        audio.emit("aegisHum",this.shieldCenters[0],this.owner,false,undefined,occurrenceId(this))
    }

    private readonly onGameState = () => this.cleanup()

    private readonly onProjectileHit: Phaser.Types.Physics.Arcade.ArcadePhysicsCallback = (a, b) => {
        if (this.cleaned) return
        const shot = a === this.hitbox ? b : b === this.hitbox ? a : undefined
        if (!shot || !("owner" in shot)) return
        const projectile = shot as Projectile
        if (!projectile.active || !projectile.owner) return
        if (this.isAlly(projectile.owner)) return

        try {
            const contact = projectileContactPosition(projectile)
            // A bounce can reverse direction within a frame. Only the current Arcade step breaks a rim tie.
            const { body, damageType } = projectile
            const position = damageType === "holy" ? contact : (body?.center ?? contact)
            const incoming = damageType === "holy" && body?.prev
                ? { x: body.position.x - body.prev.x, y: body.position.y - body.prev.y }
                : body?.velocity
            const point = spectralContact(this.shieldCenters, this.angle, position, incoming)
            try {
                this.scene.onHitFx(projectile.damageType, contact.x, contact.y)
            } finally {
                this.scene.audioDirector?.emit("aegisBlock",point,projectile.owner,false,this.owner,
                    projectile.audioOccurrence && occurrenceId(projectile.audioOccurrence))
                if (this.visual) new EdnoSpectralImpactFx(this.scene, point, this.depth + 1)
            }
        } catch {
            // As with the original elemental feedback, presentation cannot interrupt Arcade.
        } finally {
            projectile.destroy(true)
        }
    }

    private readonly update = (_time: number, delta: number) => {
        if (this.cleaned) return

        if (this.scene.state !== "fighting") {
            this.cleanup()
            return
        }

        this.age += combatDelta(this.scene, delta)
        if (this.age >= EDNO_AEGIS_DURATION_MS) this.cleanup()
        else if(!this.announced)this.sustain()
    }

    readonly origin:{x:number;y:number;facing:Direction;roll:number}
    snapshot(){return {...this.origin,age:this.age}}
    constructor(private readonly owner: Creature, roll: number, onCleanup: () => void, saved?:ReturnType<EdnoSpectralShield['snapshot']>) {
        this.origin=saved??{x:owner.x,y:owner.y,facing:owner.facing,roll}
        this.age=saved?.age??0
        this.scene = owner.scene
        this.ownerTeam = owner.team
        this.onCleanup = onCleanup

        const count = Math.max(1, ednoShieldCount(roll))
        const direction = this.origin.facing
        const axial = FACING_VECTORS[direction]
        const perpendicular = { x: -axial.y, y: axial.x }
        this.angle = FACING_ANGLES[direction]

        const originX = this.origin.x + axial.x * EDNO_SHIELD_FRONT_DISTANCE
        const originY = this.origin.y + axial.y * EDNO_SHIELD_FRONT_DISTANCE

        this.shieldCenters = []
        for (let index = 0; index < count; index++) {
            const offset = index * EDNO_SHIELD_STACK_OFFSET
            this.shieldCenters.push({ x: originX + axial.x * offset, y: originY + axial.y * offset })
        }

        const firstCenter = this.shieldCenters[0]
        if(!saved)this.scene.audioDirector?.emit(count>2?"aegisHigh":"aegisRise",firstCenter,owner)
        this.sustain()
        const lastCenter = this.shieldCenters[count - 1]
        const axialExtent = (count - 1) * EDNO_SHIELD_STACK_OFFSET + EDNO_SHIELD_BULGE
        const boxWidth = Math.abs(axial.x) * axialExtent + Math.abs(perpendicular.x) * EDNO_SHIELD_WIDTH
        const boxHeight = Math.abs(axial.y) * axialExtent + Math.abs(perpendicular.y) * EDNO_SHIELD_WIDTH

        this.depth = owner.depth + 2

        this.hitbox = this.scene.add.zone((firstCenter.x + lastCenter.x) / 2, (firstCenter.y + lastCenter.y) / 2, boxWidth, boxHeight)
        this.scene.physics.add.existing(this.hitbox, true)
        this.scene.perRoundFx.add(this.hitbox)

        if (this.scene.projectiles) {
            this.overlap = this.scene.physics.add.overlap(this.hitbox, this.scene.projectiles, this.onProjectileHit)
        }

        this.scene.events.on("update", this.update)
        EventBus.once("gamestate", this.onGameState)

        this.releaseRound = this.scene.onRoundDispose?.(this.onGameState)
        const { textureKey, firstFrame } = ednoVisuals.shield
        if (this.scene.textures?.get(textureKey)?.has?.(firstFrame) === true) {
            try {
                this.visual = new EdnoSpectralShieldFx(this.scene, this.shieldCenters, this.angle, this.depth)
            } catch (error) {
                console.warn("Spectral Aegis: unable to play shield atlas", error)
            }
        }
    }

    cleanup(): void {
        if (this.cleaned) return
        this.cleaned = true
        this.scene.audioDirector?.cancelCue?.(occurrenceId(this))
        if(this.age>=EDNO_AEGIS_DURATION_MS)this.scene.audioDirector?.emit("aegisEnd",this.shieldCenters[0],this.owner)

        this.scene.events.off("update", this.update)
        EventBus.off("gamestate", this.onGameState)

        if (this.overlap) {
            try {
                this.overlap.destroy()
            } catch {}
            this.overlap = undefined
        }

        this.releaseRound?.()
        this.visual?.destroy()
        this.hitbox.destroy()

        this.onCleanup()
    }

    private isAlly(shooter: Creature): boolean {
        if (shooter.team === this.ownerTeam) return true

        const minions = (this.ownerTeam as unknown as { minions?: unknown }).minions
        return Boolean(minions) && shooter.team === minions
    }
}
