import { beginFire } from "../../systems/Audio/FireAbilityAudio"
import { during } from "../../systems/Audio/CombatAudio"
import { Dot } from "../../objects/StatusEffect/Dot"
import {tile} from '../../systems/Adventure/Dungeon/DungeonGenerator'
import { Game } from "../../scenes/Game"
import { FollowingLight } from "../../fx/FollowingLight"
import { FlameSlashFx } from "../../fx/FlameSlashFx"
import type { GraphicsProfile } from "../../systems/Graphics/GraphicsQuality"
import type { Direction } from "../Creature"
import { Character } from "../character/Character"
import { Creature } from "../Creature"
import {
    calculateFandralFlameSlashBurnTickDamage,
    calculateFandralFlameSlashBurnTotalDamage,
    calculateFandralFlameSlashDirectDamage,
    FANDRAL_FLAME_SLASH_BURN_DURATION_MS,
    FANDRAL_FLAME_SLASH_BURN_SOURCE,
    FANDRAL_FLAME_SLASH_BURN_TICK_RATE_MS,
    FANDRAL_FLAME_SLASH_DURATION_MS,
    FANDRAL_FLAME_SLASH_IMPACT_PROGRESS,
    FandralFlameSlashBounds,
    FandralGridCell,
    doFandralFlameSlashBoundsIntersect,
    expandFandralFlameSlashBounds,
    expandFandralFlameSlashBoundsForVisualSweep,
    getFandralFlameSlashCells,
} from "./FandralFlameSlash"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

