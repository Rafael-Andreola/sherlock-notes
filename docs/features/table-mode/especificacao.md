# Investigation App --- Documento de Visão e Especificação Técnica

> **Modo futuro.** Esta é a especificação original, focada em RPG de mesa. O foco atual do app está na [especificação vigente](../../../investigation_app_especificacao.md).

**Versão:** 1.0\
**Data:** 13/12/2026\
**Status:** Definição inicial para orientar a implementação futura

------------------------------------------------------------------------

## 1. Visão geral

O **Investigation App** é uma aplicação web colaborativa para RPGs de
mesa, jogos de investigação e experiências narrativas conduzidas por um
mestre/host.

O aplicativo oferece um quadro de investigação compartilhado, no qual os
participantes podem organizar evidências e construir relações entre
elas, e cadernos privados, nos quais cada jogador registra suas próprias
observações, teorias e anotações.

A aplicação será utilizada exclusivamente dentro de uma mesma rede local
(LAN/Wi-Fi). O computador do mestre hospedará a sessão e será a fonte
oficial dos dados. Os jogadores acessarão o sistema pelo navegador de
celulares, tablets ou notebooks, sem precisar instalar um aplicativo
nativo.

### Objetivos principais

-   Facilitar a organização visual de pistas e evidências.
-   Permitir colaboração em tempo real no quadro compartilhado.
-   Preservar a privacidade das anotações individuais.
-   Dar ao mestre controle sobre a sessão e sobre as informações
    reveladas.
-   Funcionar em diferentes tamanhos de tela.
-   Não depender de serviços externos, nuvem ou infraestrutura
    adicional.
-   Tolerar interrupções temporárias da rede por meio de armazenamento
    local e sincronização posterior.

### Fora do escopo inicial

-   Acesso de jogadores pela internet.
-   Hospedagem em nuvem.
-   Aplicativos nativos separados para Android, iOS e desktop.
-   Microsserviços, filas externas ou bancos de dados distribuídos.
-   Sincronização colaborativa offline do quadro por múltiplos
    jogadores.
-   Recursos avançados de áudio/vídeo ou chamadas entre jogadores.

------------------------------------------------------------------------

## 2. Papéis e permissões

A aplicação terá dois papéis principais.

### 2.1 Mestre / Host

O mestre cria e hospeda a sessão. Seu computador executa o servidor e
armazena os dados.

Permissões:

-   Criar, iniciar, pausar e encerrar sessões.
-   Gerenciar participantes.
-   Visualizar e editar o quadro compartilhado.
-   Criar, editar, ocultar, revelar e remover evidências.
-   Visualizar os cadernos de todos os jogadores.
-   Criar e distribuir informações privadas.
-   Consultar o estado de conexão dos participantes.
-   Fazer backup e restaurar os dados da sessão.

O mestre é a autoridade da sessão e controla o servidor.

### 2.2 Jogador

O jogador acessa uma sessão criada pelo mestre.

Permissões:

-   Visualizar o quadro compartilhado e as evidências reveladas.
-   Criar e editar o próprio caderno.
-   Adicionar textos, imagens e páginas ao próprio caderno.
-   Criar referências para evidências do quadro.
-   Consultar suas anotações.
-   Participar das alterações colaborativas permitidas no quadro.

Restrições:

-   Não pode visualizar o caderno de outro jogador.
-   Não pode acessar evidências ainda ocultas.
-   Não pode alterar dados administrativos da sessão.
-   Não pode consultar informações privadas destinadas a outros
    jogadores.

**Regra fundamental:** privacidade deve ser aplicada no backend. Ocultar
informações na interface não é uma medida de segurança suficiente.

------------------------------------------------------------------------

## 3. Funcionalidades

### 3.1 Quadro de investigação compartilhado

O quadro é um espaço visual comum a todos os participantes autorizados.

Funcionalidades previstas:

-   Adicionar imagens e documentos.
-   Criar notas de texto.
-   Criar setas e conexões entre elementos.
-   Desenhar círculos, retângulos e outras formas.
-   Desenhar livremente.
-   Mover, redimensionar e rotacionar elementos.
-   Selecionar, editar e excluir elementos.
-   Aproximar e afastar (zoom).
-   Mover a área de trabalho (pan).
-   Organizar elementos em camadas.
-   Salvar e restaurar o estado do quadro.
-   Atualizar os clientes conectados em tempo real.

Cada elemento será armazenado como um objeto independente, com
identificador, tipo, posição, dimensões e conteúdo. O quadro não será
salvo somente como uma imagem achatada.

