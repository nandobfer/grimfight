import {expect,it} from "vitest"
import {readFileSync} from "node:fs"
import {battle} from "../support/godric"
const atlas=(name:string)=>JSON.parse(readFileSync(`public/assets/spritesheets/characters/${name}-rig.json`,"utf8"))
it("keeps all frames interchangeable and both strikes land on frame five",()=>{
    const plain=atlas("godric"),lit=atlas("godric_fervor")
    expect(lit.animations).toEqual(plain.animations)
    expect(lit.clips).toEqual(plain.clips)
    const {u}=battle()
    for(const facing of ["up","down","left","right"]){
        for(const action of ["attacking1","attacking2","idle","walking","casting"]){
            const key=`${action}_${facing}`
            expect(u.animator.get(`godric-${action}-${facing}`)).toBeTruthy()
            for(const frame of plain.animations[key])expect(lit.frames[frame]).toBeDefined()
            if(action.startsWith("attacking"))expect(lit.clips[key].impactFrame).toBe(5)
        }
    }
})
