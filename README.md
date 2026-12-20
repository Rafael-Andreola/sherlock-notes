# sherlock-notes

Aplicação local para RPG de mesa e jogos de investigação. O computador do mestre hospeda um único backend FastAPI, o banco SQLite e os arquivos da sessão.

## Estado atual

Fase 1 concluída: fundação do projeto.

Implementado:

- Backend FastAPI.
- SQLite local.
- Endpoints `GET /api/health` e `GET /api/info`.
- Frontend TypeScript compilado pelo Vite.
- Frontend estático servido pelo FastAPI.
- Estrutura inicial de documentação.
- Testes HTTP iniciais.
- Documento consolidado em `docs/InvestigationApp.docx`.

Ainda não implementado:

- Sessões e participantes.
- Quadro de investigação e Konva.js.
- Evidências.
- Cadernos privados.
- WebSockets.
- IndexedDB e sincronização offline.
- Autenticação e painel do mestre.

## Tecnologias

- Python e FastAPI.
- SQLite.
- HTML, CSS e TypeScript.
- Vite.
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

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port 8000 --reload
```

A aplicação ficará disponível em:

- `http://localhost:8000`
- `http://<IP-DO-HOST>:8000` para dispositivos na rede local.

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
- [Documento principal](docs/InvestigationApp.docx)

## Dados locais

- Banco SQLite: `data/database/investigation.db`
- Arquivos enviados: `data/uploads/`

Ambientes virtuais, builds, caches, logs, runtime Node portátil e arquivos persistentes locais são ignorados pelo Git. Mantenha esses itens fora de commits e backups devem ser realizados por fluxo específico da aplicação.

## Limitações da Fase 1

- HTTP local pode limitar recursos PWA e HTTPS será necessário avaliar posteriormente.
- O servidor deve permanecer executando no computador do mestre.
- Não há autenticação ou controle de permissões nesta fase.
