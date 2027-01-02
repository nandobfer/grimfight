// src/objects/Arrow.ts
import { during } from "../../systems/Audio/CombatAudio"
import { arcaneFlights, windup } from "../../systems/Audio/ArcaneAudio"
import { signature } from "../../systems/Audio/BestiaryAudio"
import type { Cue } from "../../systems/Audio/AudioCatalog"
import { profile } from "../../systems/Audio/CombatAudioProfiles"
import { release } from "../../systems/Audio/CombatAudioResolver"
import Phaser from "phaser"
import { flightPosition, orbWallSound, wallContact, type WallContact } from "../../systems/Adventure/AdventureFlight"
import { Game } from "../../scenes/Game"
import { Creature } from "../../creature/Creature"
import { DamageType } from "../../ui/DamageNumbers"
import { EventBus } from "../../tools/EventBus"
import { LightParams } from "../../fx/FxSprite"
import { projectileContactPosition } from "../../fx/HolyCombatGeometry"
import type { EffectAnimationConfig } from "../../fx/visual/EffectVisualDefinition"
import { EffectVisualRegistry } from "../../fx/visual/EffectVisualRegistry"
import { acquireDynamicLight, releaseDynamicLight, shouldAnimateDynamicLights,delegateLight } from "../../systems/Graphics/SceneGraphics"
import { DEFAULT_PROJECTILE_SPEED, flightDistance, PROJECTILE_WALL_LINGER_MS, ProjectileLifecycle, projectileFlightLimitMs, resolveWallPolicy } from "./ProjectileLifecycle"

export interface ProjectileVisualOptions {
    /** Volleys can own a single round listener and Arcade sweep for all their shots. */
    managedVolley?: boolean
    flipX?: boolean
    autoPlayVisual?: boolean
    animation?: EffectAnimationConfig
    /** Initial frame for atlas textures, so the sprite never starts with the whole page as its size. */
    frame?: string
}

import {CombatThreatRegistry} from "../../systems/CombatThreats/CombatThreatRegistry"
export class Projectile extends Phaser.Physics.Arcade.Sprite {
    protected launchCue?: "arrow" | "fireball" | "darkBolt" | "iceCast"
    protected get specialLaunch(): "hellVolley" | "piercingShot" | undefined { return undefined }
    protected contactCue?: "arrowHit" | "shatter" | "orbHit"
    protected launchSound():Cue|undefined { return undefined }
    protected contactSound():Cue|undefined { return this.contactCue==="arrowHit"?undefined:this.contactCue }
    protected restoringFlight = false
    protected get techniqueShot():"silver"|"ki"|undefined {return undefined}
    protected stopFlightSound?:import("../../systems/Audio/PhysicalHeroAudio").MotionSound
    get flightSound(){return this.stopFlightSound}
    private audioWeapon?: ReturnType<typeof profile>["weapon"]
    audioOccurrence?:object
    protected get individualShot() { return true }
    protected heroShot?:{ launch:"holyFlight"|"shieldCast"|"shieldTurn"; contact:"holyTouch"|"shieldClang" }
    owner: Creature
    readonly sprite: string
    startX = 0
    startY = 0
    speed = DEFAULT_PROJECTILE_SPEED
    damageType: DamageType
    destroyOnWallHit = false
    light?: Phaser.GameObjects.Light

    declare scene: Game
    declare body: Phaser.Physics.Arcade.Body

    alreadyOverlaped = new Set<Creature>()
    protected readonly lifecycle: ProjectileLifecycle
    private untrackThreat?: () => void
    private readonly onGameState = () => this.destroy()
    private stopArcaneFlight?:()=>void
    protected lightTween?: Phaser.Tweens.Tween
    protected readonly lightUpdateEvent: "update" | "postupdate" = "update"
    private lightUpdateHandler?: () => void
    private fadeTween?: Phaser.Tweens.Tween
    protected colliders: Phaser.Physics.Arcade.Collider[] = []

