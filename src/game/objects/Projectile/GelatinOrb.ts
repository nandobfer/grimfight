import type {Creature} from "../../creature/Creature"
import {remuloVisuals} from "../../fx/visual/EffectVisualRegistry"
import {Projectile} from "./Projectile"

export function gelGeometry(size:number){
    const scale=64/size,radius=5/scale
    return {scale,radius,offset:size/2-radius}
}

export class GelatinOrb extends Projectile{
    override speed=300
    override destroyOnWallHit=true
    constructor(owner:Creature,readonly intendedTarget:Creature){
        super(owner.scene,owner.x,owner.y,owner,remuloVisuals.orb.textureKey,"normal")
        const {scale,radius,offset}=gelGeometry(this.width)
        this.setScale(scale).setCircle(radius,offset,offset)
        this.play(remuloVisuals.orb.createAnimation(this))
    }
    protected override canHit(t:Creature){
        return t===this.intendedTarget && super.canHit(t) && t.canBeTargeted && !t.isInvulnerable
    }
    override onHit(t:Creature){
        if(!this.canHit(t))return
        const v=remuloVisuals.splash
        const splash=this.scene.add.sprite(this.x,this.y,v.textureKey,v.firstFrame).setDepth(this.depth).setRotation(this.rotation)
        const release=this.scene.onRoundDispose(()=>splash.destroy())
        splash.once("destroy",release).once("animationcomplete",()=>splash.destroy()).play(v.createAnimation(splash))
        super.onHit(t)
    }
}