#### Tipos iniciais de elementos

-   `text`: nota ou texto.
-   `image`: imagem ou fotografia.
-   `document`: documento anexado ou referência a arquivo.
-   `arrow`: seta ou conexão.
-   `shape`: círculo, retângulo ou outra forma.
-   `drawing`: traço livre.

#### Evidências e representação visual

O conceito de **evidência** deve ser separado do conceito de **elemento
visual**.

Uma evidência representa uma informação investigativa. Um elemento
visual é uma representação dessa evidência no quadro. Assim, a mesma
evidência pode ser referenciada em vários lugares sem duplicar seu
conteúdo.

Uma evidência pode conter:

-   Identificador.
-   Título.
-   Descrição.
-   Arquivo associado, se houver.
-   Estado de visibilidade (oculta ou revelada).
-   Criador.
-   Data de criação e atualização.

O quadro pode conter um ou mais elementos visuais associados a uma
evidência.

#### Revelação de evidências

O mestre poderá preparar evidências ocultas e revelá-las durante a
sessão. O backend deve impedir que jogadores obtenham o conteúdo de
evidências ocultas por chamadas diretas à API.

### 3.2 Cadernos individuais

Cada jogador terá um caderno privado.

Funcionalidades:

-   Criar, renomear e organizar páginas.
-   Adicionar textos.
-   Adicionar imagens e arquivos.
-   Registrar teorias, suspeitas e observações.
-   Criar links para evidências do quadro.
-   Criar referências entre páginas do próprio caderno.
-   Editar e excluir conteúdo.
-   Consultar o caderno mesmo durante uma interrupção temporária da
    conexão, desde que os dados já tenham sido carregados ou salvos
    localmente.

O mestre poderá consultar todos os cadernos. Um jogador só poderá
consultar o próprio caderno.

Uma referência a uma evidência deve armazenar seu identificador, e não
duplicar a imagem ou o conteúdo completo da evidência.

### 3.3 Painel do mestre

O painel administrativo deve permitir:

-   Criar e encerrar sessões.
-   Consultar o código e o endereço local da sessão.
-   Selecionar a sessão atual pelo menu superior e renomeá-la.
-   Ver participantes conectados e desconectados.
-   Gerenciar jogadores e permissões.
-   Conectar elementos do quadro por setas com snap às bordas e recoligação das extremidades.
-   Administrar evidências.
-   Revelar e ocultar informações.
-   Visualizar cadernos individuais.
-   Fazer backup da sessão.

### 3.4 Entrada na sessão

Fluxo esperado:

1.  O mestre inicia o servidor no próprio computador.
2.  O aplicativo identifica ou exibe o endereço IP local e a porta.
3.  Os jogadores conectam seus dispositivos à mesma rede.
4.  Cada jogador abre o endereço informado no navegador.
5.  O jogador informa o código da sessão e suas credenciais ou código de
    acesso.
6.  O backend autentica o participante e entrega somente os dados aos
    quais ele tem acesso.

A rede precisa permitir comunicação entre os dispositivos. Redes Wi-Fi
de convidados com isolamento de clientes podem impedir o acesso ao host.

------------------------------------------------------------------------

## 4. Arquitetura geral

A solução será um **monólito**, executado em um único processo de
servidor no computador do mestre.

Não serão utilizados microsserviços nem serviços externos obrigatórios.

### 4.1 Visão lógica

``` text
Celular / Notebook / Tablet dos jogadores
                 |
                 | HTTP + WebSocket
                 |
        Rede local (LAN / Wi-Fi)
                 |
                 v
       Computador do mestre (HOST)
       +---------------------------+
       | Aplicação Python          |
       |                           |
       | FastAPI                   |
       | - Rotas HTTP              |
       | - WebSockets              |
       | - Autenticação            |
       | - Autorização             |
       | - Regras de negócio       |
       | - Arquivos estáticos      |
       |                           |
       | SQLite                    |
       | Sistema de arquivos       |
       +---------------------------+
```

### 4.2 Host como fonte oficial

O computador do mestre será a autoridade dos dados da sessão.

-   O SQLite do host guarda os dados persistentes.
-   Os arquivos enviados ficam no armazenamento local do host.
-   O backend valida todas as operações.
-   Os clientes recebem atualizações do servidor.
-   Os dados locais dos jogadores servem para cache e fila temporária,
    não substituem o banco oficial.

Se o host desligar, não haverá sincronização nem comunicação entre os
participantes até que o servidor volte a funcionar.

------------------------------------------------------------------------

## 5. Tecnologias escolhidas

