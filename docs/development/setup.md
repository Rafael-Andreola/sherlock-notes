# Configuração do ambiente

## Backend

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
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

O app só funciona pelo desktop, que inicia o próprio backend.

## Testes

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests -v
```
