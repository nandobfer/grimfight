// Lobby helpers that work in both layouts: tabs on compact screens, side by side on wide ones.
async function openTab(page, name) {
    await page.getByText("Aventura · Escolha seu herói").waitFor()
    const tab = page.getByRole("tab", { name: new RegExp(`^${name}`) })
    if (await tab.count()) await tab.click()
}

async function fillSeed(page, value) {
    await openTab(page, "Expedição")
    const advanced = page.getByRole("button", { name: "Opções avançadas" })
    if ((await advanced.getAttribute("aria-expanded")) === "false") await advanced.click()
    await page.getByLabel("Seed", { exact: true }).fill(value)
}

module.exports = { openTab, fillSeed }
