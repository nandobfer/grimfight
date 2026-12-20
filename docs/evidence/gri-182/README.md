# GRI-182 · Dark Dungeon

Servidor: `pnpm dev-nolog --port 18182`. Com os navegadores de `playwright-core` instalados, execute os dois comandos na raiz do projeto:

```sh
PREVIEW_URL=http://localhost:18182 LOCAL_SIGNAL=1 ADVENTURE_SHOTS=docs/evidence/gri-182 pnpm exec node --test __tests__/game-adventure/expeditionBrowser.cjs
PREVIEW_URL=http://localhost:18182 LOCAL_SIGNAL=1 pnpm exec node --test __tests__/game-adventure/expeditionLoading.cjs
```

O segundo comando cobre duas regressões fora do Vitest: a derrota em outra aba durante o carregamento impede a retomada e J2 recupera o controle do herói ao reconectar após a saída de J3 na descida.

`LOCAL_SIGNAL=1` usa a sinalização local da A06 com canais WebRTC entre Chromium e Firefox. Não verifica Soketi nem TURN. Para testar o serviço configurado, omita essa variável.

O roteiro usa `?preview=expedition`, grupo completo, equipamento e aproximação assistida do portão. Os ataques e o dano são da simulação do jogo. Após a vitória o roteiro posiciona o anfitrião na escada e solicita a descida pela interação normal. A prévia salva em chave separada. Para testar a rota sem assistência, inicie sem parâmetros, explore até a antessala e use E no portão. Na escada, confirme a descida, recarregue e escolha Continuar sozinho ou Reunir grupo.

## Calibração

- Primeira execução com Maximus e cinco companheiros, sem mira do jogador: segunda fase, 824 de 4500 de vida restantes no chefe e cinco companheiros caídos ao atingir o limite do teste. O roteiro passou a acompanhar o chefe com a mira.
- Atlas do Rei Esqueleto: 940 × 291, cerca de 1,04 MiB RGBA. Os testes de linha de chão detectaram extravasamento da espada e do manto. Após ajuste, os onze contratos de atlas aplicáveis passaram.

## Resultados em navegador

`Maximus.webm`, `Laherce.webm` e `Megumin.webm` registram dois chefes consecutivos por piloto na seed 42, retomada no terceiro andar e derrota com NPCs. As imagens `Piloto-1.png` e `Piloto-2.png` mostram a abertura de cada luta. Vídeos compactados em VP9 a 12 quadros/s, mantendo a duração. O roteiro confirma o encerramento na chave de prévia e compara as chaves da Torre. Na primeira tentativa estática da Megumin o chefe a alcançou e ela perdeu. Com movimento para se afastar da ameaça durante as preparações, venceu os dois encontros. Não houve redução de dano para passar o teste.

O teste independente `AdventureTower.browser.test.cjs` passou no Chromium: criou uma run real, entrou na Aventura, conferiu os dados persistidos ao retornar e jogou a rodada seguinte da Torre.

`Coop.webm` e `Coop-j2.webm`: Chromium e Firefox simultâneos, WebRTC com sinalização local, seed 182. O grupo cancelou a primeira convocação, reuniu os dois humanos e quatro companheiros, venceu e desceu duas vezes. A entrada do andar 2 apresentou nível 3 e 30 de ouro; a do andar 3, nível 4 e 60 de ouro. Após recarregar o anfitrião e trocar de sala, o Firefox recuperou Laherce com 60 de ouro. O roteiro acionou a queda, a canalização do convidado e a derrota coletiva. A primeira versão do salto assistido falhou no portão lateral do andar 2 por falta de posições livres entre a parede e o recrutador. O teste isolado `acesso ao portão lateral` confirma o ponto (993, 384) usado na repetição bem-sucedida.

Limites: estes vídeos não cobrem a rota completa sem atalhos, falhas forçadas de conexão durante cada transição, perda de credencial em navegador real ou medição de tráfego. A validação de credencial incorreta, autorização manual, ordem de chegada e barreira com vaga offline foi feita no Vitest. As gravações antecedem o detalhe final de ossos no aviso da Sepultura e a conferência de leitura após gravar.

`webgl.json` registra as mesmas oito profundidades usando `WEBGL=1 PRESET=normal WIDTH=1024 HEIGHT=600` com SwiftShader. Foram medidos 2,2–7,4 FPS e sete listeners de update em todos os andares. As plantas e os atributos coincidiram com a execução em Canvas.

`depth.json` registra a entrada de cada planta, a posição da sala real, atributos e recursos. Para reproduzir, execute `expeditionDepth.cjs` com `PREVIEW_URL`, `HEIGHT` e `DEPTH_REPORT` apontando para o arquivo de saída. São amostras curtas de 20 intervalos de animação por andar no Chromium headless, Canvas, preset Econômico, com cinco NPCs. Entre os andares 1 e 10.000, houve 11–17 inimigos ativos, 418–472 objetos na cena, 282–294 texturas e cinco listeners de update. O heap informado pelo Chromium é arredondado. Foram medidos 13,2–33,2 FPS: a meta de 60 FPS não foi demonstrada neste host compartilhado. Os valores não representam desempenho em GPU física.
