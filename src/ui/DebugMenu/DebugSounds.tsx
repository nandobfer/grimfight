import { physicalCoverage } from "../../game/systems/Audio/PhysicalHeroAudioCatalog"
import { templeExamples } from "../../game/systems/Audio/TempleAbyssAudioCatalog"
import { fireHeroes, fireKeys, fireSounds } from "../../game/systems/Audio/FireAudioCatalog"
import { characterDisplayName } from "../../game/creature/CharacterDisplayName"
import { bestiary } from "../../game/systems/Audio/BestiaryAudio"
import { useEffect, useState } from "react"
import { Button, Stack, TextField, Typography, Checkbox, FormControlLabel } from "@mui/material"
import { AudioDirector } from "../../game/systems/Audio/AudioDirector"
import { lairIds,lairNames,phases16,species16 } from "../../game/systems/Audio/DragonsLairCatalog"
import { examples as iceExamples } from "../../game/systems/Audio/IceLightningExamples"
import { artifactExamples } from "../../game/systems/Audio/ArtifactAudioExamples"
import { phases14, species14, underworldNames, underworldStrikeIds, infernal, underworldPack } from "../../game/systems/Audio/InfernoNecropolisCatalog"
import { manifestations, transitions } from "../../game/systems/Audio/TraitAudioMap"
import { TraitsRegistry } from "../../game/systems/Traits/TraitsRegistry"
import { arcaneExamples } from "../../game/systems/Audio/ArcaneAudio"
import { forestPack,strikes13,type Strike13 } from "../../game/systems/Audio/FrostForestAudioCatalog"
import { sounds, cues, type Cue } from "../../game/systems/Audio/AudioCatalog"
import { DebugMusicPlayer } from "./DebugMusicPlayer"
import { audioSession } from "../../game/systems/Audio/AudioSession"
import { profiles } from "../../game/systems/Audio/CombatAudioProfiles"
import { poisonCoverage,poisonSounds,type PoisonCue } from "../../game/systems/Audio/PoisonAudioCatalog"
import { contact, release } from "../../game/systems/Audio/CombatAudioResolver"
import { surfaces, weapons, type Surface } from "../../game/systems/Audio/CombatAudioCatalog"

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
const searchText = new Map(cues.map(k=>[k,fold([k,sounds[k].title,sounds[k].pack,sounds[k].channel,sounds[k].mode,...sounds[k].files].join(" "))]))
const examples:Record<string,readonly Cue[]>={
    "Exploração · Sala comum":["bridgeStep","doorOpen","chest","fallCommon","takeCommon"],
    "Exploração · Tesouro":["chest","treasureOpen","fallRare","fallGold","gold","takeRare"],
    "Exploração · Expedição":["fallFlask","takeFlask","drinkPotion","recruitAlly","gateOpen","fallRelic","takeRelic","descend"],
    ...iceExamples,
    ...arcaneExamples,
    ...artifactExamples,
    "Sinergia · estágios":transitions.slice(0,4),
    "Sinergia · troca":["synergySwap"],
    "Feral · ameaça e recuperação":manifestations.Feral,
    "Deatheater · segunda vida":["deathMark","deathRebirth"],
    "Zairon · esqueleto":["deathSummon","deathMark","deathRebirth"],
    "Cleric · absorção":manifestations.Cleric,
    "Holy · cura":manifestations.Holy,
    "Sniper · fuga":manifestations.Sniper,
    "Sorcerer · eco":manifestations.Sorcerer,
    "Incendiary · queimadura":manifestations.Incendiary,
}
for(const id of underworldStrikeIds){
    examples[underworldNames[id]]=phases14.map(phase=>`${id}-${phase}` as const)
    for(const key of examples[underworldNames[id]])searchText.set(key,`${searchText.get(key)} ${infernal.has(id)?"archdemon":"lich"}`)
}
for(const id of lairIds){
    const keys=phases16.map(phase=>`${id}-${phase}` as const)
    examples[lairNames[id]]=keys
    for(const k of keys)searchText.set(k,`${searchText.get(k)} ${id in species16?id:"elder_dragon"}`)
}
for(const [name,s] of Object.entries({...species14,...species16})){
    for(const key of [s.step,s.attack,s.reaction,s.death,...s.effects])
        searchText.set(key,`${searchText.get(key)} ${name} ${fold(s.label)} ${sounds[key].channel}`)
}
for(const {name,entry} of TraitsRegistry.entries()){
    const aliases=fold([name,...entry.comp,...entry.comp.map(n=>characterDisplayName(n))].join(" "))
    for(const key of [...transitions,...manifestations[name]??[]])searchText.set(key,`${searchText.get(key)} ${aliases}`)
}
for(const id of Object.keys(strikes13) as Strike13[])
    examples[strikes13[id]]=[`${id}-warning`,`${id}-build`,`${id}-burst`,`${id}-tail`]
