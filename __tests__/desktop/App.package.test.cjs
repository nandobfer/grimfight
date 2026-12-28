// Opens the real package: pnpm build-nolog, pnpm desktop:package, then pnpm exec node --test __tests__/desktop/App.package.test.cjs
const assert = require("node:assert/strict")
const { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } = require("node:fs")
const { createHash } = require("node:crypto")
const { createServer } = require("node:http")
const { join } = require("node:path")
const { test } = require("node:test")
const observeScene = require("../game-adventure/observeScene.cjs")
const { zone } = require("../game-adventure/inventoryCanvas.cjs")
const { fillSeed } = require("../game-adventure/lobbyBrowser.cjs")
const { open, newProfile, packaged, savedFile, savedNames } = require("./packagedApp.cjs")

const shots = process.env.DESKTOP_SHOTS
const LONG = { timeout: 180000 }
const expedition = "grimfight%3Aadventure%3Aexpedition"
const button = (page, name) => page.getByRole("button", { name, exact: typeof name === "string" })
const shot = async (page, name) => shots && (await page.screenshot({ path: join(shots, name + ".jpg"), quality: 85, type: "jpeg" }))

function session(t) {
    const data = newProfile()
    const running = new Set()
    const missing = new Set()
    t.after(async () => {
        for (const game of running) await game.kill()
        rmSync(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
        assert.deepEqual([...missing], [], "the game asked for files that are not in the package")
    })
    return {
        data,
        async start(options) {
            const game = await open(data, options)
            running.add(game)
            void game.exit.then(() => running.delete(game))
            game.page.on("response", (response) => response.status() === 404 && missing.add(response.url()))
            game.page.on("pageerror", (error) => t.diagnostic(error.stack ?? error.message))
            return game
        },
    }
}

/** Leaves through the shell, as Ctrl+Q and the menu do: the page still gets to save. */
async function quit(game) {
    await game.page.evaluate(() => grimfightDesktop.quit()).catch(() => {})
    assert.equal(await game.exit, 0)
}

/** Waits for the Tower and, if it never gets there, says where it stopped. */
async function towerReaches(page, condition) {
    try {
        await page.waitForFunction(condition, null, LONG)
    } catch (error) {
        const seen = await page.evaluate(() => ({
            state: scene.state,
            canPrepare: scene.canPrepare(),
            motion: Boolean(scene.preparation.motion),
            floor: scene.floor,
            lives: scene.playerLives,
            fps: scene.game.loop.actualFps,
            frame: scene.game.loop.frame,
            combatMs: scene.combatClock.nowMs,
            visibility: document.visibilityState,
            battle: scene.battleTimer?.snapshot(),
            alive: [scene.playerTeam, scene.enemyTeam].map((team) => team?.getChildren().filter((unit) => unit.active && unit.health > 0).map((unit) => [unit.name, Math.round(unit.health), Math.round(unit.x), Math.round(unit.y)])),
        }))
        // A new error: the original stack is already written, so a longer message would not be reported.
        throw Error(`${error.message} ${JSON.stringify(seen)}`, { cause: error })
    }
}

test("Tower without network: a cleared floor and the settings survive closing the app", async (t) => {
    const { data, start } = session(t)
    let game = await start()
    let { page } = game
    await button(page, "Jogar").waitFor()
    assert.equal(page.url(), "app://grimfight/")
    // Nothing from the browser edition and nothing from Node reaches the page.
    assert.equal(await button(page, "Instalar jogo").count(), 0)
    assert.equal(await page.getByText("Disponível offline").count(), 0)
    assert.deepEqual(await page.evaluate(async () => [typeof process, typeof require, (await navigator.serviceWorker.getRegistrations().catch(() => [])).length]), ["undefined", "undefined", 0])
    await shot(page, "menu")
    await observeScene(page)
    await button(page, "Jogar").click()
    await button(page, "Torre Infinita").click()
    await button(page, "Masmorra").click()
    await page.waitForFunction(() => window.scene?.canPrepare() && !scene.preparation.motion, null, LONG)
    assert.equal(await page.evaluate(() => scene.game.renderer.type === 2), true, "WebGL")
    const press = async (control) => {
        const [x, y] = await page.evaluate((control) => {
            const hud = scene.preparation
            const offer = hud.layout.offers.find((_, i) => !scene.playerTeam.store.items[i].sold)
            const [x, y] = control === "buy" ? [offer.x + offer.w / 2, offer.foot - 9] : hud.controlCenter("fight")
            const r = scene.game.canvas.getBoundingClientRect()
            return [r.left + (x * r.width) / scene.scale.width, r.top + (y * r.height) / scene.scale.height]
        }, control)
        await page.mouse.click(x, y)
    }
    const tower = () => page.evaluate(() => ({ floor: scene.floor, lives: scene.playerLives, gold: scene.playerGold, team: scene.playerTeam.getChildren().map((u) => u.name) }))
    const first = await tower()
    // A lost attempt repeats the floor: keep fighting until one is cleared.
    for (let attempt = 0; attempt < 6 && (await tower()).floor === first.floor; attempt++) {
        const before = await page.evaluate(() => scene.playerTeam.store.items.filter((i) => i.sold).length)
        await press("buy")
        await page.waitForFunction((n) => scene.playerTeam.store.items.filter((i) => i.sold).length > n && !scene.preparation.motion, before, { timeout: 5000 }).catch(() => {})
        await press("fight")
        await towerReaches(page, () => scene.state === "fighting")
        if (!attempt) await shot(page, "torre")
        await towerReaches(page, () => scene.canPrepare() && !scene.preparation.motion)
    }
    const cleared = await tower()
    assert.ok(cleared.floor > first.floor, JSON.stringify({ first, cleared }))
    await page.evaluate(() => scene.graphicsQuality.setPreset("low"))
    await quit(game)
    assert.equal(JSON.parse(savedFile(data, "saves", "progress")).floor, cleared.floor)
    assert.equal(savedFile(data, "settings", "graphics-preset"), "low")
    assert.equal(existsSync(join(data, "grimfight.log")) && /Save failed|damaged/.test(readFileSync(join(data, "grimfight.log"), "utf8")), false)

    game = await start()
    page = game.page
    await observeScene(page)
    await button(page, "Continuar").click()
    await page.waitForFunction(() => window.scene?.canPrepare(), null, LONG)
    assert.deepEqual(await tower(), cleared)
    assert.equal(await page.evaluate(() => scene.graphicsQuality.preset ?? grimfightDesktop.storage.getItem("graphics-preset")), "low")
    t.diagnostic(JSON.stringify({ first, cleared, files: savedNames(data) }))
})

test("solo Adventure without network: closing halfway resumes, and the floor can be finished", async (t) => {
    const { data, start } = session(t)
    let game = await start()
    let { page } = game
    const enter = async () => {
        await observeScene(page)
        await button(page, "Jogar").click()
        await button(page, "Aventura").click()
    }
    const playing = (floor) => page.waitForFunction((floor) => window.scene?.adventureHud?.layer === "world" && scene.floor === floor && scene.combatClock.nowMs > 0, floor, LONG)
    await enter()
    await button(page, /Laherce/i).click()
    await fillSeed(page, "42")
    await page.waitForFunction(() => [...document.images].every((image) => image.complete))
    assert.deepEqual(await page.evaluate(() => [...document.images].filter((image) => !image.naturalWidth).map((image) => image.src)), [])
    await shot(page, "lobby")
    await button(page, "Iniciar aventura").click()
    await playing(1)
    const x = await page.evaluate(() => scene.hero.x)
    await page.keyboard.down("d")
    await page.waitForFunction((x) => scene.hero.x > x + 40, x)
    await page.keyboard.up("d")
    await shot(page, "aventura")
    await page.waitForFunction(() => !scene.hero.moving && scene.hero.body.velocity.length() === 0)
    // Closed right after moving, before the periodic save: only the save on exit can keep this place.
    const place = await page.evaluate(() => {
        const at = [scene.hero.x, scene.hero.y].map(Math.round)
        grimfightDesktop.quit()
        return at
    })
    assert.equal(await game.exit, 0)
    const saved = JSON.parse(savedFile(data, "saves", expedition))
    const actor = saved.floor.actors.find((a) => a.id === "laherce")
    assert.deepEqual([actor.x, actor.y].map(Math.round), place)

    game = await start()
    page = game.page
    await enter()
    await button(page, /Continuar sozinho/i).click()
    await playing(1)
    const resumed = await page.evaluate(() => [scene.hero.x, scene.hero.y])
    assert.ok(Math.hypot(resumed[0] - place[0], resumed[1] - place[1]) < 8, JSON.stringify({ place, resumed }))

    // The way to the boss is shortened and the hero is made strong; gate, fight, reward and stairs are the game's own.
    await page.evaluate(() => {
        const { gate, center } = scene.expedition
        const at = { x: gate.bounds.x + gate.bounds.width / 2, y: gate.bounds.y + gate.bounds.height / 2 }
        const away = gate.bounds.width > gate.bounds.height ? { x: 0, y: Math.sign(at.y - center.y) } : { x: Math.sign(at.x - center.x), y: 0 }
        for (const enemy of scene.enemyTeam.getChildren()) enemy.frozen = true
        scene.hero.teleportTo(at.x + 80 * away.x, at.y + 80 * away.y)
        scene.view = undefined
    })
    // The recruit also stands at the gate: pointing at the gate chooses it, as for a player.
    await page.waitForFunction(() => {
        const { hero, view } = scene
        return view && hero.x > view.x && hero.x < view.x + view.width && hero.y > view.y && hero.y < view.y + view.height
    })
    await page.waitForTimeout(500)
    const pointer = await page.evaluate(() => {
        const { x, y, width, height } = scene.expedition.gate.bounds
        const r = scene.game.canvas.getBoundingClientRect()
        const v = scene.view
        return [r.left + ((x + width / 2 - v.x) * r.width) / v.width, r.top + ((y + height / 2 - v.y) * r.height) / v.height]
    })
    await page.mouse.move(...pointer)
    await page.waitForFunction(() => scene.geometry.interaction.near?.bounds.gate)
    await page.keyboard.press("e")
    await zone(page, "Enfrentar").click()
    await page.waitForFunction(() => scene.expedition.flow.phase === "battle", null, LONG)
    await shot(page, "chefe")
    await page.evaluate(() => {
        const strike = () => {
            if (scene.expedition.flow.phase !== "battle") return
            const { king } = scene.expedition
            scene.hero.heal(scene.hero.maxHealth)
            king.takeDamage(king.maxHealth, scene.hero, "true")
        }
        const timer = setInterval(() => (scene.expedition.flow.phase === "battle" ? strike() : clearInterval(timer)), 250)
    })
    await page.waitForFunction(() => scene.expedition.flow.phase === "won", null, LONG)
    await page.evaluate(() => {
        const c = scene.expedition.center
        scene.hero.teleportTo(c.x, c.y - 190)
        scene.view = undefined
    })
    await page.waitForFunction(() => scene.geometry.interaction.near)
    await page.keyboard.press("e")
    await zone(page, "Descer").click()
    await observeScene(page).catch(() => {})
    await page.waitForFunction(() => JSON.parse(grimfightDesktop.storage.getItem("grimfight:adventure:expedition")).config?.floor === 2, null, LONG)
    await quit(game)
    assert.equal(JSON.parse(savedFile(data, "saves", expedition)).config.floor, 2)
})

/** A second publication of the packaged game. `edit` changes the entry script. */
function publish(folder, version, edit) {
    const release = JSON.parse(readFileSync(join(folder, "resources/game/offline.json")))
    const changed = new Map()
    for (const file of release.files) {
        file.url = file.url.replace("?v=" + release.version, "?v=" + version)
        const entry = file.file.startsWith("assets/index-") && file.file.endsWith(".js")
        if (!entry && file.file !== "index.html") continue
        const text = readFileSync(join(folder, "resources/game", file.file), "utf8").replaceAll(release.version, version)
        const data = Buffer.from(entry ? edit(text) : text + `<!-- ${version} -->`)
        changed.set(file.url, data)
        file.hash = createHash("sha256").update(data).digest("hex")
        file.size = data.length
    }
    return { release: { ...release, version }, changed }
}

test("updates itself from the site, keeps the saves and undoes a broken release", async (t) => {
    const { data, start } = session(t)
    const folder = join(newProfile(), "app")
    cpSync(packaged, folder, { recursive: true, verbatimSymlinks: true })
    t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }))
    const a = JSON.parse(readFileSync(join(folder, "resources/game/offline.json"))).version
    const next = (version) => (parseInt(version, 36) + 1).toString(36)
    const b = next(a)
    const c = next(b)
    let site = publish(folder, b, (text) => text)
    let requests = []
    const server = createServer((request, response) => {
        requests.push(request.url)
        if (request.url === "/offline.json") return response.end(JSON.stringify(site.release))
        const body = site.changed.get(request.url)
        response.writeHead(body ? 200 : 404)
        response.end(body)
    })
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
    t.after(() => server.close())
    writeFileSync(join(folder, "resources/channel.json"), JSON.stringify({ name: "test", updates: true, site: "http://127.0.0.1:" + server.address().port }))
    const online = { folder, offline: false }
    const version = (page) => page.evaluate(async () => (await (await fetch("/index.html")).text()).match(/<!-- (\w+) -->/)?.[1])

    let game = await start(online)
    await game.page.getByText("Atualização pronta").waitFor()
    assert.equal(await version(game.page), undefined)
    // Only the two changed files crossed the network.
    assert.deepEqual(requests.sort(), ["/offline.json", ...site.changed.keys()].sort())
    await game.page.evaluate(() => grimfightDesktop.storage.setItem("gamerecords", "[]"))
    await shot(game.page, "atualizacao")
    await button(game.page, "Reiniciar e atualizar").click()
    await game.page.waitForFunction(async (b) => (await (await fetch("/index.html")).text()).includes(b), b)
    await button(game.page, "Jogar").waitFor()
    assert.equal(await game.page.evaluate(() => grimfightDesktop.storage.getItem("gamerecords")), "[]")
    assert.equal(await game.page.getByText("Atualização pronta").count(), 0)
    assert.deepEqual(readdirSync(join(data, "backups")).map((name) => name.split("_")[1]), [a])
    await quit(game)

    game = await start({ folder })
    await button(game.page, "Jogar").waitFor()
    assert.equal(await version(game.page), b, "downloaded release opens without network")
    await quit(game)

    // C never shows its menu: the app returns to B by itself and stays there.
    site = publish(folder, c, () => "throw Error('broken release')")
    game = await start(online)
    await game.page.getByText("Atualização pronta").waitFor()
    await button(game.page, "Reiniciar e atualizar").click()
    await game.page.waitForFunction(async (c) => (await (await fetch("/index.html")).text()).includes(c), c)
    await button(game.page, "Jogar").waitFor({ timeout: 90000 })
    assert.equal(await version(game.page), b)
    assert.equal(await game.page.evaluate(() => grimfightDesktop.storage.getItem("gamerecords")), "[]")
    await quit(game)
    requests = []
    game = await start(online)
    await button(game.page, "Jogar").waitFor()
    while (!requests.length) await new Promise((resolve) => setTimeout(resolve, 100))
    await game.page.waitForTimeout(1500)
    assert.deepEqual(requests, ["/offline.json"])
    assert.equal(await version(game.page), b)
    await quit(game)
})

