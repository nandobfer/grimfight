import {expect,it} from "vitest"
import {FilomenaCathedralGeometry} from "../../src/game/fx/FilomenaCathedralGeometry"
import {GRAPHICS_PROFILES as profiles} from "../../src/game/systems/Graphics/GraphicsQuality"

it.each([[640,512],[1290,300],[180,960],[64,64]])("sustenta a seda em todo o perímetro %i por %i",(w,h)=>{
    const bounds={left:35,top:40,right:35+w,bottom:40+h}
    for(const origin of [{x:35,y:40},{x:35+w,y:40+h},{x:35+w/2,y:40+h/2}]){
        const make=(profile:typeof profiles.high)=>new FilomenaCathedralGeometry(bounds,origin,profile)
        const s=make(profiles.high),low=make(profiles.low)
        expect(s).toEqual(make(profiles.high))
        expect(low.rim).toEqual(s.rim)
        expect(low.arcs).toEqual(s.arcs)
        expect(low.lace.length).toBeLessThan(make(profiles.normal).lace.length)
        expect(low.glints).toBeLessThan(s.glints)
        for(const x of [35,35+w])for(const y of [40,40+h])expect(s.rim).toContainEqual({x,y})
        for(const path of [...s.arcs,...s.lace]){
            expect(path[0]).not.toEqual(path[path.length-1])
            expect(path.every(p=>p.x>=35&&p.x<=35+w&&p.y>=40&&p.y<=40+h)).toBe(true)
        }
    }
})
