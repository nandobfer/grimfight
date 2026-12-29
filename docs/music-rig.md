# Music Rig · S21 a S26

## Mata e gelo · S24

Na preparação da Torre e na exploração da Aventura, a Floresta usa **O Bosque dos Eternos** e a Catedral usa **Pegadas na Neve**. O Ent Ancestral recebe **Wrath of the Ancients** e o Guardião Glacial, **A Marcha do Rei das Geadas**. A espécie decide a batalha, inclusive quando outro chefe ocupa o andar. A Aventura só consulta a espécie em batalha confirmada.

As quatro gravações aguardam autorização. Use **Debug → Sons** em HTTPS ou localhost. Selecione todos os MP3 de uma ou mais faixas de uma só vez. Cada seleção é validada por nome, tamanho e SHA-256 antes de substituir arquivos da sessão. Uma seleção inválida preserva a anterior. Feche a prévia para ouvir a trilha em contexto. A volta ao menu libera os arquivos.

Sem os blocos, a Torre usa a preparação e o confronto genéricos da S22 quando disponíveis. A Aventura mantém a exploração sem música e usa **No Way Back** para chefes sem gravação disponível. O Rei Esqueleto mantém **King of the Dead**. [Produção](../assets-src/audio/music/s24/README.md) · [Medições, telemetria e roteiro](evidence/gri-259/README.md).

## S26 · Trono, Templo e Covil

[Produção offline](../assets-src/audio/music/s26/README.md) · [Repertório, medições e cenários](evidence/gri-261/README.md)

`pnpm music:generate s26` gera uma tomada privada nova. `pnpm music:import s26` verifica apenas obras liberadas em `MusicCatalog`, seguindo a política de licença do importador. Se nenhuma estiver liberada, copia zero blocos. Cada nova licença deve ser conferida no catálogo, no importador e na auditoria Steam. `musicPaths` alimenta o pacote opcional; o desktop recebe os arquivos públicos da versão.

Na preparação e exploração vale o tema efetivo. O chefe usa a espécie, independentemente da arena. Sem a gravação específica, a Torre usa as alternativas disponíveis da S22 e a Aventura mantém No Way Back para o confronto. O silêncio musical preserva os outros canais. O debug verifica nome, tamanho e SHA-256 antes de anexar o conjunto; importar outra faixa preserva as anteriores. A leitura local dispensa rede e armazenamento persistente.

`audio / musica-trono-templo-covil`: no `play_summary`, agrupe por versão e modalidade. Com prefixo `music_s26_`, divida a soma de `matched` ou `selection_failed` pela de `eligible`, e `transition_ms` por `transitions` para a latência média ativa. `area_` e `boss_` distinguem elegibilidade e acerto. Uma falha recuperada pode gerar acerto posterior. Compare `interruptions`, `overflow`, quantidade de resumos, `averageFps` e `samples`. A associação permanece local entre janelas de até 12 amostras de cinco segundos ativos, com saldo ao sair. Sem gravações privadas, debug, envio de identificadores, áudio ou eventos por bloco. Desktop, offline, DNT, bloqueadores e saídas abruptas limitam a cobertura. A S26 privada não produz amostra pública.

O primeiro gesto habilita o áudio. **Grimfight** apresenta o menu. **The Gathering**
acompanha modo, arena, personagens e lobby. Ao iniciar a partida a trilha sai
em fade. Em **Áudio**, Música controla somente a trilha. Em **Debug → Sons**,
selecione o título para ouvir desde o início, marque Loop para testar a emenda,
pause, continue ou pare. Tocar um efeito encerra a prévia musical e vice-versa.

## S25 · Necrópole e Vazio Abissal

Em preparação na Torre ou exploração na Aventura, `necropolis` alterna O Sepulcro dos Reis e A Catedral dos Condenados; `abyssal-void` toca O Cântico dos Afogados. Durante a luta, `lich` recebe O Senhor da Noite e `devourer`, Aquilo que Desperta. Os demais confrontos seguem S22/S23. Sem o tema especial, a Torre usa a gravação padrão disponível e a Aventura mantém o ambiente ou No Way Back em combate. A Torre instala o controlador mesmo sem S22. Os temas regionais disponíveis funcionam individualmente.

A alternância depende do início de reprodução. Comprar, negociar, pausar, voltar do debug, suspeitar, votar e reconciliar a mesma batalha preservam o período. O combate libera a próxima escolha, com retorno após recuperação. A votação mantém o chefe oculto. [Produção e autorização](../assets-src/audio/music/s25/README.md) · [Roteiro](evidence/gri-260/README.md).

Na Aventura, a aproximação do portão descoberto ou o início da votação prepara o primeiro bloco do chefe regional disponível. A preparação depende apenas da região, inclusive nos encontros com monstros promovidos. Sair da aproximação ou cancelar a votação libera o bloco. A batalha confirmada aproveita a leitura em andamento ou o bloco decodificado se a espécie corresponder. Sem S22, a Torre toca as faixas S25 disponíveis e as regionais e de chefe já liberadas, como King of the Dead.

### `audio / musica-necropole-abismo`

`play_summary` acumula `music_s25_eligible`, `matched`, `selection_failure`, `interruptions`, `transition_ms`, `transitions` e `overflow` (todos com prefixo `music_s25_`). Os mesmos contadores, exceto descarte, recebem ainda `necropolis_region_`, `necropolis_boss_`, `abyss_region_` ou `abyss_boss_` após o prefixo. `mode` separa preparação de exploração. Não some os subtotais com o total.

