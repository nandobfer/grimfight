import ts from "typescript"
import { readFileSync } from "node:fs"
import type { Category } from "../../assets-src/items/rig/types.ts"

const methods = new Map<string, Category>([
    ["registerComponent", "component"],
    ["registerCompleted", "completed"],
    ["registerArtifact", "artifact"],
])
export function catalog(source = readFileSync("src/game/systems/Items/ItemRegistry.ts", "utf8")) {
    const file = ts.createSourceFile("ItemRegistry.ts", source, ts.ScriptTarget.Latest)
    const keys = new Map<string, Category>()
    for (const statement of file.statements) {
        if (!ts.isExpressionStatement(statement) || !ts.isCallExpression(statement.expression)) continue
        const {
            expression: method,
            arguments: [key],
        } = statement.expression
        if (!ts.isPropertyAccessExpression(method) || method.expression.getText(file) !== "ItemRegistry") continue
        const category = methods.get(method.name.text)
        if (!category) continue
        if (!key || !ts.isStringLiteral(key) || !/^[a-z0-9_-]+$/.test(key.text)) throw Error("Expected literal item key")
        keys.set(key.text, category)
    }
    if (!keys.size) throw Error("Empty item catalog")
    return keys
}
