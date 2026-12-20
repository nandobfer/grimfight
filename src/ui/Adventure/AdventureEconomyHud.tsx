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
import { AdventureRecruitmentPanel } from "./AdventureRecruitmentPanel"
import { AdventureDebugMenu } from "./AdventureDebugMenu"
import { useAdventureItemDrag } from "./useAdventureItemDrag"
import { AdventureItemDragOverlay } from "./AdventureItemDragOverlay"
import { AdventureEquipmentSelector } from "./AdventureEquipmentSelector"
import { AdventureHealthPotion as Potion } from "../../game/systems/Adventure/Economy/AdventureHealthPotion"
import { allyLabel } from "../../game/systems/Adventure/Economy/AdventureItemTargets"

const send = (op: Action["op"], id = "", other?: string, target?: string) =>
    EventBus.emit("adventure-item", { op, id, other, target } satisfies Action)
const describe = (key: string) => (key === Potion.key ? Potion : ItemRegistry.describe(key))
const name = (key: string) => describe(key).name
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
        [notice, notify] = useState(""),
        [reward, announce] = useState("")
    useEffect(() => {
        let timer: number | undefined, rewardTimer: number | undefined
        const update = (s: EconomyView) => {
            set(s)
            if (s.full || s.share !== undefined) {
                window.clearTimeout(rewardTimer)
                announce(s.message ?? "")
                rewardTimer = window.setTimeout(() => announce(""), 2300)
            }
            if (s.full || s.message) {
                window.clearTimeout(timer)
                notify(s.share === undefined ? (s.message ?? "") : "")
                timer = window.setTimeout(() => notify(""), 2300)
            }
        }
        EventBus.on("adventure-economy", update)
        EventBus.emit("adventure-query")
        return () => {
            window.clearTimeout(rewardTimer)
            window.clearTimeout(timer)
            EventBus.off("adventure-economy", update)
        }
    }, [])
    if (!data) return null
    return (
        <>
            {view.phase === "playing" && view.hp > 0 && !view.notice && (
                <>
                    <Stack direction="row" alignItems="center" justifyContent="space-between" mt={0.5}>
                        <Gold value={data.wallet.gold} />
                        {(!data.panel || data.panel === "debug") && <AdventureDebugMenu open={data.panel === "debug"} restart={view.host !== false} />}
                        <Button startIcon={<Backpack />} size="small" onClick={() => send(data.panel ? "close" : "bag")}>
                            Mochila · I &nbsp; {data.wallet.inventory.length}/{economy.capacity}
                        </Button>
                    </Stack>
                    {data.panel === "recruit"
                        ? view.formation &&
                          data.formation?.offer && (
                              <AdventureRecruitmentPanel
                                  data={data}
                                  key={data.formation.revision}
                                  party={view.formation}
                                  offer={data.formation.offer}
                                  revision={data.formation.revision}
                              />
                          )
                        : data.panel && data.panel !== "debug" && <Inventory key={data.panel} data={data} view={view} />}
                </>
            )}
            {(notice || reward) && (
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
                    {reward && <div style={{ color: "#ffd670" }}>{reward}</div>}
                    {notice}
                </Paper>
            )}
        </>
    )
}
function Comparison({ current, next }: { current: Stats; next?: Stats }) {
    return (
        <Box
            sx={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 154px), 1fr))",
                gap: "3px 12px",
                fontSize: 13,
                fontVariantNumeric: "tabular-nums",
            }}
        >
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
function Inventory({ data: personal, view }: { data: EconomyView; view: AdventureView }) {
    const [focus, setFocus] = useState<string>()
    const npc = focus ? personal.companions[focus] : undefined
    const row = view.formation?.rows.find((r) => r.id === focus)
    const label = row ? allyLabel(row.name, row.id) : view.hero
    const data = useMemo(
        () =>
            npc
                ? {
                      ...personal,
                      ...npc,
                      wallet: { ...personal.wallet, equipped: npc.equipped },
                      compare: (item: Copy) => personal.compare(item, focus),
                  }
                : personal,
        [personal, npc, focus],
    )
    useEffect(() => {
        if (focus && !npc) setFocus(undefined)
    }, [focus, npc])
    const [selected, select] = useState(""),
        [offerId, inspect] = useState(""),
        [pair, choose] = useState(""),
        [selling, confirm] = useState(false)
    const { inventory: bag, equipped, gold } = data.wallet,
        shop = data.panel === "shop"
    const owned = [...bag, ...equipped],
        offer = shop ? data.market.offers.find((o) => o.id === offerId) : undefined
    const comparison = useMemo(() => (offer && offer.key !== Potion.key ? data.compare(offer) : undefined), [data, offer])
    const item = owned.find((i) => i.id === selected),
        second = owned.find((i) => i.id === pair)
    const worn = !!item && equipped.includes(item),
        key = item?.key
    const recipe = key && second && ItemRegistry.combinationResultFor(key, second.key)
    const forecast = useMemo(
        () => (item && item.key !== Potion.key ? data.compare(recipe && worn && second ? second : item) : undefined),
        [item, data, recipe, worn, second],
    )
    const actions = useRef<HTMLDivElement>(null)
    useEffect(() => {
        const receipt = data.purchase
        if (!receipt || receipt.seq !== data.seq || !receipt.target) return
        const bought = bag.find((i) => i.id === receipt.id),
            target = bag.find((i) => i.id === receipt.target)
        if (bought && target && ItemRegistry.combinationResultFor(bought.key, target.key)) {
            select(bought.id)
            choose(target.id)
            confirm(false)
        }
    }, [data.purchase, data.seq, bag])
    useEffect(() => {
        if (selling || pair) actions.current?.scrollIntoView({ block: "nearest" })
    }, [selling, pair, selected])
    const pick = (id: string) => {
        select(id)
        choose("")
        confirm(false)
    }
    const sell = (id: string, confirmed = false) => {
        if (!confirmed && equipped.some((i) => i.id === id)) {
            pick(id)
            confirm(true)
        } else send("sell", id)
    }
    const { bind, view: drag } = useAdventureItemDrag(
        data,
        (id, { op, other, target }) => {
            if (op === "sell") sell(id)
            else if (op === "pair") {
                pick(id)
                choose(other!)
            } else if (op !== "cancel" && op !== "preview")
                send(op, id, other, op === "drink" ? target : op === "equip" || op === "remove" ? focus : undefined)
        },
        focus,
    )
    const healing = drag?.key === Potion.key && bag.some((i) => i.id === drag.id) && !drag.target
    useEffect(() => {
        pick("")
    }, [focus])
    const price = (i: Copy) => economy[ItemRegistry.isComponent(i) ? "component" : "complete"].sell
    const sale = drag?.intent.op === "sell" ? `Vender · ${price(drag)}` : undefined
    const slots = (list: Copy[], count: number, isGear: boolean) => (
        <Box sx={{ display: "grid", gridTemplateColumns: `repeat(${isGear ? MAX_EQUIPPED_ITEMS : economy.columns},1fr)`, gap: 0.5 }}>
            {Array.from({ length: count }, (_, index) => {
                const i = list[index],
                    slot = `${isGear ? "gear" : "bag"}:${index}`,
                    temp = i && data.temporary.includes(i)
                return (
                    <Button
                        key={index}
                        aria-label={i ? name(i.key) : `${isGear ? "Equipamento" : "Espaço"} ${index + 1}`}
                        data-slot={slot}
                        data-linked={temp || undefined}
                        {...bind(temp ? undefined : i)}
                        onClick={() => i && pick(i.id)}
                        sx={{
                            height: 42,
                            touchAction: i && !temp ? "none" : "pan-y",
                            opacity: drag && drag.id === i?.id ? 0.36 : 1,
                            boxShadow: drag?.target === slot ? "inset 0 0 0 2px #ffdf78, 0 0 9px #ffb839" : undefined,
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
            data-scroll=""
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
                maxHeight: "calc(var(--usable) - 80px)",
                "& > [data-scroll]": { maxHeight: "calc(var(--usable) - 80px)", minWidth: 0, flexShrink: 1 },
                "@media(max-width:620px)": {
                    flexDirection: "column",
                    pointerEvents: "auto",
                    "& > [data-scroll]": { maxHeight: "none", overflow: "visible", flexShrink: 0 },
                },
                ...(healing && {
                    pointerEvents: "none !important",
                    "& > [data-scroll]": { opacity: 0.3, pointerEvents: "none !important" },
                    '& [data-slot^="bag:"]': { pointerEvents: "auto" },
                    "@media(max-width:900px), (max-height:550px)": {
                        "& > [data-scroll]": { opacity: 0.08, pointerEvents: "none !important" },
                        '& [data-slot^="bag:"]': { pointerEvents: "none !important" },
                    },
                }),
            }}
        >
            {drag && <AdventureItemDragOverlay drag={drag} sale={sale} />}
            {shop && (
                <Paper
                    data-scroll=""
                    data-merchant=""
                    style={{ outline: sale ? "3px solid #ffc65a" : undefined }}
                    sx={{ ...surface, ...scroll, width: 350, maxWidth: "100%" }}
                >
                    <Stack gap={0.75}>
                        <Typography variant="h6" color="primary.light">
                            Comerciante
                        </Typography>
                        <small>Estoque compartilhado · Andar {view.config.floor}</small>
                        {data.market.offers.map((o) => (
                            <Button
                                key={o.id}
                                data-offer={o.id}
                                {...bind(o.sold ? undefined : o)}
                                onClick={() => inspect(o.id)}
                                sx={{
                                    gap: 1,
                                    textTransform: "none",
                                    justifyContent: "flex-start",
                                    border: "1px solid",
                                    touchAction: o.sold ? "pan-y" : "none",
                                    opacity: drag?.id === o.id ? 0.36 : 1,
                                    borderColor: offerId === o.id ? "#ffcc69" : "#584034",
                                    bgcolor: offerId === o.id ? "#47312b" : "#100c16",
                                }}
                            >
                                {icon(o.key)}
                                <Stack alignItems="start" sx={{ flex: 1, color: "white" }}>
                                    {name(o.key)}
                                    <small style={{ color: "#baaa97" }}>
                                        {o.remaining !== undefined
                                            ? `Restantes: ${o.remaining}`
                                            : ItemRegistry.isComponent(o)
                                              ? "Componente"
                                              : "Completo"}
                                    </small>
                                </Stack>
                                {o.sold ? o.key === Potion.key ? "Esgotada" : "Vendida" : <Gold value={o.price} />}
                            </Button>
                        ))}
                        {offer && (
                            <Stack gap={0.5} fontSize={13}>
                                <strong>{name(offer.key)}</strong>
                                <Button variant="contained" disabled={offer.sold || gold < offer.price} onClick={() => send("buy", offer.id)}>
                                    Comprar · {offer.price}
                                </Button>
                                {!offer.sold && gold < offer.price && <small>Ouro insuficiente.</small>}
                                {describe(offer.key).descriptionLines.map((line) => (
                                    <span key={line}>{line}</span>
                                ))}
                                {comparison?.result && <strong>Combinação: {name(comparison.result)}</strong>}
                                {offer.key === Potion.key ? null : comparison?.stats ? (
                                    <details>
                                        <summary style={{ cursor: "pointer" }}>Comparar atributos</summary>
                                        <Comparison current={data.stats} next={comparison.stats} />
                                    </details>
                                ) : (
                                    <small>Sem espaço compatível para equipar.</small>
                                )}
                            </Stack>
                        )}
                    </Stack>
                </Paper>
            )}
            <Paper data-scroll="" sx={{ ...surface, ...scroll, width: 434, maxWidth: "100%" }}>
                <Stack gap={1}>
                    <Stack direction="row" alignItems="center" gap={1}>
                        <CharacterAvatar name={view.hero} size={48} />
                        <Stack flex={1}>
                            <b style={{ textTransform: "capitalize" }}>
                                {view.hero} · Nv. {view.formation?.rows.find((r) => r.name === view.hero)?.level ?? training.level}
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
                    {view.formation && <AdventureEquipmentSelector party={view.formation} focus={focus} onSelect={setFocus} />}
                    <Typography variant="overline" color="primary.light" lineHeight={1.4}>
                        Equipamentos de {label}
                    </Typography>
                    {slots([...equipped, ...data.temporary], MAX_EQUIPPED_ITEMS, true)}
                    <details open={!!item && item.key !== Potion.key && !pair && !selling}>
                        <summary style={{ cursor: "pointer" }}>Atributos</summary>
                        <Comparison current={data.stats} next={recipe && second && bag.includes(second) && !worn ? undefined : forecast?.stats} />
                    </details>
                    <Typography variant="overline" color="primary.light" lineHeight={1.4}>
                        Sua mochila · {bag.length}/{economy.capacity}
                    </Typography>
                    {slots(bag, economy.capacity, false)}
                    {!detail ? (
                        <small>Selecione um item para inspecionar ou arraste para um espaço.</small>
                    ) : (
                        <Stack gap={0.5} fontSize={13}>
                            <strong>
                                {name(detail.key)} ·{" "}
                                {detail.key === Potion.key
                                    ? "Consumível"
                                    : linked
                                      ? "Vinculado às luvas"
                                      : ItemRegistry.isComponent(detail)
                                        ? "Componente"
                                        : "Completo"}
                            </strong>
                            {describe(detail.key).descriptionLines.map((l) => (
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
                            {item && item.key !== Potion.key && !forecast?.stats && !recipe && <small>Sem espaço compatível para equipar.</small>}
                            {item && (
                                <Stack ref={actions} direction="row" flexWrap="wrap" gap={0.5}>
                                    {item.key === Potion.key ? (
                                        <Button variant="contained" onClick={() => send("drink", item.id)}>
                                            Usar em você
                                        </Button>
                                    ) : recipe && second ? (
                                        <>
                                            <Button
                                                variant="contained"
                                                onClick={() => {
                                                    send("combine", item.id, second.id, worn || equipped.includes(second) ? focus : undefined)
                                                    pick("")
                                                }}
                                            >
                                                Combinar
                                            </Button>
                                            <Button onClick={() => choose("")}>Cancelar</Button>
                                        </>
                                    ) : (
                                        <>
                                            <Button
                                                variant="contained"
                                                onClick={() =>
                                                    forecast?.result && !worn
                                                        ? send(
                                                              "combine",
                                                              item.id,
                                                              equipped.find((i) => ItemRegistry.combinationResultFor(i.key, item.key))?.id,
                                                              focus,
                                                          )
                                                        : send(worn ? "remove" : "equip", item.id, undefined, focus)
                                                }
                                            >
                                                {worn ? "Remover" : forecast?.result ? "Combinar" : "Equipar"}
                                            </Button>
                                            {!(worn && focus) && <Button onClick={() => send("drop", item.id)}>Soltar</Button>}
                                            {shop && !(worn && focus) && (
                                                <Button color="warning" onClick={() => sell(item.id, selling)}>
                                                    {selling ? "Confirmar venda" : "Vender"} · {price(item)}
                                                </Button>
                                            )}
                                        </>
                                    )}
                                </Stack>
                            )}
                            {item && ItemRegistry.isComponent(item) && (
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
