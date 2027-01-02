import type { Creature } from "../creature/Creature"
import { holyVisuals } from "./visual/EffectVisualRegistry"

/** Identical frame names in both skins. Never restart the Animator's pending strike. */
export class DivineFervorFx {
    private readonly halo:Phaser.GameObjects.Sprite
    private lit=false
    private frame=-1

    constructor(private readonly actor:Creature){
        const {scene}=actor, visual=holyVisuals.fervor
        this.halo=scene.add.sprite(actor.x,actor.y,visual.textureKey,visual.firstFrame)
        visual.createAnimation(this.halo)
        scene.perRoundFx.add(this.halo)
        scene.events.on("postupdate",this.follow)
        actor.on("animationstart",this.paint)
        actor.on("animationupdate",this.paint)
        this.follow()
    }

    private readonly follow=()=>{
        const u=this.actor
        if(!this.halo.active)return
        const scale=Math.abs(u.scaleX)
        this.halo.setScale(scale/2).setPosition(u.x,u.y-32*scale).setDepth(u.depth-1).setVisible(u.visible)
        this.paint()
    }

    private readonly paint=()=>{
        const u=this.actor
        if(u.name==="remulo")return
        const key=this.lit?"godric_fervor":"godric"
        if(u.texture?.key!==key && u.frame?.name)u.setTexture(key,u.frame.name)
    }

    seek(ms:number,lit:boolean) {
        this.lit=lit
        const tick=Math.floor(ms/50)
        const next=tick<7?tick:7+(tick-7)%20
        if(next!==this.frame && this.halo.active)this.halo.setFrame(`divine-fervor-${this.frame=next}`)
        this.follow()
    }

    destroy(){
        const u=this.actor
        u.scene?.events.off("postupdate",this.follow)
        u.off("animationstart",this.paint)
        u.off("animationupdate",this.paint)
        if(u.scene && u.texture?.key==="godric_fervor")u.setTexture("godric",u.frame.name)
        this.halo.destroy()
    }
}