    constructor(scene: Game, x: number, y: number, owner: Creature, texture: string, damageType: DamageType, visualOptions: ProjectileVisualOptions = {}) {
        super(scene, x, y, texture, visualOptions.frame ?? EffectVisualRegistry.get(texture)?.firstFrame)
        this.sprite = texture
        this.scene = scene
        this.lifecycle = new ProjectileLifecycle(scene?.time, () => this.destroy())
        this.scene?.add.existing(this)
        this.scene?.physics.add.existing(this)
        this.scene?.projectiles?.add(this)
        if (visualOptions.flipX ?? true) {
            this.toggleFlipX()
        }
        this.setScale(0.1, 0.1)

        this.damageType = damageType

        this.setActive(false).setVisible(false)
        this.setDepth(1000) // over characters
        this.setCircle(2) // small hit circle; tweak as needed
        this.body.allowGravity = false

        this.owner = owner
        this.setPipeline("Light2D")

        if (!owner.control) this.registerWallCollider()

        const enemyTeam = owner.getEnemyTeam()
        const overlapTeam = this.scene?.physics.add.overlap(this, enemyTeam, (_arrow, enemyObj) => {
            this.handleOverlap(enemyObj as Creature)
        })
        if (overlapTeam) this.colliders.push(overlapTeam)
        const overlapMinions = this.scene?.physics.add.overlap(this, enemyTeam.minions, (_arrow, enemyObj) => {
            this.handleOverlap(enemyObj as Creature)
        })
        if (overlapMinions) this.colliders.push(overlapMinions)
        // Preserve the incoming segment until we have resolved the first contact.
        if (owner.control) {
            const walls = scene.physics.add.overlap(this, scene.walls, (_, wall) => {
                if (!this.active || !("body" in wall) || !wall.body) return
                this.onHitWall(owner.control?.wallContact(this.body) ?? wallContact(this.body, [wall.body]))
            })
            if (walls) this.colliders.push(walls)
        }

        if (!visualOptions.managedVolley) {
            EventBus.once("gamestate", this.onGameState)
            this.lifecycle.track(() => EventBus.off("gamestate", this.onGameState))
        }

        // Every resource a projectile can hold is released through one idempotent path.
        // Group membership (projectiles / perRoundFx) is not removed here: Phaser groups drop
        // members on their own destroy event, and removing during `Group.clear` would skip siblings.
        this.lifecycle.track(() => this.releaseColliders())
        this.lifecycle.track(() => this.releaseLight())
        this.lifecycle.track(() => this.stopFade())

        // Training shots travel in straight lines. Sweep each completed Arcade step,
        // including substeps in which a thin corner fell between collider checks.
        if (!visualOptions.managedVolley && owner.control && scene.usesBoard === false) {
            const world = scene.physics.world
            const sweep = () => {
                if (!this.active) return
                const hit = owner.control?.wallContact(this.body)
                if (hit) this.onHitWall(hit)
            }
            world.on('worldstep', sweep)
            this.lifecycle.track(() => world.off('worldstep', sweep))
        }

        if (visualOptions.autoPlayVisual) {
            this.playRegisteredVisual(visualOptions.animation)
        }
    }

    protected playRegisteredVisual(config?: EffectAnimationConfig): string | undefined {
        const visual = EffectVisualRegistry.get(this.sprite)
        if (!visual) return undefined

        const animationKey = visual.createAnimation(this, config)
        this.play(animationKey)
        return animationKey
    }

    /** True while the projectile may still deal damage on contact. */
    protected canHit(enemy: Creature): boolean {
        return !this.lifecycle.disposed && this.active && !!enemy?.active && this.scene?.state === "fighting"
    }

    private registerWallCollider() {
        const collider = this.scene?.physics.add.collider(this, this.scene?.walls, () => this.onHitWall())
        if (collider) this.colliders.push(collider)
    }

    private contact() {
        const { prevFrame, position } = this.body
        return flightPosition(this, prevFrame, position)
    }

    private handleOverlap(enemy: Creature) {
        if(this.owner.control&&!this.active)return
        if (!this.canHit(enemy)) return
        if (this.alreadyOverlaped.has(enemy)) return
        if (this.owner.control) {
            const wall = this.owner.control.wallContact(this.body, enemy.body)
            if (wall) {
                this.onHitWall(wall)
                return
            }
            // Every training projectile is consumed on impact, before Arcade's
            // postUpdate. Synchronize its final pose before handing off damage.
            const contact = this.contact()
            this.setPosition(contact.x, contact.y)
        }

        this.alreadyOverlaped.add(enemy)
        const weapon=this.audioWeapon??profile(this.owner).weapon
        const specific=this.techniqueShot==="silver"?"silverHit":this.heroShot?.contact??(this.specialLaunch==="piercingShot"?"piercingHit":this.contactSound())
        during(this.owner,{weapon,victim:enemy,occurrence:this.audioOccurrence,specific,motion:this.stopFlightSound},()=>this.onHit(enemy))
    }

