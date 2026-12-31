import {expect,it} from "vitest"
import {bishop} from "../../assets-src/creatures/godric/godric.skin"
it.each(["godric","godric_fervor"])("%s has articulated arms, a fixed pivot and attack follow-through",name=>{
    const {rig,skin,poses}=bishop(name)
    expect(skin.clips.map(c=>c.frames.length)).toEqual([4,9,8,6,7])
    for(const view of ["front","back","side"] as const){
        expect(rig.joints[view].root).toEqual({x:32,y:56})
        for(const p of Object.values(poses)){
            const pose=p.views![view]!
            for(const [bone,side] of [["sleeveL",-1],["sleeveR",1]] as const){
                const arm=pose[bone],sword=pose.sword
                const rad=(deg:number)=>deg*Math.PI/180
                const hand=rig.joints[view][bone].x+arm.x!-12*arm.sy!*Math.sin(rad(arm.rot!))
                expect(hand).toBeCloseTo(32+sword.x!-side*3*Math.sin(rad(sword.rot!)))
            }
        }
        for(const a of ["attacking1","attacking2"]){
            const frames=skin.clips.find(c=>c.action===a)!.frames
            expect(frames.findIndex(f=>f.impact)).toBe(4)
            expect(poses[frames.at(-1)!.pose].views![view]!.sword).not.toEqual(poses.idle0.views![view]!.sword)
        }
    }
})
