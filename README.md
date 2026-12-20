# sherlock-notes

Aplicação local para RPG de mesa e jogos de investigação. O computador do mestre hospeda um único backend FastAPI, o banco SQLite e os arquivos da sessão.

## Estado atual

Fases 1, 2 e 3 concluídas: fundação, sessões e quadro de investigação.

Implementado:

- Backend FastAPI.
- SQLite local.
- Endpoints `GET /api/health` e `GET /api/info`.
- Frontend TypeScript compilado pelo Vite.
- Frontend estático servido pelo FastAPI.
- Estrutura inicial de documentação.
- Testes HTTP iniciais.
- Documento consolidado em `docs/InvestigationApp.docx`.
- Criação e encerramento de sessões.
- Entrada de participantes por código de acesso.
- Login e tokens Bearer com expiração.
- Permissões mestre/jogador no backend.
- Listagem e remoção de participantes pelo mestre.
- Interface inicial para criar sessão, entrar e gerenciar participantes.
- Menu superior da sessão para renomear a sessão e visualizar/remover participantes como mestre.
- Quadro Konva.js com texto, retângulo, círculo, seta e desenho livre.
- Movimentação, seleção, transformação, zoom e pan.
- Textos editados em editor inline responsivo, sem caixas nativas do navegador.
- Menu contextual de ferramentas acionado por botão no quadro.
- Coordenadas relativas ao plano do Konva, corretas durante zoom e pan.
- Setas podem ser arrastadas entre objetos, dão snap nas bordas e permanecem ligadas ao mover os objetos.
- Cada ponta de uma seta selecionada pode ser arrastada para mudar a direção ou recoligar a outro objeto.
- Ao passar o mouse sobre caixas, imagens, textos e desenhos, aparecem bolinhas nas quatro bordas para iniciar setas por arraste.
- Desenhos livres podem ser selecionados, movidos, transformados e apagados.
- `Ctrl+Z` desfaz a última criação, exclusão, movimento, transformação ou edição.
- Imagens podem ser inseridas no board com `Ctrl+V` a partir da área de transferência.
- Um clique seleciona um objeto.
- Dois cliques em área vazia criam o objeto da ferramenta selecionada.
- Arrastar área vazia move a visão do quadro sem alterar objetos.
- Layout amplo de superfície infinita, com controles compactos inspirados em Miro.
- Persistência HTTP dos elementos no SQLite.
- Detecção de conflito por versão de elemento.

Ainda não implementado:

- Evidências ocultas e reveladas.
- Cadernos privados.
- WebSockets em tempo real.
- IndexedDB e sincronização offline.

## Tecnologias

- Python e FastAPI.
- SQLite.
- HTML, CSS e TypeScript.
- Vite.
- Konva.js.
- Uvicorn.
- pytest.

## Pré-requisitos

- Python 3.14 ou versão compatível.
- Node.js LTS. Uma distribuição portátil foi preparada em `tools/node/node-v26.15.1-win-x64/`.

## Instalação

### Backend

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
```

### Frontend

```powershell
$node = "$PWD\tools\node\node-v26.15.1-win-x64"
$env:PATH = "$node;$env:PATH"
Set-Location frontend
npm install
npm run build
Set-Location ..
```

## Executar

### Navegador local

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port 8000 --reload
```

A aplicação ficará disponível em:

- `http://localhost:8000`
- `http://<IP-DO-HOST>:8000` para dispositivos na rede local.

### Aplicativo Electron

```powershell
$node = "$PWD\tools\node\node-v26.15.1-win-x64"
$env:PATH = "$node;$env:PATH"
npm install
npm run electron
```

O Electron inicia o backend FastAPI em uma porta local livre, espera o endpoint de saúde e abre a interface já compilada em uma janela nativa. Banco e uploads seguem isolados em `data/` durante o modo de desenvolvimento.

Para desenvolvimento com Vue HMR e atualização ao vivo:

```powershell
npm run electron:dev
```

Mantém o backend disponível em `http://127.0.0.1:8000`; o Electron abre `http://127.0.0.1:5173` e o Vite encaminha `/api` para o backend.

### Instalador Windows

```powershell
npm run electron:build
```

O instalador já está configurado pelo electron-builder. Antes da distribuição, o runtime Python portável deve ser publicado em `resources/python/` com `python.exe` na raiz desse diretório; o backend e o frontend já são incluídos como recursos do aplicativo.

## APIs da Fase 2

- `POST /api/sessions`: cria sessão e mestre.
- `POST /api/sessions/join`: entra em uma sessão.
- `POST /api/auth/login`: autentica participante.
- `POST /api/auth/logout`: encerra autenticação local.
- `GET /api/sessions/{session_id}/players`: lista participantes como mestre.
- `DELETE /api/sessions/{session_id}/players/{player_id}`: remove participante.
- `POST /api/sessions/{session_id}/close`: encerra sessão como mestre.

## Testes

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests -v
```

## Build do frontend

```powershell
$node = "$PWD\tools\node\node-v26.15.1-win-x64"
$env:PATH = "$node;$env:PATH"
Set-Location frontend
npm run build
Set-Location ..
```

O resultado será publicado em `frontend/dist/` e servido pelo FastAPI.

## Estrutura

```text
backend/     Backend FastAPI, configurações e testes
frontend/    Interface TypeScript e compilação Vite
  src/models/   Tipos de sessão, participante e quadro
  src/services/ API HTTP e armazenamento de autenticação
  src/pages/    Telas de entrada e sessão
  src/board/    Integração Konva e editor inline de texto
data/        Banco SQLite e arquivos enviados
docs/        Arquitetura, features e documento principal
scripts/     Utilitários de manutenção e documentação
tools/       Ferramentas portáteis locais
```

## Documentação

- [Especificação](investigation_app_especificacao.md)
- [Arquitetura](docs/architecture/overview.md)
- [Configuração](docs/development/setup.md)
- [Feature de fundação](docs/features/foundation/README.md)
- [Gerenciamento de sessões](docs/features/session-management/README.md)
- [Quadro de investigação](docs/features/investigation-board/README.md)
- [Documento principal](docs/InvestigationApp.docx)

## Dados locais

- Banco SQLite: `data/database/investigation.db`
- Arquivos enviados: `data/uploads/`

Ambientes virtuais, builds, caches, logs, runtime Node portátil e arquivos persistentes locais são ignorados pelo Git. Mantenha esses itens fora de commits e backups devem ser realizados por fluxo específico da aplicação.

## Limitações atuais

- O servidor deve permanecer executando no computador do mestre.
- A Fase 2 não inclui WebSockets ou presença em tempo real.
- Os cadernos privados ainda não estão implementados.
- Alterações do quadro não chegam por WebSocket nesta fase.
- HTTP local pode limitar recursos PWA; HTTPS continua pendente de avaliação.
