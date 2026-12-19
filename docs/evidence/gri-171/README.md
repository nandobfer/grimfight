# GRI-171 — Garras, presas e lâminas orgânicas

![Comparativo de Dragon Claw, Nashor's Tooth, Prowler's Claw e pilotos](contact.png)

Colunas: Dragon Claw, Nashor's Tooth, Prowler's Claw, Sword, Death Blade e Trinity Force. Cada par no topo mostra o original normalizado à esquerda e o PNG publicado à direita, ambos a 32×32. Abaixo: tamanho nativo, simulação a 16 px, estruturas sem luz nem moldura nos dois tamanhos e ampliação 4×. Reproduza na raiz com `pnpm exec node docs/evidence/gri-171/contact.mjs`.

## Roteiro na prévia

1. Em preparação, coloque dois personagens vizinhos. Use `<>` → `item` → `spawn` para criar `dragonclaw`, `nashor`, `prowlersclaw`, `sword`, `deathblade` e `trinityforce`.
2. Abra o baú. Compare o gancho violeta com argola, a presa dourada com raiz magenta e o fio de aço com engaste verde. Inicie o arraste de cada item e confira a borda branca. No celular, leve o ícone à esquerda da mochila para deixar espaço para a dica.
3. Equipe os pilotos no segundo personagem e o trio no primeiro. Abra a ficha do primeiro, retire os três pelos ícones e confira o retorno à mochila.
4. Crie duas cópias de `cloak` pelo debug. Arraste uma sobre a outra na mochila: a dica mostra Dragon Claw e soltar apenas reorganiza. Equipe a primeira, leve a segunda ao personagem e solte após ver a prévia. Confira a ficha, retire o resultado e compare com a cópia criada pelo debug. Repita com `bow` e `rod` para obter Nashor's Tooth. Prowler's Claw é artefato sem receita.
5. Reponha o trio e inicie a luta com a mochila aberta. Confira o fechamento e acompanhe as duas fileiras durante os golpes.

## Capturas e medições

Use `pnpm dev-nolog --port 7171 --strictPort --host 127.0.0.1` na raiz. Nesta pasta, com Playwright 1.65.1 externo em `NODE_PATH`, execute `pnpm exec node check.mjs` para cada configuração: `MODE=desktop CANVAS=1`, `MODE=touch`, `MODE=small`, `MODE=webgl`. `GF_URL` substitui a URL. Os scripts de captura e montagem partem da GRI-170. Usamos Chromium da imagem `mcr.microsoft.com/playwright:v1.65.1-noble`. A cena posiciona Edno e Iago. Os roteiros Canvas usam o formulário de debug, mouse e toque emulado via CDP. A conferência complementar em WebGL cria e equipa os itens pela cena.

