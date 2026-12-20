const { test } = require("node:test")
test("disputa, transferência e estoque compartilhado", { skip: !process.env.COOP }, (t) => require("./economyBrowser.cjs").trade(t, "disputa", false))
