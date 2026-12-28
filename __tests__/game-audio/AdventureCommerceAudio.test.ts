import { expect, it, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (o,k) => k === "default" ? runtime : k in o ? Reflect.get(o,k) : Reflect.get(runtime,k), has: () => true,
}))
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { AdventureEconomy, type Action, type Receipt } from "../../src/game/systems/Adventure/Economy/AdventureEconomy"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { AdventureEconomyReplication } from "../../src/game/systems/Adventure/Multiplayer/AdventureEconomyReplication"
import { AdventureInventoryHud } from "../../src/game/ui/Adventure/AdventureInventoryHud"
import { flightDuration } from "../../src/game/ui/Inventory/InventoryPanel"
import { EventBus } from "../../src/game/tools/EventBus"

it("a autoridade diferencia compra, receita, equipamento de NPC, recusa e soltura", () => {
    const loot = new AdventureLoot({size:"medium",floor:1,seed:42,theme:"dark-dungeon"},ItemRegistry)
    const a = new AdventureEconomy(loot,new Map(),["a"])
    const p = a.players.get("a")!, npc = {equipped:[] as typeof p.equipped}
    const access = {position:{x:12,y:13},near:()=>true,place:()=>({x:12,y:13}),companion:()=>npc}
    let seq=0
    function run(op:Action["op"], id:string, target?:string) {
        const receipt:Receipt={}
        a.run("a",++seq,{op,id,target},access,receipt)
        return receipt
    }
    run("use","shop")
    const offer=a.market.offers[0], rev=a.revision
    expect(run("buy",offer.id).trade?.outcome).toBe("refused")
    expect(a.revision).toBe(rev)
    p.gold=offer.price
    const sale=run("buy",offer.id)
    expect(sale.trade).toEqual({outcome:"buy",seq:sale.purchase?.seq,key:offer.key})
    expect(run("sell",sale.purchase!.id).trade?.outcome).toBe("sell")
    p.inventory.push({id:"i100",key:"bow"},{id:"i101",key:"sword"})
    expect(run("equip","i100","npc").trade?.outcome).toBe("equip")
    expect(run("equip","i101","npc").trade?.outcome).toBe("refused")
    const confirmation:Receipt={}
    a.run("a",++seq,{op:"combine",id:"i101",other:"i100",target:"npc"},access,confirmation)
    expect(confirmation.trade?.outcome).toBe("combine")
    const item=npc.equipped[0]
    expect(run("remove",item.id,"npc").trade?.outcome).toBe("remove")
    expect(run("drop",item.id).placed).toBe(a.market.ground.at(-1)?.id)
    p.inventory.push({id:"i102",key:"bow"},{id:"i103",key:"sword"})
    expect(run("equip","i102").trade?.outcome).toBe("equip")
    expect(run("equip","i103").trade?.outcome).toBe("combine")
})

