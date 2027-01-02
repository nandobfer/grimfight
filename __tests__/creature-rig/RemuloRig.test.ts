import {expect,it} from "vitest"
import {readFileSync} from "node:fs"
import {active,passive,attributesOnly} from "../../src/game/creature/classes/remulo/GeneticMemory"

it("inclui os gestos de todos os doadores nas quatro direções",()=>{
    const {frames}=JSON.parse(readFileSync("public/assets/spritesheets/characters/remulo-rig.json","utf8"))
    for(const facing of ["up","right","down","left"]){
        expect(frames[`idle_${facing}_0`].sourceSize).toEqual({w:64,h:64})
        for(const donor of [...active,...passive.filter(n=>n!=="remulo"),...attributesOnly,
            "druid_bear","druid_cat","luna_warrior","luna_huntress","serginho_assimilated",
            "filomena_huntress","filomena_predator","filomena_queen"]){
            for(let phase=0;phase<3;phase++){
                const key=`gel_${donor}_${facing}_${phase}`
                expect(frames[key],key).toBeDefined()
            }
        }
    }
})
it("mantém o núcleo do disparo no centro lógico do quadro recortado",()=>{
    const {frames}=JSON.parse(readFileSync("public/assets/particles/rig/remulo-orb.json","utf8"))
    const {spriteSourceSize:p,sourceSize:s}=frames["remulo-orb-0"]
    expect([p.x+p.w/2,p.y+p.h/2]).toEqual([s.w/2,s.h/2])
})
