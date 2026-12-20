# GRI-179 · Evidências de Aventura A04

Capturas de 19–20/12/2026 em sessões independentes do Playwright, com o Soketi compartilhado em `wss://pusher.nandoburgos.dev`. Vídeos MP4 recortados sem aceleração ou redimensionamento. Os códigos exibidos pertencem a sessões encerradas.

| Vídeo | Cenário |
|---|---|
| [Lobby](lobby.mp4) | Seleção, convite e chegada de convidados; Maximus, Laherce e Megumin. |
| [Três jogadores](tres-jogadores.mp4) | Grupo e entrada conjunta. [Tela de Laherce](laherce.mp4) · [Tela de Megumin](megumin.mp4) · [Quarto participante](sala-cheia.mp4). |
| [Cooperativo](cooperativo.mp4) | Afastamento e reencontro. [Anfitrião](anfitriao.mp4) · [Convidado](convidado.mp4). |
| [Combate](combate.mp4) | Porta, mira, ataque à distância e morte. |
| [Reconexão](reconexao.mp4) | Canal interrompido no convidado, contagem e retorno na mesma aba. |
| [Pausa e derrota](pausa-derrota.mp4) | Espectador, suspensão, retomada, derrota e reinício. |
| [Solo](solo.mp4) | Maximus no fluxo sem convite. O bloqueio explícito de sinalização foi validado separadamente na imagem sem credenciais. |
| [Torre](torre.mp4) | Partida da Torre, pilotos em solo, participação como anfitrião e convidado, comparação do save e rodada seguinte. |

## Condições e medições

- Última rodada com três participantes separados, sem gravar vídeo (`COOP=1 PROFILE=1`): 228 quadros em 5,07 s, **44,9 FPS**, abaixo da meta de 60 neste ambiente headless. Entre `prestep` e `poststep` do Phaser, média de 2,72 ms e P95 de 4 ms (inclui atualização do jogo, exclui renderização). Saída agregada dos pares ICE do anfitrião: 14.170 bytes/s. O convidado morto durante a interrupção voltou como espectador em 1.492 ms. Com gravação simultânea de quatro telas e build concorrente houve uma amostra de 11,6 FPS e recuperação em 2.680 ms.
- Chromium 161.0.8219.4 e Firefox 162.0.1 em Linux, headless. Anfitrião 1366 × 768 e convidado 1280 × 800, Canvas, Econômico, Dark Dungeon média, seed 42. Lobby da imagem validado também em 1920 × 1080. A regressão solo cobre WebGL, presets e os três tamanhos.
- Em conexão direta, `getStats()` indicou `host` nos dois navegadores. Em uma amostra, RTT de 0 e 1 ms, 1.486 e 4.039 bytes enviados na negociação e troca de mensagens de teste. No relay forçado por coturn isolado, ambos indicaram `relay`, 1 ms de RTT e 1.487 e 2.556 bytes enviados. São contadores do par ICE na leitura, não uma taxa sustentada de jogo. O par não reportou uma métrica de perda de pacotes de dados. Não foram armazenados endereços ou candidatos completos.
- Reconexão ao fechar o canal de estado: 2.215 ms com Chromium anfitrião e três jogadores; 2.491 ms com Firefox anfitrião e dois. Nesta segunda captura o loop do anfitrião marcou 26,3 FPS durante gravação simultânea com outras suítes no host. A medição inclui renderização por software e captura.
- A degradação foi simulada nos envios do canal `state` em ambos os sentidos. Atrasos de 50, 100 e 200 ms, alternância de 70 ms adicionais, perda de um em oito envios e duplicação atrasada a cada quinto envio. Após soltar a tecla e estabilizar, divergências horizontais de 0,225, 0,070 e 0,052 px. A posição se corrige ao receber o estado oficial. As medidas não limitam o desvio durante o movimento. A partida continuou com o Pusher desconectado; após perder também o canal, a reserva expirou e o participante foi removido.
- Os testes usam teclado e ponteiro reais. Para caber na gravação, o roteiro `SCENARIOS` posiciona personagens em regiões separadas e depois próximos da porta, organiza um encontro, simula o evento de aba oculta e força as mortes dos heróis. A abertura, a colisão, o ataque ao monstro, o dano, a morte do monstro e as conexões usam as implementações do jogo. A travessia integral de cada escala é coberta na suíte solo.

## Reprodução

Prepare [a configuração de runtime](../../adventure-multiplayer.md) com credenciais de teste, uma imagem configurada e outra sem `.env.adventure`. Inicie Vite com `ADVENTURE_PROXY` apontando para a imagem configurada. Use o Playwright da versão do lockfile com os navegadores correspondentes. Os testes que importam o EventBus usam `PREVIEW_URL` de desenvolvimento; `ADVENTURE_IMAGE_URL` aponta para a imagem final. Para gravar WebM indique uma pasta isolada em `ADVENTURE_SHOTS`.

```sh
pnpm test game-adventure deployment game-run game-combat game-mode --maxWorkers 2
pnpm exec tsc --noEmit --noUnusedLocals false --noUnusedParameters false
pnpm exec node --test --test-concurrency=1 __tests__/game-adventure/*.browser.test.cjs
COOP=1 SCENARIOS=1 pnpm exec node --test __tests__/game-adventure/AdventureCoop.browser.test.cjs
COOP=1 PROFILE=1 pnpm exec node --test __tests__/game-adventure/AdventureCoop.browser.test.cjs
COOP=1 REVERSE=1 SCENARIOS=1 pnpm exec node --test __tests__/game-adventure/AdventureCoop.browser.test.cjs
COOP=1 pnpm exec node --test --test-concurrency=1 __tests__/game-adventure/Adventure{Network,Reconnect,Tower}.browser.test.cjs
```

Para os testes HTTP defina `ADVENTURE_SIGNER_URL` e `ADVENTURE_STATIC_URL` com as duas origens. Para relay, suba coturn com `--use-auth-secret`, segredo de teste e realm próprios na bridge de teste, sem publicar portas; configure a imagem de teste com o mesmo segredo e `ADVENTURE_TURN_URLS` apontando para a porta UDP interna. Execute `AdventureNetwork.browser.test.cjs` com `COOP=1 RELAY=1 RELAY_URL=<origem dessa imagem>` com os navegadores na mesma bridge. O teste impõe `iceTransportPolicy: relay` e verifica o par selecionado nos dois lados. No ambiente usado, o Firefox não reuniu candidato pela interface secundária; na interface primária de ambos os clientes o caso passou. Não foi provisionado TURN público.
