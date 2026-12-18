# GRI-39 — Armored Skeleton

## Revisão visual

O [LPC e o atlas a 1×](preview-armored-skeleton-1x.webp) mostram a diferença de equipamento no repouso. A linha LPC de idle preserva a armadura, mas omite espada e escudo. A caminhada fornece o escudo redondo de madeira com aro de ferro e a lâmina curta; os golpes confirmam a empunhadura. O rig mantém couraça, ombreira, grevas, espada e escudo do repouso até a conjuração. A mão do escudo fica à frente no perfil, e o braço da espada passa atrás do corpo. Crânio, ossos, contorno e ciclos são os da GRI-38.

- [Guarda e caminhada a 2×](preview-armored-skeleton-2x.webp): 16 combinações LPC e 20 do atlas. A folha original não tem conjuração; a guarda elevada no atlas não atrasa a habilidade.
- [Preparação](preview-armored-skeleton-stepped.webp), [impacto](preview-armored-skeleton-impact.webp) e [acompanhamento](preview-armored-skeleton-follow.webp): ambos os golpes atingem no quinto tick. No sexto, a estocada sustenta a extensão e o corte continua no sentido do arco, com o peso ainda no pé da frente. O teste mede o giro da lâmina nas três vistas e rejeita o retorno direto à guarda.
- Pilotos [alinhados](preview-pilotos-1x.webp) e [no impacto](preview-pilotos-impact.webp): recorte centrado pela chave do sprite, não pelo índice na lista. A automação consulta as 20 animações do Armored Skeleton na cena completa.

## Enquadramento

Quadro lógico 64×64, origem (0,5; 0,75), pés (32; 56), sem margens adicionais. A lâmina e o FX têm escala longitudinal 0,74 na frente (perspectiva) e 1 nas outras vistas. A caminhada compensa a pélvis em −0,9 px. O teste percorre todos os recortes com `OPAQUE_ALPHA` do exportador. Nenhum pixel com esse alfa ultrapassa y=56; a menor folga lateral durante os ataques é 3 px.

Limites inclusivos `x mín., y mín., x máx., y máx.` por recorte na sequência do JSON. Índices de reprodução da estocada: 0 1 1 2 3 3 4 5; do corte: 0 1 1 2 3 4.

| Ação / direção | 0 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| Estocada ↑ | 7,13,52,56 | 8,14,55,56 | 7,13,52,56 | 6,12,53,56 | 7,12,51,56 | 7,13,52,56 |
| Estocada ← | 11,13,45,56 | 18,13,46,56 | 9,13,45,56 | 4,14,44,56 | 7,14,45,56 | 11,14,45,56 |
| Estocada ↓ | 7,13,45,56 | 8,12,55,56 | 7,13,48,56 | 6,14,44,56 | 6,14,44,56 | 7,14,45,56 |
| Estocada → | 18,13,52,56 | 17,13,45,56 | 18,13,54,56 | 19,14,59,56 | 18,14,56,56 | 18,14,52,56 |
| Corte ↑ | 7,13,52,56 | 8,13,58,56 | 7,13,58,56 | 6,12,60,56 | 6,12,50,56 | — |
| Corte ← | 11,14,45,56 | 22,9,45,56 | 12,13,45,56 | 6,14,44,56 | 12,14,44,56 | — |
| Corte ↓ | 7,14,45,56 | 8,12,58,56 | 7,13,56,56 | 6,14,57,56 | 6,14,45,56 | — |
| Corte → | 18,14,52,56 | 18,9,41,56 | 18,13,51,56 | 19,14,57,56 | 19,14,51,56 | — |

## Custo

| Métrica | LPC | Atlas |
|---|---:|---:|
| Página | 832×3456 | 619×350 |
| RGBA (bytes) | 11.501.568 | 866.600 |
| Download (bytes) | 254.850 | 297.400 (249.755 PNG + 47.645 JSON) |
| Quadros reproduzidos / únicos | 100 / 100 | 136 / 100 |
| Mediana de carregamento (7 amostras) | 779,3 ms | 878,7 ms |

O LPC foi contado pelas quatro direções das linhas de repouso, caminhada, estocada e corte, comparando os bytes RGBA de cada quadro. O atlas tem 116 nomes de quadro e deduplica recortes idênticos. A redução de memória de textura é de 92,5%. O download aumenta 42.550 bytes, dentro do orçamento de 300.000 bytes.

Medição em Chromium 159.0.8154.6 headless, WebGL via ANGLE/Vulkan SwiftShader, com outras sessões no servidor. Cada amostra passa pelo carregador do jogo com URL nova e verifica a textura e os metadados necessários à reprodução. O atlas demorou mais neste ambiente. As amostras e os hashes estão em [load](armored-skeleton-check.json). A medição em GPU desktop da GRI-36 continua pendente.

