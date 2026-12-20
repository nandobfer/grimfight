# Item Rig 2D — GRI-111

`assets-src/items/relics/sinergizer.ts` compõe os aros, engastes e prisma na camada física. Os núcleos coloridos, conexões e reflexos ficam acima. Todas as concessões compartilham `item-sinergizer`; o nome da cópia identifica o trait.

O consumível exclusivo da Aventura em `assets-src/items/consumables/healthpotion.ts` usa o acabamento de item completo. O exportador acrescenta a fonte depois da validação do catálogo de equipamentos. `pnpm atlas:items` e `pnpm atlas:items --check` incluem `public/assets/items/healthpotion.png`. O `Preloader` carrega o ícone em Aventura; `ItemRegistry` e `itemRigs` continuam exclusivos dos equipamentos.

`pnpm atlas:items` gera um PNG por chave em `public/assets/items/`. `pnpm atlas:items --check` confere formato, dimensões e bytes das saídas. Use Node 24+ e as versões do lockfile.

## Catálogo

`scripts/item-rig/catalog.ts` extrai as chaves e categorias de `ItemRegistry` pela árvore sintática do TypeScript. Várias receitas podem produzir um único item. `ItemRigCatalog.test.ts` compara o catálogo com o registry em execução.

Cada chave exige um rig da mesma categoria em `assets-src/items/index.ts`. O exportador rejeita chaves desconhecidas e ausências.

## Autoria

Cada `ItemRig` em `assets-src/items/pilots/` declara categoria e peças em ordem de pintura. O espaço é 100×100, origem superior esquerda. Cada peça recebe escala local uniforme, rotação em graus ao redor da própria origem e deslocamento `x,y`. Lâminas avançam para cima a partir da guarda. O cabo segue para baixo. `compose.ts` aplica a sombra da silhueta sobre o fundo antes de pintar o equipamento e a moldura. `render.ts` rasteriza a 8×, reduz com Lanczos e aplica nitidez leve uma única vez.

Exemplo mínimo de composição, sem alterar o exportador:

```ts
import { core } from '../rig/cores.ts'
import { handle } from '../rig/handles.ts'
import { gleam } from '../rig/lighting.ts'
import type { ItemRig } from '../rig/types.ts'

export const rod: ItemRig = { category: 'component', parts: [
    { x: 61, y: 39, angle: 45, scale: 1.8, svg: handle('steel') },
    { x: 66, y: 34, svg: core('#944aff', 20) },
    { x: 60, y: 28, svg: gleam(0, 0, 7) },
] }
```

Importar cada rig uma vez em `assets-src/items/index.ts` e adicioná-lo a `itemRigs`. Para novas famílias criar funções de peça em `rig/` que devolvem fragmentos SVG locais. Usar os gradientes de `materials.ts`, luz principal superior esquerda, planos de sombra e reflexos vindos das gemas. `backgrounds.ts` e `frames.ts` identificam componentes com aço discreto, completos com prata e fundo temático e artefatos com ouro ornamentado. Reservar os maiores contrastes para a silhueta, não para a moldura.

Revisar no [jogo e na folha de contato](evidence/gri-111/README.md). Verificar volume e separação de peças a 32 px e reconhecimento a 16 px. Só a fileira equipada usa a meia escala. Nenhuma miniatura é exportada. Os tamanhos lógicos e o caminho são definidos em `src/game/systems/Items/ItemIconLayout.ts`.

## Espadas e lâminas mágicas — GRI-160

Em `assets-src/items/blades/`, cada equipamento combina peças locais na origem da guarda. `forged(metal, outline, edge, spine, inlay)` recebe três caminhos SVG (contorno, fio iluminado e espinha sombreada) e um fragmento de incrustação. `crescent(metal, side, reach)` espelha um fio recortado com `side` igual a 1 ou −1 e ajusta o alcance longitudinal. Combine dois com comprimentos diferentes para manter o vão visível na redução.