### 5.1 Python

**Responsabilidade:** linguagem principal do backend.

Motivos:

-   Desenvolvimento rápido.
-   Boa legibilidade.
-   Ecossistema amplo.
-   Bibliotecas maduras para aplicações web.
-   Adequado para um servidor local de pequeno porte.

O Python concentrará as regras de negócio, autenticação, persistência,
gerenciamento de arquivos e sincronização.

### 5.2 FastAPI

**Responsabilidade:** servidor HTTP e WebSocket.

Será utilizado para:

-   Criar endpoints REST.
-   Receber e validar dados.
-   Gerenciar autenticação e autorização.
-   Receber uploads.
-   Servir os arquivos estáticos do frontend.
-   Manter conexões WebSocket com os clientes.
-   Disponibilizar documentação da API durante o desenvolvimento.

Documentação: https://fastapi.tiangolo.com/

### 5.3 HTML, CSS e TypeScript

**Responsabilidade:** interface web.

A interface será executada no navegador dos participantes.

TypeScript será utilizado para estruturar a lógica do cliente, controlar
os componentes da interface, comunicar-se com o backend e gerenciar o
estado local.

Não é obrigatório adotar Angular ou React. Para manter o projeto
simples, a primeira versão pode utilizar TypeScript sem um framework
frontend pesado. Se a interface crescer e exigir mais organização, um
framework poderá ser introduzido sem alterar a arquitetura do backend.

### 5.4 Konva.js

**Responsabilidade:** renderização e interação com o quadro de
investigação.

Será utilizado para:

-   Renderizar imagens, textos e formas.
-   Arrastar elementos.
-   Redimensionar e rotacionar objetos.
-   Selecionar elementos.
-   Desenhar setas e conexões.
-   Implementar zoom e movimentação.
-   Organizar elementos em camadas.

Documentação: https://konvajs.org/

O estado do quadro deve ser persistido como dados estruturados no
backend, e não apenas como uma imagem exportada do canvas.

### 5.5 SQLite

**Responsabilidade:** banco de dados persistente do host.

Motivos:

-   Não exige um servidor de banco de dados separado.
-   Armazena os dados em um arquivo local.
-   É adequado para sessões com poucos participantes.
-   Simplifica backup e restauração.
-   Reduz a complexidade de instalação.

O acesso ao banco será feito pelo backend. Os navegadores não acessarão
o arquivo SQLite diretamente.

Documentação: https://www.sqlite.org/

### 5.6 Sistema de arquivos local

**Responsabilidade:** armazenar imagens e documentos.

Os arquivos serão salvos em diretórios organizados por sessão ou por
identificador. O banco guardará metadados, identificadores e caminhos
relativos.

É importante:

-   Validar tipo e tamanho dos arquivos.
-   Gerar nomes internos seguros.
-   Não confiar no nome enviado pelo navegador.
-   Impedir acesso a arquivos sem autorização.
-   Incluir os arquivos no backup da sessão.

### 5.7 WebSocket

**Responsabilidade:** comunicação bidirecional em tempo real.

Será usado para notificar os participantes sobre alterações relevantes.

Exemplos:

-   Novo elemento no quadro.
-   Elemento movido ou removido.
-   Evidência revelada.
-   Participante entrou ou saiu.
-   Atualização de estado da sessão.

O WebSocket será gerenciado pelo próprio FastAPI, sem necessidade de um
serviço externo.

### 5.8 IndexedDB

**Responsabilidade:** armazenamento local no navegador.

Será usado para guardar:

-   Cópia dos dados já carregados e autorizados.
-   Páginas do próprio caderno.
-   Arquivos temporários.
-   Operações ainda não sincronizadas.
-   Metadados necessários para recuperar a sessão após uma queda de
    conexão.

Documentação:
https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API

### 5.9 Service Worker e PWA

**Responsabilidade:** permitir que a interface web e seus recursos
essenciais sejam carregados mesmo sem conexão temporária com o host.

O Service Worker poderá armazenar em cache os arquivos estáticos da
aplicação, como HTML, CSS, JavaScript e ícones.

A PWA permitirá que o usuário adicione a aplicação à tela inicial do
celular ou computador, oferecendo uma experiência semelhante à de um
aplicativo instalado.

Observação: Service Worker e PWA não tornam o servidor disponível quando
o host está desligado. Eles apenas ajudam a abrir a interface e acessar
dados locais previamente armazenados.

Documentação:
https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API

------------------------------------------------------------------------

## 6. Estratégia offline-first

O projeto terá suporte a interrupções temporárias de conexão, mas não
será um sistema totalmente distribuído.

