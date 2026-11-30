Database SQLite per Ricette

Struttura
- recipes: titolo, note, procedimento.
- recipe_ingredients: ingredienti per ricetta con quantita numerica o testuale.
- recipe_photos: foto associate alla ricetta (path o blob).

File SQL
- sql/001_schema.sql
- sql/002_seed_example.sql

Come creare il database
1. Installa sqlite3 (se non presente).
2. Da terminale nella root del progetto esegui:

   sqlite3 ricette.db ".read sql/001_schema.sql"

3. Per caricare un esempio:

   sqlite3 ricette.db ".read sql/002_seed_example.sql"

Verifica rapida
- Elenco ricette:

  sqlite3 ricette.db "SELECT id, title FROM recipes;"

- Ingredienti di una ricetta:

  sqlite3 ricette.db "SELECT position, ingredient_type, COALESCE(CAST(quantity_numeric AS TEXT), quantity_text) AS qty, unit, notes FROM recipe_ingredients WHERE recipe_id = 1 ORDER BY position;"

Note di modellazione
- quantity_numeric e quantity_text sono mutuamente esclusivi tramite CHECK.
- Le foto supportano due modalita:
  - file_path: riferimento a file locale o URL
  - image_blob: binario immagine in tabella
- Eliminando una ricetta, ingredienti e foto vengono eliminati automaticamente (ON DELETE CASCADE).