`wingGuard(metal, span, left, right)` controla a largura e a elevação de cada braço. `engraving(path, color, width)` contorna as runas ou entalhes para separá-los do metal. `energyArc(path, color, width)` sobrepõe halo, faixa e fio de luz. Os materiais `obsidian`, `amethyst` e `frost` usam a mesma iluminação dos pilotos. Mantenha os brilhos decorativos separados da peça principal para conferir a [silhueta e a leitura no jogo](evidence/gri-160/README.md).

## Arcos e bestas — GRI-161

Em `assets-src/items/pilots/`, os quatro rigs usam o mesmo referencial local: o projétil aponta para cima, as pontas dos braços ficam em `(±span, 0)` e a corda encontra a haste em `(0, draw)`. Aplique rotação, escala e deslocamento ao conjunto. Exemplo de composição, com as funções de `rig/strings.ts`, `rig/bows.ts` e `rig/arrows.ts`:

```ts
const frame = { span: 51, draw: 43 }
const svg = string(frame) + bow({ ...frame, bend: 23, thickness: 9, material: 'yew', edge: '#ffdd83' })
    + arrow(frame, 'leaf', 96, 4, '#ffac36')
```

`bend` desloca a empunhadura para cima, `thickness` dá massa aos braços, `hook` curva as pontas e `laminated` acrescenta lâminas sobrepostas. Para a besta use `crossbow(frame)` de `rig/crossbows.ts`, que inclui trilho, coronha e braços em metal `marine`. `arrow` recebe o encaixe, ponta (`leaf`, `crescent`, `bolt` ou `harpoon`), comprimento, largura da haste e cor. O arpão dispensa penas. Reserve a primeira peça para a arma inteira e separe o brilho em outra para a [comparação das silhuetas](evidence/gri-161/README.md).

## Armas mecânicas — GRI-162

Em `assets-src/items/firearms/`, o eixo local +X acompanha o cano. `rig/firearms.ts` fornece `barrel(length, rear, front, metal)` com raios independentes na base e na ponta. Na ponta, translade `muzzle(rx, ry, rim, metal)` pelo comprimento do cano; mantenha a espessura do aro menor que os raios. `retainingRing(x, radius, width, metal)` envolve um tubo ou o feixe inteiro. `mechanicalPlate(path, metal, bolts)` recebe o contorno e os pares `[x,y]` dos rebites. `energyChamber(x, y, radius, metal, color)` encaixa um núcleo facetado no aro.

O Gold Collector alarga o cano até a boca. O Rapid Fire Cannon repete tubos espaçados e prende o conjunto com dois anéis. A Hextech Gun Blade combina um cano curto com `forged` e um guarda-mato aberto. Mantenha a arma em `parts[0]` e os reflexos e circuitos nas peças seguintes. Confira o [comparativo local e no jogo](evidence/gri-162/README.md).

## Cajados e cetros — GRI-163

Em `assets-src/items/staves/`, a origem local é o encaixe do topo. Use a mesma pose nas três camadas: `parts[0]` traz a haste para baixo (+Y), `parts[1]` traz a cabeça para cima (−Y) e a última camada recebe núcleos, reflexos e descargas. Essa separação permite comparar os topos no mesmo referencial, sem os brilhos nem a inclinação final.

`rig/staves.ts` fornece `shaft(length, width, metal, flare)`: comprimento com empunhadura, diâmetro da haste, material e meia largura do engaste. Em `rig/staffHeads.ts`, `orbClasp(span, metal)` regula a abertura das garras do orbe, `wings(span, bend)` controla a meia envergadura e a curva inferior das asas, `brokenRing(metal)` envolve o vórtice com dois fragmentos e `crystalFork(span, metal)` abre os braços em torno da gema. Confira as [silhuetas e capturas](evidence/gri-163/README.md) antes de ajustar a escala.

## Cristais e núcleos mágicos — GRI-164

