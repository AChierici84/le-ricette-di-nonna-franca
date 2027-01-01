---
title: Le Ricette di Nonna Franca
sdk: docker
app_port: 7860
---

# Le Ricette di Nonna Franca

App React PWA in stile agenda rossa per sfogliare, cercare e inserire ricette.

## Stack
- Frontend: React + Vite + vite-plugin-pwa
- Backend: Node.js + Express
- Database: SQLite (schema in sql/001_schema.sql)

## Requisiti
- Node.js 20+
- sqlite3 (opzionale: utile per verifiche manuali da terminale)

## Avvio rapido
1. Installa le dipendenze:

   npm install
   npm --prefix backend install
   npm --prefix frontend install

2. Avvia frontend e backend insieme:

   npm run dev

3. Apri:

   http://localhost:5173

## API principali
- GET /api/recipes?q=termine
- GET /api/recipes/:id
- POST /api/recipes
- POST /api/recipes/extract-from-photo (multipart/form-data con campo `photo`)

## Estrazione ricetta da foto (OpenAI)
- Il backend supporta file `.env` (caricato automaticamente con dotenv).
- Copia `backend/.env.example` in `backend/.env` e imposta i valori.
- Variabili richieste/opzionali:
   - `OPENAI_API_KEY` (richiesta)
   - `OPENAI_VISION_MODEL` (opzionale, default: `gpt-4.1-mini`)
   - `OPENAI_VISION_FALLBACK_MODEL` (opzionale, default: `gpt-4.1`)
   - `OPENAI_VISION_ENABLE_FALLBACK` (opzionale, `true`/`false`, default: `true`)
   - `PORT` (opzionale, default: `8787`)
- Se l'estrazione primaria risulta debole (titolo/procedimento troppo corti o pochi ingredienti), il backend effettua retry automatico con il modello di fallback.
- Il backend salva la foto in `uploads/` e restituisce JSON con:
   - `recipe`: bozza con `title`, `ingredients`, `notes`, `procedure_text`
   - `photo`: metadati da includere nella ricetta (`file_path`, `mime_type`, `caption`)

## Note DB
- Il backend crea automaticamente ricette.db in root se non esiste.
- Lo schema viene applicato automaticamente da sql/001_schema.sql all'avvio backend.
- Se vuoi dati demo, puoi usare il seed manuale:

  sqlite3 ricette.db ".read sql/002_seed_example.sql"

## Deploy su Hugging Face Spaces
- Lo Space usa il Dockerfile nella root del repository e serve frontend e API sulla porta 7860.
- Aggiungi `OPENAI_API_KEY` tra i Secrets dello Space per abilitare l'estrazione da foto.
- Imposta `DATA_DIR` sul percorso del volume persistente dello Space (per esempio `/data`) e carica lì `ricette.db` e la cartella `uploads/`.
- Il workflow GitHub Actions sincronizza il codice con lo Space. Configura il secret GitHub `HF_TOKEN` con permesso di scrittura sullo Space.
