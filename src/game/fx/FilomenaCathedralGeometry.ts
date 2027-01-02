import type { Point } from "../systems/Adventure/AdventureTypes"
import type { ArenaBounds } from "../systems/Movement/ArenaBounds"
import { scaleParticleQuantity, type GraphicsProfile } from "../systems/Graphics/GraphicsQuality"

const mix=(a:Point,b:Point,t:number)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t})
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v))

/** A warped orb web. Neighbouring scallops share their exact knots on each spoke. */
export class FilomenaCathedralGeometry {
    readonly hub:Point
    readonly rim:Point[]=[]
    readonly arcs:Point[][]=[]
    readonly lace:Point[][]=[]
    readonly glints:number
    constructor(b:ArenaBounds,origin:Point,profile:GraphicsProfile,seed=275){
        const w=b.right-b.left,h=b.bottom-b.top
        const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
        this.hub={
            x:clamp(origin.x,b.left+w*.16,b.right-w*.16),
            y:clamp(origin.y,b.top+h*.16,b.bottom-h*.16),
        }
        const corners=[{x:b.left,y:b.top},{x:b.right,y:b.top},{x:b.right,y:b.bottom},{x:b.left,y:b.bottom}]
        for(let side=0;side<4;side++){
            const count=clamp(Math.ceil((side%2?h:w)/104),4,12)
            for(let j=0;j<count;j++)
                this.rim.push(mix(corners[side],corners[(side+1)%4],(j?j+.44*(random()-.5):0)/count))
        }
        const n=this.rim.length
        this.glints=scaleParticleQuantity(Math.ceil(n/3),profile)
        const rings=clamp(Math.round(Math.min(w,h)/75),4,9)
        const knots:Point[][]=[]
        for(let r=0;r<rings;r++){
            const row=this.rim.map((p,i)=>mix(this.hub,p,
                Math.pow((r+.73+.14*Math.sin(i*1.7)+.18*(random()-.5))/rings,1.18)))
            knots.push(row)
            for(let i=0;i<n;i++){
                const a=row[i],z=row[(i+1)%n]
                const control=mix(mix(a,z,.4+.2*random()),this.hub,(.32+.32*random())*n**-.5)
                const path=[a]
                for(let j=1;j<6;j++){
                    const t=j/6
                    path.push(mix(mix(a,control,t),mix(control,z,t),t))
                }
                this.arcs.push([...path,z])
            }
        }
        const count=scaleParticleQuantity(n*2,profile)
        for(let j=0;j<count;j++){
            const i=Math.floor(random()*n),next=(i+1)%n
            const r=j%2?rings-1:Math.floor(random()*(rings-1))
            const a=knots[r][i],z=r===rings-1?mix(this.rim[i],this.rim[next],.2+.65*random()):knots[r+1][next]
            this.lace.push([a,mix(mix(a,z,.55),this.hub,.045),z])
        }
    }
}
