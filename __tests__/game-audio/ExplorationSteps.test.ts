import {expect,it,vi} from "vitest"
import {generate,tile} from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import {DungeonAudioSources} from "../../src/game/systems/Audio/DungeonAudioSources"
import {DungeonAudio} from "../../src/game/systems/Audio/DungeonAudio"
import {dungeonProfile} from "../../src/game/systems/Audio/DungeonAudioProfiles"

it("preserva os materiais regionais",()=>{
    expect(["dragons-lair","dark-dungeon","infernal-throne","necropolis","forgotten-forest","frozen-cathedral","celestial-temple","abyssal-void"]
        .map(k=>dungeonProfile(k)?.step)).toEqual(["vaultStep","stoneStep","ashStep","cryptStep","wood-step","ice-step","temple-walk","abyss-walk"])
})
it.each(["frozen-cathedral","forgotten-forest","infernal-throne"] as const)("confere a planta de escuta de %s",theme=>{
    const map=generate({theme,size:"small",floor:1,seed:42})
    const sources=new DungeonAudioSources(map,tile,theme)
    expect(map.rooms.length).toBeGreaterThan(0)
    if(theme==="infernal-throne")expect(map.bridges.size).toBeGreaterThan(0)
    for(const k of map.bridges)expect(sources.bridge({x:(k%map.width+.5)*tile,y:(Math.floor(k/map.width)+.5)*tile})).toBe(true)
})
it("prefere o herói, usa a posição oficial e descarta correções, pausas e teleporte no Covil",()=>{
    const map=generate({theme:"dragons-lair",size:"small",floor:1,seed:186})
    expect(map.treasure).toBeDefined()
    const sources=new DungeonAudioSources(map,tile)
    map.bridges.add(0)
    const hero={active:true,visible:true,x:900,y:900,health:1}
    const other={...hero}
    const audio={life:{on:vi.fn(),add:vi.fn()},hero,canHear:()=>true,play:vi.fn(),stopPersistent:vi.fn()}
    // O relógio antes do próximo ambiente mantém o teste restrito aos passos.
    const d=new DungeonAudio({game:{},floor:1,appearance:{theme:"dragons-lair"},combatClock:{nowMs:-1}} as never,audio as never,sources)
    d.tick(false,hero)
    for(const actor of [other,hero]){
        d.walk(actor as never,0,0)
        d.walk(actor as never,30,0)
    }
    d.tick(false,hero)
    expect(audio.play.mock.calls[0].slice(0,3)).toEqual(["bridgeStep",{x:30,y:0},hero])
    const {valid}=audio.play.mock.calls[0][4]
    expect(valid()).toBe(true)
    d.walk(hero as never,300,0)
    expect(valid()).toBe(false)
    d.walk(hero as never,330,0,true)
    d.walk(hero as never,360,0)
    d.tick(false,hero)
    expect(audio.play).toHaveBeenCalledOnce()
    map.bridges.clear()
    d.walk(hero as never,390,0)
    d.tick(false,hero)
    expect(audio.play.mock.calls[1][0]).toBe("vaultStep")
    audio.life.on.mock.calls[0][2]()
    expect(audio.play.mock.calls[1][4].valid()).toBe(false)
})
