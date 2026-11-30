async function http(path, options = {}) {
  const headers = {
    ...(options.headers || {})
  };

  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(path, {
    headers,
    ...options
  });

  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  let payload = null;
  let rawText = '';

  if (isJson) {
    payload = await response.json();
  } else {
    rawText = await response.text();
  }

  if (!response.ok) {
    throw new Error(payload?.error || rawText || `Errore HTTP ${response.status}`);
  }

  return payload;
}

export function fetchRecipes(query = '') {
  const params = new URLSearchParams();
  if (query.trim()) {
    params.set('q', query.trim());
  }

  const suffix = params.toString() ? `?${params.toString()}` : '';
  return http(`/api/recipes${suffix}`);
}

export function fetchRecipeById(id) {
  return http(`/api/recipes/${id}`);
}

export function createRecipe(recipe) {
  return http('/api/recipes', {
    method: 'POST',
    body: JSON.stringify(recipe)
  });
}

export function updateRecipe(id, recipe) {
  return http(`/api/recipes/${id}`, {
    method: 'PUT',
    body: JSON.stringify(recipe)
  });
}

export function extractRecipeFromPhoto(file) {
  const formData = new FormData();
  formData.append('photo', file);

  return http('/api/recipes/extract-from-photo', {
    method: 'POST',
    body: formData
  });
}
