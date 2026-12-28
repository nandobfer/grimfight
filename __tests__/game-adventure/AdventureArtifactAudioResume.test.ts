import {it,expect} from "vitest"
import {iceArena} from "../game-audio/iceArena"
import {AdventureEquipment} from "../../src/game/systems/Adventure/Economy/AdventureEquipment"

it("escudo de sobrevivência não volta após consumo e reentrada",()=>{
    const a=iceArena(), hero=a.hero("reno")
    const gear=new AdventureEquipment({}),list=[{key:"sterak",id:"one"}]
    gear.sync(hero,list)
    hero.health=1
    hero.emit("damage-taken",1,a.enemy)
    expect(hero.shield).toBeGreaterThan(0)
    expect(a.cues()).toEqual(["sterak"])
    gear.sync(hero,[])
    new AdventureEquipment({},gear.consumed).sync(hero,list)
    hero.health=1
    hero.emit("damage-taken",1,a.enemy)
    expect(a.cues()).toEqual(["sterak"])
})

it("consumo do andar sobrevive à reconstrução e retomada",()=>{
    const a=iceArena(), hero=a.hero("reno")
    const list=["talismanofascension","manazane"].map(key=>({key,id:key}))
    const gear=new AdventureEquipment({})
    gear.sync(hero,list)
    hero.emit("adventure-combat-time",1e6)
    hero.emit("cast")
    expect(a.cues()).toEqual(["talismanofascension","manazane"])
    gear.rebuild(hero)
    gear.sync(hero,[])
    new AdventureEquipment({},gear.consumed).sync(hero,list)
    hero.emit("adventure-combat-time",1e6)
    hero.emit("cast")
    expect(a.cues()).toEqual(["talismanofascension","manazane"])
})

it("luvas só soam na troca incremental do conjunto temporário",()=>{
    const a=iceArena(), hero=a.hero("reno")
    const gear=new AdventureEquipment({gloves:()=>[{key:"nashor",id:"g~1"}]})
    const list=[{key:"thiefsgloves",id:"g"}]
    gear.sync(hero,list)
    gear.rebuild(hero)
    expect(a.cues()).toEqual([])
    gear.sync(hero,[])
    gear.sync(hero,list,true)
    gear.sync(hero,list,true)
    expect(a.cues()).toEqual(["thiefsgloves"])
})
