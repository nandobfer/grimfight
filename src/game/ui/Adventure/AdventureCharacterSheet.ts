import { AdventurePanel, cream, gold, muted, describe } from "./AdventurePanel"
import { selector } from "./AdventureInventoryPanel"
import type { AdventureInventoryPresentation } from "../../systems/Adventure/Economy/AdventureInventoryPresentation"
import { labels, statKeys } from "../../systems/Adventure/Economy/AdventureEquipment"
import { allyLabel } from "../../systems/Adventure/Economy/AdventureItemTargets"
import { rect } from "../../systems/Adventure/Economy/AdventureInventoryLayout"
import { abilityState, experienceInfo } from "../../systems/Adventure/AdventureCharacterPresentation"
import type { AdventureView, Rect } from "../../systems/Adventure/AdventureTypes"
import { memberships, synergies } from "../../systems/Adventure/Party/AdventureTraits"
import { candidates, capacity } from "../../systems/Adventure/Party/AdventureRecruitment"
import { companionLevel } from '../../systems/Adventure/Expedition/AdventureExperience'
import { adventureSheet } from '../../systems/Adventure/AdventureCharacterPresentation'
import { economy } from "../../systems/Adventure/Economy/AdventureEconomyBalance"
import { CharacterRegistry } from "../../creature/CharacterRegistry"
import { EventBus } from "../../tools/EventBus"
import { characterDisplayName, localizeCharacterText } from "../../creature/CharacterDisplayName"