export class Fandral extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 1.15,
        baseSpeed: 150,
        baseAttackDamage: 22,
        baseCritChance: 20,
        baseAttackRange: 1,
        abilityName: "Flame Slash",
        baseMaxHealth: 350,
    }

    private readonly signatureLight: FollowingLight

    constructor(scene: Game, id: string) {
        super(scene, "fandral", id)

        this.signatureLight = new FollowingLight(this, {
            color: 0xff7a18,
            intensity: 0.32,
            minIntensity: 0.24,
            maxIntensity: 0.42,
            radius: 56,
            minRadius: 48,
            maxRadius: 68,
            duration: 1200,
        })
    }

    override applyGraphicsProfile(profile: GraphicsProfile): void {
        super.applyGraphicsProfile(profile)
        this.signatureLight.refresh()
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Slashes the grid around the target, dealing [error.main:${Math.round(
            calculateFandralFlameSlashDirectDamage(sheet.abilityPower)
        )} (37.5% AP)] fire damage and burning enemies hit for [error.main:${Math.round(
            calculateFandralFlameSlashBurnTotalDamage(sheet.abilityPower)
        )} (75% AP)] fire damage over 5 seconds.`
    }

    override castAbility(multiplier = 1): boolean {
        if (this.casting) return false

        const target = this.getValidFlameSlashTarget()
        if (!target) {
            this.target = undefined
            return false
        }

        this.casting = true
        this.target = target
        if (this.isInAttackRange()) {
            return this.executeFlameSlash(target, multiplier)
        }

        if(this.control?.motion&&this.control.destination){
            this.control.motion.start(target,this.control.destination)
            this.scene.audioDirector?.emit("flameSlashLeap",this,this,false,target)
        }
        else this.jumpToFlameSlashTarget(target, multiplier)
        return true
    }

    arrive(target:Creature){this.casting=true;this.executeFlameSlash(target,1)}
    private executeFlameSlash(target: Creature, multiplier: number): boolean {
        if (!target.active || !target.canBeTargeted) {
            const nextTarget = this.getValidFlameSlashTarget()
            if (!nextTarget) {
                this.failFlameSlashCast()
                return false
            }

            this.target = nextTarget
            target = nextTarget
        }

        this.updateFacingDirection()
        if(this.control){
            const cells=getFandralFlameSlashCells({col:1,row:1},this.facing,3,3)
            const horizontal=this.facing==='up'||this.facing==='down'
            const w=tile*(horizontal?3:1)/2,h=tile*(horizontal?1:3)/2
            const bounds=expandFandralFlameSlashBounds({minX:target.x-w,maxX:target.x+w,minY:target.y-h,maxY:target.y+h})
            this.resumeSlash({bounds,facing:this.facing,multiplier,progress:0,impacted:false},cells,false)
            return true
        }

        const targetCell = this.scene.grid.worldToCell(target.x, target.y)
        if (!targetCell) {
            this.failFlameSlashCast()
            return false
        }

        const cells = getFandralFlameSlashCells(targetCell, this.facing, this.scene.grid.cols, this.scene.grid.rows)
        const bounds = this.getFlameSlashBounds(cells)
        const hitBounds = expandFandralFlameSlashBoundsForVisualSweep(bounds, this.facing, this.scene.grid.cellW, this.scene.grid.cellH)
        this.drawFlameSlash(cells, bounds, this.facing, () => this.hitFlameSlashBounds(hitBounds, multiplier))
        return true
    }

    private getValidFlameSlashTarget(): Creature | undefined {
        if (this.target?.active && this.target.canBeTargeted) return this.target
        return this.control?undefined:this.getClosestEnemy()
    }

    private failFlameSlashCast() {
        this.target = undefined
        this.casting = false
    }

    private jumpToFlameSlashTarget(target: Creature, multiplier: number) {
        const position = target.randomPointAround()
        const duration = this.getFlameSlashJumpDuration(position)
        this.scene.audioDirector?.emit("flameSlashLeap",this,this,false,target)
        let cleaned = false
        let tween: Phaser.Tweens.Tween | undefined

        const cleanup = (releaseCast = true) => {
            if (cleaned) return
            cleaned = true

            this.scene.events.off("gamestate", stopJump)
            this.scene.events.off("shutdown", stopJump)
            releaseRound()
            this.off("died", stopJump)
            this.off("frozen", stopJump)
            this.off("destroy", stopJump)

            if (tween) {
                tween.stop()
                this.scene.tweens.remove(tween)
                tween = undefined
            }

            if (releaseCast) {
                this.casting = false
            }
        }

        const stopJump = () => cleanup()
        const releaseRound = this.scene.onRoundDispose(stopJump)
        this.scene.events.once("shutdown", stopJump)

        this.scene.events.once("gamestate", stopJump)
        this.once("died", stopJump)
        this.once("frozen", stopJump)
        this.once("destroy", stopJump)

        tween = this.scene.tweens.add({
            targets: this,
            x: position.x,
            y: position.y,
            duration,
            ease: "Expo.easeOut",
            onComplete: () => {
                if (cleaned) return
                cleanup(false)
                this.body?.reset(position.x, position.y)
                this.emit("move", this, position.x, position.y)

                const nextTarget = this.getValidFlameSlashTarget()
                if (!nextTarget) {
                    this.failFlameSlashCast()
                    return
                }

                this.target = nextTarget
                this.executeFlameSlash(nextTarget, multiplier)
            },
            onStop: () => cleanup(),
        })
    }

    private getFlameSlashJumpDuration(to: { x: number; y: number }) {
        const distance = Phaser.Math.Distance.Between(this.x, this.y, to.x, to.y)
        const pxPerSecond = 1500
        return Phaser.Math.Clamp((distance / pxPerSecond) * 1000, 90, 220)
    }

    private hitFlameSlashBounds(bounds: FandralFlameSlashBounds, multiplier: number) {
        const targets = this.getTargetsInFlameSlashBounds(bounds)
        for (const target of targets) {
            const directDamage = this.calculateDamage(calculateFandralFlameSlashDirectDamage(this.abilityPower, multiplier))
            during(this,{victim:target,specific:"flameSlashHit",occurrence:targets},() =>
                target.takeDamage(directDamage.value, this, "fire", directDamage.crit, true, this.abilityName))

            new Dot({
                abilityName: FANDRAL_FLAME_SLASH_BURN_SOURCE,
                damageType: "fire",
                duration: FANDRAL_FLAME_SLASH_BURN_DURATION_MS,
                target,
                tickDamage: calculateFandralFlameSlashBurnTickDamage(this.abilityPower, multiplier),
                tickRate: FANDRAL_FLAME_SLASH_BURN_TICK_RATE_MS,
                user: this,
            }).start()
        }
    }

    private getTargetsInFlameSlashBounds(bounds: FandralFlameSlashBounds): Creature[] {
        return this.getEnemyTeam()
            .getChildren(true, true)
            .filter((enemy) => {
                if (!enemy.active || !enemy.canBeTargeted || this.control?.local?.(enemy)===false) return false
                return doFandralFlameSlashBoundsIntersect(bounds, this.getCreatureHitBounds(enemy))
            })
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

    slash?:{bounds:FandralFlameSlashBounds;facing:Direction;multiplier:number;progress:number;impacted:boolean}
    resumeSlash(s:NonNullable<Fandral['slash']>,cells=getFandralFlameSlashCells({col:1,row:1},s.facing,3,3),restored=true){
        this.slash=s
        this.casting=true
        const hit=expandFandralFlameSlashBoundsForVisualSweep(s.bounds,s.facing,tile,tile)
        this.drawFlameSlash(cells,s.bounds,s.facing,()=>this.hitFlameSlashBounds(hit,s.multiplier),restored)
    }
    private drawFlameSlash(cells: FandralGridCell[], bounds: FandralFlameSlashBounds, facing: Direction, onImpact: () => void, restored=false) {
        if (cells.length === 0) {
            onImpact()
            this.casting = false
            return
        }

        const fx = new FlameSlashFx(this.scene, bounds, facing, this.depth + 8)

        let cleaned = false
        const start=this.slash?.progress??0
        let impacted = this.slash?.impacted??false
        const stopDraw = !restored && !impacted ? beginFire(this,"flameSlashDraw",this.target,FANDRAL_FLAME_SLASH_DURATION_MS) : undefined
        let applyingImpact = false
        let tween: Phaser.Tweens.Tween | undefined

        const applyImpact = () => {
            stopDraw?.(true)
            impacted = true
            if(this.slash)this.slash.impacted=true
            applyingImpact = true
            try {
                onImpact()
            } finally {
                applyingImpact = false
            }
        }

        const cleanup = (destroySprite = true) => {
            stopDraw?.()
            if (cleaned) return
            cleaned = true

            this.scene.events.off("gamestate", onStateChange)
            this.scene.events.off("shutdown", stopSlash)
            releaseRound()
            this.off("died", stopSlash)
            this.off("frozen", stopSlash)
            this.off("destroy", stopSlash)

            if (tween) {
                tween.stop()
                this.scene.tweens.remove(tween)
                tween = undefined
            }

            if (destroySprite) fx.sprite.destroy()
            this.slash=undefined

            this.casting = false
        }

        const stopSlash = () => cleanup()
        const onStateChange = (state: string) => {
            // The last kill switches to idle synchronously, before the camera draws this frame.
            if (applyingImpact && state === "idle") {
                cleanup(false)
                fx.destroyAfterRender()
            } else stopSlash()
        }
        const releaseRound = this.scene.onRoundDispose(stopSlash)
        this.scene.events.once("shutdown", stopSlash)
        fx.sprite.once("destroy", () => cleanup(false))
        this.once("died", stopSlash)
        this.once("frozen", stopSlash)
        this.once("destroy", stopSlash)

        tween = this.scene.tweens.addCounter({
            from: 0,
            to: 1,
            duration: FANDRAL_FLAME_SLASH_DURATION_MS*(1-start),
            ease: start?(t:number)=>(1-Math.cos(Math.PI*(start+(1-start)*t)))/2:"Sine.easeInOut",
            onUpdate: (activeTween: Phaser.Tweens.Tween) => {
                if (cleaned) return
                const progress = activeTween.getValue() as number
                if(this.slash)this.slash.progress=start+(1-start)*activeTween.progress
                fx.sample(progress)

                if (!impacted && progress >= FANDRAL_FLAME_SLASH_IMPACT_PROGRESS) applyImpact()
            },
            onComplete: () => {
                if (cleaned) return
                if (!impacted) {
                    fx.sample(FANDRAL_FLAME_SLASH_IMPACT_PROGRESS)
                    applyImpact()
                }
                cleanup()
            },
            onStop: () => cleanup(),
        })

        this.scene.events.once("gamestate", onStateChange)
    }

    private getFlameSlashBounds(cells: FandralGridCell[]): FandralFlameSlashBounds {
        const centers = cells.map((cell) => this.scene.grid.cellToCenter(cell.col, cell.row))

        return expandFandralFlameSlashBounds({
            minX: Math.min(...centers.map((center) => center.x)) - this.scene.grid.cellW / 2,
            maxX: Math.max(...centers.map((center) => center.x)) + this.scene.grid.cellW / 2,
            minY: Math.min(...centers.map((center) => center.y)) - this.scene.grid.cellH / 2,
            maxY: Math.max(...centers.map((center) => center.y)) + this.scene.grid.cellH / 2,
        })
    }
}
