import { AdventurePanel, describe, descriptionLines, gold, cream, muted, price, type Layout } from "./AdventurePanel"
import { rect } from "../../systems/Adventure/Economy/AdventureInventoryLayout"
import { economy } from "../../systems/Adventure/Economy/AdventureEconomyBalance"
import { AdventureHealthPotion as Potion } from "../../systems/Adventure/Economy/AdventureHealthPotion"
import { allyLabel } from "../../systems/Adventure/Economy/AdventureItemTargets"
import { statKeys, labels } from "../../systems/Adventure/Economy/AdventureEquipment"
import { ItemRegistry } from "../../systems/Items/ItemRegistry"
import { MAX_EQUIPPED_ITEMS } from "../../systems/Items/ItemTransfer"
import type { AdventureInventoryPresentation } from "../../systems/Adventure/Economy/AdventureInventoryPresentation"
import type { AdventureView } from "../../systems/Adventure/AdventureTypes"
import type { Action } from "../../systems/Adventure/Economy/AdventureEconomy"

export function selector(
    panel: AdventurePanel,
    m: AdventureInventoryPresentation,
    v: AdventureView,
    x: number,
    y: number,
    w: number,
    h: number,
    select: (id?: string) => void,
) {
    const party = v.formation,
        members = party?.rows.filter((r) => !r.human || r.name === party.local) ?? []
    const stride = Math.min(52, w / Math.max(1, members.length))
    members.forEach((r, i) => {
        const focus = r.human ? undefined : r.id,
            box = rect(x + i * stride, y, stride - 4, h)
        panel.portrait(r.id, r.name, box, m.focus === focus, () => select(focus))
        if (focus) panel.label("#" + focus.split(":")[1], box.x + 2, box.y + 8, 10, gold)
    })
    return members.find((r) => (m.focus ? r.id === m.focus : r.human))
}
export class AdventureInventoryPanel extends AdventurePanel {
    onCancelConfirmation?: () => void
    character?: () => void
    draw(l: Layout, m: AdventureInventoryPresentation, v: AdventureView, send: (a: Action) => void) {
        this.clear()
        const { x, y, width: w } = l.bag,
            data = m.data!
        this.frame("inventory", l.bag)
        this.label(`Mochila  ·  ${m.bag.length}/${economy.capacity}`, x + 50, y + 21, 16, gold, w - 192)
        this.button("close", "×", rect(x + w - 42, y + 6, 34, 30), () => send({ op: "close", id: "" }))
        const target = selector(this, m, v, x + 9, y + 41, w - 110, l.compact ? 34 : 44, (id) => {
            m.focus = id
            m.pick()
        })
        this.button("character", "Character · C", rect(x + w - 100, y + 42, 92, 32), this.character)
        const line = l.grid.y - (l.compact ? 48 : 60)
        this.label("Equipamento", x + 12, line + 9, 12, muted)
        this.label(target ? allyLabel(target.name, target.id) : allyLabel(v.hero, ""), x + 12, line + 29, 14, gold, w - 182)
        const gear = [...m.gear, ...m.linked]
        for (let i = 0; i < MAX_EQUIPPED_ITEMS; i++) {
            const item = gear[i],
                size = l.compact ? 36 : 44
            this.slot(
                "gear:" + i,
                rect(x + w - 12 - (MAX_EQUIPPED_ITEMS - i) * (size + 6), line, size, size),
                item,
                item?.id === m.selected,
                () => m.pick(item?.id),
                m.linked.includes(item),
            )
        }
        this.g.lineStyle(1, 0x6b5636).lineBetween(x + 12, l.grid.y - 8, x + w - 12, l.grid.y - 8)
        this.zone("grid", l.grid)
        for (let i = l.first * economy.columns; i < (l.first + l.rows) * economy.columns && i < economy.capacity; i++) {
            const item = m.bag[i]
            this.slot("bag:" + i, l.cell(i), item, item?.id === m.selected || item?.id === m.pair, () => m.pick(item?.id))
        }
        if (l.bar) {
            const { track, thumb } = l.bar
            for (const r of [track, thumb])
                this.g.fillStyle(r === thumb ? 0xc0a06a : 0x473527).fillRoundedRect(r.x, r.y, r.width, r.height, 4)
            this.zone("scroll", rect(track.x - 6, track.y, 20, track.height))
        }
        this.button("stats", "Atributos", rect(x + w - 136, y + 6, 86, 30), () => m.pick("stats"))
        if (data.panel === "shop") this.merchant(l, m)
        if (m.selected) this.inspect(l, m, send)
    }