### 6.1 Princípio

-   O host é a fonte oficial dos dados.
-   Cada navegador mantém uma cópia local limitada aos dados
    autorizados.
-   Alterações no caderno podem ser armazenadas localmente.
-   Operações pendentes são enviadas ao host quando a conexão retorna.
-   O quadro compartilhado será somente leitura durante a desconexão na
    primeira versão.

### 6.2 Comportamento por funcionalidade

  -----------------------------------------------------------------------
  Funcionalidade                      Durante desconexão
  ----------------------------------- -----------------------------------
  Consultar quadro já carregado       Sim

  Consultar o próprio caderno já      Sim
  carregado                           

  Editar o próprio caderno            Sim, com fila local

  Adicionar imagem ao próprio caderno Sim, com armazenamento local e
                                      envio posterior

  Editar quadro compartilhado         Não na primeira versão

  Receber alterações de outros        Não
  jogadores                           

  Consultar cadernos de outros        Não
  jogadores                           

  Mestre visualizar todos os cadernos Não, se o host estiver indisponível
  -----------------------------------------------------------------------

### 6.3 Fila de operações pendentes

Toda alteração offline permitida deverá ser registrada no IndexedDB como
uma operação pendente.

Exemplo conceitual:

``` typescript
interface PendingOperation {
  id: string;
  type: string;
  entityId: string;
  payload: unknown;
  createdAt: number;
  status: "pending" | "synced";
}
```

Fluxo:

1.  O jogador altera uma página.
2.  A interface salva o estado local no IndexedDB.
3.  Uma operação é adicionada à fila.
4.  Se houver conexão, o cliente envia a operação ao host.
5.  O host autentica o jogador e valida a permissão.
6.  O host salva a alteração no SQLite.
7.  O host confirma a operação.
8.  O cliente marca a operação como sincronizada.

A implementação deve prever:

-   Identificador único por operação.
-   Confirmação explícita do servidor.
-   Reenvio seguro em caso de falha.
-   Idempotência para que uma operação repetida não seja aplicada duas
    vezes.
-   Tratamento de operações inválidas ou rejeitadas.
-   Indicação visual de alterações pendentes.

### 6.4 Conflitos

Na primeira versão, a edição offline será limitada ao caderno do próprio
jogador. Isso reduz conflitos porque cada caderno tem um único
proprietário, além do mestre.

O servidor deverá manter versões ou timestamps de atualização para
detectar alterações concorrentes. Se o mestre editar o mesmo caderno
enquanto o jogador estiver offline, a aplicação não deve sobrescrever
silenciosamente uma das versões. Deve sinalizar o conflito e permitir
uma resolução explícita.

Não será implementada sincronização offline colaborativa do quadro na
primeira versão.

### 6.5 Estados de conexão

A interface deverá comunicar claramente três estados:

-   **Conectado:** alterações sincronizadas com o host.
-   **Desconectado:** dados locais disponíveis e alterações pendentes.
-   **Sincronizando:** operações sendo enviadas ou dados sendo
    atualizados.

O usuário nunca deve receber a indicação de que uma alteração foi salva
no servidor antes da confirmação do host. A interface pode informar que
a alteração foi salva localmente e está pendente.

------------------------------------------------------------------------

## 7. Sincronização em tempo real

### 7.1 Fluxo de alteração no quadro

Exemplo: um jogador move uma fotografia.

1.  O cliente envia uma operação ao servidor.
2.  O servidor valida identidade, sessão e permissão.
3.  O servidor persiste a alteração.
4.  O servidor transmite o evento aos participantes autorizados.
5.  Os clientes atualizam a representação visual.

### 7.2 Enviar operações, não o quadro inteiro

O cliente deverá enviar alterações específicas, como:

-   `element.created`
-   `element.updated`
-   `element.deleted`
-   `evidence.revealed`
-   `evidence.hidden`

Isso reduz o volume de dados transmitido e evita salvar o quadro inteiro
a cada movimentação.

Para evitar conflitos, cada elemento poderá possuir uma versão. O
servidor rejeitará ou sinalizará uma atualização baseada em uma versão
antiga, em vez de sobrescrever silenciosamente uma alteração mais
recente.

### 7.3 Persistência e ordem

O servidor deve persistir uma operação válida antes de anunciá-la como
concluída aos demais clientes.

Para operações relacionadas ao mesmo elemento, deve haver controle de
versão ou outra estratégia explícita de concorrência.

------------------------------------------------------------------------

## 8. Modelo de dados inicial

