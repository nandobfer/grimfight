# GRI-252 · Escuta privada da Torre

**Pendente:** o dono precisa aprovar a escuta em jogo, títulos, atribuição, licenciamento das inéditas, adaptação e redistribuição de Sete Mundos V3 e uso comercial na Steam. A distribuição continua restrita às duas obras da S21. Nenhum áudio da S22 faz parte do pacote público, PWA ou desktop.

## Escuta

No worktree com as dependências do projeto, na máquina que contém a tomada privada:

```sh
MUSIC_PRIVATE_S22="$HOME/grimfight-maddox/gri-252-take1" pnpm dev-nolog --host 127.0.0.1
```

Abrir a origem local indicada pelo Vite. Para uma sessão remota, usar encaminhamento SSH da porta local, sem publicar o servidor. Os WAVs `*-decoded.wav` nessa pasta também permitem escutar os blocos remontados.

1. Em **Debug → Sons**, ouvir as seis músicas com Loop. Avaliar a passagem do fim ao início e os pontos de corte. Fechar Sons e conferir a retomada.
2. Preparar o time em **Before the Battle**. Comprar, vender e equipar sem reiniciar a música. Fazer três lutas curtas: **The Endless Tower**, **Aço e Sangue**, continuação da primeira. Sair e continuar a Torre salva.
3. Comparar chefe sem tema e prorrogação (**Até o Último Homem**). Verificar a clareza dos avisos, habilidades, ambiente e mortes, inclusive durante a aceleração.
4. Conferir **Ascension** na vitória e **The Last Breath** na derrota breve. Perder a última vida e ouvir a versão longa. Iniciar outra luta durante a resolução. Confirmar uma única resposta por resultado e a prioridade da luta nova.
5. Alternar Música, efeitos, pausa e foco. Avaliar equilíbrio, identidade, retomadas e fades. Registrar faixa, posição e evento de qualquer emenda audível.

## Produção offline

```sh
PATH="$HOME/.local/bin:$PATH" UV_CACHE_DIR=/tmp/opencode/gri252-uv \
SFX_VSCO="$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip" \
MUSIC_V3="$HOME/dndicas-maddox/acervo-dnd-105-v3" \
MUSIC_SOURCE="$HOME/grimfight-maddox/gri-252-take1" \
pnpm --config.verify-deps-before-run=false music:generate s22
```

O destino precisa ser novo. A segunda execução usou `gri-252-replay`. O cache padrão não tinha NumPy; uma cópia isolada de `/tmp/opencode/gri245-uv` permitiu as duas execuções com `uv --offline` nas versões fixas do rig. Conversor do `imageio-ffmpeg`. [Procedência](../../../assets-src/audio/music/s22/README.md).

As quatro matrizes originais coincidiram por SHA-256 entre execuções. O teste de catálogo leu os 112 MP3 de cada geração e conferiu tamanho e SHA-256 contra `TowerBlocks.json`. Os dois `tower.json` tiveram SHA-256 `775ee34f29d609b03adc11d332afbd04b2adc56c36298ded0c7d5bdf2e43d811`. O manifesto da S21 permaneceu `890c026e43937fdf3cbff36f1cbc032ee9ee68146c6b0f785087677ea7755df1`, com 39 blocos.

| Faixa | s | Blocos | LUFS-I | dBTP | Δ emenda máx. | Δ retorno |
|---|---:|---:|---:|---:|---:|---:|
| Before the Battle |117,505|16|-18,8|-6,9|0,02761|0,00654|
| The Endless Tower |118,061|16|-18,7|-5,8|0,02304|0,00210|
| Ascension |13,981|3|-18,8|-5,5|0,00668|0,00276|
| The Last Breath |27,511|4|-18,8|-6,5|0,01179|0,00943|
| Aço e Sangue |284,202|37|-18,8|-5,6|0,02705|0,00316|
| Até o Último Homem |283,208|36|-18,8|-5,6|0,02730|0,00526|

Δ é a diferença absoluta entre amostras vizinhas nos cortes, considerando o maior dos canais. Retorno ao quadro zero após a obra inteira. As entradas breves usam o primeiro bloco com fade de saída. Nenhuma janela completa de 100 ms abaixo de 0,00001 nem saturação. A medição não substitui escuta.

## Validação

Web Audio e rede simulados, sem tráfego de telemetria real. 73 testes passaram em `__tests__/deployment/analytics.test.ts` e nos arquivos abaixo em `__tests__/game-audio/`:

- `AudioLifecycle.test.ts`, `AudioSession.test.ts`
- `MusicCatalog.test.ts`, `MusicDirector.test.ts`, `MusicPlayer.test.ts`
- `TowerMusic.test.ts`, `TowerMusicState.test.ts`

Para comparar as gravações, definir `MUSIC_PRIVATE_S22` e `MUSIC_REPLAY_S22` com os dois destinos acima. Suíte completa, TypeScript, build e inventários ficam para GitHub Actions. Escuta no navegador e aprovação do dono continuam pendentes.

### Revisão 1

68 testes passaram em `__tests__/game-audio/AudioLifecycle.test.ts`, `__tests__/game-audio/TowerMusic.test.ts` e `__tests__/deployment/analytics.test.ts`. Em `idle`, a confirmação musical interrompe a morte promovida ou invalida sua decodificação; se o início falha, o sinal permanece. A preparação e o combate recuperaram falhas transitórias sem evento de rede, com cancelamento na saída ou mudança de fase. A recuperação usa intervalos crescentes de 1 a 30 segundos e exclui resultados. Os testes provocaram retorno ao zero e duplicação de fonte no agendador, além de reconexão entre elegibilidade e reprodução.