test("finishes an interrupted move of old saves and opens when a save can't be read", async (t) => {
    const { data, start } = session(t)
    const old = { progress: '{"floor":3}', gamerecords: "[]", "graphics-preset": "low" }
    const launch = async () => {
        const game = await start()
        await button(game.page, "Jogar").waitFor()
        return game
    }
    const state = (page) =>
        page.evaluate((keys) => {
            const read = (storage) => Object.fromEntries(keys.map((key) => [key, storage.getItem(key)]))
            return { files: read(grimfightDesktop.storage), browser: read(localStorage) }
        }, Object.keys(old))
    let game = await launch()
    // The process ended with one save copied: the originals are whole and the move is not recorded.
    const refused = await game.page.evaluate((old) => {
        for (const [key, value] of Object.entries(old)) localStorage.setItem(key, value)
        grimfightDesktop.storage.setItem("progress", old.progress)
        // Copied by that move and erased by the player afterwards, while the files were refused.
        grimfightDesktop.storage.setItem("characters", "[]")
        grimfightDesktop.storage.setItem("storage-moving", JSON.stringify([...Object.keys(old), "characters"]))
        // No room left for any new key, as in a profile that reached the browser's quota.
        for (let size = 1 << 22, i = 0; size >= 1; ) {
            try {
                localStorage.setItem("filler" + i++, "x".repeat(size))
            } catch {
                size = size === 1 ? 0 : size >> 1
            }
        }
        try {
            localStorage.setItem("storage-moving", "[]")
            return "accepted"
        } catch (error) {
            return error.name
        }
    }, old)
    assert.equal(refused, "QuotaExceededError")
    await quit(game)
    rmSync(join(data, "settings/storage-migrated.save"))

    game = await launch()
    const moved = { files: old, browser: { progress: null, gamerecords: null, "graphics-preset": null } }
    assert.deepEqual(await state(game.page), moved)
    assert.deepEqual(await game.page.evaluate(() => [grimfightDesktop.storage.getItem("characters"), grimfightDesktop.storage.getItem("storage-moving")]), [null, null])
    await game.page.evaluate(() => grimfightDesktop.storage.setItem("progress", '{"floor":4}'))
    await quit(game)
    assert.deepEqual(savedNames(data, "settings").sort(), ["graphics-preset.save", "storage-migrated.save"])

    // A directory in place of the file can't be read on any system.
    const progress = join(data, "saves/progress.save")
    rmSync(progress)
    mkdirSync(progress)
    game = await launch()
    assert.deepEqual(await state(game.page), moved, "the previous copy")
    await game.page.evaluate(() => grimfightDesktop.storage.setItem("progress", '{"floor":5}'))
    await quit(game)
    assert.equal(savedFile(data, "saves", "progress"), '{"floor":5}')
    assert.equal(existsSync(progress + ".unread"), true)
    assert.match(readFileSync(join(data, "grimfight.log"), "utf8"), /progress\.save could not be read .*using the previous copy/)
})

test("a second launch focuses the running game instead of sharing its saves", async (t) => {
    const { data, start } = session(t)
    const game = await start()
    await button(game.page, "Jogar").waitFor()
    await assert.rejects(open(data), /The app closed \(0\)/)
    assert.equal(await button(game.page, "Jogar").count(), 1)
})