O modelo abaixo é conceitual e poderá ser refinado durante a
implementação.

### 8.1 Session

Representa uma sessão de jogo.

Campos sugeridos:

-   `id`
-   `name`
-   `host_player_id`
-   `access_code_hash`
-   `status`
-   `created_at`
-   `updated_at`

### 8.2 Player

Representa o mestre ou um jogador.

Campos sugeridos:

-   `id`
-   `session_id`
-   `display_name`
-   `role` (`master` ou `player`)
-   `credential_hash` ou outro mecanismo seguro de autenticação
-   `created_at`
-   `last_seen_at`

### 8.3 InvestigationBoard

Representa o quadro compartilhado de uma sessão.

Campos sugeridos:

-   `id`
-   `session_id`
-   `name`
-   `created_at`
-   `updated_at`

### 8.4 BoardElement

Representa um objeto visual no quadro.

Campos sugeridos:

-   `id`
-   `board_id`
-   `evidence_id` (opcional)
-   `type`
-   `x`
-   `y`
-   `width`
-   `height`
-   `rotation`
-   `z_index`
-   `content_json`
-   `version`
-   `created_by`
-   `created_at`
-   `updated_at`

O campo `content_json` guardará propriedades específicas do tipo do
elemento. A estrutura deve ser validada pelo backend.

### 8.5 Evidence

Representa uma informação investigativa.

Campos sugeridos:

-   `id`
-   `session_id`
-   `title`
-   `description`
-   `media_file_id` (opcional)
-   `visibility_status`
-   `created_by`
-   `created_at`
-   `updated_at`

### 8.6 Notebook

Representa o caderno privado de um jogador.

Campos sugeridos:

-   `id`
-   `session_id`
-   `owner_player_id`
-   `created_at`
-   `updated_at`

Deve existir uma restrição para garantir um caderno por jogador por
sessão, caso essa seja a regra adotada.

### 8.7 NotebookPage

Representa uma página do caderno.

Campos sugeridos:

-   `id`
-   `notebook_id`
-   `title`
-   `content_json` ou conteúdo estruturado
-   `position`
-   `version`
-   `created_at`
-   `updated_at`

### 8.8 MediaFile

Representa um arquivo armazenado no host.

Campos sugeridos:

-   `id`
-   `session_id`
-   `storage_path`
-   `original_filename`
-   `content_type`
-   `size_bytes`
-   `uploaded_by`
-   `created_at`

### 8.9 Referências entre anotações e evidências

Uma referência no caderno deverá guardar o identificador da evidência. O
backend deve verificar se o jogador tem autorização para consultar essa
evidência antes de fornecer seu conteúdo.

------------------------------------------------------------------------

## 9. Segurança e privacidade

Mesmo em uma rede local, o backend deverá aplicar autenticação e
autorização.

Requisitos:

-   Cada participante deve ter uma identidade associada à sessão.
-   O código de entrada não deve ser tratado como única proteção para
    todas as operações.
-   Senhas, tokens ou credenciais não devem ser armazenados em texto
    puro.
-   Toda operação deve validar o participante e seu papel.
-   O jogador só pode consultar o próprio caderno.
-   O mestre pode consultar todos os cadernos.
-   Evidências ocultas não podem ser obtidas por jogadores por meio de
    endpoints alternativos.
-   Downloads de arquivos devem passar por validação de autorização.
-   Uploads devem ter limites de tamanho e tipos permitidos.
-   O backend não deve expor diretórios locais arbitrários.
-   Tokens de sessão devem ser protegidos e ter validade adequada.
-   Dados privados não devem ser enviados a todos os clientes por
    WebSocket.

### Segurança da rede

O servidor deve escutar em uma interface acessível pela rede local, e
não apenas em `localhost`.

O firewall do computador do mestre deverá permitir a porta configurada.
O endereço IP pode mudar conforme a configuração do roteador; por isso,
o aplicativo deverá exibir o endereço atual e a porta.

Em redes não confiáveis, HTTP simples pode expor credenciais e conteúdo.
Para uso mais seguro, deve-se planejar HTTPS com certificado confiável
nos dispositivos participantes. A exigência de HTTPS também é relevante
para recursos de PWA e Service Worker em navegadores, com exceção de
contextos locais considerados seguros, como `localhost`.

------------------------------------------------------------------------

## 10. Estrutura de diretórios sugerida

Uma estrutura simples, sem criar camadas ou serviços desnecessários:

