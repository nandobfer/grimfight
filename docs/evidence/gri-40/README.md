# GRI-40 — Skeleton Archer

Em `/preview/creature-skeleton_archer`: [1x](preview-skeleton-archer-1x.webp),
[2x](preview-skeleton-archer-2x.webp) e [soltura](preview-skeleton-archer-impact.webp).
Em `/preview/creature-pilotos`, a coluna central é a do arqueiro, entre Skeleton e Cryomancer:
[início](preview-pilotos-1x.webp) e [avanço e recuo](preview-pilotos-stepped.webp).

## Referência e arte

No LPC, o repouso frontal tem arco; nas outras vistas há apenas o crânio. Na caminhada
há corpo, mas não arco. O tiro nas quatro direções fornece o kit: arco escuro recurvo,
empunhadura castanha, corda clara e flecha durante a preparação. Não há armadura nem
aljava. O rig combina o corpo completo da GRI-38 com o arco do tiro em todos os clipes.
Na fase de tensão a mão direita segue o encaixe da flecha com erro inferior a 0,1 px.
No impacto desaparece a flecha de preparação, volta a corda reta e aparece o clarão.
O projétil em voo é o `Arrow` do jogo. A segunda postura inclina arco e tronco.

Os dois ataques referenciam a linha 208, com 13 ticks e soltura no nono (8/13).
`extractLpcShootAnimations` em `CreatureAnimator.ts` aplica o mesmo contrato a Skeleton Archer,
Demonic e Laherce. O casting só existe no atlas; a prévia LPC mostra “sem animação”.
`Piercing Shot` não aguarda esse clipe. A reversão permanente consiste em remover apenas
`skeleton_archer` de `RIG_ATLAS_MIGRATIONS`; o arquivo LPC original continua disponível.

### Enquadramento

Arco de 38 px em escala 1:1 no perfil, com largura projetada de 70% em frente e costas.
Extensão máxima em pixels desde o centro do quadro até a borda externa dos pixels com
alfa ≥ `OPAQUE_ALPHA`, nos dois eixos, após recolocar o recorte no quadro lógico. Mesmas
medidas para os dois ataques. Sem margem adicional, com pelo menos 5 px livres.

| Direções | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Cima e baixo | 27 | 25 | 25 | 25 | 25 | 25 | 25 | 25 | 25 | 25 | 25 | 25 | 27 |
| Esquerda e direita | 25 | 25 | 25 | 25 | 25 | 25 | 25 | 25 | 25 | 25 | 25 | 25 | 25 |

Todos os recortes, inclusive os da caminhada, terminam em y ≤ 56. A sombra semitransparente
fica abaixo do limiar. As poses compartilhadas reduziram o conjunto de 316.072 para 290.806 bytes.

## Custo

| Métrica | LPC | Atlas |
|---|---:|---:|
| Página | 832 × 3968 | 786 × 255 |
| RGBA | 12.896 KiB | 782,9 KiB |
| Download | 174.646 B | 234.521 B PNG + 56.285 B JSON |
| Quadros | 806 células, 96 usadas | 184 ticks, 136 nomes, 108 recortes únicos |
| Mediana de carga | 1.226,6 ms | 1.091,6 ms |

O novo download ocupa mais 116.160 bytes, mas fica abaixo de 300.000 bytes e reduz a
memória RGBA em 93,9%. O inventário conta a linha LPC de tiro apenas uma vez.

Sete pares alternados de cargas com URLs únicas, pela definição real do visual em cenas
de prova do Phaser (Chromium headless, SwiftShader). O runner verifica a presença dos
quadros do ataque após `complete`. Os tempos dependem da carga do host compartilhado:
uma coleta anterior deu 1.360,0 ms e 1.784,7 ms respectivamente. A diferença de tempo
não demonstra ganho estável. A medição com GPU física permanece pendente na GRI-36.

## Jogo e reversão

Na preparação, o interruptor de debug alternou [LPC](reversal-legacy.webp) e
[atlas](reversal-atlas.webp). Após cada recarga, “Continuar” recuperou o mesmo andar,
ouro, vidas, equipe, posições e IDs da loja. A página do arqueiro mudou de largura
sem alterar a do Skeleton. Origem (0,5; 0,75), quadro e corpo Arcade de 64 × 64 nos dois.

No [quadro 9 do disparo à direita](battle-skeleton-archer.webp), o clarão preso ao
arco marca a soltura. O ataque e o `Piercing Shot` imediato usam o próprio `Arrow`
visível desde o lançamento em (220, 390), sem cópia deslocada. O runner verifica a
presença do projétil na lista de objetos desenhados pela câmera.

