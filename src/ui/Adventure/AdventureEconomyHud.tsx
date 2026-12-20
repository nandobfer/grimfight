import { useEffect, useState, useMemo, useRef } from "react"
import { Button, Paper, Stack, Box, Typography, IconButton } from "@mui/material"
import { Backpack, Close } from "@mui/icons-material"
import { EventBus } from "../../game/tools/EventBus"
import { coin } from "../../game/ui/CounterAssets"
import { training, type AdventureView } from "../../game/systems/Adventure/AdventureTypes"
import { ItemRegistry } from "../../game/systems/Items/ItemRegistry"
import { itemPath } from "../../game/systems/Items/ItemIconLayout"
import { MAX_EQUIPPED_ITEMS } from "../../game/systems/Items/ItemTransfer"
import type { EconomyView } from "../../game/systems/Adventure/Multiplayer/AdventureEconomyReplication"
import type { Action } from "../../game/systems/Adventure/Economy/AdventureEconomy"
import type { Copy } from "../../game/systems/Adventure/Economy/AdventureInventory"
import { labels, statKeys, type Stats } from "../../game/systems/Adventure/Economy/AdventureEquipment"
import { economy } from "../../game/systems/Adventure/Economy/AdventureEconomyBalance"
import { CharacterAvatar } from "../CharacterSheet/CharacterAvatar"
import {AdventureRecruitmentPanel} from './AdventureRecruitmentPanel'
import { AdventureDebugMenu } from './AdventureDebugMenu'

