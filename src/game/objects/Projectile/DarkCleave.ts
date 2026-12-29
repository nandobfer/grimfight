import { during } from "../../systems/Audio/CombatAudio"
import Phaser from "phaser"
import type { Creature } from "../../creature/Creature"
import { calculateCloverDarkCleaveDamage, CLOVER_DARK_CLEAVE_SPEED, doesCloverDarkCleaveSegmentHit, getCloverWallContact, type CloverPoint, type CloverWallBounds } from "../../creature/classes/CloverDarkCleave"
import type { Game } from "../../scenes/Game"
import { Projectile } from "./Projectile"
import { necromancyVisuals } from "../../fx/visual/EffectVisualRegistry"
import { configureDarkCleave } from "../../fx/DarkCleaveCombatGeometry"

const safetyLifetime = 10000

export class DarkCleave extends Projectile {
    override speed = CLOVER_DARK_CLEAVE_SPEED
    override destroyOnWallHit = true
    private previous: CloverPoint
    private readonly walls: CloverWallBounds[]
    readonly multiplier: number
    private lifespan?: Phaser.Time.TimerEvent
    private readonly stopSlash = () => this.destroy()

    constructor(scene: Game, owner: Creature, origin: CloverPoint, angle: number, multiplier: number, hit?:Creature[]) {
        super(scene, origin.x, origin.y, owner, necromancyVisuals.cleave.textureKey, "dark", { flipX: false, autoPlayVisual: true })
        // Clip swept movement against walls before resolving enemy hits.
        for (const collider of this.colliders) collider.destroy()
        this.colliders.length = 0
        this.previous = { ...origin }
        this.multiplier = multiplier
        for(const enemy of hit??[])this.alreadyOverlaped.add(enemy)
        this.walls = owner.control?[]:scene.walls.getChildren().map((wall) => {
            const body = (wall as Phaser.Physics.Arcade.Sprite).body as Phaser.Physics.Arcade.StaticBody
            return { left: body.left, right: body.right, top: body.top, bottom: body.bottom }
        })
        configureDarkCleave(this)
        this.setRotation(angle)
        this.resetPipeline()
        this.setActive(true).setVisible(true)
        this.body.setVelocity(Math.cos(angle) * this.speed, Math.sin(angle) * this.speed)
        scene.perRoundFx.add(this)
        scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.sweep, this)
        scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.stopSlash)
        owner.once("died", this.stopSlash)
        owner.once("destroy", this.stopSlash)
        // Safety only: normal lifetime ends on the arena walls.
        this.lifespan = scene.time.delayedCall(safetyLifetime, this.stopSlash)
        if(!hit && owner.target)scene.audioDirector?.emit("cleaveCast",origin,owner,false,owner.target)
        const stop=this.stopFlightSound=scene.audioDirector?.physical?.follow("cleaveWave",owner,this)
        if(stop)this.lifecycle.track(stop)
        this.sweep()
    }

    private sweep(): void {
        if (!this.active || this.scene.state !== "fighting" || !this.owner.active) {
            this.destroy()
            return
        }
        const end = { x: this.x, y: this.y }
        const cos = Math.abs(Math.cos(this.rotation))
        const sin = Math.abs(Math.sin(this.rotation))
        let contact = 1
        let hitWall = false
        if(this.owner.control){
            const w=cos*10+sin*32,h=sin*10+cos*32
            const hit=this.owner.control.wallContact({prev:{x:this.previous.x-w,y:this.previous.y-h},position:{x:end.x-w,y:end.y-h},width:w*2,height:h*2})
            if(hit){end.x=hit.position.x+w;end.y=hit.position.y+h;hitWall=true}
        }
        for (const wall of this.walls) {
            const hit = getCloverWallContact(this.previous, end, wall, cos * 10 + sin * 32, sin * 10 + cos * 32)
            if (hit !== undefined && hit <= contact) {
                contact = hit
                hitWall = true
            }
        }
        end.x = this.previous.x + (end.x - this.previous.x) * contact
        end.y = this.previous.y + (end.y - this.previous.y) * contact
        const team = this.owner.getEnemyTeam()
        const check = (enemy: Creature) => {
            if (!this.active || !enemy.active || !enemy.canBeTargeted || this.alreadyOverlaped.has(enemy)) return
            const point = { x: enemy.x, y: enemy.y - 14 }
            if (!doesCloverDarkCleaveSegmentHit(point, this.previous, end)) return
            if(this.owner.control?.clearLine(this.previous,point)===false)return
            if (this.walls.some((wall) => getCloverWallContact(this.previous, point, wall) !== undefined)) return
            this.alreadyOverlaped.add(enemy)
            this.onHit(enemy)
        }
        for (const enemy of team.getChildren()) check(enemy)
        if (team.minions) for (const enemy of team.minions.getChildren()) check(enemy)
        this.previous.x = end.x
        this.previous.y = end.y
        if (hitWall && this.active) {
            this.setPosition(end.x, end.y)
            this.scene.audioDirector?.emit("cleaveBreak",end,this.owner)
            this.destroy()
        }
    }

    override onHit(target: Creature): void {
        const damage = this.owner.calculateDamage(calculateCloverDarkCleaveDamage(this.owner.attackDamage, this.multiplier))
        during(this.owner,{victim:target,specific:"cleaveCut",occurrence:this,motion:this.flightSound},()=>target.takeDamage(damage.value, this.owner, "dark", damage.crit, true, "Dark Cleave"))
        this.owner.onHit(target)
    }

    override destroy(fromScene?: boolean): void {
        if (!this.scene) return
        this.scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.sweep, this)
        this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.stopSlash)
        this.owner.off("died", this.stopSlash)
        this.owner.off("destroy", this.stopSlash)
        this.lifespan?.remove(false)
        this.lifespan = undefined
        super.destroy(fromScene)
    }
}
