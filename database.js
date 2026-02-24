// Database Helper - Calls serverless functions (no keys exposed)
export const db = {
  async get(table, query = '') {
    const response = await fetch('/.netlify/functions/supabase', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method: 'GET', table, query })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Database error');
    }
    return response.json();
  },

  async insert(table, data) {
    const response = await fetch('/.netlify/functions/supabase', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method: 'POST', table, data })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Database error');
    }
    return response.json();
  },

  async update(table, query, data) {
    const response = await fetch('/.netlify/functions/supabase', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method: 'PATCH', table, query, data })
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Database error');
    }
    return response.json();
  }
};
