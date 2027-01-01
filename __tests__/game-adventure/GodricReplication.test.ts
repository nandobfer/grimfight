import {expect,it} from "vitest"
import {replicaFervor,type FervorState} from "../../src/game/objects/StatusEffect/FervorState"
it("replaces replica state on full sync and clears absent, stale or invalid phases",()=>{
    const rows:[number,FervorState][]=[[5,{phase:"active",remaining:2100}],[3,{phase:"prayer",remaining:100}]]
    expect(replicaFervor(rows,5,true)).toBe("active")
    expect(replicaFervor(structuredClone(rows),3,true)).toBe("prayer")
    expect(replicaFervor(rows,5,false)).toBeUndefined()
    expect(replicaFervor(rows,0,true)).toBeUndefined()
    expect(replicaFervor(undefined,3,true)).toBeUndefined()
    rows[0][1].remaining=Infinity
    expect(replicaFervor(rows,5,true)).toBeUndefined()
})
