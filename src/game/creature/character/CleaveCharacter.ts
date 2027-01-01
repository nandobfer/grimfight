import {
    doFandralFlameSlashBoundsIntersect,
    expandFandralFlameSlashBounds,
    expandFandralFlameSlashBoundsForVisualSweep,
    FANDRAL_FLAME_SLASH_DURATION_MS,
    FANDRAL_FLAME_SLASH_IMPACT_PROGRESS,
    FandralFlameSlashBounds,
    FandralGridCell,
    getFandralFlameSlashCells,
} from "../classes/FandralFlameSlash"
import { during } from "../../systems/Audio/CombatAudio"
import { BearCleaveFx } from "../../fx/BearCleaveFx"
const HELYNA_BEAR_CLEAVE_SIZE_MULTIPLIER = 0.75
type BearSweep = {
    bounds: FandralFlameSlashBounds
    facing: Direction
    remaining: number
    impacted: boolean
    origin?: { x: number; y: number }
    reversed?: boolean
    contactMs?: number
}
import { tile } from "../../systems/Adventure/Dungeon/DungeonGenerator"
import { Character } from "./Character"
import type { Creature, Direction } from "../Creature"
import { natureVisuals } from "../../fx/visual/EffectVisualRegistry"

/** Same sweep geometry, contact budget and interruptible wind-up for both weapons. */
export abstract class CleaveCharacter extends Character {
    protected cleaveDamage() {
        return this.attackDamage
    }
    protected cleaveName() {
        return "Bear Cleave"
    }
    protected cleaveSound(): "solarContact" | "bearStrike" {
        return "bearStrike"
    }
    protected cleaveVisual() {
        return natureVisuals.cleave
    }
    protected reverseSweep() {
        return false
    }
    protected sweepContactMs(): number | undefined {
        return undefined
    }
    protected get frontalSweep() {
        return false
    }
    protected getValidTarget(): Creature | undefined {
        if (this.target?.active && this.target.canBeTargeted) return this.target
        return this.control ? undefined : this.getClosestEnemy()
    }

    protected landBearCleave() {
        const target = this.getValidTarget()
        if (!target) return

        this.target = target
        this.updateFacingDirection()
        if (this.control) {
            const horizontal = this.facing === "up" || this.facing === "down"
            const w = (tile * (horizontal ? 3 : 1)) / 2,
                h = (tile * (horizontal ? 1 : 3)) / 2
            const bounds = expandFandralFlameSlashBounds({ minX: target.x - w, maxX: target.x + w, minY: target.y - h, maxY: target.y + h })
            return this.resumeCleave({
                bounds, facing: this.facing, remaining: FANDRAL_FLAME_SLASH_DURATION_MS, impacted: false,
                ...(this.frontalSweep ? { reversed: this.reverseSweep(), contactMs: this.sweepContactMs() } : {}),
            }, target)
        }
        const targetCell = this.scene.grid.worldToCell(target.x, target.y)
        if (!targetCell) return

        const cells = getFandralFlameSlashCells(targetCell, this.facing, this.scene.grid.cols, this.scene.grid.rows)
        if (cells.length === 0) return

        const bounds = this.scaleCleaveBounds(this.getCleaveBounds(cells), HELYNA_BEAR_CLEAVE_SIZE_MULTIPLIER)
        const hitBounds = expandFandralFlameSlashBoundsForVisualSweep(bounds, this.facing, this.scene.grid.cellW, this.scene.grid.cellH)
        const facing = this.facing, origin = { x: this.x, y: this.y }
        this.drawBearCleave(bounds, facing, () => this.hitBearCleave(hitBounds, facing, origin, target))
    }

    private scaleCleaveBounds(bounds: FandralFlameSlashBounds, multiplier: number): FandralFlameSlashBounds {
        const centerX = (bounds.minX + bounds.maxX) / 2
        const centerY = (bounds.minY + bounds.maxY) / 2
        const halfWidth = ((bounds.maxX - bounds.minX) * multiplier) / 2
        const halfHeight = ((bounds.maxY - bounds.minY) * multiplier) / 2

        return {
            minX: centerX - halfWidth,
            maxX: centerX + halfWidth,
            minY: centerY - halfHeight,
            maxY: centerY + halfHeight,
        }
    }

    private hitBearCleave(bounds: FandralFlameSlashBounds, facing: Direction, origin: { x: number; y: number }, primary = this.target) {
        const inFront = (enemy: Creature) => {
            if (facing === "right") return enemy.x > origin.x
            if (facing === "left") return enemy.x < origin.x
            return facing === "down" ? enemy.y > origin.y : enemy.y < origin.y
        }
        const targets = this.getEnemyTeam()
            .getChildren(true, true)
            .filter(
                (enemy) =>
                    enemy.active &&
                    enemy.canBeTargeted &&
                    (!this.frontalSweep || inFront(enemy)) &&
                    this.control?.local?.(enemy) !== false &&
                    doFandralFlameSlashBoundsIntersect(bounds, this.getCreatureHitBounds(enemy)),
            )

        // One contact for the entire sweep, even if a later onHit arms a new charge.
        const contact =
            primary && targets.includes(primary) && this.combat.canLandAttack(primary)
                ? primary
                : targets.find((target) => this.combat.canLandAttack(target))
        if (contact) this.beginBasicHit(contact)
        const occurrence = {}
        for (const target of targets) {
            if (!this.combat.canLandAttack(target)) continue
            const { value, crit } = this.calculateDamage(this.cleaveDamage())
            during(this, { victim: target, specific: this.cleaveSound(), occurrence }, () =>
                target.takeDamage(value, this, "normal", crit, true, this.cleaveName(), "basic-attack"),
            )
            this.onHit(target)
        }
    }

