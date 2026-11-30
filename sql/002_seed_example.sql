PRAGMA foreign_keys = ON;

INSERT INTO recipes (title, notes, procedure_text)
VALUES (
    'Pasta aglio, olio e peperoncino',
    'Ricetta base, veloce.',
    '1) Cuoci la pasta in acqua salata.\n2) In padella scalda olio, aglio e peperoncino.\n3) Scola la pasta e manteca in padella.'
);

-- id della ricetta appena inserita.
WITH current_recipe AS (
    SELECT id
    FROM recipes
    ORDER BY id DESC
    LIMIT 1
)
INSERT INTO recipe_ingredients (recipe_id, position, ingredient_type, quantity_numeric, quantity_text, unit, notes)
SELECT id, 1, 'Spaghetti', 320, NULL, 'g', NULL FROM current_recipe
UNION ALL
SELECT id, 2, 'Aglio', 2, NULL, 'spicchi', NULL FROM current_recipe
UNION ALL
SELECT id, 3, 'Peperoncino', NULL, 'un pizzico', NULL, 'Regolare a piacere' FROM current_recipe
UNION ALL
SELECT id, 4, 'Olio extravergine di oliva', 4, NULL, 'cucchiai', NULL FROM current_recipe
UNION ALL
SELECT id, 5, 'Sale', NULL, 'q.b.', NULL, NULL FROM current_recipe;

WITH current_recipe AS (
    SELECT id
    FROM recipes
    ORDER BY id DESC
    LIMIT 1
)
INSERT INTO recipe_photos (recipe_id, file_path, caption, sort_order)
SELECT id, 'photos/pasta-aglio-olio-01.jpg', 'Impiattamento', 1 FROM current_recipe
UNION ALL
SELECT id, 'photos/pasta-aglio-olio-02.jpg', 'Dettaglio', 2 FROM current_recipe;
