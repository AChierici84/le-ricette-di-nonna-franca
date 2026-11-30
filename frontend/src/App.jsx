import { useEffect, useMemo, useRef, useState } from 'react';
import { createRecipe, extractRecipeFromPhoto, fetchRecipeById, fetchRecipes, updateRecipe } from './api.js';

function emptyIngredient() {
  return {
    ingredient_type: '',
    quantityMode: 'numeric',
    quantity_numeric: '',
    quantity_text: '',
    unit: '',
    notes: ''
  };
}

const initialForm = {
  title: '',
  notes: '',
  procedure_text: '',
  photoUrls: '',
  ingredients: [emptyIngredient()]
};

const ALL_RECIPES_PAGE_SIZE = 9;

export default function App() {
  const [recipes, setRecipes] = useState([]);
  const [selectedRecipe, setSelectedRecipe] = useState(null);
  const [searchText, setSearchText] = useState('');
  const [isAllRecipesModalOpen, setIsAllRecipesModalOpen] = useState(false);
  const [allRecipes, setAllRecipes] = useState([]);
  const [allRecipesSearch, setAllRecipesSearch] = useState('');
  const [allRecipesLoading, setAllRecipesLoading] = useState(false);
  const [allRecipesError, setAllRecipesError] = useState('');
  const [allRecipesPage, setAllRecipesPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState('');
  const [extractError, setExtractError] = useState('');
  const [extractInfo, setExtractInfo] = useState('');
  const [form, setForm] = useState(initialForm);
  const [editingRecipeId, setEditingRecipeId] = useState(null);
  const [activePhoto, setActivePhoto] = useState(null);
  const importPhotoInputRef = useRef(null);

  async function loadRecipes(query = '') {
    setLoading(true);
    setError('');
    try {
      const list = await fetchRecipes(query);
      setRecipes(list);
      if (list.length > 0) {
        const fallbackId = selectedRecipe?.id ?? list[0].id;
        await loadRecipeDetail(fallbackId, list);
      } else {
        setSelectedRecipe(null);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadRecipeDetail(id, list = recipes) {
    const exists = list.some((item) => item.id === id);
    if (!exists) {
      return;
    }

    try {
      const detail = await fetchRecipeById(id);
      setSelectedRecipe(detail);
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadAllRecipes(query = '') {
    setAllRecipesLoading(true);
    setAllRecipesError('');
    setAllRecipesPage(1);
    try {
      const list = await fetchRecipes(query);
      setAllRecipes(list);
    } catch (err) {
      setAllRecipesError(err.message);
    } finally {
      setAllRecipesLoading(false);
    }
  }

  function openAllRecipesModal() {
    setIsAllRecipesModalOpen(true);
    setAllRecipesSearch('');
    setAllRecipesPage(1);
    loadAllRecipes('');
  }

  function closeAllRecipesModal() {
    setIsAllRecipesModalOpen(false);
  }

  function formatRecipeDate(dateValue) {
    if (!dateValue) {
      return '-';
    }

    const parsedDate = new Date(dateValue);
    if (Number.isNaN(parsedDate.getTime())) {
      return '-';
    }

    return parsedDate.toLocaleDateString('it-IT');
  }

  useEffect(() => {
    loadRecipes();
  }, []);

  const hasResults = useMemo(() => recipes.length > 0, [recipes]);
  const latestInsertedRecipes = useMemo(() => {
    return [...recipes]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 5);
  }, [recipes]);
  const allRecipesTotalPages = Math.max(1, Math.ceil(allRecipes.length / ALL_RECIPES_PAGE_SIZE));
  const allRecipesVisiblePage = Math.min(allRecipesPage, allRecipesTotalPages);
  const allRecipesPageItems = useMemo(() => {
    const start = (allRecipesVisiblePage - 1) * ALL_RECIPES_PAGE_SIZE;
    return allRecipes.slice(start, start + ALL_RECIPES_PAGE_SIZE);
  }, [allRecipes, allRecipesVisiblePage]);

  function updateIngredient(index, field, value) {
    setForm((prev) => {
      const nextIngredients = prev.ingredients.map((item, current) => {
        if (current !== index) {
          return item;
        }

        const updated = { ...item, [field]: value };
        if (field === 'quantityMode') {
          if (value === 'numeric') {
            updated.quantity_text = '';
          } else {
            updated.quantity_numeric = '';
          }
        }

        return updated;
      });

      return { ...prev, ingredients: nextIngredients };
    });
  }

  function addIngredient() {
    setForm((prev) => ({
      ...prev,
      ingredients: [...prev.ingredients, emptyIngredient()]
    }));
  }

  function removeIngredient(index) {
    setForm((prev) => {
      if (prev.ingredients.length === 1) {
        return prev;
      }

      return {
        ...prev,
        ingredients: prev.ingredients.filter((_, current) => current !== index)
      };
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError('');

    const payload = {
      title: form.title,
      notes: form.notes,
      procedure_text: form.procedure_text,
      ingredients: form.ingredients.map((item) => ({
        ingredient_type: item.ingredient_type,
        quantity_numeric: item.quantityMode === 'numeric' ? item.quantity_numeric : null,
        quantity_text: item.quantityMode === 'text' ? item.quantity_text : null,
        unit: item.unit,
        notes: item.notes
      })),
      photos: form.photoUrls
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((url) => ({ file_path: url }))
    };

    try {
      const saved = editingRecipeId ? await updateRecipe(editingRecipeId, payload) : await createRecipe(payload);
      setForm(initialForm);
      setEditingRecipeId(null);
      await loadRecipes(searchText);
      setSelectedRecipe(saved);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function loadRecipeIntoForm(recipe) {
    const mappedIngredients = Array.isArray(recipe.ingredients)
      ? recipe.ingredients.map((item) => {
          const hasNumeric = item.quantity_numeric !== null && item.quantity_numeric !== undefined;

          return {
            ingredient_type: item.ingredient_type || '',
            quantityMode: hasNumeric ? 'numeric' : 'text',
            quantity_numeric: hasNumeric ? String(item.quantity_numeric) : '',
            quantity_text: hasNumeric ? '' : item.quantity_text || '',
            unit: item.unit || '',
            notes: item.notes || ''
          };
        })
      : [];

    setForm({
      title: recipe.title || '',
      notes: recipe.notes || '',
      procedure_text: recipe.procedure_text || '',
      photoUrls: Array.isArray(recipe.photos) ? recipe.photos.map((photo) => photo.file_path).filter(Boolean).join('\n') : '',
      ingredients: mappedIngredients.length > 0 ? mappedIngredients : [emptyIngredient()]
    });
    setEditingRecipeId(recipe.id);
    setExtractInfo('Modalita modifica attiva. Puoi aggiornare e salvare la ricetta.');
    setExtractError('');
  }

  async function extractFromPhoto(file) {
    setExtracting(true);
    setExtractError('');
    setExtractInfo('Estrazione in corso...');

    try {
      const result = await extractRecipeFromPhoto(file);
      const extracted = result?.recipe || {};

      const mappedIngredients = Array.isArray(extracted.ingredients)
        ? extracted.ingredients
            .map((item) => {
              const quantityNumeric = Number(item.quantity_numeric);
              const hasNumeric = Number.isFinite(quantityNumeric);

              return {
                ingredient_type: item.ingredient_type || '',
                quantityMode: hasNumeric ? 'numeric' : 'text',
                quantity_numeric: hasNumeric ? String(quantityNumeric) : '',
                quantity_text: hasNumeric ? '' : item.quantity_text || '',
                unit: item.unit || '',
                notes: item.notes || ''
              };
            })
            .filter((item) => item.ingredient_type.trim().length > 0)
        : [];

      setForm((prev) => {
        const nextPhotoUrls = [prev.photoUrls.trim(), result?.photo?.file_path || '']
          .filter(Boolean)
          .join('\n');

        return {
          ...prev,
          title: extracted.title || prev.title,
          notes: extracted.notes || prev.notes,
          procedure_text: extracted.procedure_text || prev.procedure_text,
          ingredients: mappedIngredients.length > 0 ? mappedIngredients : prev.ingredients,
          photoUrls: nextPhotoUrls
        };
      });

      setExtractInfo('Bozza ricetta compilata da immagine. Controlla e correggi i campi prima di salvare.');
    } catch (err) {
      setExtractError(err.message);
      setExtractInfo('');
    } finally {
      setExtracting(false);
    }
  }

  function handleExtractFromImage() {
    setExtractError('');
    importPhotoInputRef.current?.click();
  }

  function isGooglePhotosShareLink(url) {
    return /^https?:\/\/(photos\.app\.goo\.gl|photos\.google\.com)\//i.test(url);
  }

  function isRemotePhotoUrl(url) {
    return typeof url === 'string' && /^https?:\/\//i.test(url);
  }

  function renderRecipeCardMedia(recipe) {
    if (!isRemotePhotoUrl(recipe.preview_photo_url)) {
      return null;
    }

    if (isGooglePhotosShareLink(recipe.preview_photo_url)) {
      return (
        <div className="recipe-card-thumb google-photo-thumb" aria-hidden="true">
          <span>Google Foto</span>
        </div>
      );
    }

    return (
      <img
        className="recipe-card-thumb"
        src={recipe.preview_photo_url}
        alt={recipe.title}
        loading="lazy"
      />
    );
  }

  return (
    <div className="app-shell">
      <header className="hero">
        <p className="hero-subtitle">Agenda di cucina</p>
        <h1>Le Ricette di Nonna Franca</h1>
        <p className="hero-tagline">Sfoglia, cerca e aggiungi ricette come in un quaderno rosso di famiglia.</p>
      </header>

      <main className="book-layout">
        <div className="search-row">
          <input
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="Cerca per titolo, note o procedimento"
          />
          <button type="button" onClick={() => loadRecipes(searchText)} aria-label="Cerca" title="Cerca">
            <svg
              className="search-icon-svg"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.9" />
              <path d="M16 16L20 20" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <section className="book-page left-page">
          {loading && <p className="status">Caricamento ricette...</p>}
          {error && <p className="status error">{error}</p>}

          {!loading && !hasResults && <p className="status">Nessuna ricetta trovata.</p>}

          {latestInsertedRecipes.length > 0 && (
            <section className="latest-inserted-section" aria-label="Ultime cinque ricette inserite">
              <h3 className="recent-recipes-title">Ultime ricette</h3>
              <div className="latest-inserted-grid">
                {latestInsertedRecipes.map((recipe) => (
                  <button
                    key={recipe.id}
                    type="button"
                    className={`latest-inserted-card ${selectedRecipe?.id === recipe.id ? 'active' : ''}`}
                    onClick={() => loadRecipeDetail(recipe.id)}
                  >
                    {renderRecipeCardMedia(recipe)}
                    <strong>{recipe.title}</strong>
                  </button>
                ))}
                <button
                  type="button"
                  className="latest-inserted-card see-all-card"
                  onClick={openAllRecipesModal}
                >
                  <strong>Vedi tutte le ricette</strong>
                </button>
              </div>
            </section>
          )}

          {selectedRecipe && (
            <article className="recipe-detail">
              <div className="recipe-detail-title-row">
                <h2>{selectedRecipe.title}</h2>
                <button
                  type="button"
                  className="edit-recipe-icon-button"
                  aria-label="Modifica ricetta"
                  title="Modifica ricetta"
                  onClick={() => loadRecipeIntoForm(selectedRecipe)}
                >
                  <svg
                    className="edit-recipe-icon-svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    aria-hidden="true"
                  >
                    <path d="M4 20H8.2L18.6 9.6C19.4 8.8 19.4 7.5 18.6 6.7L17.3 5.4C16.5 4.6 15.2 4.6 14.4 5.4L4 15.8V20Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                    <path d="M12.9 6.9L17.1 11.1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                </button>
              </div>
              <p>{selectedRecipe.notes || 'Nessuna nota.'}</p>

              <h3>Ingredienti</h3>
              <ul>
                {selectedRecipe.ingredients.map((item) => (
                  <li key={item.id}>
                    {item.ingredient_type} - {item.quantity_numeric ?? item.quantity_text} {item.unit || ''}
                  </li>
                ))}
              </ul>

              <h3>Procedimento</h3>
              <p className="procedure">{selectedRecipe.procedure_text}</p>

              {selectedRecipe.photos.length > 0 && (
                <>
                  <h3 className="photo-title">Foto</h3>
                  <div className="photo-gallery">
                    {selectedRecipe.photos.map((photo) => {
                      const googlePhotosLink = isGooglePhotosShareLink(photo.file_path);

                      return googlePhotosLink ? (
                        <a
                          className="photo-card google-photo-card"
                          key={photo.id}
                          href={photo.file_path}
                          target="_blank"
                          rel="noreferrer"
                          aria-label="Apri album su Google Foto"
                        >
                          <span className="google-photo-icon" aria-hidden="true">◉</span>
                          <strong>Apri album Google Foto</strong>
                          {photo.caption && <span>{photo.caption}</span>}
                        </a>
                      ) : (
                        <button
                          type="button"
                          className="photo-card"
                          key={photo.id}
                          onClick={() => setActivePhoto(photo)}
                          aria-label={`Ingrandisci foto: ${photo.caption || 'ricetta'}`}
                        >
                          <img
                            src={photo.file_path}
                            alt={photo.caption || selectedRecipe.title}
                            loading="lazy"
                            onError={(event) => {
                              event.currentTarget.parentElement?.classList.add('photo-unavailable');
                              event.currentTarget.style.display = 'none';
                            }}
                          />
                          {photo.caption && <span>{photo.caption}</span>}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </article>
          )}
        </section>

        <section className="book-page right-page">
          <input
            id="recipe-photo-input"
            ref={importPhotoInputRef}
            className="visually-hidden-file-input"
            type="file"
            accept="image/*"
            onChange={async (event) => {
              const file = event.target.files?.[0] || null;
              if (!file) {
                return;
              }

              await extractFromPhoto(file);
              event.target.value = '';
            }}
          />

          {extractInfo && <p className="status">{extractInfo}</p>}
          {extractError && <p className="status error">{extractError}</p>}

          <div className="new-recipe-header">
            <h2>{editingRecipeId ? 'Modifica Ricetta' : 'Nuova Ricetta'}</h2>
            <button
              type="button"
              className="upload-recipe-button"
              onClick={handleExtractFromImage}
              disabled={extracting}
            >
              <svg
                className="upload-recipe-icon-svg"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path
                  d="M3 8.5C3 7.11929 4.11929 6 5.5 6H7.34315C7.94675 6 8.5274 5.77282 8.97056 5.36401L9.52944 4.83599C9.9726 4.42718 10.5533 4.2 11.1569 4.2H12.8431C13.4467 4.2 14.0274 4.42718 14.4706 4.83599L15.0294 5.36401C15.4726 5.77282 16.0532 6 16.6569 6H18.5C19.8807 6 21 7.11929 21 8.5V17.5C21 18.8807 19.8807 20 18.5 20H5.5C4.11929 20 3 18.8807 3 17.5V8.5Z"
                  stroke="currentColor"
                  strokeWidth="1.8"
                />
                <circle cx="12" cy="13" r="3.5" stroke="currentColor" strokeWidth="1.8" />
                <circle cx="18" cy="9" r="0.9" fill="currentColor" />
              </svg>
              {extracting ? 'Estrazione...' : 'Carica la ricetta'}
            </button>
          </div>
          <form onSubmit={handleSubmit} className="recipe-form">
            <label className="compact-field">
              <span className="field-name">Titolo</span>
              <input
                required
                value={form.title}
                onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
              />
            </label>

            <label className="compact-field compact-field-top">
              <span className="field-name">Note</span>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(event) => setForm((prev) => ({ ...prev, notes: event.target.value }))}
              />
            </label>

            <label className="compact-field compact-field-top">
              <span className="field-name">Procedimento</span>
              <textarea
                required
                rows={5}
                value={form.procedure_text}
                onChange={(event) => setForm((prev) => ({ ...prev, procedure_text: event.target.value }))}
              />
            </label>

            <div className="ingredients-editor">
              <div className="ingredients-header">
                <h3>Ingredienti</h3>
                <button
                  type="button"
                  className="secondary add-ingredient-icon-button"
                  onClick={addIngredient}
                  aria-label="Aggiungi ingrediente"
                  title="Aggiungi ingrediente"
                >
                  <svg
                    className="add-icon-svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    aria-hidden="true"
                  >
                    <path d="M12 5V19" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                    <path d="M5 12H19" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                  </svg>
                </button>
              </div>

              {form.ingredients.map((ingredient, index) => (
                <div key={index} className="ingredient-card">
                  <input
                    placeholder="Ingrediente"
                    required
                    value={ingredient.ingredient_type}
                    onChange={(event) => updateIngredient(index, 'ingredient_type', event.target.value)}
                  />

                  <div className="quantity-mode">
                    <label>
                      <input
                        type="radio"
                        name={`mode-${index}`}
                        checked={ingredient.quantityMode === 'numeric'}
                        onChange={() => updateIngredient(index, 'quantityMode', 'numeric')}
                      />
                      Numerica
                    </label>
                    <label>
                      <input
                        type="radio"
                        name={`mode-${index}`}
                        checked={ingredient.quantityMode === 'text'}
                        onChange={() => updateIngredient(index, 'quantityMode', 'text')}
                      />
                      Testuale
                    </label>
                  </div>

                  <div className="quantity-unit-row">
                    {ingredient.quantityMode === 'numeric' ? (
                      <input
                        required
                        type="number"
                        step="0.01"
                        placeholder="Quantita"
                        value={ingredient.quantity_numeric}
                        onChange={(event) => updateIngredient(index, 'quantity_numeric', event.target.value)}
                      />
                    ) : (
                      <input
                        required
                        placeholder="Quantita testuale"
                        value={ingredient.quantity_text}
                        onChange={(event) => updateIngredient(index, 'quantity_text', event.target.value)}
                      />
                    )}

                    <input
                      placeholder="Unita (opzionale)"
                      value={ingredient.unit}
                      onChange={(event) => updateIngredient(index, 'unit', event.target.value)}
                    />
                  </div>

                  <input
                    placeholder="Nota ingrediente (opzionale)"
                    value={ingredient.notes}
                    onChange={(event) => updateIngredient(index, 'notes', event.target.value)}
                  />

                  <button
                    type="button"
                    className="ghost remove-icon-button"
                    onClick={() => removeIngredient(index)}
                    aria-label="Rimuovi ingrediente"
                    title="Rimuovi ingrediente"
                  >
                    <svg
                      className="remove-icon-svg"
                      viewBox="0 0 24 24"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      aria-hidden="true"
                    >
                      <path d="M6 6L18 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                      <path d="M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>

            <label className="compact-field compact-field-top">
              <span className="field-name">Foto URL</span>
              <textarea
                rows={3}
                value={form.photoUrls}
                onChange={(event) => setForm((prev) => ({ ...prev, photoUrls: event.target.value }))}
              />
            </label>

            <button
              className="primary save-icon-button"
              disabled={saving}
              type="submit"
              aria-label={saving ? 'Salvataggio in corso' : editingRecipeId ? 'Salva modifiche ricetta' : 'Salva ricetta'}
              title={saving ? 'Salvataggio in corso' : editingRecipeId ? 'Salva modifiche ricetta' : 'Salva ricetta'}
            >
              <svg
                className="save-icon-svg"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path
                  d="M5 3.5H16.8L20.5 7.2V20.5H5V3.5Z"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
                <path d="M8 3.5V9H16V3.5" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                <rect x="8" y="13" width="9" height="5" stroke="currentColor" strokeWidth="1.8" />
              </svg>
            </button>
          </form>
        </section>
      </main>

      {activePhoto && (
        <div
          className="photo-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Foto ingrandita"
          onClick={() => setActivePhoto(null)}
        >
          <button
            type="button"
            className="lightbox-close"
            aria-label="Chiudi foto"
            onClick={() => setActivePhoto(null)}
          >
            ×
          </button>
          <img
            src={activePhoto.file_path}
            alt={activePhoto.caption || activePhoto.file_path}
            onClick={(event) => event.stopPropagation()}
          />
          {activePhoto.caption && <p>{activePhoto.caption}</p>}
        </div>
      )}

      {isAllRecipesModalOpen && (
        <div
          className="all-recipes-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Elenco completo delle ricette"
          onClick={closeAllRecipesModal}
        >
          <section className="all-recipes-modal" onClick={(event) => event.stopPropagation()}>
            <div className="all-recipes-modal-header">
              <h2>Tutte le ricette</h2>
              <button
                type="button"
                className="all-recipes-close"
                onClick={closeAllRecipesModal}
                aria-label="Chiudi elenco ricette"
              >
                ×
              </button>
            </div>

            <form
              className="all-recipes-search-row"
              onSubmit={(event) => {
                event.preventDefault();
                loadAllRecipes(allRecipesSearch);
              }}
            >
              <input
                value={allRecipesSearch}
                onChange={(event) => setAllRecipesSearch(event.target.value)}
                placeholder="Cerca ricetta"
              />
              <button
                type="submit"
                className="secondary modal-search-button"
                aria-label="Cerca ricette"
                title="Cerca ricette"
              >
                <svg
                  className="search-icon-svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.9" />
                  <path d="M16 16L20 20" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
                </svg>
              </button>
            </form>

            {allRecipesLoading && <p className="status">Caricamento ricette...</p>}
            {allRecipesError && <p className="status error">{allRecipesError}</p>}
            {!allRecipesLoading && !allRecipesError && allRecipes.length === 0 && (
              <p className="status">Nessuna ricetta trovata.</p>
            )}

            {!allRecipesLoading && !allRecipesError && allRecipes.length > 0 && (
              <>
                <ul className="all-recipes-list">
                {allRecipesPageItems.map((recipe) => (
                  <li key={recipe.id}>
                    <button
                      type="button"
                      onClick={async () => {
                        await loadRecipeDetail(recipe.id, allRecipes);
                        closeAllRecipesModal();
                      }}
                    >
                      {renderRecipeCardMedia(recipe)}
                      <span>{recipe.title}</span>
                      <small>{formatRecipeDate(recipe.created_at)}</small>
                    </button>
                  </li>
                ))}
                </ul>

                <div className="all-recipes-pagination" aria-label="Paginazione elenco ricette">
                  <button
                    type="button"
                    className="ghost"
                    disabled={allRecipesVisiblePage <= 1}
                    onClick={() => setAllRecipesPage((prev) => Math.max(1, prev - 1))}
                  >
                    Precedente
                  </button>
                  <span>
                    Pagina {allRecipesVisiblePage} di {allRecipesTotalPages}
                  </span>
                  <button
                    type="button"
                    className="ghost"
                    disabled={allRecipesVisiblePage >= allRecipesTotalPages}
                    onClick={() => setAllRecipesPage((prev) => Math.min(allRecipesTotalPages, prev + 1))}
                  >
                    Successiva
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
