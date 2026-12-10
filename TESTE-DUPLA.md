# Modo dupla: guia de teste nos celulares

**Para que serve:** jogar com o Android (quem cria a sala) e o iPhone (quem entra) na mesma
partida, convidando por QR code ou encostando um celular no outro (NFC).

Tudo pelo site publicado: **https://tiagosalviatto.github.io/axis-invaders/**
(acrescente `?net` ao endereço para ver no topo a conexão: `joined`, latência, mensagens/s).

---

## 1. Convidar encostando os celulares (app Axis Invaders no Android)

### Uma vez só: instalar o app no Android de quem convida

O app é o próprio jogo, em tela cheia, com o convite por NFC embutido. Quem já tinha o app
"Axis NFC" instala esta versão por cima. O jogo dentro do app **se atualiza sozinho** (ele abre
o site): após uma versão nova, feche o app dos recentes e abra de novo. Só reinstale o APK
quando o app mudar (versão atual 0.3, com o ícone do jogo).

1. No **Chrome do Android**, abra:
   **https://tiagosalviatto.github.io/axis-invaders/android-nfc-bridge/apk/axis-nfc-bridge.apk**
2. O Chrome avisa que o arquivo pode ser perigoso: toque em **Baixar mesmo assim**.
3. Abra o download. Se o Android pedir, permita **"Instalar apps desconhecidos"** para o Chrome
   e toque em **Instalar** (se o Play Protect avisar, *Instalar mesmo assim*: é um app de
   teste, sem loja).

### A cada partida

| # | Android (anfitrião, no app) | Convidado (iPhone ou Android, no navegador) | O que deve acontecer |
|---|---|---|---|
| 1 | Abrir o app **Axis Invaders** | | O jogo abre em tela cheia, sem barras |
| 2 | **2 JOGADORES** → nome → **COMEÇAR** | | Tela **MODO DUPLA** com QR e **ENCOSTE O OUTRO CELULAR** piscando (se aparecer *NFC desligado*, toque em **LIGAR NFC** e volte) |
| 3 | Segurar o celular com a tela ligada | Desbloquear (iPhone: fora da Câmera e da Wallet) | |
| 4 | Encostar **costas com costas** por ~2 s (iPhone: o topo da traseira no meio da traseira do Android) | | No convidado aparece um **aviso de NFC** com o site do jogo |
| 5 | | Tocar no aviso | O navegador abre **CONVITE · SALA XXXXXX** |
| 6 | (não precisa fazer nada: o app continua na tela) | **ENTRAR** → nome → **COMEÇAR** | Os dois vão para a escolha de nave; no Android convidado o jogo entra em tela cheia no primeiro toque |
| 7 | Nave → **PRONTO** | Nave → **PRONTO** | A partida começa nos dois |

**Se o aviso não aparecer (passo 4):**
- Mexa o celular devagar alguns centímetros para cima e para baixo: a antena do Android muda de
  lugar conforme o modelo.
- iPhone: tente pelo leitor explícito (Ajustes → Central de Controle → **Leitor de Tags NFC**).
- O QR da tela MODO DUPLA continua valendo como plano B.

**Anote:** se o aviso apareceu sozinho ou só pela Central de Controle, os modelos dos
celulares e a versão do iOS; e se um **Android como convidado** também recebeu o convite
(ainda não testado).

---

## 2. Convite por QR (o caminho que sempre funciona)

1. Android: site do jogo → **2 JOGADORES** → nome → tela MODO DUPLA.
2. iPhone: **Câmera** apontada para o QR → tocar no link → **ENTRAR** → nome.
3. Os dois escolhem a nave e tocam **PRONTO**.

---

## 3. O que conferir durante a partida

| # | Ação | Resultado esperado |
|---|---|---|
| 1 | Jogar ~30 s atirando | Inimigo morto some nas duas telas; **SCORE igual**; nave do parceiro com o nome embaixo; vidas do parceiro sob a barra do topo |
| 2 | Pausar no iPhone (botão **II**) | Os dois pausam; **CONTINUAR** em qualquer um retoma os dois |
| 3 | iPhone: ir para outro app ~10 s e voltar | Android mostra **CONEXÃO PERDIDA**; ao voltar, o aviso some e os dois estão pausados |
| 4 | Recarregar a página no iPhone e tocar ENTRAR de novo | Volta para a mesma partida (pode levar até ~5 s) |
| 4b | Um dos dois levar um tiro | A nave dele **pisca por 1,5 s nas duas telas** e os tiros em volta somem; outro tiro durante a piscada não tira vida |
| 4c | Cada um com uma nave diferente | Na outra tela aparecem os tiros certos do parceiro (duplo, agulha ou leque) |
| 5 | Um dos dois perder as 3 vidas | Ele some com "você caiu · volta na próxima fase"; o outro continua |
| 6 | Os dois perderem (ou zerar a fase) | Mesma tela nos dois (GAME OVER ou FASE CONCLUÍDA); nada vai para o ranking |

## O que NÃO está incluído

- Partidas em dupla não entram no ranking.
- Se o parceiro sair de vez, a partida não continua sozinha: é preciso voltar ao menu.
- Só 2 jogadores por sala; conexão sempre via Supabase (não é ponto-a-ponto).
- O app Android é instalado por APK (sem loja). iPhone não convida por NFC (só QR).
- Os dois celulares precisam estar na mesma versão do jogo: se um mostrar erro de versão ao
  entrar, recarregue os dois.

Se algo falhar, diga **a seção e o número do passo** e o que apareceu na tela.