À queima-roupa (`pointBlank`), o escudo de Edno interceptou o tiro do chefe no primeiro
passo do Arcade, em (280, 390). `steps` conta passos **concluídos antes** do bloqueio:
o evento `worldstep` ocorre após os callbacks de colisão. Com a [física primeiro](shield-first-step.webp),
a câmera desenhou a soltura, mas a flecha já havia sido destruída. Para exercitar a
[ordem inversa](shield-render-first.webp), o runner pausou a física por um render:
a câmera desenhou o `Arrow` uma vez em (280, 390). Nos dois casos não houve cópia,
flecha após o bloqueio ou dano a Edno.

No [bloqueio próximo pelo escudo de Edno](shield-interception.webp), o chefe atira
de (280, 390). Depois da soltura, o próprio `Arrow` fica visível. A última posição
renderizada, a posição na interceptação e as coordenadas recebidas por `onHitFx`
coincidem em (330, 390). Para dano normal sem alvo, `onHitFx` retorna `null`; não
há clarão adicional. A flecha foi destruída e Edno manteve 425 de vida (`interception`).

No tiro vertical isolado em `fighting`, o runner fixa as unidades e o multiplicador de
dano e deixa o Arcade resolver a colisão. Do ponto (384, 250) contra Dranho em (384, 490),
o [LPC](vertical-legacy.webp) e o [atlas](vertical-atlas.webp) reduziram a vida de 5.000
para 4.875, com o número 125 e seis partículas de sangue no alvo. O registro `vertical`
inclui as posições da flecha e do corpo durante o voo. O teste de arena, separadamente,
entrega o contato ao callback e verifica que a vida cai uma única vez.

No [combate misto em movimento](moving-archers.webp), todas as unidades executam `update`.
O cenário reduz o alcance dos arqueiros a duas casas e bloqueia movimento e ataque do
alvo para forçar a travessia. O comum percorreu as fileiras 0 → 1 → 2 e o chefe 0 → 1.
A profundidade acompanhou a fileira. A cada render, inclusive na soltura, o runner
comparou origem, quadro lógico, tamanho e offset do corpo. A origem ficou em (0,5; 0,75),
o offset em (0; 0) e os corpos quadrados mantiveram lados de 64 e 107,55 px respectivamente.
Em cada um dos 197 renders por arqueiro, após o Arcade sincronizar o sprite, o runner
comparou o canto superior esquerdo real do corpo relativo ao sprite com o previsto
pela origem, dimensões, offset e escala. Tolerância: 0,01 px. Na soltura, o deslocamento
foi (−32; −48) no comum e (−53,78; −80,66) no chefe. `movement` registra o erro máximo
e a posição relativa nas mudanças de quadro, fileira e profundidade.

O [chefe](boss-skeleton-archer.webp) usa `makeBoss`. Para as [invocações](summons-skeleton-archer.webp),
o runner fixa somente a seleção da espécie durante `castAbility`, restaura o sorteio e
posiciona os dois arqueiros para a captura. A cópia de Zairon recebe `0x6645aa`, a do
Skeleton Necromancer mantém o branco. Há uma textura e 20 animações globais antes e
depois das invocações. O grupo inclui Zombie, Skeleton e Armored Skeleton em LPC.

## Reprodução

1. `pnpm atlas:creatures --only skeleton_archer --sheet /tmp/opencode/skeleton_archer` gera as folhas 1x e 4x.
2. `pnpm dev-nolog --host 127.0.0.1 --port 7140 --strictPort` e, em outro terminal,
   `sh docs/evidence/gri-40/run-in-docker.sh` (Docker rootless). O runner instala Playwright
   fora do repositório e captura o canvas Phaser no `postrender`. Para repetir o combate
   em uma nova masmorra preservando a prévia, as medições e a reversão, usar
   `GF_BATTLE_ONLY=1 sh docs/evidence/gri-40/run-in-docker.sh`.
3. Ao renovar as medições, copiar `inventory` do [relatório](skeleton-archer-check.json) para
   `creatures.skeleton_archer` de `../gri-36/load-times.json`, rodar `pnpm atlas:creatures`,
   `pnpm atlas:creatures --check` e `pnpm test`.

Nos controles negativos, transformações temporárias do Vitest forçaram uma variante fixa,
introduziram sorteio visual, deslocaram o impacto e duplicaram a extração LPC. Os casos de
alternância e instante do tiro falharam nos dois visuais e o teste de delegação falhou para
cada uma das três classes. Os mutantes não fazem parte dos arquivos do jogo.