    private merchant(l: Layout, m: AdventureInventoryPresentation) {
        const { x, y, width: w, height: h } = l.shopBox
        this.frame("shop", l.shopBox)
        if (!l.shortShop) {
            this.label("Comerciante", x + 12, y + 20, 16, gold)
            this.label("Estoque compartilhado", x + 136, y + 20, 11, muted, w - 146)
        }
        const step = l.stacked ? (w - 16) / m.offers.length : (h - 44) / m.offers.length
        m.offers.forEach((o, i) => {
            const r = l.stacked
                ? rect(x + 8 + i * step, y + (l.shortShop ? 5 : 36), step - 5, 60)
                : rect(x + 10, y + 40 + i * step, w - 20, step - 6)
            this.slot("offer:" + i, r, undefined, o.id === m.selected, () => m.pick(o.id))
            const z = this.zones[this.zones.length - 1]
            if (!o.sold) z.item = o
            const cx = r.x + (l.stacked ? r.width / 2 : 25),
                cy = r.y + (l.stacked ? 18 : r.height / 2)
            z.image = this.icon(o.key, cx, cy, l.stacked ? 30 : 36).setAlpha(o.sold ? 0.35 : 1)
            if (!l.stacked) {
                this.label(describe(o.key).name, r.x + 50, cy - 9, 14, o.sold ? muted : cream, w - 144)
                this.label(
                    o.remaining !== undefined ? `Restantes: ${o.remaining}` : ItemRegistry.isComponent(o) ? "Componente" : "Completo",
                    r.x + 50,
                    cy + 10,
                    11,
                    muted,
                )
            }
            const px = l.stacked ? cx : r.x + r.width - 36,
                py = l.stacked ? r.y + 46 : cy
            if (o.sold) this.label(o.key === Potion.key ? "Esgotada" : "Vendida", px, py, 12, muted, l.stacked ? r.width - 4 : 62, true)
            else {
                this.coin(px - 11, py)
                this.label(String(o.price), px + 1, py, 14, m.data!.wallet.gold < o.price ? "#ff897e" : gold)
                if (l.stacked && o.remaining !== undefined) this.label(`×${o.remaining}`, r.x + r.width - 17, r.y + 8, 11, gold)
            }
        })
    }

