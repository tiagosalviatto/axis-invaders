# Axis Invaders (app Android)

O app Android **do jogo**: uma WebView em tela cheia com o jogo publicado
(`https://tiagosalviatto.github.io/axis-invaders/`) e, embutida, a emulação de tag NFC
(Host Card Emulation, Type 4) que entrega o convite da sala do modo dupla. Quem cria a sala
não sai do jogo: na tela de pareamento, o outro celular (iPhone ou Android) encosta na
traseira deste e abre o convite.

Pacote `com.axisinvaders.nfcbridge` (o mesmo do protótipo "Axis NFC" 0.1, então instala
por cima dele, com a mesma chave). Versão atual: **0.3** (versionCode 3; 0.3 só acrescenta o ícone com o logo do jogo).

**Baixar no celular:** https://tiagosalviatto.github.io/axis-invaders/android-nfc-bridge/apk/axis-nfc-bridge.apk

## O que o app faz

- **Tela cheia imersiva**, só em retrato, fundo preto, tela sempre ligada. As barras do
  sistema somem (aparecem por um instante ao deslizar da borda). O jogo fica fora do recorte
  da câmera.
- **Só o jogo abre dentro do app:** qualquer endereço fora de
  `https://tiagosalviatto.github.io/axis-invaders/...` vai para o navegador do sistema
  (só `http`/`https`; outros esquemas são bloqueados). Downloads (ex.: o próprio APK) também
  vão para o navegador.
- **Voltar:** no menu principal fecha o app; em qualquer outra tela vira o "voltar" do jogo
  (`AxisInvaders.input.trigger('back')`).
- **Sem internet:** mostra "Sem conexão com o jogo. Toque para tentar de novo."
- **Se o processo da WebView morrer**, o app cria outra e recarrega o jogo (sem fechar).
- **NFC (convite ativo):** o app só emula a tag enquanto existe um *convite ativo*, que o
  jogo define pela ponte `AxisNative.setInvite` (veja abaixo). Sem convite ativo, a tag
  responde `6A 82` ao SELECT do app NDEF e o outro celular não lê nada.
  - O convite é apagado quando o app sai da tela (`onStop`: outro app, tela bloqueada,
    botão home) e ao abrir o app. O jogo o envia de novo a cada segundo enquanto a tela de
    pareamento está visível.
  - Com o jogo na frente, o app é o serviço NFC preferido e, no Android 15+, o leitor NFC
    deste celular fica pausado (só escuta como tag), como no protótipo que funcionou.
  - O app não mostra avisos de NFC: o jogo pergunta o estado (`nfcState()`) e mostra.

## Ponte JavaScript `window.AxisNative`

Existe só dentro do app (no navegador, `window.AxisNative` é `undefined`). Está disponível
desde o carregamento da página. Todos os métodos são síncronos e devolvem **string**.

| Método | Retorno | O que faz |
|---|---|---|
| `setInvite(url)` | `"ok"` ou `"error:<motivo>"` | Valida `url` (regras abaixo) e a torna o convite ativo. Idempotente: pode ser chamado a cada segundo. Devolve erro também se o app não estiver na tela. |
| `clearInvite()` | `"ok"` | Apaga o convite ativo. |
| `nfcState()` | `"none"`, `"nohce"`, `"off"` ou `"on"` | `none`: sem NFC; `nohce`: NFC sem emulação de cartão; `off`: NFC desligado; `on`: pronto. |
| `openNfcSettings()` | `"ok"` | Abre os ajustes de NFC (ou de rede sem fio, se não houver). |
| `version()` | ex.: `"0.3"` | `versionName` do app. |

O user agent da WebView termina com ` AxisInvadersApp/<versão>`.

**Regras do convite** (`UrlRules`, testado em `test/UrlRulesTest.java`):

- `https://tiagosalviatto.github.io/axis-invaders/?room=XXXXXX` (o jogo publicado);
- `http://` ou `https://` em `localhost`, `127.0.0.1`, `*.local` ou IP da rede local
  (`10.x`, `172.16-31.x`, `192.168.x`), qualquer porta, só na página do jogo (`/`,
  `/index.html` ou `/axis-invaders/`).

Nos dois casos, `room` aparece uma vez só, com 6 caracteres de
`ABCDEFGHJKMNPQRSTUVWXYZ23456789`. Nome de parâmetro com `%`, `#`, espaço no meio, acento ou
caractere invisível fazem recusar. `HTTPS://` vira `https://`. Uma URL recusada não
substitui o convite atual.

