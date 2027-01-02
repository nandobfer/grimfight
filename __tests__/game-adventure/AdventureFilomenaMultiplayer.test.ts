import {it,expect,vi} from "vitest"
import {nest} from "../support/filomena"
const {AdventureLobby,messages,version}=await import("../../src/game/systems/Adventure/Multiplayer/AdventureLobby")
const {AdventureProtocol,readLobby}=await import("../../src/game/systems/Adventure/Multiplayer/AdventureProtocol")
const {WebRtcTransport}=await import("../../src/game/systems/Adventure/Multiplayer/WebRtcTransport")
it("recusa o convite anterior à Filomena antes de admitir o convidado",async()=>{
    const id="a".repeat(24),epoch="F".repeat(16),admit=vi.fn(),trigger=vi.fn()
    const host=new WebRtcTransport(epoch,true,{identity:vi.fn(),open:vi.fn(),receive:vi.fn(),lost:vi.fn(),error:vi.fn(),admit})
    const channel={subscribed:true,trigger,unbind_all:vi.fn(),bind:(event:string,ready:()=>void)=>{
        if(event==="pusher:subscription_succeeded")ready()
    }}
    Object.assign(host,{access:{prefix:"room"},pusher:{subscribe:()=>channel,unsubscribe:vi.fn()}})
    await host["offer"]({id,epoch,v:"adventure-4:dark-2:pilots-8:economy-9:party-7:expedition-12:surfaces-1:lights-1:themes-4:aim-1:actions-20"})
    expect(admit).not.toHaveBeenCalled()
    expect(trigger).toHaveBeenCalledWith("client-grim",{id,epoch,v:version,error:messages.version})
})
it("o lobby da mesma versão preserva as escolhas de Filomena e Serginho",()=>{
    const id="a".repeat(24),lobby=new AdventureLobby()
    lobby.add(id)
    lobby.choose("host","filomena")
    lobby.choose(id,"serginho")
    const guest=new AdventureProtocol(),host=new AdventureProtocol()
    const heroes: (string|undefined)[]=[]
    host.encode({kind:"lobby",data:lobby,v:version,attempt:"",room:"F".repeat(16)},false,text=>{
        const room=readLobby(guest.decode(text,false)?.data,"",id)
        if(room)heroes.push(room.find("host")?.hero,room.find(id)?.hero)
    })
    expect(heroes).toEqual(["filomena","serginho"])
})
const {AdventureSilk}=await import("../../src/game/systems/Adventure/Multiplayer/AdventureSilk")
const {FilomenaWebFx}=await import("../../src/game/fx/FilomenaWebFx")
const {preview,heroProgress,stats}=await import("../../src/game/systems/Adventure/Economy/AdventureEquipment")
it("exibe o indicador do convidado em idle somente com dados observados",()=>{
    const a=nest(),b=nest(),wire=new AdventureSilk()
    Object.defineProperty(b.scene,"isAdventureReplica",{value:true})
    b.scene.state="idle"
    const label={setText:vi.fn().mockReturnThis(),setOrigin:vi.fn().mockReturnThis(),setPosition:vi.fn().mockReturnThis(),
        setDepth:vi.fn().mockReturnThis(),setVisible:vi.fn().mockReturnThis()}
    const text=vi.fn((_x:number,_y:number,_label:string)=>label)
    Object.assign(b.scene.add,{text})
    const observed=new Set([b.u])
    for(const p of [19,25]){
        a.u.setPoints(p)
        wire.apply([b.u],observed,wire.capture([a.u],[0],p===19),p===19)
        b.scene.events.emit("postupdate")
        expect(label.setVisible).toHaveBeenLastCalledWith(true)
    }
    expect(text.mock.calls[0][2]).toBe("I · 19/20")
    expect(label.setText).toHaveBeenLastCalledWith("II · 25/50")
    wire.apply([b.u],observed,undefined,false)
    b.scene.events.emit("postupdate")
    expect(label.setVisible).toHaveBeenLastCalledWith(false)
})
it("colete preserva bônus da Rainha e AP excedente na mochila local e remota",()=>{
    const a=nest(),b=nest(),vest={id:"i1",key:"vest"}
    Object.defineProperty(b.scene,"isAdventureReplica",{value:true})
    a.u.setPoints(115)
    const current=stats(a.u),progress=structuredClone(heroProgress(a.u))
    for(const u of [a.u,b.u]){
        const projected=preview(u,[],vest,progress).stats!
        expect(projected.armor).toBeGreaterThan(current.armor)
        for(const k of ["attackDamage","abilityPower","maxHealth"] as const)expect(projected[k]).toBe(current[k])
    }
    expect(b.u.evolution.points).toBe(0)
})
it.each([false,true])("apresenta o pulso letal observado; Catedral expirou antes da captura: %s",expired=>{
    const a=nest(),b=nest(),wire=new AdventureSilk()
    const actors=[a.u,a.enemy,a.add()],guests=[b.u,b.enemy,b.add()]
    Object.defineProperty(b.scene,"isAdventureReplica",{value:true})
    const graphics={clear:vi.fn().mockReturnThis(),setDepth:vi.fn().mockReturnThis(),lineStyle:vi.fn().mockReturnThis(),
        lineBetween:vi.fn(),fillStyle:vi.fn().mockReturnThis(),fillCircle:vi.fn(),destroy:vi.fn()}
    Object.assign(b.scene,{textures:{exists:()=>true}})
    // The replica's standalone pulse layer is the only one that draws a green core.
    const floor={...graphics,fillCircle:vi.fn(),strokePoints:vi.fn(),setAlpha:vi.fn()}
    Object.assign(b.scene.add,{graphics:()=>floor})
    const circle=vi.fn().mockReturnThis()
    floor.fillStyle.mockImplementation(function(this:typeof floor,color:number){
        this.fillCircle=color===0xf4ffad?graphics.fillCircle:circle
        return this
    })
    a.u.setPoints(100)
    a.u.castAbility()
    const baseline=b.scene.events.listenerCount("postupdate")
    const apply=(full:boolean)=>wire.apply(guests,new Set(guests),wire.capture(actors,[0,1,2],full),full)
    apply(true)
    const pulse=vi.spyOn(FilomenaWebFx.prototype,"pulse")
    if(expired)a.scene.combatClock.advance(a.u.web!.remaining-1)
    a.scene.events.on("silk-pulse",wire.pulse)
    actors[2].health=1
    a.enemy.takeDamage(100,a.u,"true")
    a.scene.events.off("silk-pulse",wire.pulse)
    pulse.mockClear()
    if(expired){
        a.scene.combatClock.advance(2)
        a.scene.events.emit("postupdate")
        expect(a.u.web).toBeUndefined()
    }
    expect(actors[2].active).toBe(false)
    guests[2].active=guests[2].visible=false
    apply(false)
    if(expired)expect(b.u.web).toBeUndefined()
    else expect(b.u.web!.members.has(guests[2])).toBe(false)
    expect(pulse).toHaveBeenCalledWith(b.enemy,guests[2])
    b.scene.events.emit("postupdate")
    expect(graphics.fillCircle).toHaveBeenCalledOnce()
    if(expired){
        apply(false)
        b.scene.combatClock.advance(50)
        b.scene.events.emit("postupdate")
        const x=graphics.fillCircle.mock.calls[1][0]
        expect(x).toBeGreaterThan(b.enemy.x)
        expect(x).toBeLessThan(guests[2].x)
        b.scene.combatClock.advance(500)
        b.scene.events.emit("postupdate")
        expect(b.scene.events.listenerCount("postupdate")).toBe(baseline)
        expect(graphics.fillCircle).toHaveBeenCalledTimes(2)
    }
    apply(true)
    b.scene.events.emit("postupdate")
    expect(graphics.fillCircle).toHaveBeenCalledTimes(expired?2:1)
    expect(pulse).toHaveBeenCalledOnce()
})
it("reconstrói a trama individual na origem mesmo com a Rainha em movimento",()=>{
    const a=nest(),b=nest(),wire=new AdventureSilk()
    Object.defineProperty(b.scene,"isAdventureReplica",{value:true})
    b.scene.state="idle"
    a.u.setPoints(100)
    a.u.castAbility()
    const origin={x:a.u.x,y:a.u.y}
    a.u.x+=90
    a.scene.combatClock.advance(850)
    const guests=[b.u,b.enemy]
    const apply=(full:boolean)=>wire.apply(guests,new Set(guests),wire.capture([a.u,a.enemy],[0,1],full),full)
    apply(true)
    expect(b.u.web?.members.size).toBe(1)
    expect(b.u.web?.origin).toEqual(origin)
    expect(b.u.web?.remaining).toBe(a.u.web?.remaining)
    a.u.castAbility()
    apply(false)
    expect(b.u.web?.origin.x).toBe(a.u.x)
})
it("filtra membros e pulsos; reconexão só reconstrói estado",()=>{
    const a=nest(),b=nest(),wire=new AdventureSilk()
    const actors=[a.u,a.enemy,a.add(),a.add(70)],guests=[b.u,b.enemy,b.add(),b.add(70)]
    a.u.setPoints(110)
    a.u.castAbility()
    wire.pulse(a.u,a.enemy,actors[2])
    wire.pulse(a.u,a.enemy,actors[3])
    const full=wire.capture(actors,[0,1,2],true)!
    expect(full[0].members).toEqual([1,2])
    expect(full[0].pulses).toEqual([])
    Object.defineProperty(b.scene,"isAdventureReplica",{value:true})
    const roll=vi.spyOn(b.u,"rollDestiny"),hit=vi.spyOn(b.enemy,"takeDamage")
    const observed=new Set(guests.slice(0,3))
    wire.apply(guests,observed,full,true)
    expect(b.u.evolution.points).toBe(110)
    const pulse=vi.spyOn(FilomenaWebFx.prototype,"pulse")
    const delta=wire.capture(actors,[0,1,2],false)!
    expect(delta[0].pulses).toEqual([[1,2]])
    wire.apply(guests,observed,delta,false)
    expect(pulse).toHaveBeenCalledOnce()
    wire.apply(guests,observed,full,true)
    b.u.landAttack()
    expect(b.u.castAbility()).toBe(false)
    expect(roll).not.toHaveBeenCalled()
    expect(hit).not.toHaveBeenCalled()
    expect(pulse).toHaveBeenCalledOnce()
})
