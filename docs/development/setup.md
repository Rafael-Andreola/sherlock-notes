# Configuração do ambiente

## Backend

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port 8000 --reload
```

## Frontend

```powershell
cd frontend
npm install
npm run build
cd ..
```

## App desktop

```powershell
npm install
npm run electron
```

O modo solo só funciona pelo app desktop, que inicia o próprio backend.

## Testes

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests -v
```