it("correlaciona pedidos simultâneos e ignora duplicata, estado antigo, outro jogador e reconexão", () => {
    const commerce = {report:vi.fn(),touch:vi.fn(),duplicate:vi.fn()}
    const local = {unit:{active:true,stopMoving:vi.fn(),attributes:{damage:{reset:vi.fn()},power:{reset:vi.fn()}}},
        controller:{clearInput:vi.fn()},encounter:{phase:"playing",playerId:"a"}}
    const guest = Object.assign(Object.create(AdventureEconomyReplication.prototype),{
        local,world:{sync:vi.fn()},counter:0,clear:vi.fn(),session:{send:vi.fn()},config:{floor:1},
        game:{audioDirector:{commerce,play:vi.fn()}},
    })
    const receive=(seq:number,revision:number,outcome:string,full=false,playerId="a")=>{
        const packet={wallet:{playerId,gold:0},seq,revision,full,panel:"shop",stats:{},market:{ground:[]},
            trade:{seq,outcome,key:"bow"}}
        guest.receive("host","economy-state",packet)
    }
    receive(0,1,"buy",true)
    const buy=()=>guest.request({op:"buy",id:"offer"})
    buy()
    buy()
    receive(1,2,"buy",false,"b")
    expect(commerce.report).not.toHaveBeenCalled()
    const view = vi.fn()
    EventBus.once("adventure-economy", view)
    receive(1,2,"buy")
    expect(commerce.report).toHaveBeenCalledOnce()
    expect(commerce.touch).not.toHaveBeenCalled()
    const arrival = view.mock.calls[0][0].arrival
    const ghost = {setTexture:vi.fn().mockReturnThis(),setPosition:vi.fn().mockReturnThis(),
        setDisplaySize:vi.fn().mockReturnThis(),setVisible:vi.fn().mockReturnThis()}
    const hud = Object.assign(Object.create(AdventureInventoryHud.prototype), {ghost,lid:{land:vi.fn()}})
    hud.fly("bow",{x:0,y:0},{x:25,y:30},arrival)
    hud.advanceFlight(flightDuration-1)
    expect(commerce.touch).not.toHaveBeenCalled()
    hud.advanceFlight(1)
    expect(ghost.setPosition).toHaveBeenLastCalledWith(25,30)
    expect(commerce.touch.mock.calls).toEqual([["land","bow"]])
    hud.advanceFlight(1)
    expect(commerce.touch).toHaveBeenCalledOnce()
    receive(1,2,"buy")
    expect(commerce.duplicate).toHaveBeenCalledTimes(1)
    receive(2,2,"refused")
    receive(1,1,"buy")
    buy()
    receive(3,3,"buy",true)
    receive(3,4,"buy")
    expect(commerce.report.mock.calls.map(([k])=>k)).toEqual(["buy","refused"])
    expect(guest.current.trade).toBeUndefined()
    const packet = {wallet:{playerId:"a",gold:0},seq:3,revision:5,panel:"shop",stats:{},placed:"drop:1",
        market:{ground:[{kind:"item",id:"drop:1",item:{key:"sword"},x:22,y:36}]}}
    commerce.touch.mockClear()
    guest.receive("host","economy-state",structuredClone(packet))
    guest.receive("host","economy-state",structuredClone(packet))
    expect(commerce.touch.mock.calls).toEqual([["land","sword",{x:22,y:36}]])
    buy()
    EventBus.once("adventure-economy", view)
    receive(4,6,"buy")
    hud.fly("bow",{x:0,y:0},{x:25,y:30},view.mock.calls[1][0].arrival)
    hud.advanceFlight(20)
    hud.stopFlight()
    hud.advanceFlight(flightDuration)
    expect(commerce.touch).toHaveBeenCalledOnce()
    expect(commerce.report.mock.calls.map(([k])=>k)).toEqual(["buy","refused","buy"])
})

it("novo clique encerra a troca já aplicada uma única vez antes do fim do voo", () => {
    const ghost = {setTexture:vi.fn().mockReturnThis(),setPosition:vi.fn().mockReturnThis(),
        setDisplaySize:vi.fn().mockReturnThis(),setVisible:vi.fn().mockReturnThis()}
    const hud = Object.assign(Object.create(AdventureInventoryHud.prototype), {
        ghost, lid:{land:vi.fn()}, model:{}, hit:()=>({item:{id:"second"}}), clearTip:vi.fn(),
        scene:{game:{canvas:{setPointerCapture:vi.fn()}}},
    })
    const arrival = vi.fn()
    hud.fly("bow",{x:0,y:0},{x:25,y:30},arrival,true)
    hud.advanceFlight(flightDuration/2)
    expect(arrival).not.toHaveBeenCalled()
    hud.beginPress({isPrimary:true,pointerId:2,preventDefault:vi.fn(),stopImmediatePropagation:vi.fn()})
    expect(arrival.mock.calls).toEqual([[true]])
    hud.advanceFlight(flightDuration)
    expect(arrival).toHaveBeenCalledOnce()
})

it("invalida o atendimento anterior mesmo quando o Comerciante é reaberto", () => {
    const play = vi.fn()
    const guest = Object.assign(Object.create(AdventureEconomyReplication.prototype), {
        current:{panel:"bag",revision:1},game:{audioDirector:{play}},
    })
    for (const panel of ["shop","bag","shop"]) {
        const state = {panel, revision:guest.current.revision+1}
        guest.feedback(state)
        guest.current = state
    }
    expect(play.mock.calls.map(call=>call[4].merchantOpen())).toEqual([false,true])
})
