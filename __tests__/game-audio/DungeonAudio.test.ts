import {it,expect,vi} from "vitest"
import {DungeonAudio} from "../../src/game/systems/Audio/DungeonAudio"
import {DungeonAudioSources} from "../../src/game/systems/Audio/DungeonAudioSources"
import {generate,tile,world} from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import {bossPlan} from "../../src/game/systems/Adventure/Expedition/AdventureBossPlan"
import type {Game} from "../../src/game/scenes/Game"
import type {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"

it("descarta carga antiga, acompanha passos e muda da Catedral para a Floresta",()=>{
    const actor={active:true,visible:true,moving:true,x:0,y:0,health:1}
    const game={appearance:{theme:"frozen-cathedral"},combatClock:{nowMs:0},game:{},playerTeam:{getChildren:()=>[actor]}}
    const audio={life:{on:vi.fn(),add:vi.fn()},dungeonMetric:vi.fn(),layer:vi.fn(),play:vi.fn(),stopPersistent:vi.fn(),canHear:()=>true,
        audible:()=>true,leaveForestTheme:vi.fn()}
    const d=new DungeonAudio(game as unknown as Game,audio as unknown as AudioDirector)
    d.tick(true,actor)
    actor.x=30
    d.tick(true,actor)
    expect(audio.play.mock.calls[0][0]).toBe("ice-step")
    game.appearance.theme="forgotten-forest"
    d.tick(false,actor)
    audio.layer.mock.calls[0][4]()
    expect(audio.layer.mock.calls[0][5]()).toBe(false)
    expect(audio.stopPersistent).toHaveBeenCalledWith("ice-bed")
    expect(audio.dungeonMetric).not.toHaveBeenCalledWith("ice_active")
    expect(audio.layer.mock.calls.slice(-2).map(c=>c[0])).toEqual(["wood-bed","wood-near"])
})

it("mede carga desde a habilitação e conta apenas persistências que sobrevivem à limpeza",()=>{
    const clock=vi.spyOn(performance,"now").mockReturnValue(0)
    try{
        const game={appearance:{theme:"forgotten-forest"},combatClock:{nowMs:0},game:{}}
        const web={key:"web-hold",stop:vi.fn()}
        const root={key:"root-hold",stop:vi.fn()}
        const voices=new Set([web,root,{key:"wood-step",stop:vi.fn()}])
        const audio={life:{on:vi.fn(),add:vi.fn()},dungeonMetric:vi.fn(),layer:vi.fn(),stopPersistent:vi.fn(),
            play:vi.fn(),audible:vi.fn(()=>false),mixer:{voices},leaveForestTheme:()=>voices.delete(web)}
        const d=new DungeonAudio(game as unknown as Game,audio as unknown as AudioDirector)
        d.tick(false,{x:0,y:0})
        game.combatClock.nowMs=120000
        clock.mockReturnValue(120000)
        audio.audible.mockReturnValue(true)
        d.tick(false,{x:0,y:0})
        clock.mockReturnValue(120007)
        audio.layer.mock.calls.filter(c=>c[0]==="wood-bed").at(-1)![4]()
        expect(audio.dungeonMetric).toHaveBeenCalledWith("wood_ms",7)
        d.close()
        expect(audio.dungeonMetric).toHaveBeenCalledWith("wood_residual",1)
        expect(root.stop).toHaveBeenCalledOnce()
    }finally{clock.mockRestore()}
})

it("seleciona fogo estável perto da entrada e rejeita pontos invisíveis",()=>{
    const config={size:"small",theme:"dark-dungeon",seed:42,floor:1} as const
    const map=generate(config)
    const sources=new DungeonAudioSources(map,tile)
    const p=world(map.room("entrada"))
    const fire=sources.nearest(p,undefined,()=>true)!
    expect(fire).toBeDefined()
    expect(sources.nearest(p,fire,()=>true)).toBe(fire)
    expect(sources.nearest(p,fire,()=>false)).toBeUndefined()
    const plans=[42,105].map(seed=>bossPlan({...config,seed}))
    expect(plans.every(p=>p.monster==="skeleton_king")).toBe(true)
    expect(plans[0].attacks).toEqual(expect.arrayContaining(["royal-execution","royal-strike","royal-decree"]))
    expect(plans[1].attacks).toContain("unholy-grave")
})

it.each([false,true])("presença exige inimigo revelado: visível %s",visible=>{
    const config={size:"small",theme:"dark-dungeon",seed:42,floor:1} as const
    const map=generate(config),p=world(map.room("entrada"))
    const enemy={...p,active:true,visible,health:100}
    const game={appearance:config,combatClock:{nowMs:0},game:{},enemyTeam:{getChildren:()=>[enemy]}}
    const audio={life:{on:vi.fn(),add:vi.fn()},dungeonMetric:vi.fn(),layer:vi.fn(),play:vi.fn(),sees:()=>true,canHear:()=>true}
    const d=new DungeonAudio(game as unknown as Game,audio as unknown as AudioDirector,new DungeonAudioSources(map,tile))
    for(let i=0;i<4;i++){
        d.tick(false,p)
        game.combatClock.nowMs+=15000
    }
    expect(audio.play.mock.calls.some(c=>c[0]==="presence")).toBe(visible)
})

it("alterna confronto e exploração, encerra uma vez e mede a voz realmente iniciada",()=>{
    const game={appearance:{theme:"dark-dungeon"},combatClock:{nowMs:0},game:{}}
    const audio={life:{on:vi.fn(),add:vi.fn()},dungeonMetric:vi.fn(),layer:vi.fn(),play:vi.fn(),stopPersistent:vi.fn()}
    const controller=new DungeonAudio(game as unknown as Game,audio as unknown as AudioDirector)
    const tick=(battle=false)=>{
        game.combatClock.nowMs+=120
        controller.tick(battle,{x:0,y:0})
    }
    tick()
    expect(audio.dungeonMetric.mock.calls).toEqual([["dungeon_entries"]])
    audio.layer.mock.calls[0][4]()
    tick(true)
    expect(audio.layer.mock.calls.at(-1)?.[0]).toBe("tension")
    for(let i=0;i<10;i++) tick()
    expect(audio.layer.mock.calls.at(-1)?.[0]).toBe("embers")
    game.appearance.theme="necropolis"
    tick();tick()
    expect(audio.dungeonMetric.mock.calls).toEqual([["dungeon_entries"],["dungeon_active"],["dungeon_exits"],["necropole_entries"]])
    expect(audio.layer.mock.calls.at(-2)?.[0]).toBe("cryptAir")
})
