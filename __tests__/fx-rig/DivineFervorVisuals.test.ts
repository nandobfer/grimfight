import {expect,it} from "vitest"
import {readFileSync} from "node:fs"
import {compose} from "../../scripts/fx-rig/compose"
import {divineFervor as rig} from "../../assets-src/fx/divine-fervor/divine-fervor.fx"
it("packs the beam and the looping halo with a common anchor",()=>{
    const data=JSON.parse(readFileSync("public/assets/particles/rig/divine-fervor.json","utf8"))
    expect(data.meta.anchor).toEqual(rig.anchor)
    for(let i=0;i<rig.clip.count;i++){
        const {spriteSourceSize:f,sourceSize:s}=data.frames[`divine-fervor-${i}`]
        expect(f.x+f.w).toBeLessThanOrEqual(s.w)
        expect(f.y+f.h).toBeLessThanOrEqual(s.h)
        expect(compose(rig,i)).toEqual(compose(rig,i))
    }
})