    private inspect(l: Layout, m: AdventureInventoryPresentation, send: (a: Action) => void) {
        const data = m.data!,
            item = m.find(m.selected),
            other = m.owned(m.pair),
            offer = m.offers.find((i) => i.id === m.selected)
        const worn = !!item && m.gear.includes(item),
            linked = !!item && m.linked.includes(item)
        const potion = item?.key === Potion.key
        const recipe = item && other && ItemRegistry.combinationResultFor(item.key, other.key)
        const forecast =
            item && !potion && !linked && !(recipe && !worn && other && m.bag.includes(other))
                ? data.compare(worn && other ? other : item, m.focus)
                : undefined
        const { x, y, width: w, height: h } = l.info
        this.frame("info", l.info)
        this.button("dismiss", "×", rect(x + w - 40, y + 5, 32, 30), () => m.pick())
        const result = recipe || forecast?.result
        const key = result || item?.key
        if (key) this.icon(key, x + 22, y + 21, 28)
        const inlinePages = h < 136
        this.label(
            key ? (result ? "Combinação: " : "") + describe(key).name : "Atributos",
            x + (key ? 42 : 12),
            y + 21,
            15,
            gold,
            w - (inlinePages ? 166 : 90),
        )
        const actions: { title: string; run?: () => void }[] = []
        const lines: { text: string; color?: string; run?: () => void }[] = []
        if (item) {
            const id = item.id,
                target = m.focus
            if (offer) {
                const error = offer.sold
                    ? "Oferta indisponível."
                    : data.wallet.gold < offer.price
                      ? "Ouro insuficiente."
                      : m.bag.length >= economy.capacity
                        ? "Mochila cheia."
                        : ""
                actions.push({ title: `Comprar · ${offer.price}`, run: error ? undefined : () => send({ op: "buy", id }) })
                if (error) lines.push({ text: error, color: "#ff897e" })
            } else if (linked) lines.push({ text: "Vinculado às luvas", color: gold })
            else if (potion) actions.push({ title: "Usar em você", run: () => send({ op: "drink", id }) })
            else if (m.selling || (recipe && other)) {
                actions.push(
                    m.selling
                        ? { title: `Confirmar venda · ${price(item)}`, run: () => send({ op: "sell", id }) }
                        : {
                              title: "Combinar",
                              run: () =>
                                  send({
                                      op: "combine",
                                      id,
                                      other: other!.id,
                                      target: worn || m.gear.includes(other!) ? target : undefined,
                                  }),
                          },
                    { title: "Cancelar", run: () => {
                        this.onCancelConfirmation?.()
                        m.pick(id)
                    } },
                )
            } else {
                const component = forecast?.result && m.gear.find((i) => ItemRegistry.combinationResultFor(item.key, i.key))
                actions.push({
                    title: worn ? "Remover" : component ? "Combinar" : "Equipar",
                    run: () =>
                        send(
                            component ? { op: "combine", id, other: component.id, target } : { op: worn ? "remove" : "equip", id, target },
                        ),
                })
                if (!(worn && target)) {
                    actions.push({ title: "Soltar", run: () => send({ op: "drop", id }) })
                    if (data.panel === "shop")
                        actions.push({
                            title: `Vender · ${price(item)}`,
                            run: () => {
                                if (worn) m.selling = true
                                else send({ op: "sell", id })
                            },
                        })
                }
            }
            if (!potion && !linked && !recipe && !forecast?.stats)
                lines.push({ text: "Sem espaço compatível para equipar.", color: "#ff897e" })
            const category = potion ? "Consumível" : ItemRegistry.isComponent(item) ? "Componente" : "Completo"
            lines.push({ text: other ? `${describe(item.key).name} + ${describe(other.key).name}` : category, color: gold })
            if (key === "thiefsgloves") lines.push({ text: "Bônus vinculados aparecem após equipar." })
            for (const text of descriptionLines(result || item.key)) lines.push({ text, color: muted })
        }
        const current = m.npc?.stats ?? data.stats
        if (!potion && !linked) {
            const stats = statKeys.map((k) => {
                const a = +current[k].toFixed(2),
                    b = +(forecast?.stats?.[k] ?? a).toFixed(2)
                const gain = k === "maxMana" ? a > b : b > a
                return {
                    text: `${labels[k]}   ${a}${a === b ? "" : `  →  ${b}`}`,
                    color: a === b ? cream : gain ? "#9ada94" : "#ff897e",
                    changed: a !== b,
                }
            })
            lines.unshift(...stats.filter((s) => s.changed))
            if (item && ItemRegistry.isComponent(item) && !recipe) {
                for (const r of ItemRegistry.getComponentRecipes(item.key)) {
                    const k = r.components.find((k) => k !== item.key) ?? item.key
                    const partner =
                        !offer && [...m.bag, ...m.gear].find((i) => i.key === k && i.id !== item.id && !(worn && m.gear.includes(i)))
                    lines.push({
                        text: `+ ${describe(k).name} → ${describe(r.result).name}`,
                        color: partner ? gold : muted,
                        run: partner ? () => m.pick(item.id, partner.id) : undefined,
                    })
                }
            }
            lines.push(...stats.filter((s) => !s.changed))
        }
        const stride = (w - 16) / Math.max(1, actions.length)
        actions.forEach((a, i) => this.button(a.title, a.title, rect(x + 8 + i * stride, y + 42, stride - 4, 32), a.run))
        const start = actions.length ? 88 : 50,
            count = Math.max(1, Math.floor((h - start - (inlinePages ? 0 : 32)) / 22))
        const pages = Math.ceil(lines.length / count)
        m.page = Math.max(0, Math.min(m.page, pages - 1))
        lines.slice(m.page * count, (m.page + 1) * count).forEach((line, i) => {
            const cy = y + start + i * 22
            this.label(line.text, x + 12, cy, 13, line.color, w - 24)
            if (line.run) this.zone("recipe:" + i, rect(x + 8, cy - 11, w - 16, 22), line.run)
        })
        if (pages > 1 && inlinePages) {
            this.button("previous", "‹", rect(x + w - 116, y + 5, 32, 30), m.page ? () => m.page-- : undefined)
            this.button("next", "›", rect(x + w - 78, y + 5, 32, 30), m.page + 1 < pages ? () => m.page++ : undefined)
        } else if (pages > 1) {
            this.button("previous", "‹", rect(x + 8, y + h - 33, 55, 28), m.page ? () => m.page-- : undefined)
            this.label(`${m.page + 1} / ${pages}`, x + w / 2, y + h - 19, 12, muted, 100, true)
            this.button("next", "›", rect(x + w - 63, y + h - 33, 55, 28), m.page + 1 < pages ? () => m.page++ : undefined)
        }
    }
}
