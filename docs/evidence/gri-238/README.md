# GRI-238 · Comércio 18

## Produção e distribuição

`pnpm audio:import comercio-18` produziu 29 famílias × 3 variantes. Os 87 arquivos ocupam **856.428 bytes** de MP3 adicionais, somam 37,11 s e têm pico máximo de **−3,14 dBTP** (interpolação 4×). A forja conferiu os hashes das 21 amostras CC0, as matrizes PCM de 24 bits e os MP3 decodificados em estéreo a 44,1 kHz. Conferiu também presença de ataque, nível, extremos e saltos entre amostras. A avaliação perceptiva das emendas e da mixagem depende da escuta em jogo.

- [Receitas e manifestos](../../../assets-src/audio/packages/comercio-18/) · [Catálogo](../../../src/game/systems/Audio/CommerceSounds.ts) · [MP3](../../../public/assets/audio/comercio-18/)
- `AudioRig.test.ts` compara arquivos, SHA-256, medições, variantes e URLs versionadas no inventário da PWA. O piloto permanece com 45 MP3. As duas montagens de escuta presentes na referência V1 ficam fora da distribuição.
- As origens são Kenney e Versilian Studios. Matrizes, bancos e arquivos temporários ficam fora do repositório. O tamanho acima exclui o manifesto do aplicativo.

## Verificação no servidor

### Revisão 3 · F6

`pnpm test __tests__/game-audio/AudioLifecycle.test.ts`: 21 testes passaram. Antes da correção, o novo teste reproduziu uma voz após três segundos simulados com a loja aberta. Com a janela de 200 ms, a voz tardia é descartada e a próxima visita toca imediatamente pelo cache, sem nova requisição. A decodificação em 120 ms continua válida somente na mesma visita.

### Revisão 2

102 testes passaram em execuções individuais: `AudioLifecycle` (20), `AdventureCommerceAudio` (4), `CommerceAudio` (2), `ItemDragFeedback` (14), `CreatureEquipmentCycles` (14) e `PlayerTeamBenchFlows` (48).

- **F3:** início silenciado, reativação e abertura antes dos 120 ms de decodificação simulada. Fechar a loja invalida a voz pendente, inclusive ao reabrir.
- **F4:** a soltura real com retorno de movimento forçado e índice inalterado registra cancelamento e falso sucesso após o início da voz, sem aceite ou confirmação.
- **F5:** pressionar outro item na metade do voo conclui a troca aplicada uma vez. O contato opcional de uma compra interrompida continua descartado.

Suíte completa e TypeScript reservados ao GitHub Actions. Escuta na prévia pendente.

### Revisão 1

Regressões em `ItemDragFeedback` (mesmo slot com categorias intercaladas), `PlayerTeamBenchFlows` (chegadas e interrupção com relógio simulado), `AdventureCommerceAudio` (contato do recibo no quadro da chegada), `CommerceAudio` e `AudioLifecycle` (controle de entrada até o mixer, descarte de contato interrompido e atendimento pré-carregado com decodificação de 120 ms). Na prévia, conferir separadamente as moedas no aceite e o contato no destino; interromper o voo com outro clique e verificar que nenhum contato atrasado é ouvido.

### Entrega inicial

Execuções individuais de `pnpm test <arquivo>` (88 testes aprovados). Os cenários de Torre, inventário e ciclo de vida foram incorporados às respectivas suítes com os simuladores existentes.

| Arquivo | Testes | Ênfase |
|---|---:|---|
| `__tests__/game-audio/AudioRig.test.ts` | 3 | V1, comércio, inventário e alternância |
| `__tests__/game-audio/CommerceAudio.test.ts` | 2 | Identidade, materiais, bloqueio e início incompatível |
| `__tests__/game-audio/AudioLifecycle.test.ts` | 16 | Vozes próximas, visibilidade, falhas, silêncio e descarte |
| `__tests__/game-creatures/PlayerTeamBenchFlows.test.ts` | 45 | Compra, destino, venda, troca, evolução, renovação e reversão |
| `__tests__/game-creatures/CreatureEquipmentCycles.test.ts` | 14 | Cobertura de chaves, transferência, remoção, receita e luvas |
| `__tests__/game-audio/AdventureCommerceAudio.test.ts` | 2 | Autoridade, NPC, pedidos simultâneos, repetição, snapshot e chão |
| `__tests__/deployment/analytics.test.ts` | 6 | Agregação, elegibilidade, privacidade, excedentes e saldo |

Suíte integral, TypeScript e build ficam para o GitHub Actions. Não houve teste em navegador, instalação offline, execução desktop ou partida cooperativa real. A distribuição foi conferida no inventário de origem. A regeneração independente dos dois pacotes e a conferência de `dist` continuam pendentes.

## Áudio / negociar

Usar somas de `play_summary` por janela de deploy, modo, formação e faixa de FPS. Informar a quantidade de resumos, amostras ativas e gestos antes de comparar. Cada janela cobre até 12 amostras de cinco segundos ativos; saída e `pagehide` incluem o saldo. Excluir razões com denominador zero. Para os nomes abaixo, usar o prefixo `audio_trade_`:

| Medida | Cálculo |
|---|---|
| Cobertura entre operações aceitas | `confirmed / accepted` |
| Sucessos incompatíveis | `false_success / gestures` |
| Vozes duplicadas | `duplicates / gestures` |
| Descartes técnicos elegíveis | `dropped / (accepted - muted)` |

`confirmed` conta o início da voz no mixer. `blocked` conta tentativas repetidas impedidas. `refused` e `cancelled` separam recusa de abandono. Observar `audioOverflow` ao interpretar contadores saturados. Os diagnósticos detectam divergências entre a resolução e o início da voz; não medem percepção humana. A coleta mantém a retenção e a elegibilidade existentes. Desktop, offline, DNT e ausência do tracker limitam a amostra. Logs do nginx só evidenciam entrega de arquivos.

## Aceite na prévia

1. Em **Debug → Sons**, buscar `comercio-18`. Comparar A/B/C, principalmente compra para tabuleiro e reserva, sino, forja e fusão. Fechar o debug.
2. Na Torre, alternar loja e taverna. Comprar rapidamente por clique e arraste, encher o campo, comprar de novo e interromper o voo. Conferir o acabamento de cada destino e uma confirmação por entrega. Vender na fachada, intervalos e posições vendidas. Renovar ofertas.
3. Invocar e trocar com ocupante equipado. Completar trinca na reserva e no campo. Conferir uma evolução por resultado visível e devoluções automáticas silenciosas.
4. Arrastar itens de materiais distintos, voltar à origem, perder captura, mudar de fase, reordenar com receita visível, transferir, remover pela ficha e combinar no personagem. Testar capacidade e Luvas do Ladrão.
5. Na Aventura, comprar sobre ingrediente, cancelar e confirmar receitas e vendas. Equipar herói e NPC, remover e soltar no mundo. Em dupla, verificar operações privadas, disputa de oferta, visibilidade, direção, distância e reconexão.
6. Repetir durante combate, conferir alertas, pausa, volumes, foco e velocidade. Recusas devem soar secas; cancelamentos ficam sem confirmação. Conferir ouro, baú e relâmpago V1.

O merge depende de aprovação artística do dono na prévia e das verificações do GitHub.