    get flightRemaining(){return this.lifecycle.remaining}
    fire(target: Creature, startX?: number, startY?: number) {
        const fromX = startX ?? this.owner.x
        const fromY = startY ?? this.owner.y
        const angle = Phaser.Math.Angle.Between(fromX, fromY, target.x, target.y)

        return this.fireAtAngle(angle, fromX, fromY,target)
    }

    /**
     * Common launch path for every projectile (targeted shots, volleys and ricochets).
     * A projectile that was already disposed never takes off again, and one launched
     * outside combat is discarded instead of flying into the next round.
     */
    fireAtAngle(angle: number, startX?: number, startY?: number, victim?:Creature): this {
        if (this.lifecycle.disposed || !this.scene || !this.body) return this

        if (this.scene.state !== "fighting") {
            this.destroy()
            return this
        }

        this.startX = startX ?? this.owner.x
        this.startY = startY ?? this.owner.y

        this.setPosition(this.startX, this.startY)
        this.setActive(true).setVisible(true)
        this.setRotation(angle)

        this.scene.physics.velocityFromRotation(angle, this.speed, this.body.velocity)
        this.lifecycle.armFlight(projectileFlightLimitMs(this.speed, this.maxFlightDistance()))
        if(!this.untrackThreat && this.scene.enemyTeam && (this.owner.master??this.owner).team===this.scene.enemyTeam){
            const untrack=CombatThreatRegistry.of(this.scene).track(this.owner,this,()=>this.destroy())
            this.lifecycle.track(untrack)
            if(!this.active)return this
            this.untrackThreat=untrack
        }
        this.audioWeapon=this.launchCue==="arrow" && this.owner.name!=="vania"?"bow":profile(this.owner).weapon??"staff"
        const shot=this.techniqueShot
        if(shot){
            const actor=this.owner.master??this.owner
            const audio=this.scene.audioDirector
            const aimed=victim??this.owner.target
            if(!this.restoringFlight && aimed)audio?.emit(shot==="silver"?"silverShot":"kiLaunch",this,actor,false,aimed)
            this.stopFlightSound=audio?.physical?.follow(shot==="silver"?"silverFlight":"kiFlight",actor,this)
            if(this.stopFlightSound)this.lifecycle.track(this.stopFlightSound)
        }else if(this.individualShot && !this.restoringFlight){
            const weapon=this.audioWeapon
            const cue=this.heroShot?.launch ?? this.specialLaunch ?? (this.contactCue==="orbHit"?"orbLaunch":undefined)
                ?? this.launchSound() ?? (this.launchCue && signature(this.owner.name)?.attack)
                ?? (this.launchCue==="fireball"?"fireball":release(weapon))
            const contactVictim=victim??this.owner.target
            if(arcaneFlights.has(cue)){
                this.stopArcaneFlight?.()
                this.stopArcaneFlight=windup(this.owner,cue,contactVictim,this)
            } else this.scene.audioDirector?.emit(cue,this,this.owner,false,contactVictim)
        }

        return this
    }

    resumeFlight(angle:number,x=this.x,y=this.y,remaining?:number){
        this.restoringFlight=true
        try { this.fireAtAngle(angle,x,y) } finally { this.restoringFlight=false }
        if(remaining!==undefined&&this.active)this.lifecycle.armFlight(remaining)
        return this
    }

    /** Longest straight line inside the visible arena. */
    protected maxFlightDistance(): number {
        return flightDistance(this.scene)
    }

    onHit(target: Creature) {
        this.owner?.onAttackLand(this.damageType, target)
        this.destroy()
    }