## Combate e reversão

- Dano real (T26): `ArmoredSkeletonRigAtlas.test.ts` executa cada golpe em arena ativa com LPC e atlas. Até o quarto tick, vida intacta e nenhum contêiner. No quinto, `showDamageText` cria um único contêiner visível 18 px acima do alvo, com variação horizontal de até 2 px. O teste lê as duas camadas anexadas pelo emissor nos objetos de teste do Phaser: ambas visíveis, com alfa positivo e o valor perdido arredondado. Até o fim do clipe, nenhuma repetição. Manter as camadas vazias fez os quatro casos falharem; a mutação foi retirada.

- [Combate misto](combat-mixed.webp): dois Armored Skeletons normais, [chefe](combat-boss.webp), Skeleton, Zombie, Skeleton Necromancer, Iago, Dranho e Zairon com LPC selecionado. A cena de teste impede dano e ganho de mana para manter os participantes vivos e controlar as conjurações.
- Geometria (T20): 313 amostras por unidade no LPC (`lpcGeometry`) e 311 no atlas (`battle.geometry`), a 60 passos/s, com cinco cruzamentos de linha em cada batalha. A automação alternou os golpes e registrou os nove ticks da caminhada, oito da estocada e seis do corte em cada unidade. `geometry` contém origem, tamanho lógico, tamanho do corpo Arcade e offset, em pares (x, y). A referência `legacy` foi medida no LPC: (0,5; 0,75), 64×64, 64×64 e (0; 0). Só o corpo do chefe cresce proporcionalmente, para 107,55×107,55. A profundidade deve acompanhar a linha do grid; a linha anterior só é aceita no passo da travessia.
- Após cada passo da física, `position` e `center` vêm diretamente do corpo Arcade. `relative` subtrai a posição do sprite de cada par. A comparação usa o mesmo tick, ação, unidade e escala no LPC, com tolerância de 0,000001 px. Os dois visuais coincidiram: canto e centro relativos de (−32; −48) e (0; −16) px nas unidades normais e, arredondados, (−53,775; −80,663) e (−0,775; −27,663) px no chefe.
- [Escudo mágico](combat-magic-shield.webp): a posição do FX coincidiu com a do chefe, escala 0,672, escudo concedido e mana bloqueada na mesma chamada. A quebra parcial e total em dois ciclos é coberta no Vitest.
- [Zairon](summon-zairon.webp) e [Skeleton Necromancer](summon-skeleton-necromancer.webp): o sorteio foi direcionado ao Armored Skeleton durante cada chamada. Só o primeiro recebeu `0x6645aa`. Antes e depois das cópias, do chefe e dos dois invocados: uma textura e 20 animações da criatura.
- Debug (T36): [atlas](reversal-atlas.webp) → [LPC](reversal-legacy.webp) → [atlas restaurado](reversal-restored.webp). Largura da página 619 → 832 → 619, sem clipe de casting no LPC. O Skeleton continuou com a mesma página. `before` e `reloaded` registram as cinco chaves completas (`progress`, `characters`, `bench`, `store`, `runjournal`) e os dados hidratados de progresso, equipe, banco e ofertas. Nas duas recargas, os valores persistidos permaneceram idênticos byte a byte, o journal permaneceu ausente e o estado hidratado preservou inclusive a espada equipada, a lágrima na bolsa e Iago no banco. Nenhum erro de página ou textura registrado.

## Reprodução

Na raiz, com as dependências instaladas:

```sh
pnpm atlas:creatures --only armored_skeleton --sheet /tmp/opencode/armored_skeleton
pnpm dev-nolog --host 127.0.0.1 --port 7139 --strictPort
```

Em outro terminal, com Docker e o mesmo diretório:

```sh
sh docs/evidence/gri-39/run-in-docker.sh
pnpm atlas:creatures --check
pnpm test --maxWorkers=2
```

Para atualizar as medições, copiar `inventory` dos dados brutos para `creatures.armored_skeleton` de `../gri-36/load-times.json` e executar `pnpm atlas:creatures` na raiz. O teste `RigLoadTimes` confere os hashes do par medido.

`ArmoredSkeletonRig`, `ArmoredSkeletonRigAtlas` e `ArmoredSkeletonMigrationRemoval` cobrem kit, geometria, tempos, dano único, habilidade, invocações e boot sem atlas. A seleção herdada é comparada a um gerador Phaser independente com semente `GRI-39`, incluindo a rolagem seguinte e o estado do gerador. A retirada simulada de `f-shield` no repouso falhou no teste de kit; uma escolha fixa de `attacking1` falhou nos dois visuais por omitir a chamada ponderada. Ambas as mutações foram retiradas.
