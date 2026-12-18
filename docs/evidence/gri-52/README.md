# GRI-52: Lizwan no atlas do rig 2D

O atlas mantém a capa curta verde, o rosto pálido com olhos verdes, a roupa escura com fivela prateada e a adaga curta. A pedido do usuário, ele não usa mais o capuz do LPC: a cabeça fica descoberta, com cabelo branco repartido de lado, uma mecha sobre o olho direito e um rabo de cavalo baixo preso na nuca por uma fita verde. O rabo tem osso próprio, então balança contra o passo, vai para a frente na antecipação, chicoteia no impacto e sobe no casting. Ele fica baixo e branco para não se confundir com o rabo alto e escuro do Iago. A reversão do menu de debug continua mostrando o LPC original, de capuz, com o retrato antigo. O novo idle usa a roupa completa; no LPC, o quadro de repouso mostra o tronco nu. O ciclo de casting existe na prévia, porque o LPC não possui essa linha. No jogo, Deadly Poison continua instantâneo e a aplicação de veneno continua no impacto do ataque.

## Revisão visual

- [Prévia de Lizwan a 1x](preview-lizwan-1x.png) e [quadros de impacto](preview-lizwan-impact.png): as quatro direções, a estocada em 8 ticks e o corte em 6, ambos com impacto no quinto. O legado mostra “sem animação” na linha de casting. Na direção `up`, a trilha do corte passa acima da cabeça e a da estocada aparece ao lado da cabeça, no impacto e no acompanhamento, sem sair de trás do corpo.
- [Impacto a 2x](preview-lizwan-impact-2x.png): a checagem confirma `scaleX` e `scaleY` iguais a 1 nos 16 sprites LPC e nos 20 do atlas antes do clique, e iguais a 2 depois dele. Com `setScale(1)` forçado na comparação, a checagem falhou nessa espera. Com a prévia pausada no impacto, “Próximo quadro” avançou as 36 animações em um quadro e “Quadro anterior” as levou de volta ao impacto. As quatro células LPC de casting continuaram com “sem animação”.
- [Pilotos a 1x](preview-pilotos-1x.png) e [quadros de impacto](preview-pilotos-impact.png): Dranho, Iago, Lizwan e Zombie. A checagem exige que a cena dos pilotos mostre o atlas do Lizwan nas cinco ações e nas quatro direções (20 pares, pela chave da textura e da animação).
- Folhas de contato [a 1x](lizwan-sheet-1x.png) e [a 4x](lizwan-sheet-4x.png), com [detalhe do retrato a 4x](lizwan-portrait-4x.png): inspeção do contorno, da antecipação dos golpes e do apoio dos pés. Na caminhada lateral, as solas ficam planas no perfil (`plantFeet`): antes, a ponta inclinada da bota tocava a linha 57 nos dois últimos quadros. Agora nenhum pixel opaco do Lizwan passa da linha dos pés (56) em nenhum quadro. [Comparação dos retratos](lizwan-portrait-sizes.png): 64, 48, 35, 30 e 20 px, mais o recorte circular. A linha de cima é o legado.
- [Combate](battle-lizwan.png), reversão pelo menu de debug ([atlas](reversal-atlas.png) e [LPC](reversal-legacy.png)) e avatar circular do histórico ([atlas](history-atlas.png) e [legado](history-legacy.png)). Os valores observados no navegador estão em [`check.json`](check.json).

Os dois Lizwans compartilharam uma textura e 20 definições de animação, com origem `(0,5; 0,75)` e corpo de 64 × 64 sem deslocamento. Na batalha, os dois golpes aplicaram veneno no quinto quadro. A profundidade dos atacantes (4) bateu com a linha do tabuleiro que ocupavam, e cada golpe criou um único `PoisonAttack` nas coordenadas do alvo no momento do impacto. Em seguida, com a barra de mana cheia, cada Lizwan conjurou Deadly Poison pelo caminho normal de mana, e o veneno acumulado no alvo foi catalisado em dano de veneno. Ao alternar atlas → LPC → atlas pelo menu de debug, a run voltou com o mesmo andar, ouro, vidas e formação, e o avatar do histórico acompanhou a variante do sprite.

## Inventário

| Medida | LPC | Rig |
| --- | ---: | ---: |
| Página carregada | 832 × 3456 | 954 × 198 |
| Memória RGBA estimada | 11.232 KiB | 737,9 KiB |
| Download dos arquivos de sprite | 278.138 B | 240.916 B (PNG + JSON) |
| Frames reproduzidos | 100 | 136, de 110 recortes únicos |
| Tempo de carga observado (mediana) | 460,1 ms | 457,6 ms |

O atlas fica abaixo da meta de 300 KB e usa 93,4% menos memória RGBA estimada. O inventário do exportador está em [`../gri-36/inventory.json`](../gri-36/inventory.json). Os tempos de carga da tabela são as medianas gravadas em `check.json` na última execução da checagem. Eles variam bastante entre execuções e vêm de sete amostras por variante com URLs sem cache, no loader do jogo, em Chromium headless com SwiftShader. A medição de GPU desktop da GRI-36 fica fora desta entrega.

## Testes

`pnpm atlas:creatures --check` confirmou os arquivos gerados. `pnpm test` passou com 2.440 testes e 1 pulado. Sem a entrada de Lizwan em `RIG_ATLAS_MIGRATIONS`, o registro carrega e volta à folha LPC padrão e ao retrato legado. Ao simular o PNG indisponível na leitura disparada pelo preload, o teste de combate de Lizwan falhou explicitamente; com a leitura normal, voltou a passar.

## Reprodução

Com `pnpm install --frozen-lockfile` executado no checkout e Playwright 1.65.1 instalado em `PW_DIR`, rode o comando Docker no cabeçalho de [`run-in-docker.sh`](run-in-docker.sh.txt). `OUT` deve apontar para um diretório gravável. O script sobe a prévia local, roda a checagem de navegador e grava as capturas e o JSON. Para as folhas exportadas, use `pnpm atlas:creatures --only lizwan --sheet /tmp/opencode/lizwan`.
