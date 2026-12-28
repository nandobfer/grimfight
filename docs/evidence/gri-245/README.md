# GRI-245 · Heróis de fogo e lava

## Produção

Base `f6ba01a9`, com S02 integrada pelo PR #549. [Receita, fontes e medições](../../../assets-src/audio/packages/fogo-lava-01/). Síntese e cinco gravações CC0: fogo de PagDev e AntumDeluge, golpe e lâmina de Kenney e gongo de Versilian Studios. SHA-256 dos insumos conferido contra o piloto.

O cache padrão do `uv` estava vazio. Com autorização, as dependências foram baixadas para `/tmp/opencode/gri245-uv`. A produção usou `uv run --offline --no-project`, NumPy 2.5.5, SciPy 1.18.1, SoundFile 0.14.0 e imageio-ffmpeg 0.8.2, com o conversor do pacote.

```sh
export PATH="$HOME/.local/bin:$PATH" TMPDIR=/tmp/opencode UV_CACHE_DIR=/tmp/opencode/gri245-uv
export SFX_SOURCE="$HOME/grimfight-maddox/sfx-piloto"
export SFX_VSCO="$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip"
pnpm audio:generate fogo-lava-01
pnpm audio:generate fogo-lava-01
diff -qr /tmp/opencode/grim-fogo-lava-01-{Y50v5H,LKeSBp}
SFX_FIRE=/tmp/opencode/grim-fogo-lava-01-Y50v5H pnpm audio:import fogo-lava-01
```

Os nomes temporários acima são os desta execução. O primeiro desenho do salto e da erupção resultou em comprimentos decodificados diferentes das matrizes. Ajustei a duração dessas duas famílias na receita pelo catálogo. Nas duas gerações finais, WAV estéreo PCM 24 bits a 44,1 kHz, MP3 e manifestos foram idênticos. Nenhum alerta de borda. As seis emendas passaram na medição do rig. Pico máximo de −5,01 dBTP, início até 3,22 ms e silêncio final até 23,11 ms. Os 39 MP3 importados sem recodificação somam 697.599 bytes. Os 45 MP3 do piloto conferem com os hashes V1.

## Verificação local

Testes direcionados em `__tests__/game-audio/{FireAudioRig,FireAbilityAudio,FireAudioLifecycle,FireAudioReplication}.test.ts`, `__tests__/game-adventure/AdventureFireAudioResume.test.ts` e `__tests__/deployment/FireAudioAnalytics.test.ts`. Combatentes em arena simulada, relógios, rede e Web Audio controlados. No canal cheio, aviso real, contato no herói local e morte local conservam prioridade 1. A vítima viaja pelo índice do participante. A pausa interrompe o fluxo e a retomada da mesma ocorrência não conta nova execução.

O gesto de entrada chama `enableAudio` em `App.tsx`; `NavigationAudio` cria o contexto e `game/main.ts` o entrega ao Phaser, fecha na destruição e seleciona `noAudio` quando indisponível. O teste sem mixer confirma que o anfitrião ainda anuncia o contato. A arbitragem de resultado continua em `AudioDirector.result`, independente do término dos loops.

Suíte completa, TypeScript, `pnpm audio:check`, `pnpm check:assets` e distribuição ficam para o GitHub Actions. Escuta e verificação em partida real pendentes na prévia.

## Roteiro de escuta

Em **Debug → Sons**, pesquise `fogo-lava-01`, compare A/B/C e use **Repetir** nas camadas contínuas. Feche a aba para ouvir o combate. Confira também a Torre e as prévias da Aventura:

1. `/?preview=a09` — Compare `fireball` de Megamin e `orbLaunch` de Banguelo. Ouça uma formação coletiva, espera silenciosa e solturas curtas. Interrompa antes da soltura.
2. `/?preview=a08` — Compare o corte de Fendral com a erupção de Magmaros e o feixe de Yue. Confira o salto, o contato coletivo e a ausência de novas pancadas a cada pulso.
3. Compare `lavaBody` com `embers` da Dark Dungeon. Mova o herói, saia do combate e confira se o ambiente e os avisos continuam audíveis.
4. `/?preview=a10` — Compare o encantamento de Melisande com `fireHit`. Renove o efeito e ouça o ataque do aliado com seu contato básico e uma resposta adicional.
5. `/?preview=a09` — Complete e interrompa o feixe de Yue. Confira a descarga apenas no acerto. Teste pausa, silêncio, retomada, troca de sala e saída. No cooperativo, confira direção, distância e reconexão sem repetição de impactos.

A integração depende da aprovação artística do dono em jogo.

## Leitura do `play_summary`

No grupo `audio_skill_fire_*`, calcule cobertura por `Σ played / Σ eligible` e persistência indevida por `Σ residual / Σ channels`. Ignore denominadores nulos. A execução conta uma vez na confirmação do mixer ou no descarte; ataques básicos, vítimas e retomadas ficam fora. `fps` é a faixa das amostras com atividade e `samples` indica a quantidade. A agregação usa as janelas de até 12 amostras de cinco segundos e os filtros de privacidade existentes.
