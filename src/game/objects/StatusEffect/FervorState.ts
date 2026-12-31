export const fervor = { prayer:350, duration:4000, speed:.6, ratio:1 } as const
export type FervorState = { phase:"prayer"|"active"; remaining:number }

export function replicaFervor(rows:[number,FervorState][]|undefined,index:number,eligible:boolean){
    if(!eligible || !Array.isArray(rows))return
    const state=rows.find(row=>Array.isArray(row) && row[0]===index)?.[1]
    return state && validFervor(state)?state.phase:undefined
}

export function validFervor(s:FervorState) {
    return !!s && Number.isFinite(s.remaining) && s.remaining>0 &&
        (s.phase==="prayer" ? s.remaining<=fervor.prayer : s.phase==="active" && s.remaining<=fervor.duration)
}