    private getCreatureHitBounds(creature: Creature): FandralFlameSlashBounds {
        if (creature.body) {
            return {
                minX: creature.body.x,
                maxX: creature.body.x + creature.body.width,
                minY: creature.body.y,
                maxY: creature.body.y + creature.body.height,
            }
        }

        const bounds = creature.getBounds()
        return {
            minX: bounds.left,
            maxX: bounds.right,
            minY: bounds.top,
            maxY: bounds.bottom,
        }
    }

    private getCleaveBounds(cells: FandralGridCell[]): FandralFlameSlashBounds {
        const centers = cells.map((cell) => this.scene.grid.cellToCenter(cell.col, cell.row))

        return expandFandralFlameSlashBounds({
            minX: Math.min(...centers.map((center) => center.x)) - this.scene.grid.cellW / 2,
            maxX: Math.max(...centers.map((center) => center.x)) + this.scene.grid.cellW / 2,
            minY: Math.min(...centers.map((center) => center.y)) - this.scene.grid.cellH / 2,
            maxY: Math.max(...centers.map((center) => center.y)) + this.scene.grid.cellH / 2,
        })
    }

    private readonly cleaves = new Map<BearSweep, Creature | undefined>()

    pendingCleaves(ids: Map<Creature, string>) {
        return Array.from(this.cleaves, ([state, target]) => ({ ...state, target: target && ids.get(target) }))
    }

    resumeCleave(state: BearSweep, target?: Creature) {
        const { bounds, facing } = state
        const hit = expandFandralFlameSlashBoundsForVisualSweep(bounds, facing, tile, tile)
        const origin = state.origin ?? { x: this.x, y: this.y }
        if (this.frontalSweep) state.origin = origin
        this.cleaves.set(state, target)
        this.drawBearCleave(bounds, facing, () => this.hitBearCleave(hit, facing, origin, target), state)
    }

    protected sweepLight(_sprite: Phaser.GameObjects.Sprite): ((progress: number) => void) | undefined {
        return undefined
    }

    private drawBearCleave(bounds: FandralFlameSlashBounds, facing: Direction, onImpact: () => void, state?: BearSweep) {
        const fx = new BearCleaveFx(this.scene, bounds, facing, this.depth + 8, this.cleaveVisual())
        if (state?.reversed ?? this.reverseSweep()) fx.sprite.setFlipX(true)
        const graphic = fx.sprite
        const illuminate = this.sweepLight(graphic)

        let cleaned = false
        let impacted = state?.impacted ?? false
        const remaining = state?.remaining ?? FANDRAL_FLAME_SLASH_DURATION_MS
        const contact = state ? state.contactMs : this.sweepContactMs()
        const sample = (timeLeft: number) => {
            const duration = FANDRAL_FLAME_SLASH_DURATION_MS
            if (contact === undefined) return Math.cos((Math.PI * timeLeft) / (2 * duration)) ** 2
            // Positive delays belong to pending sweeps from earlier saves.
            const elapsed = duration - timeLeft
            const peak = FANDRAL_FLAME_SLASH_IMPACT_PROGRESS
            if (elapsed < contact) return peak * (elapsed / contact) ** 2
            return 1 - (1 - peak) * (timeLeft / (duration - contact)) ** 2
        }
        if (state || contact === 0) {
            fx.sample(sample(remaining))
            illuminate?.(sample(remaining))
        }
        const impact = () => {
            if (impacted) return
            impacted = true
            if (state) state.impacted = true
            onImpact()
        }
        let tween: Phaser.Tweens.Tween | undefined

        const cleanup = (destroyGraphic = true) => {
            if (cleaned) return
            cleaned = true
            if (state) this.cleaves.delete(state)

            this.scene.events.off("gamestate", stopSlash)
            this.scene.events.off("shutdown", stopSlash)
            this.off("died", stopSlash)
            this.off("frozen", stopSlash)
            this.off("destroy", stopSlash)

            if (tween) {
                tween.stop()
                this.scene.tweens.remove(tween)
                tween = undefined
            }

            if (destroyGraphic && graphic.active) {
                graphic.destroy(true)
            }
        }

        const stopSlash = () => cleanup()
        graphic.once("destroy", () => cleanup(false))
        this.once("died", stopSlash)
        this.once("frozen", stopSlash)
        this.once("destroy", stopSlash)

        tween = this.scene.tweens.addCounter({
            from: 0,
            to: 1,
            duration: Math.max(1, remaining),
            ease: state || contact !== undefined ? "Linear" : "Sine.easeInOut",
            onUpdate: (activeTween: Phaser.Tweens.Tween) => {
                if (cleaned) return
                const fraction = activeTween.getValue() as number
                if (state) state.remaining = remaining * (1 - fraction)
                const progress = state || contact !== undefined ? sample(remaining * (1 - fraction)) : fraction
                fx.sample(progress)
                illuminate?.(progress)

                if (contact !== 0 && progress >= FANDRAL_FLAME_SLASH_IMPACT_PROGRESS) impact()
            },
            onComplete: () => {
                if (cleaned) return
                if (contact !== 0) impact()
                cleanup()
            },
            onStop: () => cleanup(),
        })

        this.scene.events.once("gamestate", stopSlash)
        this.scene.events.once("shutdown", stopSlash)
        if (contact === 0) impact()
    }
}
