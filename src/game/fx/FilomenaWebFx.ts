import type {Creature} from "../creature/Creature"
import {combatNow} from "../systems/CombatClock"
import {silkFx} from "./FilomenaFx"
import {FilomenaCathedralFx} from "./FilomenaCathedralFx"
import type {FilomenaWeb} from "../creature/classes/filomena/FilomenaWeb"

const pulseDuration=220

export class FilomenaWebFx {
    private lines?:Phaser.GameObjects.Graphics
    private readonly marks=new Map<Creature,ReturnType<typeof silkFx>>()
    private readonly pulses:{from:Creature;to:Creature;start:number}[]=[]
    private dirty=true
    private positions=new Map<Creature,number[]>()
    private readonly events
    private cathedral?:FilomenaCathedralFx
    constructor(private owner:Creature,private members:Set<Creature>,private radial:boolean,private web?:FilomenaWeb){
        const scene=owner.scene
        this.events=scene.events
        if(!scene.textures?.exists?.("fx-filomena-mark"))return
        this.lines=scene.add.graphics()
        if(radial&&web&&(scene.usesBoard!==false||scene.cathedralFloor))
            this.cathedral=new FilomenaCathedralFx(scene,web.origin)
        if(!scene.isAdventureReplica)for(const t of members)this.marks.set(t,silkFx(t,"mark"))
        this.events.on("postupdate",this.draw)
        this.draw()
    }
    pulse(from:Creature,to:Creature){
        const replica=this.owner.scene.isAdventureReplica
        if(this.lines&&(from.visible||replica&&!from.active)&&(to.visible||replica&&!to.active))
            this.pulses.push({from,to,start:combatNow(this.owner.scene)})
    }
    get hasPendingPulses(){
        const last=this.pulses[this.pulses.length-1]
        return !!last&&combatNow(this.owner.scene)-last.start<pulseDuration
    }
    remove(t:Creature){
        this.marks.get(t)?.destroy()
        this.marks.delete(t)
        this.positions.delete(t)
        this.dirty=true
    }
    private track=(u:Creature)=>{
        const last=this.positions.get(u)
        if(last&&last[0]===u.x&&last[1]===u.y&&last[2]===u.scaleY&&last[3]===u.depth&&last[4]===Number(u.visible))return
        this.positions.set(u,[u.x,u.y,u.scaleY,u.depth,Number(u.visible)])
        this.dirty=true
    }
    private draw=()=>{
        const g=this.lines,u=this.owner
        if(!g||!u.scene)return
        this.cathedral?.draw(this.web!.remaining,u.visible&&this.members.size>0)
        this.track(u)
        this.members.forEach(this.track)
        if(!this.dirty&&!this.pulses.length)return
        g.clear().setDepth(u.depth-.25)
        this.dirty=false
        if(!u.visible)return
        const now=combatNow(u.scene)
        const y=(t:Creature)=>t.y+(t===u?8:3)*t.scaleY
        let previous:Creature|undefined
        for(const t of this.members){
            if(!t.visible)continue
            if(this.radial){
                g.lineStyle(5,0x400758,.68).lineBetween(u.x,y(u),t.x,y(t))
                g.lineStyle(3,0xd779ff,.96).lineBetween(u.x,y(u),t.x,y(t))
                g.lineStyle(1.4,0xfff6ff,1).lineBetween(u.x,y(u),t.x,y(t))
            }
            if(previous)g.lineStyle(1.3,0xffd8ff,this.radial?.35:.9).lineBetween(previous.x,y(previous),t.x,y(t))
            previous=t
        }
        for(let i=this.pulses.length-1;i>=0;i--){
            const {from,to,start}=this.pulses[i],p=(now-start)/pulseDuration
            if(p>=1||(from.active&&!from.visible)||(to.active&&!to.visible)){this.pulses.splice(i,1);continue}
            const x=from.x+(to.x-from.x)*p,h=y(from)+(y(to)-y(from))*p
            g.lineStyle(1,0xcdff82,.75).lineBetween(from.x,y(from),to.x,y(to))
            g.fillStyle(0xf4ffad).fillCircle(x,h,3*to.scaleY)
        }
    }
    destroy(){
        this.cathedral?.destroy()
        this.cathedral=undefined
        this.events.off("postupdate",this.draw)
        this.lines?.destroy()
        this.lines=undefined
        for(const fx of this.marks.values())fx?.destroy()
        this.marks.clear()
        this.positions.clear()
        this.pulses.length=0
    }
}
