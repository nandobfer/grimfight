// The character sheet shows the replicated ability with the names of the reader's version.
// The host replicates name and description with the former names (what older guests render as received);
// this version's sheet must show them with the new names.
const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, wait, shot } = require("./economyBrowser.cjs")

for (const [hero, current, former] of [
    ["Lalatrina", /\bLalatrina\b/, /\bLalatina\b/],
    ["Statik", /\bGnu's Rage\b/, /\bGuinsoo's Rage\b/],
])
    test(`a ficha de ${hero} mostra a habilidade com os nomes desta versão`, async (t) => {
        const [p] = await party(t, `names-${hero.toLowerCase()}`, false, hero)
        await p.keyboard.press("c")
        await wait(p, () => s.adventureHud.layer === "character")
        // the wide sheet shows the ability name and its description next to the attributes
        await wait(p, () => s.scale.width >= 760 && s.scale.height >= 550)
        const sheet = await p.evaluate(() => {
            const details = s.inventoryHud.model.data.details
            const panel = s.adventureHud.panel
            const shown = panel.texts.filter((text) => text.visible).map((text) => text.text).join(" ")
            return { sent: `${details.ability}\n${details.description}`, shown }
        })
        await shot(p, `names-${hero.toLowerCase()}`)
        // what the host replicates: the former names, which a guest on the previous version renders as is
        assert.match(sheet.sent, former)
        assert.doesNotMatch(sheet.sent, current)
        // what this version's sheet renders from that snapshot
        assert.match(sheet.shown, current)
        assert.doesNotMatch(sheet.shown, former)
    })