A expectativa vem da região e da vez na alternância ou da espécie confirmada, independentemente da seleção. Uma entrada fica pendente até o primeiro início técnico correspondente ou a saída. Denominador, resultado e interrupções anteriores ao início são registrados juntos, inclusive quando atravessam janelas de 12 amostras de cinco segundos ativos. Cancelar a entrada descarta também as interrupções pendentes. O encerramento envia o saldo. Entradas privadas e períodos voluntariamente suspensos antes da confirmação ficam fora. Valem as proteções de origem, prévia, debug, desktop, DNT e conexão do coletor. Nenhum identificador de sessão, posição, título ou arquivo é enviado.

Some os campos por período e modalidade antes de dividir `matched`, `selection_failure` ou `interruptions` por `eligible`, e `transition_ms` por `transitions`. Exclua denominadores nulos, separe janelas com `overflow` e compare FPS, amostra e retenção entre versões. O sinal cobre inícios técnicos observáveis; escuta e preferência musical dependem do parecer do dono.

## S22 · Torre Infinita

O [roteiro de escuta privada](evidence/gri-252/README.md) inclui a produção e as medições. O catálogo mantém `TowerBlocks.json` separado das duas faixas do menu. `tracks` inclui as seis candidatas somente na escuta privada ou após aprovação. `musicPaths` inclui exclusivamente blocos liberados. O Vite de desenvolvimento lê `MUSIC_PRIVATE_S22` na inicialização e confere a revisão. O servidor aceita as gravações apenas de origem local e não permite cache HTTP.

Após autorização documentada, conferir os créditos e os termos em `LICENSE-MUSIC` e na auditoria da Steam, atualizar o catálogo e importar com `MUSIC_SOURCE=<diretório aprovado> pnpm music:import s22`. Conferir os hashes, a instalação opcional da PWA e o conteúdo do desktop antes de publicar.

### Telemetria · audio / musica-torre

Em produção web, `play_summary` agrega até 12 amostras de cinco segundos ativos e envia o saldo no encerramento. Acompanhar por deploy, `averageFps` e `samples`, mantendo a retenção da fonte. Descartar janelas com `music_tower_overflow` para o cálculo das razões. Somar os campos antes de dividir e ignorar denominadores nulos:

- `music_tower_played / music_tower_eligible`: cobertura de rodadas com áudio musical habilitado. A rodada aceita fica pendente localmente entre janelas. A primeira reprodução válida soma os dois contadores juntos. Se a rodada ou sessão terminar sem reprodução, soma-se apenas a elegibilidade.
- `music_tower_transition_ms / music_tower_transitions`: tempo médio até o agendamento da primeira fonte, em ms.
- `music_tower_intro_restart` compara a última posição ouvida, inclusive na falha de um bloco, ao início do bloco e deslocamento agendados. `music_tower_overlap` observa intervalos simultâneos da mesma faixa no contexto Web Audio. Blocos contíguos e fades entre faixas diferentes são permitidos.

O início técnico não comprova percepção humana. As contagens excluem debug, desktop, prévias, DNT e períodos offline; nenhum identificador de partida, faixa ou amostra sonora é enviado.

## Aventura · S23

Durante a exploração da Dark Dungeon, **Passos na Escuridão** está disponível para escuta privada. Em HTTPS ou localhost, abra **Debug → Sons → Escuta privada**, selecione juntos os `steps-*.mp3` da tomada autorizada para avaliação e feche a aba Sons. O jogo verifica tamanho e SHA-256 dos blocos ao ler e libera os arquivos ao voltar ao menu. Sem os arquivos, permanece a ambientação da masmorra.

Um contato breve aumenta a tensão e antecipa um bloco comprimido. A atividade sustentada ou intensa põe **No Way Back** em primeiro plano em todos os temas. A música conserva a posição durante a recuperação e entre encontros. O Comerciante reduz a presença musical. A proximidade só conta após descobrir o portão. A votação mantém a exploração. Apenas a batalha confirmada consulta `bossThemes`: **King of the Dead** para `skeleton_king`, combate comum para uma espécie sem registro. A vitória dissolve o tema na exploração reduzida ou na ambientação. A descida e a derrota cancelam cargas e limpam posições.

### Produção privada

Use uma pasta nova por tomada e o mesmo ambiente offline da S21. A receita recusa uma pasta existente. Para reproduzir, aponte `SFX_VSCO` para o ZIP conferido e `MUSIC_V3` para o acervo V3 com `library.json`, `masters` e `entrega`. Execute `pnpm music:generate s23` com `MUSIC_SOURCE` absoluto. Compare `AdventureBlocks.json` com o manifesto em `src/game/systems/Audio/`; para uma nova revisão, copie o manifesto produzido pelo exportador após a conferência. `pnpm music:import s23` confere as matrizes das inéditas e copia somente os blocos distribuíveis. Manter o WAV, a decodificação de controle, o banco e as cópias de avaliação fora do repositório.

### Telemetria · audio / musica-aventura

No `play_summary`, use `music_adv_matched / music_adv_eligible` para cobertura, `60000 × music_adv_changes / music_adv_active_ms` para trocas por minuto e `music_adv_stable_ms / music_adv_stable_count` para estabilização média em ms. Some as janelas antes de dividir e descarte denominadores zero. `music_adv_interruptions` conta falhas e lacunas inesperadas; `music_adv_overflow` registra excesso. A confirmação indica reprodução técnica. Contatos breves, pausa e silêncio voluntário ficam fora da contagem de novos encontros elegíveis. A agregação local segue as janelas de até doze amostras de cinco segundos e o encerramento. Há perda possível em fechamento abrupto, bloqueadores, desktop, DNT e uso offline.

## Produção · S21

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
