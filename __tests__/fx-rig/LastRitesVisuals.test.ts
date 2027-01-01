import {expect,it} from "vitest"
import {readFileSync} from "node:fs"
import {cassioEffects} from "../../assets-src/fx/parts/last-rites"
it.each(cassioEffects)("$id: exported frame count and looping",effect=>{
    const data=JSON.parse(readFileSync(`public/assets/particles/rig/${effect.id}.json`,"utf8"))
    expect(data.clips.play.loop).toBe(["cassio-bolt","last-rites-mark"].includes(effect.id))
    expect(Object.keys(data.frames)).toHaveLength(effect.clip.count)
})
