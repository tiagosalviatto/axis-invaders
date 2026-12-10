# Axis Invaders

<p align="center">
  <img src="assets/title.gif" width="480" alt="Tela inicial do Axis Invaders">
</p>

<p align="center">
  <b>▶ Jogue agora: <a href="https://tiagosalviatto.github.io/axis-invaders/">tiagosalviatto.github.io/axis-invaders</a></b><br>
  no computador ou no celular
</p>

Um *Space Invaders* de navegador, em pixel art, que
**prepara os jogadores para o dia-a-dia no edifício Eixo**. Cada fase encena uma situação real da rotina do prédio —
e cada chefão é uma lição disfarçada de mini-boss. Defenda o seu posto.

Feito em HTML5 Canvas + JavaScript puro — sem framework, sem build, sem dependências.

## Conceito

A proposta é treinar, brincando, os hábitos do cotidiano no Eixo. As três fases sobem de
dificuldade no estilo clássico (mais fileiras, marcha e tiros mais rápidos a cada nível) e
abrem com uma breve cutscene narrando o contexto:

1. **Cage Rage** — *"Você deixou seu PC desbloqueado!"* O Nicholas Cage quer possuir sua
   máquina. **Lição: trave o computador ao se levantar.**
2. **BYD Velocity** — *"Você veio de carro para o escritório!"* Encare o trânsito.
   **Lição: considere vir de bike ou transporte público.**
3. **Samba Agregado Informal** — *"Happy hour com o time!"* O samba rola até o rapa aparecer.
   **Lição: confraternize (com responsabilidade).**

## Naves

Depois de escolher a nave você informa seu nome (fica lembrado no aparelho). As três causam
quase o mesmo dano por segundo num alvo grande quando todos os tiros acertam (cerca de 4 de
vida do chefe por segundo); o que muda é **como** atiram:

| Nave     | Tiro                                   | Sensibilidade | Melhor contra                  |
|----------|----------------------------------------|---------------|--------------------------------|
| **BS**   | Duplo, abrindo um pouco                | 1,0×          | um pouco de tudo               |
| **PC**   | Agulha única, rápida e forte (0,9)     | 1,15×         | chefes, de longe               |
| **ARTY** | Leque de 3 (0,4 cada)                  | 0,85×         | a grade; no chefe, chegue perto |

Cada nave tem no máximo **5 rajadas na tela**: uma nova só sai quando uma antiga acerta ou
some. Atirar de mais perto (os tiros chegam antes) dispara mais vezes, como no limite de
tiros do Galaga.

**Regras de acerto:**
- Só o **núcleo** da nave (o ponto branco no meio dela, cerca de 1/3 do desenho) leva dano: tiro
  que raspa na asa não conta.
- Depois de levar um tiro a nave **pisca por 1,5 s** sem poder ser atingida, e os tiros
  inimigos num raio de ~110 px somem.
- O seu tiro acerta com 3 px de folga de cada lado; o tiro inimigo só acerta pelo miolo.

## Chefões

Cada fase termina num chefe em pixel art com barra de vida e padrão de ataque próprios. O
chefe final tem **duas fases**: ao derrotar a **viatura**, ela chama reforços e se divide em
**dois policiais** — um dá tiros guiados, o outro solta leques — cada um com sua barra de vida.

## Rankings

São dois tipos de ranking global (Supabase), todos com **nome, pontuação, tempo, nave e
dispositivo** (WEB ou MOB):

- **Por fase** — ao concluir cada fase, seu resultado *daquela fase* (pontos e tempo só dela) é
  gravado, e você vê na hora o ranking só daquela fase, com a sua linha destacada.
- **Geral** — quem **zera o jogo** entra no ranking geral com a pontuação total.

A pontuação premia completar as fases e a **velocidade** de cada uma. A tela de **RANKING**
(menu ou game over) tem abas — GERAL, FASE 1, FASE 2, FASE 3 — e fases novas ganham aba sozinhas.
Sem conexão, o jogo cai num placar local automaticamente.

## No celular

O jogo detecta o celular e se adapta:

- **Tela cheia em pé** — o campo de jogo acompanha o formato da tela, até a borda de baixo.
- **Arraste o dedo em qualquer lugar** para mover a nave: ela acompanha o dedo no mesmo
  quadro, sem limite de velocidade nem atraso (cada nave tem a própria sensibilidade).
  **O tiro é automático** enquanto o dedo está na tela. A nave fica um pouco acima do rodapé
  para o polegar não cobri-la, e continua respondendo durante as pausas curtas de impacto.
- **Botão II** no canto para pausar; o jogo também pausa sozinho se você sair do app.
- Texto e botões maiores, imagem nítida na resolução real da tela.
- **Instale na tela inicial** (Safari: Compartilhar → *Adicionar à Tela de Início*; Chrome:
  menu → *Instalar app*) para abrir em tela cheia, como um app.
- Vibra ao levar dano (Android; navegadores do iPhone não permitem).

## Jogar em dupla (2 celulares)

Dois jogadores, cada um no seu celular, na mesma partida: mesmos inimigos, mesmo chefe,
pontuação do time.

1. **Quem cria a sala** (o anfitrião): no **app Axis Invaders para Android** (ver abaixo) ou
   no navegador, menu → **2 JOGADORES** → nome. A tela **MODO DUPLA** mostra o código da sala
   e um QR code; no app, ela também pede para **encostar o outro celular**.
2. **Quem entra** (iPhone ou Android, pelo navegador — sem instalar nada) recebe o convite:
   - **encostando o celular nas costas do anfitrião (NFC)**, quando o anfitrião usa o app; ou
   - **pelo QR code:** aponta a câmera para a tela do anfitrião e toca no link.
3. O convidado toca em **ENTRAR** e informa o nome; os dois escolhem a nave e tocam em
   **PRONTO**. A partida começa nos dois celulares ao mesmo tempo. No navegador, o primeiro
   toque coloca o jogo em **tela cheia** (Android) e a tela não apaga durante a partida.

### App Axis Invaders para Android (convite por NFC)

Uma página web não consegue fazer o celular "virar" uma etiqueta NFC; o app consegue. Ele é o
próprio jogo (o mesmo do site, em tela cheia) com o convite por NFC embutido — testado e
funcionando com Android → iPhone.

