# GRI-50 — Megumin no rig 2D

## Prévia e portrait

- [`/preview/creature-megumin` a 1x](previa-1x.png): LPC e atlas lado a lado, com cinco ações nas quatro direções. As capturas são anteriores à integração com a `main` (GRI-46): depois dela, o lado LPC mostra só as linhas que a classe toca (parado, caminhada e a linha de spellcast nos dois ataques) e o casting aparece como ausente, como nas demais criaturas LPC.
- [Alinhamento no impacto a 2x](previa-impacto-2x.png): os dois ataques e as quatro direções alinharam o 6º quadro LPC ao 11º do atlas. Ambos caem a 5/6 do ataque. Também foi conferido o avanço de um quadro com a animação pausada.
- [`/preview/creature-pilotos`](previa-pilotos.png): uma coluna da Megumin por direção e ação, junto aos outros rigs.
- [Portraits lado a lado](retratos-tamanhos.png): legado acima, rig abaixo; 64, 48, 35, 30 e 20 px, mais um recorte circular. O retrato do rig sai da pose `idle_0` frontal, com fundo transparente.
- Histórico de runs: avatar circular de 48 px conferido com [portrait LPC](historico-lpc.png) e [portrait do rig](historico-atlas.png). A interface carregou o WebP correspondente à preferência da página. O arquivo antigo mede 34 × 34; o novo, 64 × 64.

## Combate e reversão

- [Combate](combate.png): duas Megumins com Dranho e Fandral contra zombies e skeletons. A luta no Chromium foi avançada pelo loop do Phaser a passos fixos de 60 Hz; as duas cópias lançaram Fireball e Explosion.
- [Luta medida com Phaser real](megumin-check.json) (`megumin-check.mjs`, [captura final](combate-final.png)). Duas Megumins com atlas, Dranho e Fandral contra dois zombies e dois skeletons, do início até o fim da rodada (1.145 passos de 60 Hz):
  - **Recursos:** com uma ou duas cópias, a Megumin usa 1 textura (1176 × 236) e 20 definições de animação; a segunda cópia e a luta não criam nenhuma a mais.
  - **Geometria:** nas 2.290 amostras das duas cópias, origem, quadro e corpo Arcade ficaram nos valores exigidos pelo script: `0.5,0.75`, 64 × 64 e `64x64@0,0`. Qualquer outro valor, mesmo constante, reprova a verificação. A profundidade seguiu a linha do grid em todas as amostras.
  - **Fireball:** 18 disparos, de `attacking1` e de `attacking2`, alternados. Todos saíram no 11º de 12 quadros, o impacto configurado pelo JSON, 1.650 ms após o início de um ataque de 2.000 ms (previsto: 1.667 ms, um passo de diferença).
  - **Explosion:** 5 lançamentos, todos com a mana cheia. Em cada um, a barra encheu, o lançamento começou (`startCastingAbility`) e o efeito surgiu no mesmo passo (192, 192, 624, 672 e 1.145). O efeito apareceu exatamente na posição do alvo. A sonda de tempo (`manaProbe.mjs`) registra o passo da chamada que levou a barra de abaixo de cheia a cheia. Uma chamada posterior, com a barra já cheia, não substitui esse passo. Assim, um lançamento adiado aparece como atraso. `__tests__/evidence/MeguminManaProbe.test.ts` cobre esse caso, e o caso falha quando a regra antiga volta.
- A escolha entre `attacking1` e `attacking2` alterna por instância e não consome `Phaser.Math.RND`, o gerador também usado no loot. Atlas e LPC deixam o sorteio de loot na mesma sequência.
- [Reversão para LPC](reversao-lpc.png) e [volta ao atlas](reversao-atlas.png): alternância pelo menu de debug, recarga e `Continuar`. O Chromium carregou as texturas esperadas nos dois modos. O andar, ouro, vidas, IDs, níveis e composição do time permaneceram iguais.
- [Dados da sessão de validação](browser.json).

## Inventário

Fonte: [inventário gerado pelo exportador](../gri-36/inventory.json).