| Etapa | [Desktop 1440×900](desktop.json) | [Toque 390×844](touch.json) | [Toque 360×800](small.json) |
|---|---|---|---|
| Mochila | [Abrir](desktop-bag.jpg) | [Abrir](touch-bag.jpg) | [Abrir](small-bag.jpg) |
| Seleção | [Dragon](desktop-selection-dragonclaw.jpg) · [Nashor](desktop-selection-nashor.jpg) · [Prowler](desktop-selection-prowlersclaw.jpg) | [Dragon](touch-selection-dragonclaw.jpg) · [Nashor](touch-selection-nashor.jpg) · [Prowler](touch-selection-prowlersclaw.jpg) | [Dragon](small-selection-dragonclaw.jpg) · [Nashor](small-selection-nashor.jpg) · [Prowler](small-selection-prowlersclaw.jpg) |
| Equipamento | [Fileiras](desktop-equipped.jpg) · [Ficha](desktop-sheet.jpg) · [Retirada](desktop-returned.jpg) | [Fileiras](touch-equipped.jpg) · [Ficha](touch-sheet.jpg) · [Retirada](touch-returned.jpg) | [Fileiras](small-equipped.jpg) · [Ficha](small-sheet.jpg) · [Retirada](small-returned.jpg) |
| Cloak + Cloak | [Slot](desktop-dragonclaw-bag.jpg) · [Unidade](desktop-dragonclaw-hero.jpg) · [Fusão](desktop-dragonclaw-merged.jpg) · [Cópias](desktop-dragonclaw-copies.jpg) | [Slot](touch-dragonclaw-bag.jpg) · [Unidade](touch-dragonclaw-hero.jpg) · [Fusão](touch-dragonclaw-merged.jpg) · [Cópias](touch-dragonclaw-copies.jpg) | [Slot](small-dragonclaw-bag.jpg) · [Unidade](small-dragonclaw-hero.jpg) · [Fusão](small-dragonclaw-merged.jpg) · [Cópias](small-dragonclaw-copies.jpg) |
| Bow + Rod | [Slot](desktop-nashor-bag.jpg) · [Unidade](desktop-nashor-hero.jpg) · [Fusão](desktop-nashor-merged.jpg) · [Cópias](desktop-nashor-copies.jpg) | [Slot](touch-nashor-bag.jpg) · [Unidade](touch-nashor-hero.jpg) · [Fusão](touch-nashor-merged.jpg) · [Cópias](touch-nashor-copies.jpg) | [Slot](small-nashor-bag.jpg) · [Unidade](small-nashor-hero.jpg) · [Fusão](small-nashor-merged.jpg) · [Cópias](small-nashor-copies.jpg) |
| Combate | [Início](desktop-battle.jpg) · [Dano](desktop-damage.jpg) | [Início](touch-battle.jpg) · [Dano](touch-damage.jpg) | [Início](small-battle.jpg) · [Dano](small-damage.jpg) |

[WebGL](webgl.json): [mochila](webgl-bag.jpg) · [fileiras](webgl-equipped.jpg) · [início](webgl-battle.jpg) · [dano](webgl-damage.jpg).

Na escala FIT do celular, os 16 px lógicos da fileira ocupam cerca de 8 px de tela. O gancho e as diagonais de cores diferentes ajudam a identificar o trio; escamas e nervuras ficam mais claras na ficha a 32 px. O contador da preparação pode coincidir com parte da fileira e desaparece em combate.

## Integridade e regressões

Base `00cd4ea0`: 57 → 60 rigs, cobrindo todas as chaves. `pnpm atlas:items` e `pnpm atlas:items --check` geraram e conferiram 60 PNGs. Dos 123 arquivos em `assets-src/items/legacy/*` e `public/assets/items/*`, só mudaram as três saídas públicas. SHA-256 agregado das 120 linhas preservadas de `sha256sum` na ordem desses dois globos, separadas por LF sem LF final, antes e depois: `1ae3efd39f9acaed5a676dca7d8cb97b82d66d3792732ecc555cafd047021f61`.

`REVIEW=1 pnpm test __tests__/item-rig/ItemRigOrganicBlades.test.ts` informa a menor diferença entre área e contorno nas coordenadas locais e na pose publicada. Limiar: 0,15.

| Par | 32 px | 16 px |
|---|---:|---:|
| Dragon / Nashor | 0,659 | 0,643 |
| Dragon / Prowler | 0,393 | 0,387 |
| Nashor / Prowler | 0,485 | 0,467 |

Ajustamos a escala de Dragon após detectar corte à esquerda e a de Prowler após detectar sobreposição com o canto dourado em (13,85). As provas temporárias reprovaram chave ausente ou duplicada, categoria trocada, pose repetida, camadas invertidas, decoração opaca, ponta fora do quadro, cópia recolorida e comparação restrita à pose final. Após restaurar, `pnpm test __tests__/item-rig` passou nos 238 testes. Os 78 testes de ItemIconLayout, ItemMergePreview, InventoryBagSlots, ItemTransfer, ItemTransferIntegration e ProwlersClaw também passaram.