Em `assets-src/items/crystals/`, use o centro da gema como origem local. `parts[0]` reúne toda a estrutura física, inclusive placas soltas e suportes. As peças seguintes recebem luz, espiral e descarga. Compartilhe a pose com o corpo para efeitos alinhados ao eixo do cristal ou posicione a descarga em coordenadas do quadro para cruzar esse eixo. Veja o [comparativo a 32 e 16 px e as capturas](evidence/gri-164/README.md).

- `rig/crystals.ts`: `facet(outline, ridge, refraction, material, tint)` recebe caminhos SVG para o contorno, o reflexo incidente e a face refratada. `prism(radius, halfHeight, bevel, material)` usa meia largura, meia altura e comprimento do corte das pontas. Mantenha o corte menor que a meia altura.
- `rig/energy.ts`: `halo(color, radius, opacity)` suaviza a luz local. `vortex(radius, color)` combina esse halo com a espiral de `energyArc`. Preserve vãos escuros entre as voltas ao reduzir.
- `rig/mounts.ts`: `bezel(radius, thickness, metal, tilt)` usa o aro de `muzzle` sobre uma base em relevo. `tilt` é a razão entre os raios vertical e horizontal. `electrode(span, metal)` regula a meia largura do contato superior; rode uma segunda cópia em 180° para o contato inferior.

Exemplo de encaixe do Ionic Spark, antes de aplicar a pose ao conjunto:

```ts
const contacts = electrode(32, 'gold') + `<g transform="rotate(180)">${electrode(30, 'gold')}</g>`
const body = prism(14, 24, 9, 'amethyst') + contacts
```

## Relíquias arcanas — GRI-165

Em `assets-src/items/relics/`, a primeira peça reúne a estrutura física em torno da origem local. Aplique a mesma pose ao núcleo ou à runa. Reserve os reflexos em coordenadas do quadro para a última camada. Confira a [folha de contato e o roteiro](evidence/gri-165/README.md).

- `rig/grimoires.ts`: `grimoire(cover, trim, fan)` combina capa, lombada, ferragens e fecho. `fan` desloca a borda de cada página em relação à anterior.
- `rig/relics.ts`: `enamelSpindle(length, trim)` dimensiona o eixo esmaltado com faces de `facet`. `solarArc(span, bend, metal)` controla meia largura e altura do arco; combine uma cópia girada em 180° e mantenha espaço livre ao redor do núcleo. `pendant(radius, rim, metal)` combina elo e `bezel`, com centro do aro em `(0, 9)`.
- `rig/settings.ts`: `jewel(width, height, stone, metal)` envolve um `prism` de meia largura e meia altura especificadas. Por exemplo, `enamelSpindle(111, 'gold') + jewel(12, 18, 'frost', 'gold')` compõe o corpo de Manazane. O pingente desloca o engaste e `core` juntos até o centro do aro.

## Luvas e manoplas — GRI-166

Em `assets-src/items/gauntlets/`, situe o pulso na origem local, com os dedos em −Y e o antebraço em +Y. Reserve `parts[0]` para a estrutura física. Aplique a pose do conjunto também aos brilhos das camadas seguintes. Veja [comparativo e capturas](evidence/gri-166/README.md).

- `rig/hands.ts`: `palm(width, height, wrist, material)` recebe largura da mão, altura e meia largura do pulso. `finger(length, radius, bend, material, rim)` articula dois segmentos, com flexão em graus e reflexo lateral. Para afastar o polegar, gire o dedo inteiro na base: `at(-14, -9, -72, finger(32, 5.4, 5, 'obsidian', '#fff0ff'))`.
- `rig/gauntlets.ts`: `cuff(top, bottom, length, shell, trim)` recebe meias larguras inicial e final, comprimento e materiais do corpo e da borda. Aumente o comprimento para formar uma braçadeira. Sobreponha `plate(w, h, metal)` (meia largura e altura) e encaixe `claw(length, hook)` com desvio lateral da ponta em unidades locais.

## Armaduras e peitorais — GRI-167

