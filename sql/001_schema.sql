PRAGMA foreign_keys = ON;

-- Ricette principali.
CREATE TABLE IF NOT EXISTS recipes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    notes TEXT,
    procedure_text TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Ingredienti associati a una ricetta.
-- quantity_numeric: per valori numerici (es. 200, 1.5)
-- quantity_text: per valori testuali (es. "un pugno", "un pizzico")
CREATE TABLE IF NOT EXISTS recipe_ingredients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recipe_id INTEGER NOT NULL,
    position INTEGER NOT NULL DEFAULT 1,
    ingredient_type TEXT NOT NULL,
    quantity_numeric REAL,
    quantity_text TEXT,
    unit TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    CONSTRAINT fk_recipe_ingredients_recipe
        FOREIGN KEY (recipe_id)
        REFERENCES recipes(id)
        ON DELETE CASCADE,
    CONSTRAINT chk_quantity_one_mode
        CHECK (
            (quantity_numeric IS NOT NULL AND quantity_text IS NULL)
            OR
            (quantity_numeric IS NULL AND quantity_text IS NOT NULL)
        ),
    CONSTRAINT chk_position_positive
        CHECK (position > 0)
);

-- Foto associate a una ricetta.
-- Puoi salvare un path locale/URL in file_path oppure il contenuto binario in image_blob.
CREATE TABLE IF NOT EXISTS recipe_photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recipe_id INTEGER NOT NULL,
    file_path TEXT,
    image_blob BLOB,
    mime_type TEXT,
    caption TEXT,
    sort_order INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    CONSTRAINT fk_recipe_photos_recipe
        FOREIGN KEY (recipe_id)
        REFERENCES recipes(id)
        ON DELETE CASCADE,
    CONSTRAINT chk_photo_source
        CHECK (file_path IS NOT NULL OR image_blob IS NOT NULL),
    CONSTRAINT chk_sort_order_positive
        CHECK (sort_order > 0)
);

CREATE INDEX IF NOT EXISTS idx_recipe_ingredients_recipe_id
    ON recipe_ingredients(recipe_id);

CREATE INDEX IF NOT EXISTS idx_recipe_ingredients_recipe_position
    ON recipe_ingredients(recipe_id, position);

CREATE INDEX IF NOT EXISTS idx_recipe_photos_recipe_id
    ON recipe_photos(recipe_id);

CREATE INDEX IF NOT EXISTS idx_recipe_photos_recipe_sort
    ON recipe_photos(recipe_id, sort_order);

-- Trigger di aggiornamento automatico updated_at su recipes.
CREATE TRIGGER IF NOT EXISTS trg_recipes_updated_at
AFTER UPDATE ON recipes
FOR EACH ROW
BEGIN
    UPDATE recipes
    SET updated_at = datetime('now')
    WHERE id = NEW.id;
END;

-- Trigger di aggiornamento automatico updated_at su recipe_ingredients.
CREATE TRIGGER IF NOT EXISTS trg_recipe_ingredients_updated_at
AFTER UPDATE ON recipe_ingredients
FOR EACH ROW
BEGIN
    UPDATE recipe_ingredients
    SET updated_at = datetime('now')
    WHERE id = NEW.id;
END;
