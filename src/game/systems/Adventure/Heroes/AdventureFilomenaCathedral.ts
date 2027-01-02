import {lifeTideRegion} from "../../LifeTide/LifeTideRules"
import {training,type Point} from "../AdventureTypes"
import {tile} from "../Dungeon/DungeonGenerator"
import type {DungeonVisibility} from "../Dungeon/DungeonVisibility"
import {floorPath} from "../Dungeon/DungeonFog"

/** Room or connected corridor at cast time, clipped to current sight (never explored memory). */
export class AdventureFilomenaCathedral {
    private readonly cells?:Set<number>
    readonly bounds
    private revision=-1
    constructor(private sight:DungeonVisibility,origin:Point){
        const {geo}=sight,{map}=geo
        const zone=lifeTideRegion(origin,map.rooms,tile,map.width,training.detection,
            (x,y)=>map.free(x,y)&&!geo.closedDoorAt(y*map.width+x))
        this.bounds={left:zone.x,top:zone.y,right:zone.x+zone.width,bottom:zone.y+zone.height}
        if(zone.cells)this.cells=new Set(zone.cells)
    }
    clip(g:Phaser.GameObjects.Graphics){
        const s=this.sight,b=this.bounds
        if(this.revision===s.revision)return
        this.revision=s.revision
        g.clear().fillStyle(0xffffff)
        const path={rect:(x:number,y:number,w:number,h:number)=>g.fillRect(x,y,w,h)}
        for(const k of s.visibleFloors){
            const x=(k%s.geo.map.width)*tile,y=Math.floor(k/s.geo.map.width)*tile
            if(x<b.left||x>=b.right||y<b.top||y>=b.bottom||s.geo.closedDoorAt(k)||this.cells&&!this.cells.has(k))continue
            floorPath(path,s.floorView,k,x,y,tile)
        }
    }
}
