# Music Rig · S21 e S22

O primeiro gesto habilita o áudio. **Grimfight** apresenta o menu. **The Gathering**
acompanha modo, arena, personagens e lobby. Ao iniciar a partida a trilha sai
em fade. Em **Áudio**, Música controla somente a trilha. Em **Debug → Sons**,
selecione o título para ouvir desde o início, marque Loop para testar a emenda,
pause, continue ou pare. Tocar um efeito encerra a prévia musical e vice-versa.

## S22 · Torre Infinita

O [roteiro de escuta privada](evidence/gri-252/README.md) inclui a produção e as medições. O catálogo mantém `TowerBlocks.json` separado das duas faixas do menu. `tracks` inclui as seis candidatas somente na escuta privada ou após aprovação. `musicPaths` inclui exclusivamente blocos liberados. O Vite de desenvolvimento lê `MUSIC_PRIVATE_S22` na inicialização e confere a revisão. O servidor aceita as gravações apenas de origem local e não permite cache HTTP.

Após autorização documentada, conferir os créditos e os termos em `LICENSE-MUSIC` e na auditoria da Steam, atualizar o catálogo e importar com `MUSIC_SOURCE=<diretório aprovado> pnpm music:import s22`. Conferir os hashes, a instalação opcional da PWA e o conteúdo do desktop antes de publicar.

### Telemetria · audio / musica-torre

Em produção web, `play_summary` agrega até 12 amostras de cinco segundos ativos e envia o saldo no encerramento. Acompanhar por deploy, `averageFps` e `samples`, mantendo a retenção da fonte. Descartar janelas com `music_tower_overflow` para o cálculo das razões. Somar os campos antes de dividir e ignorar denominadores nulos:

- `music_tower_played / music_tower_eligible`: cobertura de rodadas com áudio musical habilitado. A rodada aceita fica pendente localmente entre janelas. A primeira reprodução válida soma os dois contadores juntos. Se a rodada ou sessão terminar sem reprodução, soma-se apenas a elegibilidade.
- `music_tower_transition_ms / music_tower_transitions`: tempo médio até o agendamento da primeira fonte, em ms.
- `music_tower_intro_restart` compara a última posição ouvida, inclusive na falha de um bloco, ao início do bloco e deslocamento agendados. `music_tower_overlap` observa intervalos simultâneos da mesma faixa no contexto Web Audio. Blocos contíguos e fades entre faixas diferentes são permitidos.

O início técnico não comprova percepção humana. As contagens excluem debug, desktop, prévias, DNT e períodos offline; nenhum identificador de partida, faixa ou amostra sonora é enviado.

## Produção

`scripts/music-rig/score.py` interpreta a escrita por compassos das duas
partituras originais de Astra. `orchestra.py` adapta o motor instrumental
Sete Mundos V3 e calcula o perfil de afinação das amostras. As partituras,
o catálogo e os MP3 finais estão no repositório. O banco original e as
matrizes de produção ficam em área privada. Consulte [LICENSE-MUSIC](../LICENSE-MUSIC).

Use Python 3.14.4, uv com cache das versões de `rig.ts`, banco VSCO 2 CE
CC0 1.0 (hash em `rig.ts`) e uma pasta privada vazia para gerar. A geração
sobrescreve os WAV e os blocos dessa pasta. Não aponte para a cópia de escuta.

```sh
export PATH="$HOME/.local/bin:$PATH"
export MUSIC_SOURCE="$HOME/grimfight-maddox/gri-241-replay"
export SFX_VSCO="$HOME/dndicas-maddox/acervo-dnd-105-v2/fontes/vsco.zip"
pnpm music:generate
pnpm music:import
pnpm music:check
```

`export.py` escreve o manifesto de produção ao lado das matrizes. Para uma
nova revisão, confira os marcadores, compare a escuta e promova o `blocks.json`
gerado para `src/game/systems/Audio/MusicBlocks.json` junto com os dados de `MusicCatalog`.
A geração compara com a revisão versionada e acusa divergências. A importação
valida o conjunto e copia sem recodificar. O jogo busca somente o trecho
atual e o próximo para decodificação e antecipa apenas o primeiro bloco
comprimido da outra música no menu. A duração audível exclui as margens de codificação;
o agendamento usa o relógio do contexto e os quadros a 44,1 kHz. O carregamento
online confere tamanho e, onde Web Crypto está disponível, SHA-256. A PWA
valida ambos obrigatoriamente antes de anunciar disponibilidade offline.

## Telemetria · audio / musica-iniciar

`play_summary` inclui `music_attempt`, `music_start`, `musicMs` (soma;
dividir pelos inícios), `music_interrupt`, `music_load`, `music_decode`,
`music_cache`, `music_bytes` e `musicOverflow` quando presentes. O menu
transfere os agregados à próxima janela ou emite ao sair (`samples=0`).
Comparar por janela de deploy, FPS e amostra, com a retenção usual da fonte.
Um início técnico ou uma requisição no nginx não comprova audição.
