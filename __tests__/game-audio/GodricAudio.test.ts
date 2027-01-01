import {expect,it} from "vitest"
import {readFileSync} from "node:fs"
import {createHash} from "node:crypto"
import {battle} from "../support/godric"
import {profile} from "../../src/game/systems/Audio/CombatAudioProfiles"
import {sounds} from "../../src/game/systems/Audio/AudioCatalog"
import {DivineFervor} from "../../src/game/objects/StatusEffect/DivineFervor"
it("has three original variants and emits once, identifying the recipient, never on restore",()=>{
    const {u,emit,cast}=battle()
    expect(profile(u)).toMatchObject({weapon:"sword",surface:"metal",flight:false})
    expect(new Set(sounds.divineFervor.files.map(path=>createHash("sha256").update(readFileSync(`public/assets/${path}`)).digest("hex"))).size).toBe(3)
    cast()
    const state=DivineFervor.current(u)!.snapshot()
    u.expireStatusEffects()
    DivineFervor.apply(u,state)
    expect(emit.mock.calls.filter(([key])=>key==="divineFervor")).toEqual([["divineFervor",u,u,false,u]])
})