const colors: Record<string, string> = { "info.main": "#76c9ff", "success.main": "#8ce8af", "primary.main": gold, "error.main": "#ff9385" }
const explanations: Record<string, string> = {
    attackDamage: "Dano físico dos ataques básicos",
    abilityPower: "Potência usada pelas habilidades",
    armor: "Redução do dano físico recebido",
    attackSpeed: "Ataques básicos por segundo",
    critChance: "Chance de causar dano crítico",
    critDamageMultiplier: "Multiplicador de dano em acertos críticos",
    lifesteal: "Vida recuperada ao causar dano",
    armorPenetration: "Porção da armadura ignorada",
    manaOnHit: "Mana recebida quando atingido",
    manaPerAttack: "Mana por ataque básico",
    manaPerSecond: "Regeneração de mana por segundo",
    maxHealth: "Capacidade de vida sem escudo",
    maxMana: "Mana necessária para ativar a habilidade",
}
export function meter(p: AdventurePanel, r: Rect, n: number, max: number, extra = 0, color = 0x359568, alpha = 1) {
    const ratio = r.width / Math.max(1, max, n + extra)
    p.g
        .fillStyle(0x080811, alpha)
        .fillRect(r.x, r.y, r.width, r.height)
        .fillStyle(color, alpha)
        .fillRect(r.x, r.y, ratio * n, r.height)
    if (extra) p.g.fillStyle(0xeac677, alpha).fillRect(r.x + ratio * n, r.y, ratio * extra, r.height)
}
export class AdventureCharacterSheet extends AdventurePanel {
    page = 0
    private abilityPage = 0
    tab = "Atributos"
    item = ""
    choice = ""
    revision = ""
    selected?: string
    refresh = () => {}
    reset() {
        this.abilityPage = 0
        this.page = 0
        this.item = this.choice = ""
        this.tab = "Atributos"
    }
    private textBox(text: string, r: Rect, cursor: "page" | "abilityPage" = "page") {
        // Preserve token colours across word wraps. Paginate by the available height.
        const lines: { text: string; color: string }[][] = [[]],
            limit = Math.floor(r.width / 8.6)
        let used = 0
        for (const segment of text.split(/(\[[^\]]+\])/)) {
            const match = segment.match(/^\[([^:]+):(.*)\]$/),
                color = match ? (colors[match[1]] ?? gold) : cream
            for (const word of (match?.[2] ?? segment).match(/\n|[^\S\n]+|\S+/g) ?? []) {
                if (word === "\n" || used + word.length > limit) {
                    lines.push([])
                    used = 0
                    if (word === "\n") continue
                }
                const line = lines[lines.length - 1],
                    prev = line[line.length - 1]
                if (prev?.color === color) prev.text += word
                else line.push({ text: word, color })
                used += word.length
            }
        }
        const count = Math.max(1, Math.floor((r.height - 34) / 19)),
            pages = Math.ceil(lines.length / count)
        const page = (this[cursor] = Math.max(0, Math.min(this[cursor], pages - 1)))
        lines.slice(page * count, page * count + count).forEach((line, i) => {
            let x = r.x
            for (const run of line) {
                const t = this.label(run.text, x, r.y + 10 + i * 19, 13, run.color, r.x + r.width - x)
                x += t.displayWidth
            }
        })
        if (pages > 1) {
            const x = r.x + r.width / 2,
                y = r.y + r.height - 30
            this.label(`${page + 1} / ${pages}`, x, y + 14, 12, gold, 60, true)
            for (const d of [-1, 1])
                this.button(
                    d < 0 ? "prev" : "next",
                    d < 0 ? "‹" : "›",
                    rect(x + d * 56 - 18, y, 36, 28),
                    page + d >= 0 && page + d < pages
                        ? () => {
                              this[cursor] += d
                              this.refresh()
                          }
                        : undefined,
                )
        }
    }
    private body(name: string, r: Rect) {
        this.g.fillStyle(0x61482d).fillEllipse(r.x + r.width / 2, r.y + r.height - 3, r.width * 0.76, 14)
        this.portrait("body", name, r, false, () => {})
        this.zones.pop()
    }
    character(m: AdventureInventoryPresentation, v: AdventureView, r: Rect, close: () => void, stance?:()=>void) {
        const { x, y, width: w, height: h } = r,
            wide = w >= 760 && h >= 550,
            short = h < 430
        this.frame("Character", r)
        this.button("close-character", "×", rect(x + w - 46, y + 9, 36, 34), close)
        const row = selector(this, m, v, x + 12, y + 9, w - 68, 40, (id) => {
            m.focus = id
            m.pick()
            this.refresh()
        })
        if (!row || !m.data) return
        if (this.selected !== row.id) {
            this.reset()
            this.selected = row.id
        }
        const { details: d, stats, hits } = m.npc ?? m.data
        const items = [...m.gear, ...m.linked],
            item = items.find((i) => i.id === this.item)
        const name = allyLabel(row.name, row.id),
            title = `${name} · Nv. ${row.level}`
        const hp = row.human ? v.hp : row.hp,
            shield = row.human ? v.shield : row.shield,
            mana = row.human ? v.mana : row.mana
        const capacity=row.human?v.capacity:row.capacity
        const ability = `${localizeCharacterText(d.ability)} · ${abilityState(d, mana, capacity)}`
        const center = x + w / 2,
            side = Math.min(270, w * 0.32),
            size = wide ? 192 : short ? 77 : 114
        if (wide) this.label("C H A R A C T E R", center, y + 30, 18, gold, 220, true)
        this.body(row.name, rect(wide ? center - size / 2 : x + 12, y + 61, size, size))
        const cx = wide ? center : x + size + 25 + (w - size - 40) / 2,
            cy = y + (wide ? 268 : 64),
            cw = wide ? 222 : w - size - 44
        this.label((wide ? "" : "Character · ") + title, cx, cy, wide ? 21 : 16, gold, cw, true)
        if(d.stance)this.button('stance','Postura: '+stanceNames(row.name)[d.stance]+' ›',rect(cx-cw/2,cy+10,cw,23),stance)
        else this.label(row.state, cx, cy + 21, 12, muted, cw, true)
        meter(this, rect(cx - cw / 2, cy + 34, cw, 15), hp, stats.maxHealth, shield)
        this.label(`${hp} / ${Math.ceil(stats.maxHealth)}${shield ? " + " + shield : ""}`, cx, cy + 41, 12, "#fff", cw, true)
        if (!d.passive) meter(this, rect(cx - cw / 2, cy + 51, cw, 15), mana, capacity, 0, 0x24579c)
        this.label(d.passive ? ability : `${mana} / ${capacity}`, cx, cy + 58, 12, "#fff", cw, true)
        const progress = m.data.formation
        const npc = progress?.members.find(n => `npc:${n.serial}` === row.id)
        if (progress) {
            const { info, rule } = experienceInfo(progress, npc)
            this.label(info, cx, cy + 76, 12, gold, cw, true)
            if (rule) this.label(rule, cx, cy + 92, 12, cream, cw, true)
        }
        const tabs = ["Atributos", "Habilidade", "Itens", "Traits"],
            ty = y + (short ? 168 : 188)
        if (!wide)
            tabs.forEach((t, i) => {
                const b = rect(x + 10 + (i * (w - 16)) / 4, ty, (w - 16) / 4 - 4, 32)
                this.button(t, t, b, () => {
                    this.tab = t
                    this.page = 0
                    this.refresh()
                })
                if (t === this.tab) this.outline(b)
            })
        const left = wide ? x + 20 : x + 14,
            right = wide ? x + w - side : x + 14,
            width = wide ? side - 18 : w - 28,
            top = wide ? y + 72 : ty + 42,
            bottom = y + h - 12
        const traits = v
            .formation!.traits.filter((t) => memberships.some((a) => a.name === t.name && a.comp.includes(row.name)))
            .map(
                (t) =>
                    `${t.name} · ${t.count} · ${t.stage ? "Estágio " + t.stage : "Inativo"}${t.next ? " · Próximo: " + t.next : ""}\n${t.effect}`,
            )
            .join("\n")
        if (wide || this.tab === "Atributos") {
            const lines = statKeys
                .filter((k) => !d.passive || !/mana/i.test(k))
                .map((k) => {
                    const percent = ["armorPenetration", "critChance", "lifesteal"].includes(k)
                    const value = k === "maxHealth" ? Math.ceil(stats[k]) : stats[k] * (k === "armorPenetration" ? 100 : 1)
                    return [
                        k === "armorPenetration" ? "Penetração" : labels[k],
                        `${+value.toFixed(2)}${percent ? "%" : ""}`,
                        explanations[k],
                    ]
                })
            lines.push(
                ["Movimento", `${+d.speed.toFixed(1)} px/s`, "Velocidade de deslocamento na Aventura"],
                ["Alcance", `${+d.range.toFixed(1)} px`, "Distância efetiva do ataque básico"],
            )
            if (hits.arcanist) lines.push(["Arcanist", "+" + hits.arcanist, "Poder acumulado em combate"])
            const rows = wide ? lines.length : Math.max(1, Math.floor((bottom - top - 32) / 21)),
                pages = Math.ceil(lines.length / rows)
            if (wide) this.label("ATRIBUTOS", left, top, 14, gold)
            if (!wide) this.page = Math.min(this.page, pages - 1)
            const start = wide ? 0 : this.page * rows
            lines.slice(start, start + rows).forEach(([k, val, hint], i) => {
                const yy = top + (wide ? 26 : 10) + i * (wide ? Math.min(23, (h - 226) / lines.length) : 21)
                this.label(k, left, yy, 13, cream, width - 80)
                this.label(val, left + width - 73, yy, 13, gold, 72)
                this.zone(k, rect(left, yy - 10, width, 20), () => {}).hint = hint
            })
            if (!wide && pages > 1)
                this.button("attributes-next", `Mais atributos · ${this.page + 1}/${pages}`, rect(left, bottom - 30, width, 30), () => {
                    this.page = (this.page + 1) % pages
                    this.refresh()
                })
        }
        if (wide || this.tab === "Itens") {
            if (wide) this.label("EQUIPAMENTO", right, top, 14, gold)
            if (!items.length) this.label("Sem equipamentos", right, top + 44, 13, muted)
            items.forEach((i, n) =>
                this.slot(
                    "item:" + i.id,
                    rect(right + n * 54, top + (wide ? 20 : 0), 46, 46),
                    i,
                    i === item,
                    () => {
                        this.item = item === i ? "" : i.id
                        this.page = 0
                        this.refresh()
                    },
                    m.linked.includes(i),
                ),
            )
            const detail = item
                ? `${describe(item.key).name}${m.linked.includes(item) ? " · Temporário" : ""} · Acúmulos: ${hits[item.id] ?? 0}\n${describe(item.key).descriptionLines.join("\n")}`
                : ""
            const yy = top + (wide ? 84 : 54)
            this.textBox(
                detail ||
                    (wide
                        ? "TRAITS\n" + traits
                        : items
                              .map((i) => `${describe(i.key).name}${m.linked.includes(i) ? " · Temporário" : ""} · ${hits[i.id] ?? 0}`)
                              .join("\n")),
                rect(right, yy, width, bottom - yy),
            )
        }
        if (!wide && this.tab === "Traits") this.textBox(traits, rect(left, top, width, bottom - top))
        if (wide || this.tab === "Habilidade") {
            const yy = wide ? y + h - 118 : top
            this.label(ability, left, yy + 6, 15, gold, wide ? w - side - 44 : width)
            const guard=d.guard
            const lines=guard?['',`Guarda Real: ${guard.count}/${guard.limit} · Absorvidas: ${guard.absorbed}`,
                ...(guard.assimilation?[guard.assimilation]:[]),...guard.units.map(s=>
                `#${s.order} ${s.species} · ${s.quality}${s.boss?' (Chefe)':''} · ${s.state} · ${s.ability} · PV ${Math.round(s.hp)} · AD ${Math.round(s.ad)} · AP ${Math.round(s.ap)} · ${s.equipment.map(i=>typeof i==='string'?i:i.trait).join(', ')}`
            )]:[]
            this.textBox([localizeCharacterText(d.description),...lines].join('\n'), rect(left, yy + 24, wide ? w - side - 44 : width, bottom - yy - 24), "abilityPage")
        }
    }
    recruit(m: AdventureInventoryPresentation, v: AdventureView, r: Rect, close: () => void) {
        const data = m.data!,
            party = v.formation,
            offer = data.formation?.offer
        if (!offer || !party) return
        const { rows } = party,
            revision = data.formation!.revision,
            key = revision + ":" + rows.map((a) => a.id).join(",")
        if (this.revision !== key) {
            this.revision = key
            this.reset()
        }
        const removed = rows.find((a) => a.id === this.choice),
            npcs = rows.filter((a) => !a.human),
            full = rows.length >= capacity
        const def = CharacterRegistry.definition(offer),
            s = adventureSheet(def, companionLevel(data.formation!.level))
        const after = synergies([...rows.filter((a) => a !== removed).map((a) => a.name), offer])
        const reasons = candidates(
            rows.filter((a) => a.human).map((a) => a.name),
            memberships,
        ).find((c) => c.name === offer)?.reasons
        const lines = [
            `[primary.main:${s.abilityName}] · ${def.ctor.describeAbility(s)}`,
            reasons?.map((t) => `${t.name} com ${t.heroes.map(characterDisplayName).join(" e ")}`).join(" · "),
        ]
        if (rows.some((a) => a.name === offer)) lines.push("Cópias não aumentam a contagem de sinergias.")
        for (const name of new Set([...party.traits, ...after].map((t) => t.name))) {
            const a = party.traits.find((t) => t.name === name),
                b = after.find((t) => t.name === name),
                delta = (b?.stage ?? 0) - (a?.stage ?? 0)
            lines.push(
                `${name} · ${a?.count ?? 0} → ${b?.count ?? 0} · ${delta > 0 ? "Ativado" : delta < 0 ? "Perdido" : b?.stage ? "Mantido" : "Inativo"} ${b?.next ? "· Próximo: " + b.next : ""} · ${b?.effect ?? a?.effect}`,
            )
        }
        const w = Math.min(r.width, 670),
            x = r.x + (r.width - w) / 2,
            height = Math.min(r.height, 480),
            y = r.y + (r.height - height) / 2,
            bottom = y + height
        this.frame("Recrutamento", rect(x, y, w, height))
        this.icon(offer, x + 44, y + 45, 62, "hud-")
        this.body(offer, rect(x + w - 82, y + 10, 70, 70))
        this.label(`RECRUTAMENTO · GRUPO ${rows.length}/${capacity}`, x + 86, y + 21, 14, gold, w - 176)
        this.label(`${allyLabel(offer, "")} · Nv. ${s.level}`, x + 86, y + 44, 20, cream, w - 176)
        this.label(
            `${s.maxHealth} PV · ${s.armor} armadura · ${s.attackDamage} AD · ${s.attackSpeed.toFixed(2)} ataques/s`,
            x + 86,
            y + 69,
            13,
            muted,
            w - 176,
        )
        this.textBox(lines.join("\n"), rect(x + 16, y + 88, w - 32, height - (npcs.length ? 204 : 145)))
        const choose = (id: string) => {
            this.choice = id
            this.page = 0
            this.refresh()
        }
        const decide = (other: string) => EventBus.emit("adventure-item", { op: "use", id: `recruit:${revision}`, other })
        if (npcs.length) {
            this.label((full ? "Grupo cheio · " : "") + "Substituir companheiro", x + 14, bottom - 103, 13, gold)
            npcs.forEach((a, i) => {
                const step = (w - 20) / npcs.length,
                    b = rect(x + 12 + i * step, bottom - 91, step - 4, 36)
                this.button("replace:" + a.id, allyLabel(a.name, a.id) + (a.hp ? "" : " · Caído"), b, () => choose(a.id))
                if (a === removed) this.outline(b)
            })
        }
        const count = data.companions[this.choice]?.equipped.length ?? 0,
            returned = Math.min(count, economy.capacity - data.wallet.inventory.length)
        const label = removed
            ? `Confirmar troca de ${allyLabel(removed.name, removed.id)}${count ? ` · Mochila: ${returned} · Chão: ${count - returned}` : ""}`
            : "Confirmar recusa"
        if (this.choice) {
            this.button("confirm", label, rect(x + 12, bottom - 46, w - 118, 36), () => decide(this.choice))
            this.button("Cancelar", "Cancelar", rect(x + w - 100, bottom - 46, 88, 36), () => choose(""))
        } else {
            const step = (w - 20) / 3
            this.button("Recrutar", "Recrutar", rect(x + 12, bottom - 46, step - 4, 36), full ? undefined : () => decide("accept"))
            this.button("Recusar", "Recusar", rect(x + 12 + step, bottom - 46, step - 4, 36), () => choose("decline"))
            this.button("Voltar", "Voltar · Esc", rect(x + 12 + 2 * step, bottom - 46, step - 4, 36), close)
        }
    }
}
import {stanceNames} from '../../systems/Adventure/Heroes/AdventureA10'