const send = (op: Action["op"], id = "", other?: string) => EventBus.emit("adventure-item", { op, id, other } satisfies Action)
const name = (key: string) => ItemRegistry.describe(key).name
const icon = (key: string, size = 32) => <img src={"/assets/" + itemPath(key)} alt={name(key)} draggable={false} width={size} height={size} />
const surface = {
    background: "linear-gradient(155deg,#241923,#100c16 55%)",
    border: "1px solid #97724b",
    color: "#fff4db",
    p: 1.75,
    boxShadow: "0 10px 40px #0009",
}
const scroll = { overflowY: "auto", overscrollBehavior: "contain", touchAction: "pan-y", maxHeight: "calc(100dvh - 32px)" }
function Gold({ value }: { value: number }) {
    return (
        <strong style={{ color: "#ffcc69", display: "inline-flex", alignItems: "center", gap: 5 }}>
            <span style={{ width: 20, height: 20, background: `url(/assets/${coin.path}) 0 0 / ${coin.frames * 20}px 20px no-repeat` }} />
            {value} ouro
        </strong>
    )
}
export function AdventureEconomyHud({ view }: { view: AdventureView }) {
    const [data, set] = useState<EconomyView>(),
        [notice, notify] = useState("")
    useEffect(() => {
        let timer: number | undefined
        const update = (s: EconomyView) => {
            set(s)
            if (s.full || s.message) {
                window.clearTimeout(timer)
                notify(s.message ?? "")
                timer = window.setTimeout(() => notify(""), 2300)
            }
        }
        EventBus.on("adventure-economy", update)
        EventBus.emit("adventure-query")
        return () => {
            window.clearTimeout(timer)
            EventBus.off("adventure-economy", update)
        }
    }, [])
    if (!data) return null
    return (
        <>
            <Stack direction="row" alignItems="center" justifyContent="space-between" mt={0.5}>
                <Gold value={data.wallet.gold} />
                {(!data.panel || data.panel === 'debug') && <AdventureDebugMenu open={data.panel === 'debug'} restart={view.host !== false} />}
                <Button startIcon={<Backpack />} size="small" onClick={() => send(data.panel ? "close" : "bag")}>
                    Mochila · I &nbsp; {data.wallet.inventory.length}/{economy.capacity}
                </Button>
            </Stack>
            {data.panel==='recruit'?view.formation&&data.formation?.offer&&<AdventureRecruitmentPanel key={data.formation.revision} party={view.formation} offer={data.formation.offer} revision={data.formation.revision}/>:data.panel && data.panel !== 'debug' && <Inventory key={data.panel} data={data} view={view} />}
            {notice && (
                <Paper
                    role="status"
                    sx={{
                        ...surface,
                        position: "fixed",
                        bottom: "calc(var(--bottom, 0px) + 20px)",
                        left: "50%",
                        transform: "translateX(-50%)",
                        zIndex: 1510,
                        p: 1.25,
                        pointerEvents: "none",
                    }}
                >
                    {notice}
                </Paper>
            )}
        </>
    )
}
function Comparison({ current, next }: { current: Stats; next?: Stats }) {
    return (
        <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "3px 15px", fontSize: 13, fontVariantNumeric: "tabular-nums" }}>
            {statKeys.map((k) => {
                const a = +current[k].toFixed(2),
                    b = +(next?.[k] ?? a).toFixed(2),
                    gain = k === "maxMana" ? a > b : b > a
                return (
                    <Box
                        key={k}
                        sx={{ display: "flex", justifyContent: "space-between", color: a === b ? "#ddd0bd" : gain ? "success.light" : "error.light" }}
                    >
                        <span>{labels[k]}</span>
                        <b>
                            {a}
                            {b !== a && ` → ${b}`}
                        </b>
                    </Box>
                )
            })}
        </Box>
    )
}
function Inventory({ data, view }: { data: EconomyView; view: AdventureView }) {
    const [selected, select] = useState(""),
        [pair, choose] = useState(""),
        [selling, confirm] = useState(false)
    const { inventory: bag, equipped, gold } = data.wallet,
        shop = data.panel === "shop"
    const owned = [...bag, ...equipped],
        offer = shop ? data.market.offers.find((o) => o.id === selected) : undefined
    const item = offer ?? owned.find((i) => i.id === selected),
        second = owned.find((i) => i.id === pair)
    const worn = !!item && equipped.includes(item),
        key = item?.key
    const recipe = key && second && ItemRegistry.combinationResultFor(key, second.key)
    const forecast = useMemo(() => (item ? data.compare(recipe && worn && second ? second : item) : undefined), [item, data, recipe, worn, second])
    const drag = useRef<string | undefined>(undefined)
    useEffect(
        () => () => {
            drag.current = undefined
        },
        [],
    )
    const pick = (id: string) => {
        select(id)
        choose("")
        confirm(false)
    }
    const slots = (list: Copy[], count: number, isGear: boolean) => (
        <Box sx={{ display: "grid", gridTemplateColumns: `repeat(${isGear ? MAX_EQUIPPED_ITEMS : economy.columns},1fr)`, gap: 0.5 }}>
            {Array.from({ length: count }, (_, index) => {
                const i = list[index],
                    temp = i && data.temporary.includes(i)
                return (
                    <Button
                        key={index}
                        aria-label={i ? name(i.key) : `${isGear ? "Equipamento" : "Espaço"} ${index + 1}`}
                        draggable={!!i && !temp}
                        onDragStart={(e) => {
                            if (i && !temp) {
                                drag.current = i.id
                                e.dataTransfer.setData("application/grim-item", i.id)
                            }
                        }}
                        onDragEnd={() => (drag.current = undefined)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                            e.preventDefault()
                            const from = owned.find((x) => x.id === e.dataTransfer.getData("application/grim-item"))
                            if (!from || from.id !== drag.current || from === i || temp) return
                            drag.current = undefined
                            if (i && ItemRegistry.combinationResultFor(i.key, from.key)) {
                                pick(from.id)
                                choose(i.id)
                            } else if (isGear && !i) send("equip", from.id)
                            else if (!isGear && equipped.includes(from)) send("remove", from.id)
                            else if (!isGear && i) send("move", from.id, i.id)
                        }}
                        onClick={() => i && pick(i.id)}
                        sx={{
                            height: 42,
                            p: 0,
                            minWidth: 0,
                            bgcolor: i && i.id === selected ? "#60402a" : "#0c0911",
                            border: "1px solid",
                            borderColor: i && i.id === selected ? "#ffcf67" : temp ? "#af84e0" : i ? "#926c4a" : "#44333a",
                        }}
                    >
                        {i ? icon(i.key) : "·"}
                        {temp && <small>Vinculado</small>}
                    </Button>
                )
            })}
        </Box>
    )
    const linked = data.temporary.find((i) => i.id === selected)
    const detail = linked ?? item
    const result = recipe || forecast?.result
    return (
        <Box
            role="dialog"
            aria-label={shop ? "Negociar" : "Inventário"}
            sx={{
                position: "fixed",
                zIndex: 1500,
                inset: "calc(var(--top, 0px) + 16px) calc(var(--right, 0px) + 16px) auto auto",
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
                gap: 1,
                width: shop ? "calc(100vw - var(--left, 0px) - var(--right, 0px) - 32px)" : "max-content",
                maxWidth: "calc(100vw - var(--left, 0px) - var(--right, 0px) - 32px)",
                pointerEvents: "none",
                ...scroll,
                "& > *": { pointerEvents: "auto", boxSizing: "border-box", display: "block" },
                "@media(max-width:820px)": { flexDirection: "column", pointerEvents: "auto", "& > *": { maxHeight: "none", overflow: "visible" } },
            }}
        >
            {shop && (
                <Paper sx={{ ...surface, ...scroll, width: 350, maxWidth: "100%" }}>
                    <Stack gap={0.75}>
                        <Typography variant="h6" color="primary.light">
                            Comerciante
                        </Typography>
                        <small>Estoque compartilhado · Andar {view.config.floor}</small>
                        {data.market.offers.map((o) => (
                            <Button
                                key={o.id}
                                onClick={() => pick(o.id)}
                                sx={{
                                    gap: 1,
                                    textTransform: "none",
                                    justifyContent: "flex-start",
                                    border: "1px solid",
                                    borderColor: selected === o.id ? "#ffcc69" : "#584034",
                                    bgcolor: selected === o.id ? "#47312b" : "#100c16",
                                }}
                            >
                                {icon(o.key)}
                                <Stack alignItems="start" sx={{ flex: 1, color: "white" }}>
                                    {name(o.key)}
                                    <small style={{ color: "#baaa97" }}>{ItemRegistry.isComponent(o) ? "Componente" : "Completo"}</small>
                                </Stack>
                                {o.sold ? "Vendida" : <Gold value={o.price} />}
                            </Button>
                        ))}
                    </Stack>
                </Paper>
            )}
            <Paper sx={{ ...surface, ...scroll, width: 434, maxWidth: "100%" }}>
                <Stack gap={1}>
                    <Stack direction="row" alignItems="center" gap={1}>
                        <CharacterAvatar name={view.hero} size={48} />
                        <Stack flex={1}>
                            <b style={{ textTransform: "capitalize" }}>
                                {view.hero} · Nv. {training.level}
                            </b>
                            <small>
                                {view.hp}/{view.max} PV · {view.mana}/{view.capacity} Mana
                            </small>
                        </Stack>
                        <Gold value={gold} />
                        <IconButton aria-label="Fechar inventário" onClick={() => send("close")}>
                            <Close />
                        </IconButton>
                    </Stack>
                    <Typography variant="overline" color="primary.light" lineHeight={1.4}>
                        Equipamentos
                    </Typography>
                    {slots([...equipped, ...data.temporary], MAX_EQUIPPED_ITEMS, true)}
                    <Comparison current={data.stats} next={recipe && second && bag.includes(second) && !worn ? undefined : forecast?.stats} />
                    <Typography variant="overline" color="primary.light" lineHeight={1.4}>
                        Mochila · {bag.length}/{economy.capacity}
                    </Typography>
                    {slots(bag, economy.capacity, false)}
                    {!detail ? (
                        <small>Selecione um item para inspecionar ou arraste para um espaço.</small>
                    ) : (
                        <Stack gap={0.5} fontSize={13}>
                            <strong>
                                {name(detail.key)} · {linked ? "Vinculado às luvas" : ItemRegistry.isComponent(detail) ? "Componente" : "Completo"}
                            </strong>
                            {ItemRegistry.describe(detail.key).descriptionLines.map((l) => (
                                <span key={l} style={{ color: l.startsWith("+") ? "#ddd0bd" : "#f0be76" }}>
                                    {l}
                                </span>
                            ))}
                            {result && (
                                <Stack direction="row" gap={1} alignItems="center">
                                    {icon(result, 24)}Combinação: {name(result)}
                                </Stack>
                            )}
                            {result === "thiefsgloves" || detail.key === "thiefsgloves" ? (
                                <small>Os bônus dos itens vinculados aparecem após equipar as luvas.</small>
                            ) : null}
                            {item && !forecast?.stats && !recipe && <small>Sem espaço compatível para equipar.</small>}
                            {item && (
                                <Stack direction="row" flexWrap="wrap" gap={0.5}>
                                    {offer ? (
                                        <Button variant="contained" disabled={offer.sold} onClick={() => send("buy", offer.id)}>
                                            Comprar · {offer.price}
                                        </Button>
                                    ) : recipe && second ? (
                                        <>
                                            <Button
                                                variant="contained"
                                                onClick={() => {
                                                    send("combine", item.id, second.id)
                                                    pick("")
                                                }}
                                            >
                                                Combinar
                                            </Button>
                                            <Button onClick={() => choose("")}>Cancelar</Button>
                                        </>
                                    ) : (
                                        <>
                                            <Button variant="contained" onClick={() => send(worn ? "remove" : "equip", item.id)}>
                                                {worn ? "Remover" : forecast?.result ? "Combinar" : "Equipar"}
                                            </Button>
                                            <Button onClick={() => send("drop", item.id)}>Soltar</Button>
                                            {shop && (
                                                <Button color="warning" onClick={() => (worn && !selling ? confirm(true) : send("sell", item.id))}>
                                                    {selling ? "Confirmar venda" : "Vender"} ·{" "}
                                                    {economy[ItemRegistry.isComponent(item) ? "component" : "complete"].sell}
                                                </Button>
                                            )}
                                        </>
                                    )}
                                </Stack>
                            )}
                            {item && !offer && ItemRegistry.isComponent(item) && (
                                <>
                                    <strong>Receitas · selecione o segundo componente</strong>
                                    {ItemRegistry.getComponentRecipes(item.key).map((r) => {
                                        const k = r.components.find((k) => k !== item.key) ?? item.key,
                                            other = owned.find((i) => i.key === k && i !== item)
                                        return (
                                            <Button
                                                key={r.result}
                                                disabled={!other}
                                                onClick={() => other && choose(other.id)}
                                                sx={{ textTransform: "none", gap: 1, justifyContent: "start" }}
                                            >
                                                {icon(k, 24)}
                                                {name(k)} → {icon(r.result, 24)}
                                                {name(r.result)}
                                            </Button>
                                        )
                                    })}
                                </>
                            )}
                        </Stack>
                    )}
                </Stack>
            </Paper>
        </Box>
    )
}