``` text
investigation-app/
│
├── app/
│   ├── main.py
│   │
│   ├── api/
│   │   ├── sessions.py
│   │   ├── players.py
│   │   ├── board.py
│   │   ├── evidence.py
│   │   ├── notebooks.py
│   │   └── media.py
│   │
│   ├── services/
│   │   ├── session_service.py
│   │   ├── board_service.py
│   │   ├── evidence_service.py
│   │   ├── notebook_service.py
│   │   └── sync_service.py
│   │
│   ├── websocket/
│   │   └── manager.py
│   │
│   ├── database/
│   │   ├── models.py
│   │   ├── database.py
│   │   └── migrations/
│   │
│   ├── security/
│   │   ├── authentication.py
│   │   └── authorization.py
│   │
│   └── static/
│       └── frontend-build/
│
├── frontend/
│   ├── index.html
│   ├── src/
│   │   ├── app/
│   │   ├── board/
│   │   ├── notebook/
│   │   ├── master/
│   │   ├── services/
│   │   └── storage/
│   ├── public/
│   └── package.json
│
├── data/
│   ├── database.db
│   ├── uploads/
│   └── backups/
│
├── tests/
├── requirements.txt
└── README.md
```

O frontend será compilado e seus arquivos serão servidos pelo próprio
FastAPI. Durante o desenvolvimento, pode ser utilizado um servidor de
desenvolvimento separado, mas isso não será necessário na distribuição
final.

------------------------------------------------------------------------

## 11. API e eventos --- proposta inicial

Os nomes abaixo são sugestões para orientar a implementação.

### Endpoints HTTP

  Método     Rota                          Finalidade
  ---------- ----------------------------- ----------------------------
  `POST`     `/api/sessions`               Criar sessão
  `POST`     `/api/sessions/join`          Entrar em sessão
  `GET`      `/api/sessions/current`       Consultar sessão atual
  `GET`      `/api/board`                  Obter quadro autorizado
  `POST`     `/api/board/elements`         Criar elemento
  `PATCH`    `/api/board/elements/{id}`    Atualizar elemento
  `DELETE`   `/api/board/elements/{id}`    Excluir elemento
  `GET`      `/api/evidence`               Listar evidências visíveis
  `POST`     `/api/evidence`               Criar evidência
  `POST`     `/api/evidence/{id}/reveal`   Revelar evidência (mestre)
  `GET`      `/api/notebook`               Obter o caderno do usuário
  `POST`     `/api/notebook/pages`         Criar página
  `PATCH`    `/api/notebook/pages/{id}`    Atualizar página
  `POST`     `/api/media`                  Enviar arquivo

As rotas devem sempre validar sessão, identidade e permissões. Rotas
administrativas e de consulta dos cadernos de terceiros serão exclusivas
do mestre.

### Eventos WebSocket

Exemplos de eventos:

-   `board.element.created`
-   `board.element.updated`
-   `board.element.deleted`
-   `evidence.revealed`
-   `evidence.hidden`
-   `session.player.joined`
-   `session.player.left`
-   `session.state.updated`

Os eventos devem ser enviados somente aos participantes autorizados. O
conteúdo de cadernos privados não será transmitido para o grupo inteiro.

------------------------------------------------------------------------

## 12. Experiência visual e responsividade

A aplicação deverá funcionar em:

-   Celulares Android e iOS com navegador moderno.
-   Tablets.
-   Notebooks e desktops.

### Quadro

Em telas grandes, o quadro deverá ocupar a maior parte da área
disponível, com ferramentas em uma barra lateral ou superior.

Em celulares, ferramentas e painéis deverão ser adaptados para telas
menores. O usuário deve conseguir navegar pelo quadro com gestos de
toque, incluindo pan e zoom.

### Cadernos

A interface deve priorizar leitura e edição de texto em celulares. A
navegação entre páginas e a inserção de imagens devem ser simples.

### Estados visuais

A interface deve informar:

-   Estado de conexão.
-   Estado de sincronização.
-   Alterações pendentes.
-   Falhas de envio.
-   Permissões insuficientes.
-   Evidências reveladas ou indisponíveis.

------------------------------------------------------------------------

## 13. Distribuição e execução

O objetivo é entregar um pacote simples para o mestre.

### Inicialização esperada

1.  O mestre executa o aplicativo no Windows.
2.  O programa inicia o servidor FastAPI.
3.  O backend verifica ou cria o banco SQLite.
4.  O aplicativo identifica o IP local.
5.  O painel do mestre é aberto no navegador.
6.  O endereço de acesso é exibido para os jogadores.
7.  Os participantes acessam o endereço pelo navegador.

O frontend compilado será servido pelo próprio backend.

