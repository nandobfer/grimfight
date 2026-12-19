import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { itemRigs } from '../../assets-src/items/index.ts'
import { bloodthirster } from '../../assets-src/items/blades/bloodthirster.ts'
import { infinityedge } from '../../assets-src/items/blades/infinityedge.ts'
import { guinsoo } from '../../assets-src/items/blades/guinsoo.ts'
import { lichbane } from '../../assets-src/items/blades/lichbane.ts'
import { flickerblade } from '../../assets-src/items/blades/flickerblade.ts'
import { witsend } from '../../assets-src/items/blades/witsend.ts'

const families = { completed: { bloodthirster, infinityedge, guinsoo }, artifact: { lichbane, flickerblade, witsend } }
for (const [category, rigs] of Object.entries(families)) {
    it.each(Object.entries(rigs))(`uses the authored ${category} blade for %s`, (key, rig) => {
        expect(itemRigs[key]).toBe(rig)
        expect(rig.category).toBe(category)
    })
}

it('publishes distinct blades', () => {
    const keys = Object.values(families).flatMap(group => Object.keys(group))
    const images = keys.map(key => readFileSync(`public/assets/items/${key}.png`, 'base64'))
    expect(new Set(images).size).toBe(keys.length)
})