    onHitWall(wall?: WallContact) {
        if (!this.lifecycle.claimWallHit()) return
        // The flight ends here even when the sprite lingers in the wall.
        this.untrackThreat?.()
        this.untrackThreat=undefined
        this.stopArcaneFlight?.()
        this.stopArcaneFlight=undefined
        this.stopFlightSound?.()
        this.stopFlightSound=undefined

        if (this.owner.control) {
            const pose = flightPosition(this, this.body.prevFrame, wall?.position ?? this.body.position)
            this.setPosition(pose.x, pose.y)
        }
        const contact = wall?.impact ?? projectileContactPosition(this)
        if(this.techniqueShot==="silver")this.scene.audioDirector?.emit("silverWall",contact,this.owner)
        this.scene?.onHitFx(this.damageType, contact.x, contact.y)
        const sound=this.contactSound()??(this.launchCue==="fireball"?"fireHit":undefined)
        if(sound){
            const source = wall && sound === "orbHit" ? orbWallSound(wall, this.body) : contact
            this.scene?.audioDirector?.emit(sound,source,this.owner)
        }

        if (resolveWallPolicy(this.destroyOnWallHit) === "destroy") {
            this.destroy(true)
            return
        }

        this.stickInWall()
    }

    /** Leaves the projectile lodged in the wall, inert, and fades it out. */
    protected stickInWall() {
        this.setVelocity(0)
        if (this.body) this.body.enable = false
        this.releaseColliders()
        this.releaseLight()
        this.setActive(false)
        // Out of the interceptable projectiles, but still owned by the floor cleanup while it fades.
        this.scene?.projectiles?.remove(this)
        this.scene?.perRoundFx?.add(this)

        this.fadeTween = this.scene?.tweens.add({
            targets: this,
            alpha: 0,
            duration: PROJECTILE_WALL_LINGER_MS,
            ease: "Quad.easeIn",
        })
        this.lifecycle.armLinger(PROJECTILE_WALL_LINGER_MS)
    }

    /** Dynamic light within the scene budget; without a slot the projectile flies unlit. */
    addLightEffect(lightParams: LightParams) {
        if(delegateLight(this,lightParams))return
        // A preset switch may take the light back mid-flight: release tween and listener, keep flying.
        const onRevoked = () => {
            if (this.light === light) this.releaseLight()
        }
        const light = acquireDynamicLight(this.scene, this.x, this.y, lightParams.radius, lightParams.color, lightParams.intensity, onRevoked)
        if (light) {
            this.light = light
            if (shouldAnimateDynamicLights(this.scene)) {
                this.lightTween = this.scene.tweens.add({
                    targets: light,
                    radius: { from: lightParams.minRadius, to: lightParams.maxRadius },
                    intensity: { from: lightParams.minIntensity, to: lightParams.maxIntensity },
                    duration: lightParams.duration,
                    yoyo: lightParams.yoyo ?? true,
                    repeat: lightParams.repeat ?? -1,
                    ease: "Sine.easeInOut",
                })
            }

            this.lightUpdateHandler = () => {
                if (this.active && this.light) {
                    this.light.setPosition(this.x, this.y)
                }
            }
            this.scene.events.on(this.lightUpdateEvent, this.lightUpdateHandler)
        }
    }

    protected releaseColliders() {
        for (const collider of this.colliders) {
            try {
                collider.destroy()
            } catch {}
        }
        this.colliders.length = 0
    }

    protected releaseLight() {
        const scene = this.scene || this.owner?.scene
        if (this.lightUpdateHandler) {
            scene?.events.off(this.lightUpdateEvent, this.lightUpdateHandler)
            this.lightUpdateHandler = undefined
        }
        if (this.lightTween) {
            this.lightTween.stop()
            scene?.tweens.remove(this.lightTween)
            this.lightTween = undefined
        }
        if (this.light) {
            releaseDynamicLight(scene, this.light)
            this.light = undefined
        }
    }

    private stopFade() {
        if (!this.fadeTween) return

        this.fadeTween.stop()
        this.scene?.tweens.remove(this.fadeTween)
        this.fadeTween = undefined
    }

    destroy(fromScene?: boolean): void {
        if (this.lifecycle.disposed) return

        this.lifecycle.dispose()
        this.stopArcaneFlight?.()
        this.stopArcaneFlight=undefined
        this.stopFlightSound?.()
        this.stopFlightSound=undefined
        super.destroy(fromScene)
    }
}
