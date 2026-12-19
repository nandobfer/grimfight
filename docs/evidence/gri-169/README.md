# GRI-169 — Elmos, coroas e proteção

![Antes e depois dos seis equipamentos e dos três pilotos](contact.png)

Colunas: Titan's Resolve, Adaptive Helm, Crown Guard, Protector's Vow, Evenshroud, Steadfast Heart, Sword, Death Blade e Trinity Force. No topo, original normalizado à esquerda e PNG publicado à direita, ambos a 32×32. Abaixo: PNG nativo, simulação da fileira a 16×16, estrutura isolada nas duas escalas e ampliação 4×. Para refazer a folha, execute `pnpm exec node docs/evidence/gri-169/contact.mjs` na raiz.

## Roteiro na prévia

1. Na preparação, posicione três personagens vizinhos. Abra `<>` → `item` → `spawn` e crie `titanresolve`, `adaptivehelm`, `crownguard`, `protectorsvow`, `evenshroud` e `steadfastheart`, nessa ordem. Abra o baú e compare a crista e a fenda laranja, as lâminas violetas e a abertura entre as pontas da coroa.
2. Adicione `sword`, `deathblade` e `trinityforce`. Arraste os dois elmos e a coroa para a primeira unidade. Compare na mesma fileira da bolsa a gola em V, a ombreira arredondada e o coração com abas. Ao arrastar, leve o ícone para a esquerda da bolsa para conferir o realce branco fora da moldura.
3. Equipe os pilotos na terceira unidade e as três proteções na segunda. Abra a ficha da segunda, retire cada item clicando no ícone e repita na primeira. Confira a volta dos seis à mochila.
4. Para cada receita da tabela, crie os componentes pelo debug. Arraste o segundo sobre o primeiro na mochila: confira a dica e solte para reordenar. Equipe o primeiro na unidade livre, arraste o segundo sobre ela, confira a prévia e solte. Retire o resultado pela ficha e compare com a cópia do debug. Guarde um exemplar de cada um dos três primeiros resultados na segunda unidade para liberar espaço na mochila.
5. Retire os três resultados, restaure os grupos do passo 3 e inicie a luta com a mochila aberta. Ela fecha e os ícones acompanham as unidades durante o combate.

## Capturas do Chromium

Na raiz, inicie `pnpm dev-nolog --port 7169 --strictPort --host 127.0.0.1`. Nesta pasta, com Playwright 1.65.1 externo e Chromium, execute `pnpm exec node check.mjs` com `CANVAS=1` para os três perfis Canvas e separadamente com `MODE=webgl` para WebGL. `GF_URL` substitui a URL. O roteiro prepara os personagens pela cena. Canvas usa o formulário de debug, mouse e toque emulado via CDP. A conferência adicional em WebGL usa `spawnItem` e `requestEquip` pela cena.

| Estado | [Desktop 1440×900](desktop.json) | [Toque 390×844](touch.json) | [Toque 360×800](small.json) |
|---|---|---|---|
| Bolsa | [Seis](desktop-bag.jpg) · [Proteções](desktop-guards.jpg) | [Seis](touch-bag.jpg) · [Proteções](touch-guards.jpg) | [Seis](small-bag.jpg) · [Proteções](small-guards.jpg) |
| Seleção | [Titan](desktop-selection-titanresolve.jpg) · [Adaptive](desktop-selection-adaptivehelm.jpg) · [Crown](desktop-selection-crownguard.jpg) | [Titan](touch-selection-titanresolve.jpg) · [Adaptive](touch-selection-adaptivehelm.jpg) · [Crown](touch-selection-crownguard.jpg) | [Titan](small-selection-titanresolve.jpg) · [Adaptive](small-selection-adaptivehelm.jpg) · [Crown](small-selection-crownguard.jpg) |
| Seleção | [Vow](desktop-selection-protectorsvow.jpg) · [Shroud](desktop-selection-evenshroud.jpg) · [Heart](desktop-selection-steadfastheart.jpg) | [Vow](touch-selection-protectorsvow.jpg) · [Shroud](touch-selection-evenshroud.jpg) · [Heart](touch-selection-steadfastheart.jpg) | [Vow](small-selection-protectorsvow.jpg) · [Shroud](small-selection-evenshroud.jpg) · [Heart](small-selection-steadfastheart.jpg) |
| Equipados e fichas | [Time](desktop-equipped.jpg) · [A](desktop-trio-sheet.jpg) · [B](desktop-guards-sheet.jpg) · [Retorno](desktop-returned.jpg) | [Time](touch-equipped.jpg) · [A](touch-trio-sheet.jpg) · [B](touch-guards-sheet.jpg) · [Retorno](touch-returned.jpg) | [Time](small-equipped.jpg) · [A](small-trio-sheet.jpg) · [B](small-guards-sheet.jpg) · [Retorno](small-returned.jpg) |
| Combate | [Início](desktop-battle.jpg) · [Dano](desktop-damage.jpg) | [Início](touch-battle.jpg) · [Dano](touch-damage.jpg) | [Início](small-battle.jpg) · [Dano](small-damage.jpg) |