1. **Instalar uma vez:** no Chrome do Android, abra
   [o APK](https://tiagosalviatto.github.io/axis-invaders/android-nfc-bridge/apk/axis-nfc-bridge.apk),
   toque em *Baixar mesmo assim* e instale (permita "instalar apps desconhecidos" para o
   Chrome). Deixe o **NFC ligado**. Quem tinha o app "Axis NFC" recebe esta versão por cima.
2. **Convidar:** abra o app → **2 JOGADORES** → nome. Com a tela MODO DUPLA aberta, o outro
   celular (desbloqueado) encosta **costas com costas** por uns 2 segundos: aparece um aviso de
   NFC e, tocando nele, o convite abre no navegador. O app não sai da tela: a escolha de nave
   aparece sozinha quando o convidado entra.

**Atualizações:** o app abre o jogo direto do site, então **o jogo dentro dele se atualiza
sozinho**: depois de uma versão nova, feche o app por completo (tire-o dos recentes) e abra de
novo; o celular pode levar até ~10 minutos para buscar a página nova. Reinstalar o APK só é
preciso quando o **próprio app** muda (versão atual **0.3**, que trouxe o ícone com o logo);
instala por cima, sem perder nada.

Se o NFC estiver desligado, a própria tela oferece **LIGAR NFC**. Se o aviso não aparecer, mexa
o celular alguns centímetros (a antena muda conforme o modelo) ou use o QR code. No navegador
do Android, a tela MODO DUPLA mostra **BAIXAR APP** em vez do convite por NFC. Um iPhone não
consegue convidar por NFC (a Apple não permite que apps comuns emulem etiquetas): quem convida
pelo iPhone usa o QR.

Passo a passo completo, com o que conferir durante a partida: [`TESTE-DUPLA.md`](TESTE-DUPLA.md).

### Regras e comportamento

- **3 vidas para cada um.** Quem perde as vidas assiste até o fim da fase e volta na
  seguinte com 1 vida; game over quando os dois caem. Pontuação do time.
- Qualquer um pode **pausar** (pausa os dois). Partidas em dupla **não entram no ranking**.
- Se a conexão cair, o jogo congela com um aviso e os dois voltam **pausados** quando a
  conexão volta — inclusive se o Safari recarregar a página (é só tocar em ENTRAR de novo).
- Só 2 jogadores por sala; um terceiro aparelho vê "sala ocupada".
- Os dois celulares precisam estar na **mesma versão** do jogo: depois de uma atualização,
  recarregue os dois (o app, fechando e abrindo). Versões diferentes não pareiam.
- As regras de acerto valem para os dois: núcleo da nave, 1,5 s piscando depois de um tiro
  (as duas telas mostram a piscada), e cada nave atira a própria rajada.

### Como funciona

- O celular de quem criou a sala roda a partida inteira e manda o estado ~10 vezes por
  segundo (grade, chefes, tiros, vidas, placar, explosões); o convidado move a própria nave e
  desenha os próprios tiros na hora, e manda posição e tiros ~10 vezes por segundo.
- A conexão passa pelo **Supabase Realtime** (o mesmo projeto do ranking, sem servidor
  próprio). O QR e o NFC só carregam o link da sala: `…/axis-invaders/?room=CÓDIGO`.
- **Limites do plano gratuito do Supabase** (~100 mensagens/s e ~2 milhões/mês): uma dupla
  jogando manda ~18 mensagens/s (medido). Dependendo de como o Supabase conta (envio, ou
  envio + recebimento), dá entre ~15 e ~30 horas de partida por mês e poucas salas ao mesmo
  tempo. Estourar as cotas pode suspender o projeto, que também guarda o ranking.

**Testar no PC:** sirva o projeto localmente e abra `http://localhost:8000/dev/duo.html`: os
dois "celulares" lado a lado na mesma aba (anfitrião à esquerda; a direita entra sozinha na
sala). Acrescente `?net` à URL do jogo para ver a conexão (latência, mensagens/s).

## Controles

**Teclado (computador)**

| Tecla                 | Ação                                         |
|-----------------------|----------------------------------------------|
| `Space`               | Iniciar · atirar · confirmar · sair do Game Over |
| `←` `→` / `A` `D`     | Mover · escolher nave · trocar aba do ranking |
| `↑` `↓` / `W` `S`     | Mover (faixa inferior da tela)               |
| `Enter`               | Confirmar nave / nome                        |
| `R`                   | Ver ranking (menu / game over)               |
| `2`                   | Jogar em dupla (menu)                        |
| `Esc`                 | Voltar                                       |
| `P`                   | Pausar                                       |
| `C`                   | Efeito TV (scanlines) liga/desliga (menu)    |
| qualquer tecla        | Avançar as cutscenes                         |

Os botões da tela também funcionam com o mouse.

**Toque (celular)**: toque nos botões; arraste em qualquer lugar para mover (tiro automático);
toque para avançar as cutscenes; **II** para pausar; **TV** (canto do menu) liga/desliga o efeito retrô.

## Como rodar

- **Online:** o link do GitHub Pages acima (HTTPS — ranking global e instalação funcionam).
- **Local:** sirva por HTTP — por exemplo `python -m http.server` — e acesse
  `http://localhost:8000`. Abrir o `index.html` direto (`file://`) funciona, mas só com o
  placar local (o Supabase bloqueia por CORS).
- **Testar o layout de celular no computador:** acrescente `?portrait` à URL.

As credenciais públicas do Supabase ficam em `src/config.js` (a *anon key* é segura de
versionar; o acesso é protegido por Row Level Security). Tabelas: `scores` (ranking geral) e
`stage_scores` (ranking por fase, filtrado pela coluna `stage`).

**Publicando uma versão nova:** a cada mudança em CSS/JS, atualize o `?v=` de **todos** os
arquivos no `index.html`. O GitHub Pages deixa o navegador guardar cada arquivo por 10 minutos;
sem isso, celulares podem misturar arquivos velhos e novos.

## Tech

- HTML5 Canvas + JavaScript puro (sem frameworks, build ou dependências).
- Sprites de inimigos/projéteis gerados por código a partir de uma mini-DSL de grade em texto;
  arte dos chefes em PNG (gerada no PixeLab) com *fallback* procedural.
- SFX gerados por código com a [ZzFX](https://github.com/KilledByAPixel/ZzFX) (MIT, ~1 KB,
  `src/vendor/zzfx.js`): cada efeito é renderizado uma vez, em algumas variações de tom, e só
  reproduzido depois — nenhum arquivo de áudio embarcado. Trilhas das fases via WebAudio.
- *Game feel* (`src/juice.js`): tremor de tela por "trauma" (Eiserloh, GDC 2016), pausa curta no
  impacto, flash branco no inimigo atingido, recuo da nave, pontos subindo, placar que conta e
  vibração no Android. O tremor some se o celular pedir "reduzir movimento".
- Interface animada sem biblioteca: *fade* entre telas, elementos entrando em cascata, botões
  que encolhem e voltam com leve *overshoot* ao toque (com um toque de vibração no Android) e
  realce no *hover* do PC, carta da nave escolhida que "pula", barras de atributo que enchem e
  barra de vida do chefe que drena com atraso. Curvas de *easing* de Robert Penner.
- Efeito TV retrô (`src/crt.js`): scanlines suaves e cantos escurecidos numa camada CSS sobre o
  canvas, desenhada pelo navegador (o loop do jogo não gasta nada com ela), e a tela "ligando"
  como uma TV velha ao abrir. Botão **TV** no canto do menu (ou tecla `C`); a escolha fica
  salva no aparelho.
- Mecânica de tiro e acerto baseada em referências de *shmup*: núcleo de colisão menor que o
  desenho e colisão assimétrica a favor do jogador, invencibilidade curta após dano com
  cancelamento dos tiros próximos (Boghog, *Bullet hell shmup 101*; "The 1-pixel collision
  box", Game Developer; Juul, *Fear of Failing?*, 2009); naves com o mesmo dano por segundo e
  identidade pelo formato do tiro (tipos de nave do DoDonPachi e de Touhou); limite de rajadas
  na tela (Galaga); toque relativo sem limite de velocidade nem suavização (fórum
  shmups.system11 sobre shmups de celular; Jota et al., CHI 2013, sobre latência no arrastar).
  Parâmetros em `src/ships.js` e no topo de `src/entities.js` / `src/game.js`.
- Input por **ações** (teclado, mouse e toque alimentam a mesma camada) via Pointer Events;
  botões desenhados no próprio canvas.
- No celular, canvas em retrato com a resolução real da tela (até 2×); *web app manifest*
  para instalar na tela inicial.
- Rankings via Supabase (REST/PostgREST por `fetch`), com cache local (`localStorage`) de
  fallback.
- Tudo num único namespace `window.AxisInvaders`, carregado por `<script>` em ordem.
- Modo dupla: `net.js` (cliente mínimo do Supabase Realtime, protocolo Phoenix sobre
  WebSocket), `coop.js` (sala, pareamento, telas sincronizadas), `coopSync.js` (snapshots do
  anfitrião e nave local do convidado), `qr.js` + `vendor/qrcode.js` (qrcode-generator, MIT),
  `native.js` (ponte com o app Android), `immersive.js` (tela cheia + tela acordada no navegador).
- App **Axis Invaders para Android** (`android-nfc-bridge/`): Java puro, sem Gradle; o jogo do
  site num WebView em tela cheia, com uma ponte JavaScript (`window.AxisNative`) e uma
  etiqueta NFC Forum Type 4 emulada por *Host Card Emulation* que carrega o link da sala só
  enquanto a tela MODO DUPLA está aberta. Compilação, testes e instalação no
  [README do app](android-nfc-bridge/README.md).
