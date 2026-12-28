import {it,expect} from "vitest"
import {readFileSync} from "node:fs"
import {createHash} from "node:crypto"
import "./iceArena"
import {ItemRegistry} from "../../src/game/systems/Items/ItemRegistry"
import {AugmentsRegistry} from "../../src/game/systems/Augment/AugmentsRegistry"
import {artifactSounds,gear,augmentSounds,silentItems,silentAugments} from "../../src/game/systems/Audio/ArtifactAudioCatalog"
import {sounds,audioPaths} from "../../src/game/systems/Audio/AudioCatalog"

it("classifica cada entrada uma vez e preserva o piloto",()=>{
    expect([...Object.keys(gear).filter(k=>k!=="clawArrival"),...silentItems].sort()).toEqual(ItemRegistry.entries().sort())
    expect([...Object.keys(augmentSounds),...silentAugments].sort()).toEqual(AugmentsRegistry.names().sort())
    for(const [k,s] of Object.entries(artifactSounds)){
        expect(sounds[k]).toBe(s)
        expect(s.files.length).toBeGreaterThanOrEqual(3)
    }
    for(const pack of ["artefatos-12","piloto-01"]){
        const hashes=JSON.parse(readFileSync(`assets-src/audio/packages/${pack}/sources.json`,"utf8"))
        const files=audioPaths.filter(f=>f.startsWith(`audio/${pack}/`))
        expect(files.length).toBe(pack==="piloto-01"?45:Object.keys(artifactSounds).length*3)
        const unique=new Set<string>()
        for(const f of files){
            const key=f.split("/").pop()!.slice(0,-4)
            const sha=createHash("sha256").update(readFileSync(`public/assets/${f}`)).digest("hex")
            expect(sha).toBe(hashes[key].mp3)
            unique.add(sha)
        }
        expect(unique.size).toBe(files.length)
    }
})
