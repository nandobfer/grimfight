import {it,expect} from "vitest"
import {readFileSync} from "node:fs"
import {forms} from "../../src/game/creature/classes/filomena/FilomenaRules"
const atlas=(name:string)=>JSON.parse(readFileSync(`public/assets/spritesheets/characters/${name}-rig.json`,"utf8"))
it("mantém pivô, fase e impacto nas três metamorfoses",()=>{
    const base=atlas("filomena")
    expect(readFileSync("public/assets/portraits/filomena-rig.webp").length).toBeGreaterThan(0)
    for(const {key} of forms.slice(1)){
        const next=atlas(key)
        expect(next.animations).toEqual(base.animations)
        expect(next.clips).toEqual(base.clips)
        for(const frame of Object.keys(base.frames))expect(next.frames[frame].sourceSize).toEqual(base.frames[frame].sourceSize)
    }
})
