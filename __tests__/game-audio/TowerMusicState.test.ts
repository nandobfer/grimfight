import {afterEach,expect,it,vi} from "vitest"
import {TowerMusicState} from "../../src/game/systems/Audio/TowerMusicState"
import {bossMusic,music} from "../../src/game/systems/Audio/MusicCatalog"

afterEach(()=>vi.unstubAllGlobals())
it("continua por partida e rejeita resultados, cursores inválidos e revisões antigas",()=>{
    let saved=""
    vi.stubGlobal("localStorage",{getItem:()=>saved,setItem:(_:string,data:string)=>saved=data})
    const state=new TowerMusicState("one")
    expect(state.combat()).toBe("tower")
    expect(state.combat("slime")).toBe("lastStand")
    expect(bossMusic("lich",new Map([["lich","grimfight"]]))).toBe("grimfight")
    state.played("tower")
    state.region.played("sepulchre")
    state.region.leave()
    state.remember("sepulchre",7)
    state.remember("tower",14)
    state.remember("snow",7)
    expect(state.combat("ancient_ent")).toBe("lastStand")
    expect(state.combat("skeleton_king")).toBe("king")
    state.remember("tower",Infinity)
    state.remember("ascent",2)
    state.save()
    expect(saved).not.toContain("ascent")
    expect(new TowerMusicState("one").combat()).toBe("steel")
    expect(new TowerMusicState("one").region.preferred).toBe("condemned")
    expect(new TowerMusicState("one").cursor("sepulchre")).toBe(7)
    expect(new TowerMusicState("two").region.preferred).toBe("sepulchre")
    expect(new TowerMusicState("one").cursor("tower")).toBe(14)
    expect(new TowerMusicState("one").cursor("snow")).toBe(7)
    expect(new TowerMusicState("two").cursor("tower")).toBe(0)
    saved=saved.replace(music.tower.master,"old")
    expect(new TowerMusicState("one").cursor("tower")).toBe(0)
})
