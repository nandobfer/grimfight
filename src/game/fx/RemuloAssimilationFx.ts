import type {Creature} from "../creature/Creature"
import {characterDisplayName} from "../creature/CharacterDisplayName"
import {active,passive} from "../creature/classes/remulo/GeneticMemory"
import {remuloVisuals} from "./visual/EffectVisualRegistry"

export type Essence = {
    id:number; name:string; visual:string; x:number; y:number
    elapsed:number; delay:number
}
const duration=700
export function validEssence(p:Essence){
    return p && Number.isSafeInteger(p.id)&&p.id>0&&(active.includes(p.name)||passive.includes(p.name))&&
        typeof p.visual==="string"&&[p.x,p.y,p.elapsed,p.delay].every(Number.isFinite)&&
        p.delay>=0&&p.elapsed>=0&&p.elapsed<p.delay+duration
}

/** Only the label and silhouette wait for earlier deaths. All souls depart immediately. */
export class RemuloAssimilationFx {
    private readonly orb:Phaser.GameObjects.Sprite
    private readonly echo:Phaser.GameObjects.Sprite
    private readonly pulse:Phaser.GameObjects.Sprite
    private readonly label:Phaser.GameObjects.Text
    private readonly start:number
    constructor(private owner:Creature,private row:Essence){
        const {scene}=owner
        const {x,y,name,visual}=row
        const {orb,splash}=remuloVisuals
        this.start=scene.combatClock.nowMs-row.elapsed
        this.orb=scene.add.sprite(x,y,orb.textureKey,orb.firstFrame)
        this.pulse=scene.add.sprite(x,y,splash.textureKey,splash.firstFrame)
        const frame=`gel_${visual}_${owner.facing}_1`
        this.echo=scene.add.sprite(owner.x,owner.y,owner.texture.key,
            owner.texture.has?.(frame)?frame:`idle_${owner.facing}_0`)
        this.label=scene.add.text(owner.x,owner.y,`Assimilou ${characterDisplayName(name)}`,{
            fontFamily:"sans-serif",fontStyle:"bold",fontSize:"14px",color:"#91fff5",stroke:"#03282f",strokeThickness:3,
        }).setOrigin(.5,1)
        this.paint()
    }
    get elapsed(){return this.owner.scene.combatClock.nowMs-this.start}
    get nextDelay(){return Math.max(0,this.row.delay+duration-this.elapsed)}
    snapshot(){return {...this.row,elapsed:this.elapsed}}
    paint(){
        const u=this.owner,{x,y,delay}=this.row
        const elapsed=this.elapsed, age=elapsed-delay
        if(age>=duration)return false
        const t=Math.min(1,elapsed/300),arc=4*t*(1-t)
        this.pulse.setScale(u.scale*(.5+t)).setAlpha(1-t).setDepth(u.depth+1)
        this.orb.setPosition(x+(u.x-x)*t,y+(u.y-y)*t-arc*24*u.scale)
            .setDepth(u.depth+2).setScale(u.scale*(.6+.4*arc)).setAlpha(1-t*t)
        const fade=Math.min(1,(duration-age)/200)
        this.echo.setPosition(u.x,u.y).setScale(u.scale).setDepth(u.depth+3)
            .setAlpha(age<0 ? 0 : age<150 ? .35 : .85*fade)
        this.label.setPosition(u.x,u.y-u.scale*(42+Math.max(0,age)/50))
            .setDepth(u.depth+4).setAlpha(age<0?0:fade)
        return true
    }
    destroy(){
        this.echo.destroy()
        this.orb.destroy()
        this.pulse.destroy()
        this.label.destroy()
    }
}