[WebGL](webgl.json): [mochila](webgl-bag.jpg) · [equipados](webgl-equipped.jpg) · [início](webgl-battle.jpg) · [dano](webgl-damage.jpg).

### Fusões

Os três primeiros resultados reunidos na mesma ficha: [desktop](desktop-crafted.jpg), [390 px](touch-crafted.jpg) e [360 px](small-crafted.jpg).

| Componentes → resultado | Desktop | Toque 390 | Toque 360 |
|---|---|---|---|
| **Bow + Vest → Titan's Resolve** | [Bolsa](desktop-titanresolve-bag.jpg) · [Unidade](desktop-titanresolve-hero.jpg) · [Ficha](desktop-titanresolve-merged.jpg) · [Cópias](desktop-titanresolve-copies.jpg) | [Bolsa](touch-titanresolve-bag.jpg) · [Unidade](touch-titanresolve-hero.jpg) · [Ficha](touch-titanresolve-merged.jpg) · [Cópias](touch-titanresolve-copies.jpg) | [Bolsa](small-titanresolve-bag.jpg) · [Unidade](small-titanresolve-hero.jpg) · [Ficha](small-titanresolve-merged.jpg) · [Cópias](small-titanresolve-copies.jpg) |
| **Tear + Cloak → Adaptive Helm** | [Bolsa](desktop-adaptivehelm-bag.jpg) · [Unidade](desktop-adaptivehelm-hero.jpg) · [Ficha](desktop-adaptivehelm-merged.jpg) · [Cópias](desktop-adaptivehelm-copies.jpg) | [Bolsa](touch-adaptivehelm-bag.jpg) · [Unidade](touch-adaptivehelm-hero.jpg) · [Ficha](touch-adaptivehelm-merged.jpg) · [Cópias](touch-adaptivehelm-copies.jpg) | [Bolsa](small-adaptivehelm-bag.jpg) · [Unidade](small-adaptivehelm-hero.jpg) · [Ficha](small-adaptivehelm-merged.jpg) · [Cópias](small-adaptivehelm-copies.jpg) |
| Rod + Vest → Crown Guard | [Bolsa](desktop-crownguard-bag.jpg) · [Unidade](desktop-crownguard-hero.jpg) · [Ficha](desktop-crownguard-merged.jpg) · [Cópias](desktop-crownguard-copies.jpg) | [Bolsa](touch-crownguard-bag.jpg) · [Unidade](touch-crownguard-hero.jpg) · [Ficha](touch-crownguard-merged.jpg) · [Cópias](touch-crownguard-copies.jpg) | [Bolsa](small-crownguard-bag.jpg) · [Unidade](small-crownguard-hero.jpg) · [Ficha](small-crownguard-merged.jpg) · [Cópias](small-crownguard-copies.jpg) |
| Tear + Vest → Protector's Vow | [Bolsa](desktop-protectorsvow-bag.jpg) · [Unidade](desktop-protectorsvow-hero.jpg) · [Ficha](desktop-protectorsvow-merged.jpg) · [Cópias](desktop-protectorsvow-copies.jpg) | [Bolsa](touch-protectorsvow-bag.jpg) · [Unidade](touch-protectorsvow-hero.jpg) · [Ficha](touch-protectorsvow-merged.jpg) · [Cópias](touch-protectorsvow-copies.jpg) | [Bolsa](small-protectorsvow-bag.jpg) · [Unidade](small-protectorsvow-hero.jpg) · [Ficha](small-protectorsvow-merged.jpg) · [Cópias](small-protectorsvow-copies.jpg) |
| Belt + Cloak → Evenshroud | [Bolsa](desktop-evenshroud-bag.jpg) · [Unidade](desktop-evenshroud-hero.jpg) · [Ficha](desktop-evenshroud-merged.jpg) · [Cópias](desktop-evenshroud-copies.jpg) | [Bolsa](touch-evenshroud-bag.jpg) · [Unidade](touch-evenshroud-hero.jpg) · [Ficha](touch-evenshroud-merged.jpg) · [Cópias](touch-evenshroud-copies.jpg) | [Bolsa](small-evenshroud-bag.jpg) · [Unidade](small-evenshroud-hero.jpg) · [Ficha](small-evenshroud-merged.jpg) · [Cópias](small-evenshroud-copies.jpg) |
| Vest + Gloves → Steadfast Heart | [Bolsa](desktop-steadfastheart-bag.jpg) · [Unidade](desktop-steadfastheart-hero.jpg) · [Ficha](desktop-steadfastheart-merged.jpg) · [Cópias](desktop-steadfastheart-copies.jpg) | [Bolsa](touch-steadfastheart-bag.jpg) · [Unidade](touch-steadfastheart-hero.jpg) · [Ficha](touch-steadfastheart-merged.jpg) · [Cópias](touch-steadfastheart-copies.jpg) | [Bolsa](small-steadfastheart-bag.jpg) · [Unidade](small-steadfastheart-hero.jpg) · [Ficha](small-steadfastheart-merged.jpg) · [Cópias](small-steadfastheart-copies.jpg) |

