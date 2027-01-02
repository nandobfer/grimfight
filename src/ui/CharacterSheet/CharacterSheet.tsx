import React, { useEffect, useMemo, useRef, useState } from "react"
import { Badge, Box, Button, Divider, IconButton, LinearProgress, Tooltip, Typography, useMediaQuery } from "@mui/material"
import { CharacterAvatar } from "./CharacterAvatar"
import type {Preview} from './useCharacterSelection'
import { colorFromLevel, convertColorToString } from "../../game/tools/RarityColors"
import { Character } from "../../game/creature/character/Character"
import { EventBus } from "../../game/tools/EventBus"
import { Close } from "@mui/icons-material"
import { TraitsRegistry } from "../../game/systems/Traits/TraitsRegistry"
import { TraitList } from "../Traits/TraitList"
import { CharacterItems } from "./CharacterItems"
import {RoyalGuardSection} from './RoyalGuardSection'
import { AbilityTooltip } from "./AbilityTooltip"
import { Item } from "../../game/systems/Items/Item"
import { characterDisplayName } from "../../game/creature/CharacterDisplayName"

interface CharacterSheetProps {
    character: Character | Preview
    children?:React.ReactNode
}

export interface SheetDataItem {
    title: string
    value: number
    tooltip: string
    fixed?: number
    suffix?: string
}

export const SheetData: React.FC<SheetDataItem> = (props) => {
    const isMobile = useMediaQuery("(orientation: portrait)")
    return (
        <Tooltip title={props.tooltip}>
            <Box sx={{ gap: 1, alignItems: "center" }}>
                <Typography fontWeight={"bold"} variant="caption" fontSize={isMobile ? 8 : undefined}>
                    {props.title}:
                </Typography>
                <Typography variant="caption">
                    {props.fixed ? props.value.toFixed(props.fixed) : Math.round(props.value)} {props.suffix}
                </Typography>
            </Box>
        </Tooltip>
    )
}

export const StatGroup: React.FC<{ children: React.ReactNode; color: string }> = ({ children, color }) => (
    <Box sx={{ flexDirection: "column", color: `${color}.main` }}>{children}</Box>
)

type Snap = {
    memory?:string
    revision?:number
    rolls?:number
    level: number
    name: string
    shield: number
    health: number
    maxHealth: number
    mana: number
    maxMana: number
    abilityPower: number
    abilityName: string
    effectivePower: number
    evolution?:number
    destinyRolls?:number
    ad: number
    attackSpeed: number
    attackRange: number
    critChance: number
    critDamageMultiplier: number
    armor: number
    speed: number
    lifesteal: number
    items: Item[]
}

const makeSnap = (character: Character | Preview): Snap => ({
    memory: character.name==="remulo"?character.getAbilityDescription():undefined,
    revision:character instanceof Character?character.army?.revision:undefined,
    rolls:character instanceof Character?character.destinyRolls:undefined,
    level: character.level,
    name: character.name,
    shield: Math.round(character.shield),
    health: Math.round(character.health),
    maxHealth: Math.round(character.maxHealth),
    mana: Math.round(character instanceof Character ? character.getCurrentResourceValue():character.mana),
    maxMana: character instanceof Character ? character.getCurrentResourceMax():character.maxMana,
    abilityPower: Math.round(character.abilityPower),
    abilityName: character.abilityName,
    effectivePower: character.abilityPower,
    destinyRolls:character instanceof Character?character.destinyRolls:undefined,
    evolution: "evolution" in character ? (character as import("../../game/creature/classes/Filomena").Filomena).evolution.points : undefined,
    ad: Math.round(character.attackDamage),
    attackSpeed: +(character instanceof Character ? character.getAttackingSpeed():character.attackSpeed).toFixed(2),
    attackRange: character.attackRange,
    critChance: character.critChance,
    critDamageMultiplier: character.critDamageMultiplier,
    lifesteal: character.lifesteal,
    armor: Math.round(character.armor),
    speed: Math.round(character.speed),
    items: Array.from(character.items.values()),
})

const shallowEqual = (a: Snap, b: Snap) => {
    for (const k of Object.keys(a) as (keyof Snap)[]) if (k !== 'items' && a[k] !== b[k]) return false
    return a.items.length===b.items.length && a.items.every((item,i)=>b.items[i]===item)
}