A distribuição poderá utilizar uma ferramenta de empacotamento Python,
como PyInstaller, depois que a aplicação estiver estável. Será
necessário testar a inclusão dos arquivos estáticos, banco, diretórios
de dados e dependências.

O aplicativo deve permitir configurar a porta e informar quando ela
estiver ocupada ou bloqueada pelo firewall.

------------------------------------------------------------------------

## 14. Backup e recuperação

Como o computador do mestre armazena os dados oficiais, backup é uma
funcionalidade importante.

O backup deverá incluir:

-   Banco SQLite.
-   Imagens e documentos.
-   Metadados necessários para localizar os arquivos.
-   Identificadores e configurações da sessão.

O backup deve ser consistente, preferencialmente utilizando os
mecanismos de backup do SQLite, e não copiando o arquivo do banco de
maneira insegura enquanto há gravações.

O mestre deverá poder:

-   Criar backup manual.
-   Escolher uma pasta de destino.
-   Restaurar uma sessão a partir de um backup.
-   Receber avisos sobre falhas de backup.

------------------------------------------------------------------------

## 15. Plano de implementação

A implementação será incremental. O objetivo é validar a arquitetura
antes de adicionar recursos avançados.

### Fase 1 --- Servidor local e entrada na sessão

-   Criar projeto FastAPI.
-   Configurar SQLite.
-   Servir uma página web simples.
-   Criar sessão.
-   Permitir entrada de jogadores por outro dispositivo na mesma rede.
-   Exibir estado de conexão.

**Critério de conclusão:** mestre e pelo menos dois dispositivos
conseguem acessar a mesma sessão na LAN.

### Fase 2 --- Quadro de investigação

-   Integrar Konva.js.
-   Implementar área de trabalho.
-   Adicionar textos e imagens.
-   Adicionar formas e setas.
-   Implementar seleção, movimentação, zoom e pan.
-   Persistir os elementos no SQLite.

**Critério de conclusão:** o quadro pode ser criado, salvo, fechado e
carregado novamente.

### Fase 3 --- Atualização em tempo real

-   Implementar WebSocket.
-   Sincronizar criação, edição e exclusão de elementos.
-   Notificar os participantes.
-   Implementar controle de versão dos elementos.
-   Tratar reconexões.

**Critério de conclusão:** alterações realizadas por um participante
aparecem nos demais sem atualizar a página.

### Fase 4 --- Evidências e permissões

-   Criar entidade Evidence.
-   Separar evidência de elemento visual.
-   Implementar evidências ocultas.
-   Implementar revelação pelo mestre.
-   Validar permissões no backend.

**Critério de conclusão:** jogadores não conseguem consultar evidências
ocultas nem acessar recursos administrativos.

### Fase 5 --- Cadernos individuais

-   Criar caderno por jogador.
-   Implementar páginas.
-   Adicionar textos e imagens.
-   Criar referências a evidências.
-   Permitir consulta do mestre.
-   Testar isolamento entre jogadores.

**Critério de conclusão:** cada jogador acessa apenas o próprio caderno;
o mestre pode acessar de todos.

### Fase 6 --- PWA e suporte offline

-   Implementar Service Worker.
-   Configurar cache dos recursos estáticos.
-   Criar armazenamento IndexedDB.
-   Persistir localmente os dados autorizados.
-   Criar fila de operações pendentes.
-   Implementar reenvio e confirmação.
-   Exibir estados de conexão e sincronização.
-   Tratar conflitos de edição.

**Critério de conclusão:** um jogador consegue continuar consultando os
dados já carregados e editar o próprio caderno durante uma queda
temporária de conexão, sincronizando as alterações quando o host
retornar.

### Fase 7 --- Distribuição e acabamento

-   Criar painel do mestre.
-   Melhorar responsividade.
-   Implementar backups.
-   Empacotar o aplicativo para Windows.
-   Testar firewall e acesso LAN.
-   Documentar instalação e uso.

**Critério de conclusão:** o mestre consegue iniciar uma sessão por meio
de um pacote distribuível e os jogadores conseguem entrar pelo
navegador.

------------------------------------------------------------------------

## 16. Testes importantes

### Testes funcionais

-   Criar e encerrar sessões.
-   Entrar e sair da sessão.
-   Adicionar e editar elementos do quadro.
-   Revelar e ocultar evidências.
-   Criar e editar páginas do caderno.
-   Referenciar evidências no caderno.
-   Enviar e consultar arquivos.

### Testes de autorização