Em `assets-src/items/armor/`, situe o esterno na origem, os ombros em −Y e a cintura em +Y. Monte a estrutura em `parts[0]`. Preserve a abertura de Unending Despair montando as duas laterais sem placa de fundo. Aplique a pose da estrutura às camadas luminosas locais. Confira [silhuetas e capturas](evidence/gri-167/README.md).

- `rig/armor.ts`: `breastplate(w, waist, height, neck, cut, bias, metal)` recebe meias larguras superior e da cintura, altura, profundidade da gola, extensão inferior, desvio do eixo e material. `pauldron(w, h, lift, round, metal)` desenha o ombro direito com largura, altura, elevação e topo curvo ou angular. Combine `at` de `hands.ts` com `paired` para espelhar um conjunto em torno do esterno.
- `collar(w, depth, rim, metal)` controla meia abertura, profundidade e espessura. `strap(path, width, boltY, trim)` acompanha um caminho de couro, com rebite sobre o eixo local na altura indicada e acabamento `trim`.
- `rig/armorDetails.ts`: `scaleMail(rows, columns, pitch, metal)` intercala fileiras de escamas com passo horizontal `pitch`. `thorn(length, width, bend)` ajusta a largura e o desvio da ponta de `claw`. `leafPlate(w, length, bend)` curva o relevo e a nervura dourada até a ponta. `coldFlame(height)` produz a chama estática da camada de luz.

## Tecidos e couro — GRI-168

Em `assets-src/items/textiles/`, a origem fica no centro da peça, com a gola em −Y e a barra em +Y. Mantenha o corpo em `parts[0]` e aplique a mesma pose aos efeitos locais. Veja o [comparativo e o roteiro no jogo](evidence/gri-168/README.md).

- `rig/textiles.ts`: `panel(outline, fill, lining)` recebe o contorno, a pintura e o caminho do forro. `hem(path, paint, width)` acompanha a bainha. Posicione `fold(dx, length, width, bow, light, shade)` com `at` no ponto de onde parte a prega: `dx` desloca a ponta e `bow` curva a crista iluminada. Alterne larguras e comprimentos para seguir o recorte da barra.
- `hood(w, depth)` controla meia abertura e altura do capuz. `band(span, rise, thickness, taper, material)` liga as extremidades em ±`span`, desloca o centro em `rise` e diminui a espessura à direita em `taper`. Combine arcos de sinais opostos para abrir espaço entre frente e verso.
- `rig/textileDetails.ts`: `buckle(w, h)` usa meias dimensões; `eyelet(radius)` marca o couro e `stitches(path, color)` segue a costura. `clasp(radius, rays)` acrescenta raios ao engaste quando solicitado. Distribua `flame(height, lean)` pela bainha com a origem na base de cada labareda e o desvio lateral na ponta.

Registre cada importação nomeada em um argumento próprio de `registerRigs`, por exemplo `{cloak}, {belt}`. A função rejeita chaves repetidas antes de gravar a segunda entrada. Atualize a lista ordenada em `ItemRigCatalog.test.ts` junto com o índice.

## Elmos, coroas e proteção — GRI-169

Em `assets-src/items/protection/`, mantenha o conjunto físico em `parts[0]` e repita sua pose nos reflexos locais. Compare as [silhuetas e capturas](evidence/gri-169/README.md) a 32 e 16 px. Os seis itens usam `completed` e recebem a prata da moldura pelo compositor.

