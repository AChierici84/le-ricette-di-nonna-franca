import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { createRecipe, getRecipeById, listRecipes, updateRecipe } from './db.js';

const app = express();
const port = process.env.PORT || 8787;
const rootDir = path.resolve(process.cwd(), '..');
const dataDir = path.resolve(process.env.DATA_DIR || rootDir);
const uploadsDir = path.join(dataDir, 'uploads');
const frontendDistDir = path.join(rootDir, 'frontend', 'dist');

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ext && ext.length <= 10 ? ext : '.jpg';
    const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    cb(null, `recipe-photo-${unique}${safeExt}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype?.startsWith('image/')) {
      cb(new Error('Solo immagini supportate.'));
      return;
    }

    cb(null, true);
  }
});

app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use('/uploads', express.static(uploadsDir));

app.use((err, _req, res, next) => {
  if (err instanceof SyntaxError && 'body' in err) {
    console.error('Body JSON non valido:', err.message);
    return res.status(400).json({ error: 'Body JSON non valido.' });
  }

  return next(err);
});

function validateRecipeInput(body) {
  if (!body || typeof body !== 'object') {
    return 'Payload non valido.';
  }

  if (!body.title || !body.procedure_text) {
    return 'Titolo e procedimento sono obbligatori.';
  }

  if (!Array.isArray(body.ingredients) || body.ingredients.length === 0) {
    return 'Aggiungi almeno un ingrediente.';
  }

  for (let index = 0; index < body.ingredients.length; index += 1) {
    const item = body.ingredients[index];
    const hasName = typeof item.ingredient_type === 'string' && item.ingredient_type.trim().length > 0;
    const hasNumeric = item.quantity_numeric !== null && item.quantity_numeric !== undefined && item.quantity_numeric !== '';
    const hasText = typeof item.quantity_text === 'string' && item.quantity_text.trim().length > 0;

    if (!hasName) {
      return `Ingrediente ${index + 1}: nome obbligatorio.`;
    }

    if (hasNumeric === hasText) {
      return `Ingrediente ${index + 1}: inserisci una sola quantita, numerica oppure testuale.`;
    }

    if (hasNumeric && !Number.isFinite(Number(item.quantity_numeric))) {
      return `Ingrediente ${index + 1}: la quantita numerica non e valida.`;
    }
  }

  return null;
}

function normalizeRecipePayload(body) {
  return {
    title: body.title,
    notes: body.notes || null,
    procedure_text: body.procedure_text,
    ingredients: body.ingredients.map((item) => ({
      ingredient_type: item.ingredient_type,
      quantity_numeric:
        item.quantity_numeric === '' || item.quantity_numeric === null || item.quantity_numeric === undefined
          ? null
          : Number(item.quantity_numeric),
      quantity_text: item.quantity_text || null,
      unit: item.unit || null,
      notes: item.notes || null
    })),
    photos: Array.isArray(body.photos) ? body.photos : []
  };
}

function normalizeExtractedRecipe(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Formato estratto non valido.');
  }

  const title = typeof payload.title === 'string' ? payload.title.trim() : '';
  const notes = typeof payload.notes === 'string' ? payload.notes.trim() : '';
  const procedureText =
    typeof payload.procedure_text === 'string' ? payload.procedure_text.trim() : '';

  const ingredients = Array.isArray(payload.ingredients)
    ? payload.ingredients
        .map((item) => {
          const ingredientType =
            typeof item?.ingredient_type === 'string' ? item.ingredient_type.trim() : '';
          const numericCandidate =
            item?.quantity_numeric === null || item?.quantity_numeric === undefined || item?.quantity_numeric === ''
              ? null
              : Number(item.quantity_numeric);

          return {
            ingredient_type: ingredientType,
            quantity_numeric: Number.isFinite(numericCandidate) ? numericCandidate : null,
            quantity_text:
              typeof item?.quantity_text === 'string' && item.quantity_text.trim().length > 0
                ? item.quantity_text.trim()
                : null,
            unit: typeof item?.unit === 'string' && item.unit.trim().length > 0 ? item.unit.trim() : null,
            notes:
              typeof item?.notes === 'string' && item.notes.trim().length > 0 ? item.notes.trim() : null
          };
        })
        .filter((item) => item.ingredient_type)
    : [];

  return {
    title,
    notes,
    procedure_text: procedureText,
    ingredients
  };
}

function parseOpenAiJsonPayload(responseData) {
  if (typeof responseData?.output_text === 'string' && responseData.output_text.trim()) {
    return JSON.parse(responseData.output_text);
  }

  const blocks = Array.isArray(responseData?.output) ? responseData.output : [];
  for (const block of blocks) {
    const contents = Array.isArray(block?.content) ? block.content : [];
    for (const content of contents) {
      if (content?.type === 'output_text' && typeof content.text === 'string' && content.text.trim()) {
        return JSON.parse(content.text);
      }
    }
  }

  throw new Error('Risposta OpenAI non contiene JSON utilizzabile.');
}

function isWeakExtraction(extracted) {
  const titleLength = extracted.title?.trim().length || 0;
  const procedureLength = extracted.procedure_text?.trim().length || 0;
  const ingredientsCount = Array.isArray(extracted.ingredients) ? extracted.ingredients.length : 0;

  return titleLength < 4 || procedureLength < 40 || ingredientsCount < 2;
}

async function requestRecipeExtraction({ apiKey, model, dataUrl }) {
  const requestBody = {
    model,
    input: [
      {
        role: 'user',
        content: [
          {
            type: 'input_text',
            text:
              'Estrai il testo della ricetta dalla foto e restituisci SOLO JSON valido con i campi richiesti. Se un valore manca, usa stringa vuota o null. ingredient_type e necessario quando la riga ingrediente e leggibile.'
          },
          {
            type: 'input_image',
            image_url: dataUrl
          }
        ]
      }
    ],
    text: {
      format: {
        type: 'json_schema',
        name: 'recipe_extraction',
        strict: true,
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: {
            title: { type: 'string' },
            notes: { type: 'string' },
            procedure_text: { type: 'string' },
            ingredients: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  ingredient_type: { type: 'string' },
                  quantity_numeric: { type: ['number', 'null'] },
                  quantity_text: { type: ['string', 'null'] },
                  unit: { type: ['string', 'null'] },
                  notes: { type: ['string', 'null'] }
                },
                required: ['ingredient_type', 'quantity_numeric', 'quantity_text', 'unit', 'notes']
              }
            }
          },
          required: ['title', 'notes', 'procedure_text', 'ingredients']
        }
      }
    }
  };

  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(requestBody)
  });

  const responseData = await response.json();
  if (!response.ok) {
    const apiError = responseData?.error?.message || `Errore OpenAI (${response.status})`;
    throw new Error(apiError);
  }

  const extracted = parseOpenAiJsonPayload(responseData);
  return normalizeExtractedRecipe(extracted);
}

async function extractRecipeFromPhoto(filePath, mimeType) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY non configurata.');
  }

  const model = process.env.OPENAI_VISION_MODEL || 'gpt-4.1-mini';
  const fallbackModel = process.env.OPENAI_VISION_FALLBACK_MODEL || 'gpt-4.1';
  const buffer = fs.readFileSync(filePath);
  const dataUrl = `data:${mimeType};base64,${buffer.toString('base64')}`;

  const primary = await requestRecipeExtraction({ apiKey, model, dataUrl });
  const shouldUseFallback =
    model !== fallbackModel &&
    fallbackModel &&
    String(process.env.OPENAI_VISION_ENABLE_FALLBACK || 'true').toLowerCase() === 'true' &&
    isWeakExtraction(primary);

  if (!shouldUseFallback) {
    return primary;
  }

  console.info(`Estrazione debole con ${model}, retry con ${fallbackModel}.`);
  return requestRecipeExtraction({ apiKey, model: fallbackModel, dataUrl });
}

app.get('/api/health', (_, res) => {
  res.json({ ok: true });
});

app.get('/api/recipes', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const recipes = listRecipes(q);
  res.json(recipes);
});

app.get('/api/recipes/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'ID non valido.' });
  }

  const recipe = getRecipeById(id);
  if (!recipe) {
    return res.status(404).json({ error: 'Ricetta non trovata.' });
  }

  return res.json(recipe);
});

app.post('/api/recipes', (req, res) => {
  const error = validateRecipeInput(req.body);
  if (error) {
    return res.status(400).json({ error });
  }

  try {
    const normalized = normalizeRecipePayload(req.body);

    const created = createRecipe(normalized);
    return res.status(201).json(created);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    console.error('Errore durante il salvataggio della ricetta:', detail);
    return res.status(500).json({
      error: 'Errore durante il salvataggio della ricetta.',
      detail: process.env.NODE_ENV === 'development' ? detail : undefined
    });
  }
});

app.put('/api/recipes/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'ID non valido.' });
  }

  const error = validateRecipeInput(req.body);
  if (error) {
    return res.status(400).json({ error });
  }

  try {
    const normalized = normalizeRecipePayload(req.body);
    const updated = updateRecipe(id, normalized);
    return res.status(200).json(updated);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    if (detail.includes('Ricetta non trovata')) {
      return res.status(404).json({ error: 'Ricetta non trovata.' });
    }

    console.error('Errore durante aggiornamento ricetta:', detail);
    return res.status(500).json({
      error: 'Errore durante aggiornamento della ricetta.',
      detail: process.env.NODE_ENV === 'development' ? detail : undefined
    });
  }
});

app.post('/api/recipes/extract-from-photo', (req, res) => {
  upload.single('photo')(req, res, async (uploadErr) => {
    if (uploadErr) {
      return res.status(400).json({ error: uploadErr.message || 'Upload non valido.' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'File immagine mancante.' });
    }

    try {
      const extracted = await extractRecipeFromPhoto(req.file.path, req.file.mimetype);

      return res.status(200).json({
        recipe: extracted,
        photo: {
          file_path: `/uploads/${req.file.filename}`,
          mime_type: req.file.mimetype,
          caption: 'Foto originale importata'
        }
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      console.error('Errore durante estrazione ricetta da foto:', detail);

      try {
        fs.unlinkSync(req.file.path);
      } catch {
        // Ignore cleanup failures.
      }

      return res.status(500).json({
        error: 'Errore durante estrazione della ricetta da immagine.',
        detail: process.env.NODE_ENV === 'development' ? detail : undefined
      });
    }
  });
});

app.use(express.static(frontendDistDir));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
    return next();
  }

  return res.sendFile(path.join(frontendDistDir, 'index.html'));
});

app.listen(port, () => {
  console.log(`App in ascolto sulla porta ${port}`);
});