for(const k of cues)if(sounds[k].pack===forestPack){
    const theme=/ice|glacial|crystal|winter/.test(k)?"Catedral Congelada Frozen Cathedral":"Floresta Esquecida Forgotten Forest"
    const group=/-(warning|build|burst|tail|rage)$/.test(k)?"Chefes":k.includes("_")||k.endsWith("-hold")?"Bestiário":"Ambiente"
    searchText.set(k,`${searchText.get(k)} ${fold(theme+" "+group)}`)
}
for(const key of Object.keys(poisonSounds) as PoisonCue[]){
    const {owner,role}=poisonSounds[key]
    searchText.set(key,`${searchText.get(key)} ${role} ${fold(poisonCoverage[owner][0])}`)
}
const heroComparisons:Record<string,(keyof typeof sounds)[]>={
    "Luna":["ready-sword","shieldCast","ready-bow","holyFlight","holyTouch","ready-staff","prayer"],
    "Curas":["bloom","prayer"],"Proteções":["wardGift","aegisRise"],"Formas":["bearForm","catForm"],
    "Correntes":["chainsLock","chainsIn","chainsTaunt"],"Caçada e drenagem":["bloodHunt","lifeDraw"],
    "Invocações":["graveRaise","raiseBones"],
}
for(const [owner,[title,...basic]] of Object.entries(fireHeroes)){
    const aliases=fold(`${title} ${characterDisplayName(owner)}`)
    for(const key of [...basic,...fireKeys.filter(k=>fireSounds[k].owner===owner)])
        searchText.set(key,`${searchText.get(key)} ${aliases}`)
}
for(const [name,{weapon,death}] of profiles){
    searchText.set(death,`${searchText.get(death)} ${name}`)
    if(!weapon) continue
    const keys=new Set<keyof typeof sounds>([`ready-${weapon}`,release(weapon)])
    for(const material of Object.keys(surfaces) as Surface[]){
        for(const crit of [true,false]) keys.add(contact(weapon,material,crit,{type:"normal",absorbed:0,healthDamage:1}))
    }
    for(const k of keys) searchText.set(k,`${searchText.get(k)} ${name} ${fold(weapons[weapon])}`)
}
for(const {weapon,modes,phases} of physicalCoverage){
    for(const {phase,cues} of phases)for(const key of cues)
        searchText.set(key,`${searchText.get(key)} ${phase} ${weapon} ${fold(modes.join(" "))}`)
}
const comparisons = {
    "Arco e besta":["arrow","release-crossbow","silverShot"],
    "Fúria":["release-axe","rageStart","rageHeart"],
    "Teletransporte":["shadowOut","shadowIn","shadowCut"],
    "Investidas":["frostRush","rukiaCut","frostReturn"],
    "Onda e tornado":["cleaveWave","tempestWind"],
    "Posturas":["kiGuard","kiDash","kiMist"],
} as const
for(const [group,keys] of Object.entries(comparisons))for(const key of keys)searchText.set(key,`${searchText.get(key)} ${fold(group)}`)
for(const [label,keys] of Object.entries(examples))
    for(const k of keys) searchText.set(k,`${searchText.get(k)} ${fold(label)}`)
