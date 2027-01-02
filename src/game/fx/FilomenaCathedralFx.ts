import type { Game } from "../scenes/Game"
import type { Point } from "../systems/Adventure/AdventureTypes"
import { graphicsProfileOf } from "../systems/Graphics/SceneGraphics"
import { FilomenaCathedralGeometry } from "./FilomenaCathedralGeometry"
import { forms } from "../creature/classes/filomena/FilomenaRules"

const unit=(t:number)=>Math.max(0,Math.min(1,t))
type Graphics=Phaser.GameObjects.Graphics

/** World-space silk. Only the travelling highlights change during the sustained phase. */
export class FilomenaCathedralFx {
    private readonly floor
    private readonly stencil?:Graphics
    private readonly mask?:Phaser.Display.Masks.GeometryMask
    private readonly warp:Graphics
    private readonly weft:Graphics
    private readonly shine:Graphics
    private shape?:FilomenaCathedralGeometry
    private density=-1
    private reach=-1
    private rows=-1
    private last=-1

    constructor(private scene:Game,private origin:Point){
        this.floor=scene.usesBoard===false?scene.cathedralFloor?.(origin):undefined
        this.warp=scene.add.graphics().setDepth(-.36)
        this.weft=scene.add.graphics().setDepth(-.37)
        this.shine=scene.add.graphics().setDepth(-.35)
        if(this.floor){
            this.stencil=scene.make.graphics({x:0,y:0},false)
            this.mask=this.stencil.createGeometryMask()
            for(const layer of [this.warp,this.weft,this.shine])layer.setMask(this.mask)
        }
    }
    draw(remaining:number,visible:boolean){
        const profile=graphicsProfileOf(this.scene)
        if(this.stencil)this.floor?.clip(this.stencil)
        if(this.density!==profile.particles.quantityScale){
            this.density=profile.particles.quantityScale
            this.shape=new FilomenaCathedralGeometry(this.floor?.bounds??this.scene.arenaBounds,this.origin,profile)
            this.rows=this.reach=this.last=-1
        }
        const s=this.shape!
        const age=Math.max(0,forms[3].web-remaining)
        const opacity=visible?unit(remaining/260):0
        this.warp.setAlpha(opacity*(.87+.09*Math.cos(age*.005)))
        this.weft.setAlpha(opacity*unit((remaining-100)/320))
        this.shine.setAlpha(opacity)
        if(!visible||age===this.last)return
        this.last=age
        const reach=1-(1-unit((age+25)/315))**2
        const {hub,rim}=s
        if(this.reach!==reach){
            this.reach=reach
            const g=this.warp.clear()
            const x=hub.x+(this.origin.x-hub.x)*(1-reach),y=hub.y+(this.origin.y-hub.y)*(1-reach)
            for(const shadow of [true,false]){
                g.lineStyle(shadow?3.8:1.55,shadow?0x310e51:0xffedff,shadow?.54:.84)
                for(const p of rim)g.lineBetween(x,y,x+(p.x-x)*reach,y+(p.y-y)*reach)
            }
            if(reach===1){
                g.lineStyle(2,0xffdbff,.75).lineBetween(this.origin.x,this.origin.y,hub.x,hub.y)
                for(const p of rim)g.fillStyle(0xfffaff,.9).fillCircle(p.x,p.y,2.3)
            }
        }
        const rows=Math.ceil(unit((age-90)/410)*s.arcs.length)
        if(rows!==this.rows){
            this.rows=rows
            const g=this.weft.clear()
            for(let i=0;i<rows;i++){
                const path=s.arcs[i],knot=path[0]
                g.lineStyle(3,0x350951,.4).strokePoints(path)
                g.lineStyle(1.25,i%3?0xe4adff:0xfffaff,.74).strokePoints(path)
                g.fillStyle(0xfff4ff,.86).fillCircle(knot.x,knot.y,i%4?1.25:2)
            }
            if(rows===s.arcs.length){
                g.lineStyle(1,0xe8afff,.46)
                for(const line of s.lace)g.strokePoints(line)
            }
        }
        const g=this.shine.clear()
        if(age<500){
            const flash=unit((500-age)/210)
            for(const p of rim){
                const x=p.x*reach+(hub.x*reach+this.origin.x*(1-reach))*(1-reach)
                const y=p.y*reach+(hub.y*reach+this.origin.y*(1-reach))*(1-reach)
                g.fillStyle(0xd066ff,.34*flash).fillCircle(x,y,8)
                g.fillStyle(0xffffff,flash).fillCircle(x,y,3)
            }
        }else for(let i=0;i<s.glints;i++){
            const p=rim[Math.floor(i*rim.length/s.glints)]
            const t=(age/1760+i*.618)%1,light=Math.sin(t*Math.PI)
            const x=hub.x+(p.x-hub.x)*t,y=hub.y+(p.y-hub.y)*t
            g.fillStyle(0xcd77ff,.24*light).fillCircle(x,y,6)
            g.lineStyle(1.2,0xffffff,light).lineBetween(x-4,y,x+4,y).lineBetween(x,y-4,x,y+4)
            g.fillStyle(0xffffff,light).fillCircle(x,y,1.7)
        }
    }
    destroy(){
        this.warp.destroy()
        this.weft.destroy()
        this.shine.destroy()
        this.mask?.destroy()
        this.stencil?.destroy()
    }
}