## Revisão e integridade

O Vitest passou nos 259 testes de 18 arquivos: `__tests__/item-rig` e os casos de `ItemIconLayout`, `ItemMergePreview`, `InventoryBagSlots`, `ItemTransfer` e `ItemTransferIntegration`. A verificação TypeScript estrita do índice e de `ItemRigProtection.test.ts` usou as tipagens do Node disponíveis fora do projeto.

- Na primeira folha, as lâminas do Adaptive escondiam a mandíbula e a crista do Titan quase desaparecia. A segunda composição abriu a face violeta e elevou a crista sobre o casco. Na ficha, a 32 px, ficam mais visíveis as fendas e os reflexos. Em combate, a escala FIT reduz os 16 px lógicos para cerca de 8 px no celular. A leitura depende sobretudo da cor e do perfil externo. O contador de unidades se sobrepõe parcialmente à fileira na preparação e sai ao iniciar a rodada.
- A base `a4061626` já incluía os tecidos e a validação de `registerRigs`. O conjunto passou de 47 para 53 rigs autorais. Dos 123 arquivos comparados por SHA-256, só mudaram os seis PNGs públicos da tarefa. Originais, `inventory.json` e pilotos permaneceram intactos. `pnpm atlas:items --check` verificou os 60 ícones.
- `ItemRigProtection.test.ts` compara área e contorno dos 15 pares em coordenadas locais e na pose final a 32 e 16 px. A cópia recolorida da carcaça completa do Titan no Adaptive deu diferença local zero nas duas escalas. Ignorar a geometria local fez o teste de regressão falhar em ambas. A ponta alongada da coroa foi detectada em Y = −5. A omissão de `sunfire` falhou na lista completa e a duplicação de `crownguard` interrompeu o exportador com a chave no erro. Todas as mutações foram desfeitas.
