import type { PartyView } from "./Party/AdventureParty"

// Published state of a fallen ally. Kept here so Node tests do not load the party runtime.
export const fallenState = "Caído"

export type TraitRow = PartyView["traits"][number]
export type AllyRow = PartyView["rows"][number]

export const activeTraits = (traits: readonly TraitRow[] = []) => traits.filter((t) => t.stage)
export const traitCount = (t: TraitRow) => `${t.count}${t.next ? " / " + t.next : ""}`

export function traitSummary(traits: readonly TraitRow[] = []) {
    const active = activeTraits(traits)
    return active.length ? active.map((t) => `${t.name} ${traitCount(t)}`).join(" · ") : "Nenhum trait ativo"
}

// Greedy word wrap shared by the measurement and the drawing of the trait list.
export function wrap(text: string, columns: number) {
    const lines: string[] = []
    let line = ""
    for (const word of text.split(/\s+/).filter(Boolean)) {
        const next = line ? line + " " + word : word
        if (next.length <= columns || !line) line = next
        else {
            lines.push(line)
            line = word
        }
        while (line.length > columns) {
            lines.push(line.slice(0, columns))
            line = line.slice(columns)
        }
    }
    if (line) lines.push(line)
    return lines
}

// Average bold glyph width relative to the font size.
export const glyph = 0.58
export const traitRow = { title: 1.5, line: 1.3, gap: 0.5 }

export type TraitEntry = { trait: TraitRow; lines: string[]; y: number; height: number }
// Splits the active traits into pages that never exceed the available height.
export function traitPages(traits: readonly TraitRow[], width: number, height: number, font: number) {
    const columns = Math.max(8, Math.floor(width / (font * glyph)))
    const pages: TraitEntry[][] = []
    let page: TraitEntry[] = [],
        y = 0
    for (const trait of activeTraits(traits)) {
        const lines = wrap(trait.effect, columns)
        const room = Math.max(0, Math.floor((height - traitRow.title * font) / (traitRow.line * font)))
        const shown = lines.slice(0, Math.max(1, room))
        const size = (traitRow.title + shown.length * traitRow.line) * font
        if (page.length && y + size > height) {
            pages.push(page)
            page = []
            y = 0
        }
        page.push({ trait, lines: shown, y, height: size })
        y += size + traitRow.gap * font
    }
    if (page.length) pages.push(page)
    return pages
}

// True when a trait reached a higher stage than in the previous reading. The first reading never blinks.
export function traitRises(previous: readonly TraitRow[] | undefined, traits: readonly TraitRow[]) {
    if (!previous) return false
    return traits.some((t) => t.stage > (previous.find((p) => p.name === t.name)?.stage ?? 0))
}

export const fallen = (row: Pick<AllyRow, "state">) => row.state === fallenState

export const messageDuration = 6000
export const traitBlink = { duration: 1400, period: 350, alpha: 0.5 }
// Blink opacity over the trait pill, zero once the blink is over.
export function blinkAlpha(remaining: number) {
    if (remaining <= 0) return 0
    const wave = 0.5 + 0.5 * Math.cos((2 * Math.PI * (traitBlink.duration - remaining)) / traitBlink.period)
    return traitBlink.alpha * wave * Math.min(1, remaining / traitBlink.duration + 0.25)
}

// Decides whether a HUD message is visible: persistent messages stay, warnings fade once.
export class MessageFade {
    private text = ""
    private until = 0
    show(text: string, persistent: boolean, now: number) {
        if (!text) {
            this.text = ""
            return false
        }
        if (persistent) {
            this.text = text
            this.until = Infinity
            return true
        }
        if (text !== this.text) {
            this.text = text
            this.until = now + messageDuration
        }
        return now < this.until
    }
    // Moment when the current warning disappears, if it is still shown.
    expiry(now: number) {
        return this.text && Number.isFinite(this.until) && now < this.until ? this.until : undefined
    }
}
