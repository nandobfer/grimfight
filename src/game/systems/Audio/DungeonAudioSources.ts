import type { DungeonLayout } from "../Adventure/Dungeon/DungeonGenerator"
import type { Point } from "./AudioCatalog"

// One bounded neighbourhood per listener; independent of the lighting renderer.
export class DungeonAudioSources {
    private buckets=new Map<number, Point[]>()
    bridge(p:Point){
        return this.map.bridges?.has(Math.floor(p.y/this.tile)*this.map.width+Math.floor(p.x/this.tile))
    }
    constructor(private map:DungeonLayout,private tile:number,theme="dark-dungeon"){
        const add=(p:Point)=>{
            const key=Math.floor(p.x/400)+Math.floor(p.y/400)*1024
            const bucket=this.buckets.get(key)??[]
            bucket.push(p)
            this.buckets.set(key,bucket)
        }
        if(theme==="infernal-throne") for(const cell of map.bridges){
            if([1,-1,map.width,-map.width].some(offset=>map.channels.has(cell+offset)))
                add({x:(cell%map.width+.5)*tile,y:(Math.floor(cell/map.width)+.5)*tile})
        }
        if(theme==="celestial-temple" || theme==="abyssal-void") for(const cell of map.channels??[]){
            const x=cell%map.width,y=Math.floor(cell/map.width)
            for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
                if(!map.free(x+dx,y+dy)) continue
                add({x:(x+dx+.5)*tile,y:(y+dy+.5)*tile})
                break
            }
        }
        for(const r of map.rooms){
            if(theme==="dragons-lair"){
                if(r.role!=="chefe" && r.id!==map.treasure?.room)continue
                // Same free perimeter tiles as the hoards painted by DungeonRig.
                for(let x=r.x-5;x<=r.x+5;x++)for(let y=r.y-5;y<=r.y+5;y++){
                    if((x+y)%3===0 || Math.hypot(x-r.x,y-r.y)>=6 || !map.free(x,y))continue
                    if(!map.free(x-1,y)||!map.free(x+1,y)||!map.free(x,y-1)||!map.free(x,y+1))
                        add({x:(x+.5)*tile,y:(y+.5)*tile})
                }
                continue
            }
            const sign=((map.art^r.id)&1)?1:-1
            let x=r.x
            while(Math.abs(x-r.x)<3 && map.free(x+sign,r.y)) x+=sign
            const p={x:(x+.5)*tile,y:(r.y+.5)*tile}
            add(p)
        }
        for(const link of map.links){
            const cell=link.path[Math.floor(link.path.length/2)]
            if(cell) this.drops.push({x:(cell.x+.5)*tile,y:(cell.y+.5)*tile})
            if(cell && theme==="necropolis")add(this.drops[this.drops.length-1])
        }
        for(const door of map.doors) this.links.push({x:door.x+door.width/2,y:door.y+door.height/2})
    }
    readonly drops:Point[]=[]
    readonly links:Point[]=[]
    private index(p:Point){
        const key=Math.floor(p.x/400)+Math.floor(p.y/400)*1024
        const bucket=this.buckets.get(key)??[]
        bucket.push(p)
        this.buckets.set(key,bucket)
    }
    nearest(center:Point,current:Point|undefined,sees:(p:Point)=>boolean){
        const bx=Math.floor(center.x/400),by=Math.floor(center.y/400)
        let best:Point|undefined, score=385
        for(let y=by-1;y<=by+1;y++) for(let x=bx-1;x<=bx+1;x++){
            const bucket=this.buckets.get(x+y*1024)
            if(bucket) for(const p of bucket){
                const d=Math.hypot(p.x-center.x,p.y-center.y)-(p===current?33:0)
                if(d<score && sees(p)){best=p;score=d}
            }
        }
        return best
    }
}