## O que instalar

- **JDK 17** (ex.: Eclipse Temurin 17). Tem que ser JDK (com `javac`), não JRE.
- **Android SDK** só de linha de comando (sem Android Studio, sem Gradle): `platforms;android-35`, `build-tools;35.0.0` e `platform-tools` (adb).

Se as command-line tools já estão em `%LOCALAPPDATA%\Android\Sdk\cmdline-tools\latest`:

```powershell
$env:JAVA_HOME = 'C:\caminho\do\jdk-17'
$sdk = "$env:LOCALAPPDATA\Android\Sdk"
& "$sdk\cmdline-tools\latest\bin\sdkmanager.bat" --licenses
& "$sdk\cmdline-tools\latest\bin\sdkmanager.bat" "platforms;android-35" "build-tools;35.0.0" "platform-tools"
```

**Neste PC (Tiago) já está instalado** fora do OneDrive: JDK em
`C:\Users\tiago.salviatto\android-spike\jdk-17.0.21.1+2` e SDK em
`C:\Users\tiago.salviatto\android-spike\sdk` (o `adb` fica em `sdk\platform-tools\adb.exe`).
Numa rede corporativa com inspeção de TLS, o `sdkmanager` só baixa com
`$env:SDKMANAGER_OPTS = '-Djavax.net.ssl.trustStoreType=Windows-ROOT'`.

## Como compilar

Dentro de `android-nfc-bridge\`:

```powershell
# Testes do Type4Tag e do UrlRules (só precisa do JDK); cada um imprime "ALL PASSED (N checks)"
.\build.ps1 -Test -Jdk 'C:\caminho\do\jdk-17'

# APK
.\build.ps1 -Jdk 'C:\caminho\do\jdk-17' -Sdk "$env:LOCALAPPDATA\Android\Sdk"
```

- Sem `-Jdk`/`-Sdk`, o script usa `JAVA_HOME` e `ANDROID_SDK_ROOT` (depois `ANDROID_HOME`, depois `%LOCALAPPDATA%\Android\Sdk`).
- Se o Windows bloquear scripts: `powershell -ExecutionPolicy Bypass -File .\build.ps1 -Jdk ... -Sdk ...`
- Saída: `build\axis-nfc-bridge.apk`. A pasta `build\` não vai para o git.
- `build\debug.keystore` é a chave de assinatura. Se apagar a pasta `build\`, desinstale o app antes de instalar de novo (`adb uninstall com.axisinvaders.nfcbridge`), senão o Android recusa a atualização.

## Como instalar no Android

**Opção 0, sem cabo e sem compilar:** no Chrome do Android, abrir
https://tiagosalviatto.github.io/axis-invaders/android-nfc-bridge/apk/axis-nfc-bridge.apk
e instalar (permitir "instalar apps desconhecidos" para o Chrome). Quem já tem o "Axis NFC"
0.1 recebe como atualização (o ícone passa a se chamar "Axis Invaders"). É uma cópia de
`build\axis-nfc-bridge.apk` versionada em `apk/`: ao mudar o app, suba o `versionCode` no
`AndroidManifest.xml`, recompile, copie de novo e confira com
`apksigner verify apk\axis-nfc-bridge.apk`.

**Opção A, cabo USB:** Ajustes → Sobre o telefone → tocar 7 vezes em "Número da versão" → Opções do desenvolvedor → ligar "Depuração USB". Conectar o cabo, aceitar a chave no celular e:

```powershell
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" install -r build\axis-nfc-bridge.apk
```

**Opção B, sem cabo:** copiar o APK para o celular, abrir pelo gerenciador de arquivos e permitir "instalar apps desconhecidos" para esse app.

## Checklist do teste

Preparação:

1. **Android (quem cria a sala):** NFC ligado, app "Axis Invaders" aberto, tela ligada e desbloqueada.
2. No jogo, criar a sala do modo dupla e ficar na **tela de pareamento** (é ela que mantém o convite ativo).
3. **iPhone XS ou mais novo:** desbloqueado, tela ligada (a tela inicial serve), fora da Wallet/Apple Pay, câmera fechada, sem modo avião, nenhum app usando NFC.
4. (Opcional) No PC, com o Android no cabo: `adb logcat -s AxisHCE`. Ao entrar na tela de pareamento aparece `active invite: https://...?room=XXXXXX`.