-   Jogador A não consegue consultar o caderno de B.
-   Jogador B não consegue consultar o caderno de A.
-   Mestre consegue consultar ambos.
-   Jogadores não conseguem revelar evidências.
-   Jogadores não conseguem consultar evidências ocultas por endpoints
    alternativos.
-   Arquivos privados não podem ser baixados sem autorização.

### Testes de rede

-   Dois ou mais dispositivos conectados simultaneamente.
-   Queda e retorno da conexão de um jogador.
-   Reinicialização do servidor.
-   Mudança do endereço IP do host.
-   Porta bloqueada pelo firewall.
-   Rede com isolamento de clientes.

### Testes offline

-   Abrir a aplicação depois de já ter sido carregada.
-   Consultar dados armazenados localmente.
-   Editar o próprio caderno sem conexão.
-   Retornar à rede e sincronizar.
-   Reenviar uma operação sem duplicar a alteração.
-   Tratar conflito de versões.

------------------------------------------------------------------------

## 17. Decisões de arquitetura consolidadas

  Tema                   Decisão
  ---------------------- -----------------------------------------------------
  Tipo de aplicação      Aplicação web
  Ambiente               Rede local (LAN/Wi-Fi)
  Host                   Computador do mestre
  Autoridade dos dados   Servidor do mestre
  Backend                Python + FastAPI
  Frontend               HTML, CSS e TypeScript
  Framework frontend     Não obrigatório inicialmente
  Quadro visual          Konva.js
  Banco de dados         SQLite
  Arquivos               Sistema de arquivos local
  Tempo real             WebSocket
  Cache local            IndexedDB
  Offline                PWA + Service Worker + fila local
  Arquitetura            Monólito
  Microsserviços         Não utilizar
  Serviços externos      Não necessários
  Acesso dos jogadores   Navegador na mesma rede
  Distribuição           Pacote executável para o host, inicialmente Windows

------------------------------------------------------------------------

## 18. Pontos a decidir durante a implementação

Estas decisões ainda não precisam bloquear o início do desenvolvimento:

1.  Se o jogador entrará com senha, PIN individual ou convite criado
    pelo mestre.
2.  Se uma sessão poderá ser pausada e retomada em outro dia.
3.  Se haverá múltiplos quadros por sessão ou apenas um quadro
    principal.
4.  Se o mestre poderá editar diretamente o caderno de um jogador ou
    apenas visualizar.
5.  Quais formatos de imagem e documento serão aceitos.
6.  Limites de tamanho para arquivos e quantidade de armazenamento.
7.  Se jogadores poderão criar elementos no quadro compartilhado ou se
    isso será configurável pelo mestre.
8.  Se o histórico de alterações permitirá desfazer ações de outros
    participantes.
9.  Como será resolvida uma edição concorrente do mesmo elemento.
10. Se haverá suporte futuro a outros sistemas operacionais para o host.

------------------------------------------------------------------------

## 19. Princípios para orientar o desenvolvimento

1.  **Simplicidade:** manter um único processo de servidor e evitar
    infraestrutura desnecessária.
2.  **Autoridade central:** o host é a fonte oficial dos dados da
    sessão.
3.  **Privacidade no backend:** toda permissão deve ser validada no
    servidor.
4.  **Separação de conceitos:** evidência não é a mesma coisa que
    elemento visual do quadro.
5.  **Persistência estruturada:** salvar objetos e operações, não apenas
    imagens do quadro.
6.  **Tempo real:** transmitir alterações pontuais aos clientes
    autorizados.
7.  **Offline pragmático:** armazenar localmente o que for necessário,
    sem tentar transformar a primeira versão em um sistema distribuído.
8.  **Evolução incremental:** validar cada etapa antes de adicionar
    complexidade.
9.  **Responsividade:** a experiência deve funcionar tanto no celular
    quanto no notebook.
10. **Independência externa:** a sessão deve funcionar sem depender de
    serviços de terceiros ou conexão com a internet.

------------------------------------------------------------------------

## 20. Referências oficiais

-   FastAPI: https://fastapi.tiangolo.com/
-   Konva.js: https://konvajs.org/
-   SQLite: https://www.sqlite.org/
-   IndexedDB:
    https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API
-   Service Worker:
    https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API
-   WebSocket API:
    https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API
-   Progressive Web Apps:
    https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps

------------------------------------------------------------------------

**Este documento é a especificação inicial do Investigation App.** Ele
deve ser utilizado como referência para decisões de arquitetura,
implementação, testes e evolução do projeto. As decisões marcadas como
pontos a decidir poderão ser refinadas sem alterar os princípios
centrais da solução.