- `rig/headgear.ts`: em `helmetShell(w, h, nose, lean, metal)`, a sobrancelha fica em Y zero. `w` regula o alcance posterior, `h` a meia altura, `nose` a projeção para +X e `lean` desloca o topo. `visor(length, gap, sweep, color)` abre a fenda da esquerda para a direita, com desnível `sweep`. `crest(h, w, hook, metal)` eleva a crista com desvio `hook`. `helmetLamella(length, width, lift, metal)` projeta a lâmina para −X e eleva a ponta em `lift`. Escalone as origens com `at` para sobrepor as lâminas.
- `crownBand(span, depth, rim)` combina duas curvas de `band` com meia largura `span`, profundidades opostas e espessura `rim`. Pinte as pontas de trás antes do aro. Em `crownPoint(h, w, lean)`, `w` é a meia base e `lean` desloca o vértice.
- `rig/protection.ts`: `protectionPlate(w, h, cut, taper, metal)` começa no topo, com meias larguras `w` e `taper`, recorte `cut` e ponta em `h`. Encaixe `collar` e `shieldEmblem(w, h, bevel)` sobre a placa. `concentricPlate(radius, tilt, rim, metal)` usa `muzzle` com razão vertical `tilt`. Desloque as camadas em Y e finalize com `crescentRim(span, rise, thickness)` para levantar o lado esquerdo.
- `heartGem(w, h, notch)` escala o coração facetado com a reentrância em −`notch`. Use `paired` para espelhar `guardFlap(length, spread, bend, tip)` na base: `spread` abre a aba, `bend` curva a aresta e `tip` projeta a segunda ponta. Exemplo de composição local:

```ts
const body = heartGem(34, 35, 17) + paired(at(0, 31, 0, guardFlap(46, 39, 26, 43)))
```

## Armas pesadas e de haste — GRI-170

Em `assets-src/items/polearms/`, a origem local é a junta da cabeça com o cabo. A haste desce em +Y. Coloque a estrutura inteira em `parts[0]` e reserve as camadas seguintes para luz. Veja as [comparações e capturas no jogo](evidence/gri-170/README.md).

- `rig/polearms.ts`: `haft(length, diameter, metal, socket)` acrescenta ao `shaft` dos cajados uma virola de meia largura `socket` e realces na empunhadura. `spearhead(metal)` e `axeWings(span, metal)` usam `forged` para separar o fio da espinha. `span` é a meia abertura do machado. Para acender o fio da lança, aplique `energyArc` a `spearEdge` na pose da ponta.
- `rig/impactHeads.ts`: `hammer(span, metal)` dimensiona a meia largura da cabeça com placas e cintas de `firearms.ts`. `flailWeight(radius, metal)` tem a origem no centro do peso e raio nominal até as pontas.
- `rig/chains.ts`: `chainArc(radius, sweep, count, metal)` parte da junta em direção a +X e gira `sweep` graus em torno de `(0, radius)`. Use uma contagem ímpar para terminar com um elo aberto. Para prender o peso, repita a rotação inicial da corrente, gire pelo arco completo em torno do mesmo centro e desloque o peso em +X local até sobrepor o último elo.

## Garras, presas e lâminas orgânicas — GRI-171

Em `assets-src/items/organicBlades/`, a raiz fica em `(0,0)` e a ponta avança para −Y. Monte em `parts[0]` a estrutura completa, incluindo a gema ou a argola. Repita a pose nos brilhos locais. Confira o vão do gancho e os cantos da moldura na [folha e nas capturas](evidence/gri-171/README.md).

Em `rig/organicBlades.ts`, `fang` recebe material, meia largura da raiz, ponta e três pares de controles Bézier cúbicos. Informe cada par no sentido raiz → ponta: dorso externo, recorte interno e limite da sombra. O fio segue o dorso. Exemplo da presa:

```ts
const tooth = fang('gold', 20, [1,-81], [[16,-34],[-13,-39]], [[-30,-28],[-14,-54]], [[-13,-31],[-10,-49]])
```

`vein(path, color, width, opacity)` traça uma nervura com contorno. Passe a `barbs` uma tupla `[x,y,ângulo,comprimento,largura,desvio]` por farpa. `socket(span, depth, rim, metal)` combina a meia abertura, a flecha do arco e a espessura do aro. Posicione `ring(radius, thickness, tilt)` com `at`: `tilt` multiplica o raio vertical. Mantenha espaço livre no centro ao reduzir a 16 px.
