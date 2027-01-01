import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const rootDir = path.resolve(process.cwd(), '..');
const dataDir = path.resolve(process.env.DATA_DIR || rootDir);
fs.mkdirSync(dataDir, { recursive: true });

const dbPath = path.join(dataDir, 'ricette.db');
const schemaPath = path.join(rootDir, 'sql', '001_schema.sql');

const db = new DatabaseSync(dbPath);
db.exec('PRAGMA foreign_keys = ON;');

const schemaSql = fs.readFileSync(schemaPath, 'utf8');
db.exec(schemaSql);

export function listRecipes(searchText = '') {
  const query = `
    SELECT
      recipes.id,
      recipes.title,
      recipes.notes,
      recipes.procedure_text,
      recipes.created_at,
      recipes.updated_at,
      (
        SELECT recipe_photos.file_path
        FROM recipe_photos
        WHERE recipe_photos.recipe_id = recipes.id
          AND recipe_photos.file_path IS NOT NULL
          AND recipe_photos.file_path LIKE 'http%'
        ORDER BY recipe_photos.sort_order ASC, recipe_photos.id ASC
        LIMIT 1
      ) AS preview_photo_url
    FROM recipes
    WHERE ? = '' OR title LIKE ? OR notes LIKE ? OR procedure_text LIKE ?
    ORDER BY updated_at DESC
  `;

  const likeTerm = `%${searchText}%`;
  return db.prepare(query).all(searchText, likeTerm, likeTerm, likeTerm);
}

export function getRecipeById(recipeId) {
  const recipe = db
    .prepare(
      `SELECT id, title, notes, procedure_text, created_at, updated_at FROM recipes WHERE id = ?`
    )
    .get(recipeId);

  if (!recipe) {
    return null;
  }

  const ingredients = db
    .prepare(
      `
        SELECT id, position, ingredient_type, quantity_numeric, quantity_text, unit, notes
        FROM recipe_ingredients
        WHERE recipe_id = ?
        ORDER BY position ASC
      `
    )
    .all(recipeId);

  const photos = db
    .prepare(
      `
        SELECT id, file_path, mime_type, caption, sort_order
        FROM recipe_photos
        WHERE recipe_id = ?
        ORDER BY sort_order ASC
      `
    )
    .all(recipeId);

  return {
    ...recipe,
    ingredients,
    photos
  };
}

export function createRecipe(payload) {
  const insertRecipe = db.prepare(
    `INSERT INTO recipes (title, notes, procedure_text) VALUES (?, ?, ?)`
  );

  const insertIngredient = db.prepare(
    `
      INSERT INTO recipe_ingredients
      (recipe_id, position, ingredient_type, quantity_numeric, quantity_text, unit, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `
  );

  const insertPhoto = db.prepare(
    `
      INSERT INTO recipe_photos (recipe_id, file_path, mime_type, caption, sort_order)
      VALUES (?, ?, ?, ?, ?)
    `
  );

  db.exec('BEGIN');

  try {
    const result = insertRecipe.run(payload.title.trim(), payload.notes?.trim() || null, payload.procedure_text.trim());
    const recipeId = Number(result.lastInsertRowid);

    payload.ingredients.forEach((ingredient, index) => {
      const hasNumeric = ingredient.quantity_numeric !== null && ingredient.quantity_numeric !== undefined;
      const hasText = Boolean(ingredient.quantity_text);

      insertIngredient.run(
        recipeId,
        index + 1,
        ingredient.ingredient_type.trim(),
        hasNumeric ? ingredient.quantity_numeric : null,
        hasText ? ingredient.quantity_text.trim() : null,
        ingredient.unit?.trim() || null,
        ingredient.notes?.trim() || null
      );
    });

    payload.photos?.forEach((photo, index) => {
      if (!photo.file_path?.trim()) {
        return;
      }

      insertPhoto.run(
        recipeId,
        photo.file_path.trim(),
        photo.mime_type?.trim() || null,
        photo.caption?.trim() || null,
        index + 1
      );
    });

    db.exec('COMMIT');
    return getRecipeById(recipeId);
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function updateRecipe(recipeId, payload) {
  const updateRecipeStmt = db.prepare(
    `UPDATE recipes SET title = ?, notes = ?, procedure_text = ? WHERE id = ?`
  );

  const deleteIngredients = db.prepare(`DELETE FROM recipe_ingredients WHERE recipe_id = ?`);
  const deletePhotos = db.prepare(`DELETE FROM recipe_photos WHERE recipe_id = ?`);

  const insertIngredient = db.prepare(
    `
      INSERT INTO recipe_ingredients
      (recipe_id, position, ingredient_type, quantity_numeric, quantity_text, unit, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `
  );

  const insertPhoto = db.prepare(
    `
      INSERT INTO recipe_photos (recipe_id, file_path, mime_type, caption, sort_order)
      VALUES (?, ?, ?, ?, ?)
    `
  );

  db.exec('BEGIN');

  try {
    const updateResult = updateRecipeStmt.run(
      payload.title.trim(),
      payload.notes?.trim() || null,
      payload.procedure_text.trim(),
      recipeId
    );

    if (updateResult.changes === 0) {
      throw new Error('Ricetta non trovata.');
    }

    deleteIngredients.run(recipeId);
    deletePhotos.run(recipeId);

    payload.ingredients.forEach((ingredient, index) => {
      const hasNumeric = ingredient.quantity_numeric !== null && ingredient.quantity_numeric !== undefined;
      const hasText = Boolean(ingredient.quantity_text);

      insertIngredient.run(
        recipeId,
        index + 1,
        ingredient.ingredient_type.trim(),
        hasNumeric ? ingredient.quantity_numeric : null,
        hasText ? ingredient.quantity_text.trim() : null,
        ingredient.unit?.trim() || null,
        ingredient.notes?.trim() || null
      );
    });

    payload.photos?.forEach((photo, index) => {
      if (!photo.file_path?.trim()) {
        return;
      }

      insertPhoto.run(
        recipeId,
        photo.file_path.trim(),
        photo.mime_type?.trim() || null,
        photo.caption?.trim() || null,
        index + 1
      );
    });

    db.exec('COMMIT');
    return getRecipeById(recipeId);
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
