# GRI-56 — Helyna no atlas do rig 2D

Helyna humana mantém o cabelo verde comprido, a túnica marrom, a faixa de folhas e a magia nas mãos. Urso e onça usam o novo rig quadrúpede com silhuetas, passada e golpes próprios. O urso mantém a escala de 1,5× em jogo; em torno da origem `(0,5; 0,75)`, a linha visual dos pés desce cerca de quatro pixels, como no LPC.

## Prévia e retrato

| Visual | Escala real | Quadro de impacto |
| --- | --- | --- |
| Helyna | [1×](preview-helyna-1x.webp) | [impacto](preview-helyna-impact.webp) |
| Urso | [1×](preview-druid_bear-1x.webp) | [impacto](preview-druid_bear-impact.webp) |
| Onça | [1×](preview-druid_cat-1x.webp) | [impacto](preview-druid_cat-impact.webp) |
| Seis atlas | [1×](preview-pilotos-1x.webp) | [impacto](preview-pilotos-impact.webp) |

O PNG LPC compara quatro ações; as quatro células de casting exibem “sem animação”. Nas três comparações, o ataque longo chega ao quadro 5 de 8 e o curto ao quadro 5 de 6. As folhas nos animais fazem a ligação visual com a druida. As folhas e o retrato vêm das mesmas partes usadas nos atlas.

[Retrato LPC × retrato do rig](portrait-sizes.webp): legado na primeira linha, novo na segunda; 64, 48, 35, 30 e 20 px, mais o avatar circular de 48 px. A arte nova é a primeira pose de idle, vista de frente, recortada pelo exportador de portraits.

## Combate e reversão

[Combate com atlas](battle-atlas.webp) · [Combate com LPC](battle-legacy.webp) · [Relatório do Chromium](helyna-check.json).

O cenário junta as três Helynas com Iago e Zombie (atlas) e Arthas e Fandral (legados). A habilidade produz urso e onça durante `fighting`, com Druid ativo. O cenário usa as rotinas de jogo de névoa, cura, flecha, cleave e Rake. As páginas e definições de animação das três formas são compartilhadas entre as cópias. O relatório registra quadro, escala, origem, corpo Arcade e profundidade no instante da troca, antes do próximo passo da física. A volta para a humana recupera textura e escala em ambas as variantes.

O interruptor `helyna (LPC)` no menu de debug foi acionado nos dois sentidos. As chaves `progress`, `characters`, `bench`, `store` e `runjournal` permaneceram idênticas após cada recarga.

## Carga e memória

Valores de [`gri-36/inventory.json`](../gri-36/inventory.json). Download é o tamanho dos arquivos (PNG legado ou PNG + JSON); memória é a página decodificada RGBA, incluindo áreas vazias.

| Textura | Download LPC → atlas | RGBA LPC → atlas | Quadros tocados → atlas (únicos) |
| --- | ---: | ---: | ---: |
| Helyna | 262.710 → 243.774 B | 11.232 → 681,4 KiB | 100 → 136 (112) |
| Urso | 224.053 → 176.223 B | 11.232 → 478,1 KiB | 100 → 136 (92) |
| Onça | 220.178 → 181.136 B | 11.232 → 492,6 KiB | 100 → 136 (92) |

Os três atlas somam 601.133 bytes, ante 706.941 bytes dos LPC. As páginas caem de 32,9 MiB para 1,61 MiB (cerca de 95% a menos). Cada atlas fica abaixo de 300 KB. A medição de desempenho em GPU desktop do critério 7 da GRI-36 permanece aberta; as capturas usaram Chromium headless com SwiftShader.

O relatório de rede confirma um PNG por forma e as leituras do JSON pelo loader do atlas e pelo cache de animações. No modo LPC, a cena carrega apenas os três PNGs originais. Os tempos do relatório são de uma execução local e não representam um benchmark.

## Reprodução

1. `pnpm atlas:creatures --check` valida os artefatos e `pnpm test` valida metadados, carregamento, combate com ambos os visuais e impacto por textura. Ao omitir o JSON da onça no cache de teste, o teste de combate falhou explicitamente; restaurar a entrega fez o caso passar.
2. [`run-in-docker.sh`](run-in-docker.sh) executa [`helyna-check.mjs`](helyna-check.mjs) com Chromium pela imagem Playwright. Os argumentos de montagem estão no cabeçalho do script. `GF_ONLY=combat` repete somente o combate e a reversão.
3. Para revisar arte fora do jogo, `pnpm atlas:creatures --check --sheet /tmp/opencode/helyna` gera as folhas a 1× e 4× e a comparação dos avatares.