for (const [name, s] of bestiary) {
    for (const key of [s.step,s.death,s.attack,...s.effects]) {
        if (key) searchText.set(key, `${searchText.get(key)} ${name} ${name.replace(/_/g," ")} ${fold(s.label)}`)
    }
}
export function DebugSounds() {
    const [query, set] = useState("")
    const [repeat, toggle] = useState(false)
    const [, refresh] = useState(0)
    const audio = AudioDirector.current
    const mixer = audio?.mixer
    useEffect(() => {
        if (!audio) return
        audio.setAudition(true)
        audioSession.music?.stop()
        const timer = setInterval(() => refresh((v) => v + 1), 250)
        return () => {
            clearInterval(timer)
            audio.stopPreview()
            audio.setAudition(false)
        }
    }, [audio])
    const label=query.startsWith("S09: ")?query.slice(5):""
    const matches = Object.prototype.hasOwnProperty.call(heroComparisons,label) ? heroComparisons[label] : cues.filter((k) => searchText.get(k)?.includes(fold(query)))
    return (
        <Stack gap={1} onKeyDown={(e) => e.stopPropagation()}>
            <DebugMusicPlayer />
            <TextField size="small" label="Buscar som ou habilidade" value={query} onChange={(e) => set(e.target.value)} />
            <Stack direction="row" flexWrap="wrap">
                {Object.keys(comparisons).map(group=><Button key={group} size="small" onClick={()=>set(group)}>{group}</Button>)}
                <Button size="small" onClick={()=>set("herois-09")}>Heróis S09</Button>
                <Button size="small" onClick={()=>set("uriel-01")}>Uriel</Button>
                <Button size="small" onClick={()=>set("godric-01")}>Godric</Button>
                {Object.keys(heroComparisons).map(label=><Button key={label} size="small" onClick={()=>set(`S09: ${label}`)}>{label}</Button>)}
            </Stack>
            <Typography variant="caption" role="status">
                {mixer ? (mixer.ctx.state === "running" ? "Áudio ativo" : "Bloqueado · toque para ativar") : "Web Audio indisponível"}
                {" · "}
                {mixer?.voices.size ?? 0} vozes · {audio?.grouped ?? 0} agrupadas · {audio?.dropped ?? 0} descartadas
                {mixer && [...mixer.voices].map((v) => <span key={v.file}> · {v.file.split("/").pop()}</span>)}
            </Typography>
            <Stack direction="row" justifyContent="space-between">
                <FormControlLabel
                    label="Repetir"
                    control={
                        <Checkbox
                            checked={repeat}
                            onChange={(_, v) => {
                                toggle(v)
                                audio?.stopPreview()
                            }}
                        />
                    }
                />
                <Button onClick={() => audio?.stopPreview()}>Parar</Button>
            </Stack>
            <Stack direction="row" flexWrap="wrap">
                {["Catedral","Floresta","Bestiário","Chefes"].map(label=>
                    <Button key={label} onClick={()=>set(label)}>{label}</Button>)}
            </Stack>
            {Object.entries({...examples,...templeExamples}).filter(([name,keys])=>fold(`${name} ${sounds[keys[0]].pack}`).includes(fold(query)) ||
                keys.some(key=>matches.includes(key) || (sounds[key].pack===underworldPack?searchText.get(key):fold(sounds[key].title))?.includes(fold(query)))).map(([label,keys])=>
                <Button key={label} disabled={!mixer} onClick={()=>void audio?.example(keys,repeat)}>Ouvir fases · {label}</Button>)}
            {!matches.length && "Nenhum som encontrado"}
            {matches.map((k) => {
                const s = sounds[k]
                return (
                    <Stack key={k} borderTop={1} borderColor="divider" pt={1}>
                        <Typography variant="body2">{s.title}</Typography>
                        <Typography variant="caption">
                            {s.pack} · {s.duration}s · {s.channel} · P{s.priority}{s.mode==="persistent"?" · Loop":""}
                        </Typography>
                        <Stack direction="row">
                            {s.files.map((file, i) => (
                                <Button key={file} disabled={!mixer} sx={{ minWidth: 38 }} onClick={() => audio?.preview(k, i, repeat)}>
                                    {String.fromCharCode(65 + i)}
                                </Button>
                            ))}
                            <Button size="small" disabled={!mixer} onClick={() => audio?.preview(k, -1, repeat)}>
                                Comparar
                            </Button>
                        </Stack>
                        <Typography variant="caption">
                            {s.files.map((f, i) => `${String.fromCharCode(65 + i)}: ${mixer?.cache.status(f) ?? "—"}`).join(" · ")}
                        </Typography>
                    </Stack>
                )
            })}
        </Stack>
    )
}