| Métrica | LPC | Atlas |
| --- | ---: | ---: |
| Textura | 832 × 3456 | 1176 × 236 |
| Memória de textura estimada em RGBA | 11.232 KiB | 1.084,1 KiB |
| Download sem compressão HTTP | 353.831 B | 316.670 B (PNG + JSON) |
| Quadros nas sequências | 68 | 176, com 120 imagens únicas |
| Mediana de carga pelo loader do Phaser | 1.095,6 ms | 779,2 ms |
| Quadros da textura carregada | 702 | 120 |

O atlas ficou **16.670 B acima da meta aproximada de 300 KB**. Mantém as duas sequências de ataque, o ciclo de caminhada e o halo animado nas quatro direções. Mesmo com esse excedente, o download é menor que o do LPC e a estimativa de memória cai 90,3%. A contagem LPC (68) soma as linhas que a classe realmente toca nas quatro direções (parado, caminhada e a linha de spellcast, contada uma vez para os dois ataques); a classe não toca casting.

Tempo de carga medido pelo método da GRI-36 (`megumin-check.mjs`, seção 1). Cada amostra roda o `preload` da própria definição visual do jogo numa cena-sonda do jogo em execução: `spritesheet` no LPC; `atlas` + `json` no atlas. As URLs vão sem cache, e a amostra termina no `complete` do loader. Só conta se a textura existir e, no atlas, se os dados de animação estiverem no cache JSON; as 14 amostras cumpriram isso.

| Variante | Amostras (ms) |
| --- | --- |
| LPC | 1486,1 · 1107,9 · 1186 · 784,3 · 485,4 · 1095,6 · 204,7 |
| Atlas | 513,8 · 820,3 · 965,1 · 729,4 · 893,5 · 701 · 779,2 |

A medição rodou no Chromium 160 headless, com WebGL por SwiftShader, contra o Vite de desenvolvimento, com o jogo rodando na mesma página. A dispersão é alta (de 204,7 a 1.486,1 ms no LPC; de 513,8 a 965,1 ms no atlas), e as faixas das variantes se sobrepõem. Numa rodada anterior, com o mesmo método, as medianas tinham ficado na ordem inversa. Por isso, a medição não mostra diferença confiável de carga entre LPC e atlas. O atlas faz duas requisições, o PNG e o JSON de animação; o LPC faz uma. A contagem de quadros é lida antes de a sonda descartar a textura: 702 recortes de 64 px na folha LPC e 120 quadros nomeados no atlas. A comparação conclusiva fica com o critério 7 da GRI-36, em GPU física. O tempo não entra em `../gri-36/inventory.json`: o exportador gera esse arquivo de forma determinística, e `pnpm atlas:creatures --check` exige igualdade byte a byte; um valor de navegador o quebraria.

## Verificações automatizadas

- `pnpm test`: inclui Fireball no impacto de cada ataque alternado do atlas e do LPC, sem chamadas a `Phaser.Math.RND`; Explosion na posição do alvo; registro compartilhado entre duas cópias; falhas explícitas para metadados ausentes ou malformados. Também cobre a remoção da Megumin de `RIG_ATLAS_MIGRATIONS`: ela volta à folha LPC padrão, e todos os personagens continuam registrados. Mutações confirmadas: com o registro antigo, o caso da lista falha; com o sorteio por `RND`, o caso do atlas falha.
- `docs/evidence/gri-36/pilots-check.mjs`: na rota `/preview/creature-pilotos`, a lista esperada vem do manifesto servido (`previewAssets`), não dos sprites desenhados. Cada criatura dessa lista precisa mostrar as cinco ações nas quatro direções. Uma criatura da lista que não for desenhada reprova a verificação. `GF_REQUIRED_ATLASES` exige nomes extras na lista. Reprodução nesta branch: `GF_ONLY=preview GF_REQUIRED_ATLASES=megumin` terminou sem problemas; manifesto e desenho trouxeram `dranho`, `iago`, `megumin` e `zombie`.
- Prova de falha: um preload temporário de Node fez a leitura de `megumin-rig.json` lançar `ENOENT` no teste de combate do atlas. O caso falhou na leitura do caminho esperado e passou após retirar o preload.
- `pnpm atlas:creatures --check`: os oito atlases e os portraits dos personagens correspondem ao exportador.
- O critério 7 da GRI-36, medição em GPU física, permanece pendente.
