import {expect,it,vi} from "vitest"
import {DungeonAudio} from "../../src/game/systems/Audio/DungeonAudio"
import {DungeonAudioSources} from "../../src/game/systems/Audio/DungeonAudioSources"
import {generate,tile,world} from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import type {Game} from "../../src/game/scenes/Game"
import type {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"
import type {Creature} from "../../src/game/creature/Creature"

it.each([["celestial-temple","temple",6910],["abyssal-void","abyss",4788]] as const)("%s: entrada, caminhada, visibilidade e saída",(theme,id,seed)=>{
    const map=generate({size:"small",theme,seed,floor:1})
    const sources=new DungeonAudioSources(map,tile), p=world(map.room("entrada"))
    const source=sources.nearest(p,undefined,()=>true)
    expect(source).toBeDefined()
    expect(sources.nearest(p,source,()=>false)).toBeUndefined()
    const enemy={active:true,health:10,...p,visible:false}
    const game={appearance:{theme:String(theme)},combatClock:{nowMs:0},game:{},enemyTeam:{getChildren:()=>[enemy]}}
    const hero={...enemy,visible:true} as unknown as Creature
    const audio={hero,life:{add:vi.fn(),on:vi.fn()},layer:vi.fn(),play:vi.fn(),canHear:()=>true,sees:()=>true,
        stopPersistent:vi.fn(),dungeonMetric:vi.fn(),invalidateTheme:vi.fn()}
    const d=new DungeonAudio(game as unknown as Game,audio as unknown as AudioDirector,sources)
    const tick=(battle=false)=>{game.combatClock.nowMs+=15000;d.tick(battle,p)}
    tick()
    expect(audio.layer.mock.calls.map(c=>c[1])).toEqual([id+"-air",id+"-near"])
    const start=audio.layer.mock.calls[0][4]
    start();start()
    d.walk(hero,p.x,p.y)
    d.walk(hero,p.x+200,p.y)
    tick()
    expect(audio.play.mock.calls.some(c=>c[0]===id+"-walk")).toBe(false)
    d.walk(hero,p.x+230,p.y)
    tick();tick()
    expect(audio.play.mock.calls.filter(c=>c[0]===id+"-walk")).toHaveLength(1)
    expect(audio.play.mock.calls.some(c=>c[0]===id+"-approach")).toBe(false)
    enemy.visible=true
    tick();tick();tick(true)
    expect(audio.play.mock.calls.at(-1)?.[0]).toBe(id+"-approach")
    expect(audio.layer.mock.calls.at(-1)?.[1]).toBe(id+"-fight")
    tick();tick()
    expect(audio.layer.mock.calls.at(-1)?.[1]).toBe(id+"-near")
    game.appearance.theme="dark-dungeon"
    tick();start()
    expect(audio.layer.mock.calls.at(-2)?.[1]).toBe("cavern")
    expect(audio.dungeonMetric.mock.calls.filter(c=>c[0]===id+"_active")).toHaveLength(1)
    expect(audio.dungeonMetric).toHaveBeenCalledWith(id+"_exits")
    d.close()
})