Teste:

5. Encoste o **topo da traseira do iPhone** (onde fica a antena NFC) no **meio da traseira do Android**. Fiquem parados por uns 2 s. Se nada acontecer, deslize devagar alguns centímetros para cima e para baixo, porque a antena do Android muda de lugar conforme o modelo.
6. **Esperado:** aparece no iPhone um banner de NFC com o site (`tiagosalviatto.github.io`, abrir no Safari). Tocar nele abre o convite da sala.
7. Repita 3 vezes e anote quantas deram certo.
8. **Sem convite:** saia da tela de pareamento (ou mande o app para segundo plano) e encoste de novo. **Esperado:** nada no iPhone; no log, `6A 82` como resposta ao SELECT.

Se o banner não aparecer:

- **(a) Ver se os comandos chegam:** `adb logcat -s AxisHCE`. Uma leitura completa fica assim:

  ```
  <- 00 A4 04 00 07 D2 76 00 00 85 01 01 00     (iPhone seleciona o app NDEF)
  -> 90 00
  <- 00 A4 00 0C 02 E1 03                       (arquivo CC)
  -> 90 00
  <- 00 B0 00 00 0F
  -> 00 0F 20 00 FF 00 FF 04 06 E1 04 04 00 00 FF 90 00
  <- 00 A4 00 0C 02 E1 04                       (arquivo NDEF)
  -> 90 00
  <- 00 B0 00 00 02                             (tamanho)
  <- 00 B0 00 02 ..                             (a mensagem com a URL)
  ```

  - **Nenhuma linha `<-`:** o iPhone nem falou com o app. Ou ele não procura esse tipo de tag em segundo plano, ou o Android não respondeu.
  - **Leitura completa e nada no iPhone:** a tag foi lida e o iOS decidiu não mostrar. É limitação do iOS, não do app.
  - **Só `<- 00 A4 04 00 ...` e `-> 6A 82`:** não há convite ativo (o jogo não está na tela de pareamento, ou o app saiu da tela). No log deve aparecer `active invite: ...` antes do toque.
  - **Termina em `69 86` ou `6D 00`, ou em `6A 82` com convite ativo:** bug no app. Guarde o log.
  - **`69 82`:** o leitor tentou gravar na tag (UPDATE BINARY). É esperado: a tag é só leitura.
- **(b) Ler pelo iPhone de forma explícita:** Ajustes → Central de Controle → adicionar o "Leitor de Tags NFC" (NFC Tag Reader). Abra a Central de Controle, toque no ícone e encoste. Outra opção é Atalhos → Automação → NFC → Escanear. Esse escaneamento só prova que o iPhone detecta o Android, não que lê a URL. E a automação não vai disparar depois, porque o Android usa um ID aleatório a cada toque.
- **(c) Confirmar a tag com outro Android:** instale o **NXP TagInfo** no segundo Android, abra o app e encoste os dois celulares de costas. **Esperado:** ISO 14443-4 / NFC Forum Type 4, com um registro NDEF URI que traz a URL da sala. Se o TagInfo lê e o iPhone não, o problema está do lado do iOS.

## Atualizações

O app carrega o jogo de `GAME_URL` (o GitHub Pages) toda vez que a tela é criada, com o cache
HTTP padrão da WebView. Por isso **o jogo se atualiza sem reinstalar**: basta fechar o app
dos recentes e abrir de novo (o `index.html` pode ficar em cache por até ~10 minutos; os
arquivos JS/CSS mudam de endereço a cada versão pelo `?v=`). Um APK novo só é necessário
quando muda algo do próprio app: código Java, manifesto, ícone ou regras de URL. Nesse caso,
suba `versionCode`/`versionName`, recompile e copie para `apk/`.

## Resultado do teste

**2026-12-10: funcionou** (protótipo 0.1, app separado do jogo). Com o app aberto no Android (via **ENVIAR PELO APP NFC** no jogo
publicado), o iPhone encostado abriu o convite da sala no Safari e a partida em dupla começou.

Ainda a registrar, para futuros testes: modelo e versão do Android, modelo
e versão do iOS do iPhone, se o aviso apareceu sozinho ou só pelo leitor da Central de
Controle, e quantos acertos em 3 tentativas. As versões 0.2 (jogo dentro do app) e 0.3
(ícone) ainda não foram testadas num celular.
