# GRI-50 — Megumin no rig 2D

## Prévia e portrait

- [`/preview/creature-megumin` a 1x](previa-1x.png): LPC e atlas lado a lado, com cinco ações nas quatro direções.
- [Alinhamento no impacto a 2x](previa-impacto-2x.png): os dois ataques e as quatro direções alinharam o 6º quadro LPC ao 11º do atlas. Ambos caem a 5/6 do ataque. Também foi conferido o avanço de um quadro com a animação pausada.
- [`/preview/creature-pilotos`](previa-pilotos.png): uma coluna da Megumin por direção e ação, junto aos outros rigs.
- [Portraits lado a lado](retratos-tamanhos.png): legado acima, rig abaixo; 64, 48, 35, 30 e 20 px, mais um recorte circular. O retrato do rig sai da pose `idle_0` frontal, com fundo transparente.
- Histórico de runs: avatar circular de 48 px conferido com [portrait LPC](historico-lpc.png) e [portrait do rig](historico-atlas.png). A interface carregou o WebP correspondente à preferência da página. O arquivo antigo mede 34 × 34; o novo, 64 × 64.

## Combate e reversão

- [Combate](combate.png): duas Megumins com Dranho e Fandral contra zombies e skeletons. A luta no Chromium foi avançada pelo loop do Phaser a passos fixos de 60 Hz; as duas cópias lançaram Fireball e Explosion.
- [Reversão para LPC](reversao-lpc.png) e [volta ao atlas](reversao-atlas.png): alternância pelo menu de debug, recarga e `Continuar`. O Chromium carregou as texturas esperadas nos dois modos. O andar, ouro, vidas, IDs, níveis e composição do time permaneceram iguais.
- [Dados da sessão de validação](browser.json).

## Inventário

Fonte: [inventário gerado pelo exportador](../gri-36/inventory.json).

| Métrica | LPC | Atlas |
| --- | ---: | ---: |
| Textura | 832 × 3456 | 1176 × 236 |
| Memória de textura estimada em RGBA | 11.232 KiB | 1.084,1 KiB |
| Download sem compressão HTTP | 353.831 B | 316.770 B (PNG + JSON) |
| Quadros nas sequências | 120 | 176, com 120 imagens únicas |
| Mediana de busca e decodificação local | 92,9 ms | 86,9 ms |

O atlas ficou **16.770 B acima da meta aproximada de 300 KB**. Mantém as duas sequências de ataque, o ciclo de caminhada e o halo animado nas quatro direções. Mesmo com esse excedente, o download é menor que o do LPC e a estimativa de memória cai 90,3%. A contagem LPC inclui a linha de spellcast uma vez e a linha de tiro usada pelo clipe de casting.

Tempo medido no Chromium 160 com Vite local, em página sem renderização do jogo. Sete amostras por variante (ordem alternada, uma rodada de aquecimento descartada, `fetch` sem cache). Inclui decodificação do PNG e, no atlas, leitura do JSON em paralelo. As amostras variaram de 35,1 a 151,8 ms no LPC e de 21,2 a 105,4 ms no atlas; a mediana descreve apenas esta execução.

## Verificações automatizadas

- `pnpm test --maxWorkers=4 --reporter=dot`: 2.438 testes passaram, um pulado. Inclui Fireball no impacto das duas variantes e do LPC, Explosion na posição do alvo, registro compartilhado entre duas cópias e falhas explícitas para metadados ausentes ou malformados.
- Prova de falha: um preload temporário de Node fez a leitura de `megumin-rig.json` lançar `ENOENT` no teste de combate do atlas. O caso falhou na leitura do caminho esperado e passou após retirar o preload.
- `pnpm atlas:creatures --check`: os quatro atlases e seus portraits correspondem ao exportador.
- O critério 7 da GRI-36, medição em GPU física, permanece pendente.
