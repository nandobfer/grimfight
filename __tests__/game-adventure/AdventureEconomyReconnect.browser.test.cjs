const { test } = require("node:test")
test("reserva, crédito e retorno com inventário e estoque oficiais", { skip: !process.env.COOP }, (t) =>
    require("./economyBrowser.cjs").trade(t, "retorno", true),
)
