import {it,expect} from "vitest"
import {AdventureMusicState,discoveredGate,timing} from "../../src/game/systems/Audio/AdventureMusicState"

const frame={phase:"explore",revision:0,near:true,shop:false,rage:false} as const
it("usa cada célula conhecida do portão e respeita distância",()=>{
    const gate={x:10,y:20,width:20,height:10}
    const seen=new Uint8Array(100)
    expect(discoveredGate(gate,10,10,seen,gate)).toBe(false)
    seen[22]=1
    expect(discoveredGate(gate,10,10,seen,gate)).toBe(true)
    expect(discoveredGate(gate,10,10,seen,{x:90,y:90})).toBe(false)
})
it("uma ocorrência coletiva não inicia combate, mesmo durante a compra",()=>{
    const s=new AdventureMusicState(),actor={}
    expect(s.tick(0,frame).mode).toBe("gate")
    const shop={...frame,shop:true}
    expect(s.tick(0,shop).mode).toBe("shop")
    for(let i=0;i<12;i++) s.contact(i*150,actor,{},true,1)
    expect(s.tick(10,shop).mode).toBe("suspicion")
    expect(s.tick(timing.grace,shop).mode).toBe("shop")
})
it("sustenta combate, absorve reencontro e recupera após os dois prazos",()=>{
    const s=new AdventureMusicState(), actor={}
    s.contact(0,actor,actor,false)
    s.contact(timing.confirm,actor,actor,false)
    expect(s.tick(timing.confirm,{...frame,shop:true}).mode).toBe("combat")
    expect(s.tick(timing.grace,frame).mode).toBe("recovery")
    s.contact(timing.grace,actor,actor,true)
    expect(s.tick(timing.grace,frame).mode).toBe("combat")
    expect(s.tick(timing.grace*2+timing.minimum,frame).mode).toBe("gate")
})
it("antecipa sob pressão, prioriza batalha e resolve uma única vez por andar",()=>{
    const s=new AdventureMusicState(), member={}
    for(let i=0;i<5;i++) s.contact(0,{},member,true,i+1)
    expect(s.tick(0,frame).mode).toBe("intense")
    const boss={...frame,phase:"battle"} as const
    const normal=s.tick(1,boss)
    expect(normal.mode).toBe("boss")
    expect(s.tick(2,{...boss,rage:true}).level).toBeGreaterThan(normal.level)
    const won={...frame,phase:"won",revision:1} as const
    expect(s.tick(3,won).mode).toBe("victory")
    expect(s.tick(4,won).mode).toBe("after")
    s.reset()
    expect(s.tick(5,won).mode).toBe("after")
    expect(s.tick(6,{...frame,phase:"loading"}).mode).toBe("stop")
})
