import {expect,it} from "vitest"
import {readFileSync} from "node:fs"
import {duel} from "../support/kirido"
const atlas=(name:string)=>JSON.parse(readFileSync(`public/assets/spritesheets/characters/${name}-rig.json`,"utf8"))
it("keeps all frames interchangeable and Eclipse lands on frame five in both attack variants",()=>{
    const plain=atlas("kirido"),lit=atlas("kirido_dual")
    expect(lit.animations).toEqual(plain.animations)
    expect(lit.clips).toEqual(plain.clips)
    expect(readFileSync("public/assets/portraits/kirido-rig.webp").length).toBeGreaterThan(0)
    const {u}=duel()
    for(const facing of ["up","down","left","right"]){
        for(const action of ["attacking1","attacking2","idle","walking","casting"]){
            const key=`${action}_${facing}`
            expect(u.animator.get(`kirido-${action}-${facing}`)).toBeTruthy()
            for(const frame of plain.animations[key])expect(lit.frames[frame]).toBeDefined()
            if(action.startsWith("attacking"))expect(lit.clips[key].impactFrame).toBe(5)
        }
    }
})