export const CharacterSheet: React.FC<CharacterSheetProps> = (props) => {
    const character = props.character


    const charRef = useRef(character)
    useEffect(() => {
        charRef.current = character
    }, [character])
    // sample UI state at 10 FPS (adjust as you like)
    const [snap, setSnap] = useState(() => makeSnap(charRef.current))
    const traits = useMemo(() => {
        const grants = new Set(snap.items.flatMap(item => item.grantedTrait ? [item.grantedTrait] : []))
        const list = TraitsRegistry.compTraits([character instanceof Character && character.master?.name==="silvano" ? character.master.name : character.name], grants)
        for (const trait of list) {
            // Only extend this sheet's roster. The original array belongs to the registry.
            if (grants.has(trait.name) && !trait.comp.includes(character.name)) {
                trait.comp = [...trait.comp, character.name]
            }
        }
        return list
    }, [character.name, snap.items])

    useEffect(() => {
        if(!('scene' in character)){
            setSnap(makeSnap(character))
            return
        }
        const id = setInterval(() => {
            const next = makeSnap(charRef.current)
            setSnap((prev) => (shallowEqual(prev, next) ? prev : next))
        }, 100)
        return () => clearInterval(id)
    }, [character])

    const characterHealthPercent = useMemo(() => (snap.maxHealth > 0 ? (snap.health / snap.maxHealth) * 100 : 0), [snap.health, snap.maxHealth])
    const characterManaPercent = useMemo(() => (snap.maxMana > 0 ? (snap.mana / snap.maxMana) * 100 : 0), [snap.mana, snap.maxMana])
    const levelColor = useMemo(() => convertColorToString(colorFromLevel(snap.level)), [snap.level])

    return (
        <>
            <Box sx={{ width: 1, gap: 2, alignItems: "center", position: "relative" }}>
                <Badge
                    badgeContent={`${character.level}`}
                    slotProps={{ badge: { sx: { bgcolor: levelColor, color: "background.default", fontWeight: "bold" } } }}
                >
                    <CharacterAvatar name={character instanceof Character && character.master ? character.master.name:character.name} size={45} />
                </Badge>
                <Box sx={{ flexDirection: "column", flex: 1, alignItems: "start" }}>
                    <Box sx={{ justifyContent: "space-between", width: 1 }}>
                        <Typography variant="subtitle2">{characterDisplayName(character.name)}</Typography>
                    </Box>
                    <Box sx={{ width: 1, position: "relative", justifyContent: "center", alignItems: "center" }}>
                        <LinearProgress
                            variant="determinate"
                            value={characterHealthPercent}
                            sx={{ width: 1, height: 14 }}
                            color={characterHealthPercent > 45 ? "success" : characterHealthPercent > 20 ? "warning" : "error"}
                        />
                        <Typography sx={{ position: "absolute", fontSize: 12, fontWeight: "bold" }}>
                            {snap.health} / {snap.maxHealth}{snap.shield > 0 && ` · Escudo: ${snap.shield}`}
                        </Typography>
                    </Box>
                    <Box
                        sx={{
                            width: 1,
                            position: "relative",
                            justifyContent: "center",
                            alignItems: "center",
                            visibility: snap.maxMana === 0 ? "hidden" : undefined,
                        }}
                    >
                        <LinearProgress variant="determinate" value={characterManaPercent} sx={{ width: 1, height: 14 }} color={"info"} />
                        <Typography sx={{ position: "absolute", fontSize: 12, fontWeight: "bold" }}>
                            {snap.mana} / {snap.maxMana}
                        </Typography>
                    </Box>
                </Box>

                <IconButton sx={{ position: "absolute", top: -12, right: -12 }} onClick={() => EventBus.emit("select-char", null)} size="small">
                    <Close />
                </IconButton>
            </Box>

            {props.children}
            {character instanceof Character && character.master?.name==="silvano" && (
                <Typography variant="caption">Vínculo: Silvano · {character.resourceType==="energy"?"Energia":"Raiva"} · Itens herdados</Typography>
            )}
            <CharacterItems items={snap.items} />
            {character instanceof Character&&character.army&&<RoyalGuardSection army={character.army}/>}
            <TraitList traits={traits} />

            <AbilityTooltip description={character.getAbilityDescription()} placement="auto">
                <Button variant="outlined">{character.abilityName}</Button>
            </AbilityTooltip>

            {/* <Box sx={{ flexDirection: "column" }}>
                <Typography fontWeight={"bold"} variant="subtitle2" color="primary.main" fontSize={isMobile ? 10 : undefined}>
                    {character.abilityName}:
                </Typography>
                <Typography variant="caption" sx={{ whiteSpace: "pre-wrap" }} fontSize={isMobile ? 8 : undefined}>
                    {renderDescription(character.getAbilityDescription())}
                </Typography>
            </Box> */}

            {/* <Box sx={{ flexDirection: "column", width: 1, color: "secondary.main" }}>
                    {attributes.map((data) => (
                        <SheetData key={data.title} title={data.title} value={data.value} />
                    ))}
                </Box> */}
            <Box sx={{ justifyContent: "space-between" }}>
                <StatGroup color="error">
                    <SheetData title={"AD"} value={snap.ad} tooltip="Average damage of each basic attack" />
                    <SheetData title={"Crit"} value={snap.critChance} tooltip="Chance to land a critical hit" suffix="%" />
                    <SheetData title={"Crit Mult"} value={snap.critDamageMultiplier} tooltip="Critical damage multiplier" suffix="x" fixed={2} />
                </StatGroup>
                <Divider />
                <StatGroup color="info">
                    <SheetData title={"AP"} value={snap.abilityPower} tooltip="Ability power for spells and magic" />
                    {snap.maxMana > 0 && !(character instanceof Character && character.master?.name === "silvano") && <>
                        <SheetData title={"Mana"} value={charRef.current.manaPerSecond} tooltip="Mana regenerated per second" suffix="/s" />
                        <SheetData title={"MP /a"} value={charRef.current.manaPerAttack} tooltip="Mana gained per attack" />
                    </>}
                </StatGroup>
            </Box>
            <Box sx={{ justifyContent: "space-between" }}>
                <StatGroup color="warning">
                    <SheetData title={"AS"} value={snap.attackSpeed} tooltip="Attacks per second" fixed={2} suffix="/s" />
                    <SheetData title={"Range"} value={snap.attackRange} tooltip="Attack range" />
                    {/* <SheetData title={"Spd"} value={snap.speed} tooltip="Movement speed" /> */}
                </StatGroup>
                <Divider />
                <StatGroup color="success">
                    <SheetData title={"Armor"} value={snap.armor} tooltip="Percentage of damage reduced from each attack received" suffix="%" />
                    <SheetData title={"Lifesteal"} value={snap.lifesteal} tooltip="Percentage of damage dealt recovered as health" suffix="%" />
                </StatGroup>
            </Box>
        </>
    )
}
