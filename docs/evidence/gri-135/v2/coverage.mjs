import { render } from '../../../../scripts/fx-rig/render.ts'
import { measureGas } from '../../../../__tests__/fx-rig/maricuriCoverage.ts'
import { maricuriGas } from '../../../../assets-src/fx/maricuri-gas-cloud/maricuri-gas-cloud.fx.ts'
import { GAS_RADIUS_RATIO } from '../../../../src/game/fx/MaricuriFxGeometry.ts'
import { writeFileSync } from 'node:fs'

const width = maricuriGas.width * maricuriGas.resolution
const { rows } = await render(maricuriGas)
const report = rows.map(({ rgba }) => measureGas(rgba, width, width * GAS_RADIUS_RATIO))
writeFileSync(process.argv[2], JSON.stringify(report, null, 2) + '\n')
for (const key of Object.keys(report[0])) {
    const values = report.map(row => row[key])
    console.log(key, Math.min(...values), Math.max(...values))
}
