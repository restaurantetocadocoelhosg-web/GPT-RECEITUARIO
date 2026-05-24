const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const { supabase } = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) { console.error('❌ JWT_SECRET é obrigatório!'); process.exit(1); }

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://zuwdgyvbuaocbzckhhlm.supabase.co';
const STORAGE_BUCKET = 'receituarios-fotos-v4';
const APP_URL = process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : `http://localhost:${PORT}`;

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 }, fileFilter: (_, file, cb) => { const ok = /jpeg|jpg|png|webp/.test(file.mimetype); cb(ok ? null : new Error('Apenas imagens JPG/PNG/WEBP'), ok); } });

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function auth(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Não autorizado' });
  try { req.user = jwt.verify(token, JWT_SECRET); next(); } catch { res.status(401).json({ error: 'Token inválido' }); }
}
function adminOnly(req, res, next) { if (req.user.role !== 'admin') return res.status(403).json({ error: 'Acesso restrito ao admin' }); next(); }
function canEdit(req, res, next) { if (!['admin', 'gerente'].includes(req.user.role)) return res.status(403).json({ error: 'Sem permissão para editar' }); next(); }
async function logActivity(userId, userName, action, target, details) { await supabase.from('rcv4_activity_log').insert({ user_id: userId, user_name: userName, action, target: target || null, details: details || null }); }


const EXTRA_RECIPE_FIELDS = [
  'descricao','tipo_uso','rendimento_total','peso_porcao','perda_preparo','custo_total','custo_kg','preco_sugerido','margem_lucro','alergenicos','nutricional','claude_review'
];
function pickRecipeExtras(body) {
  const out = {};
  for (const f of EXTRA_RECIPE_FIELDS) {
    if (body[f] !== undefined) out[f] = body[f] === '' ? null : body[f];
  }
  return out;
}
function normalizeMoney(v) {
  if (v === null || v === undefined) return null;
  const n = Number(String(v).replace(/[^0-9,.-]/g,'').replace('.', '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}
function localRecipeReview(dish, recipe) {
  const issues = [];
  const suggestions = [];
  const ingredientes = recipe.ingredientes || [];
  const modo = recipe.modo || [];
  if (!recipe.descricao) suggestions.push('Criar uma descrição curta e bonita para cardápio/plaquinha.');
  if (!recipe.tipo_uso) suggestions.push('Definir onde este prato será usado: buffet, marmita, evento, rodízio ou sobremesa.');
  if (!recipe.rendimento && !recipe.rendimento_total) issues.push('Rendimento não informado. Sem isso fica difícil calcular produção e compras.');
  if (!recipe.peso_porcao) suggestions.push('Informar peso por porção, principalmente para marmitas e eventos.');
  if (!ingredientes.length) issues.push('Lista de ingredientes vazia.');
  ingredientes.forEach((i, idx) => {
    if (!i.nome) issues.push(`Ingrediente ${idx + 1} sem nome.`);
    if (!i.qtd) suggestions.push(`Ingrediente "${i.nome || idx + 1}" sem quantidade.`);
    if (!i.un) suggestions.push(`Ingrediente "${i.nome || idx + 1}" sem unidade.`);
  });
  if (!modo.length) issues.push('Modo de preparo vazio.');
  if (modo.length && modo.some(p => p.length < 12)) suggestions.push('Alguns passos estão muito curtos; detalhe melhor para padronizar a equipe.');
  if (!recipe.custo && !recipe.custo_total) suggestions.push('Cadastrar custo para permitir ficha técnica completa.');
  if (!recipe.alergenicos) suggestions.push('Marcar alergênicos importantes: glúten, leite, ovo, soja, peixe, camarão etc.');
  const score = Math.max(0, 100 - issues.length * 18 - suggestions.length * 6);
  return {
    provider: 'organizador_local',
    model: process.env.CLAUDE_MODEL || 'claude-sonnet-configuravel',
    score,
    status: issues.length ? 'precisa_ajuste' : (suggestions.length ? 'bom_com_sugestoes' : 'organizado'),
    resumo: issues.length ? 'A receita tem pontos obrigatórios faltando.' : 'A receita está organizada para uso na cozinha.',
    problemas: issues,
    sugestoes: suggestions,
    checklist: {
      nome: !!dish?.name,
      categoria: !!dish?.category,
      descricao: !!recipe.descricao,
      ingredientes: ingredientes.length > 0,
      quantidades: ingredientes.every(i => i.nome && i.qtd),
      preparo: modo.length > 0,
      rendimento: !!(recipe.rendimento || recipe.rendimento_total),
      custo: !!(recipe.custo || recipe.custo_total),
      alergenicos: !!recipe.alergenicos,
    },
    reviewed_at: new Date().toISOString()
  };
}
async function claudeReview(dish, recipe) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return localRecipeReview(dish, recipe);
  const model = process.env.CLAUDE_MODEL || 'claude-sonnet-4-20250514';
  const prompt = `Você é o Organizador do Receituário Toca do Coelho. Revise a ficha técnica culinária abaixo e responda SOMENTE em JSON válido com: score 0-100, status, resumo, problemas[], sugestoes[], checklist{}.
Prato: ${dish?.name || ''}
Categoria: ${dish?.category || ''}
Receita JSON: ${JSON.stringify(recipe).slice(0, 12000)}`;
  try {
    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': process.env.ANTHROPIC_VERSION || '2023-06-01'
      },
      body: JSON.stringify({ model, max_tokens: 1200, temperature: 0.2, messages: [{ role: 'user', content: prompt }] })
    });
    if (!resp.ok) throw new Error(`Claude retornou HTTP ${resp.status}`);
    const data = await resp.json();
    const text = data.content?.map(c => c.text || '').join('\n').trim() || '{}';
    const jsonText = text.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/,'').trim();
    const parsed = JSON.parse(jsonText);
    return { provider: 'claude', model, reviewed_at: new Date().toISOString(), ...parsed };
  } catch (e) {
    const local = localRecipeReview(dish, recipe);
    local.provider = 'organizador_local_fallback';
    local.erro_claude = e.message;
    return local;
  }
}

setInterval(() => { const http = require('http'); const https = require('https'); const client = APP_URL.startsWith('https') ? https : http; client.get(`${APP_URL}/api/ping`, () => {}).on('error', () => {}); }, 14 * 60 * 1000);

app.get('/api/ping', (_, res) => res.json({ ok: true, ts: Date.now() }));

app.get('/api/sync', auth, async (req, res) => {
  try {
    const since = req.query.since || '2000-01-01';
    const serverNow = new Date().toISOString();
    const [{ data: d1 }, { data: d2 }, { data: d3 }] = await Promise.all([
      supabase.from('rcv4_dishes').select('updated_at').order('updated_at', { ascending: false }).limit(1),
      supabase.from('rcv4_recipes').select('updated_at').order('updated_at', { ascending: false }).limit(1),
      supabase.from('rcv4_activity_log').select('created_at').order('created_at', { ascending: false }).limit(1),
    ]);
    const candidates = [d1?.[0]?.updated_at, d2?.[0]?.updated_at, d3?.[0]?.created_at].filter(Boolean).sort();
    const latest = candidates[candidates.length - 1] || since;
    res.json({ needsRefresh: latest > since, latest, serverNow });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Dados incompletos' });
    const { data: user } = await supabase.from('rcv4_users').select('*').eq('username', username.trim().toLowerCase()).maybeSingle();
    if (!user || !bcrypt.compareSync(password, user.password)) return res.status(401).json({ error: 'Usuário ou senha inválidos' });
    const token = jwt.sign({ id: user.id, name: user.name, username: user.username, role: user.role }, JWT_SECRET, { expiresIn: '30d' });
    await logActivity(user.id, user.name, 'login', null, null);
    res.json({ token, user: { id: user.id, name: user.name, username: user.username, role: user.role } });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/auth/me', auth, async (req, res) => {
  try { const { data: user } = await supabase.from('rcv4_users').select('id, name, username, role, created_at').eq('id', req.user.id).single(); res.json(user); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/users', auth, adminOnly, async (_, res) => {
  try { const { data, error } = await supabase.from('rcv4_users').select('id, name, username, role, created_at').order('id'); if (error) throw error; res.json(data); }
  catch (e) { res.status(500).json({ error: e.message }); }
});
app.post('/api/users', auth, adminOnly, async (req, res) => {
  try {
    const { name, username, password, role } = req.body;
    if (!name || !username || !password) return res.status(400).json({ error: 'Preencha todos os campos' });
    if (!['admin', 'gerente', 'operador'].includes(role)) return res.status(400).json({ error: 'Perfil inválido' });
    const hash = bcrypt.hashSync(password, 10);
    const { data, error } = await supabase.from('rcv4_users').insert({ name: name.trim(), username: username.trim().toLowerCase(), password: hash, role }).select('id, name, username, role').single();
    if (error) { if (error.code === '23505') return res.status(409).json({ error: 'Usuário já existe' }); throw error; }
    await logActivity(req.user.id, req.user.name, 'criar_usuario', name, `Perfil: ${role}`);
    res.json(data);
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.put('/api/users/:id', auth, adminOnly, async (req, res) => {
  try {
    const { name, password, role } = req.body;
    const { data: user } = await supabase.from('rcv4_users').select('*').eq('id', req.params.id).single();
    if (!user) return res.status(404).json({ error: 'Usuário não encontrado' });
    const updates = { name: name || user.name, role: role || user.role, password: password ? bcrypt.hashSync(password, 10) : user.password };
    const { error } = await supabase.from('rcv4_users').update(updates).eq('id', user.id);
    if (error) throw error;
    await logActivity(req.user.id, req.user.name, 'editar_usuario', updates.name, null);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.delete('/api/users/:id', auth, adminOnly, async (req, res) => {
  try {
    if (parseInt(req.params.id) === req.user.id) return res.status(400).json({ error: 'Não pode excluir a si mesmo' });
    const { data: user } = await supabase.from('rcv4_users').select('name').eq('id', req.params.id).maybeSingle();
    const { error } = await supabase.from('rcv4_users').delete().eq('id', req.params.id);
    if (error) throw error;
    await logActivity(req.user.id, req.user.name, 'excluir_usuario', user?.name, null);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/dishes', auth, async (_, res) => {
  try {
    const [
      { data: dishesData, error: dishErr },
      { data: recipesData, error: recErr }
    ] = await Promise.all([
      supabase.from('rcv4_dishes').select('*').order('category').order('name'),
      supabase.from('rcv4_recipes').select('dish_id, id, updated_at, created_at')
    ]);
    if (dishErr) throw dishErr;
    if (recErr) throw recErr;
    const recipeMap = new Map((recipesData || []).map(r => [r.dish_id, r]));
    const dishes = dishesData.map(d => {
      const recipe = recipeMap.get(d.id);
      return { ...d, created_by_name: null, updated_by_name: null, has_recipe: recipe ? 1 : 0, recipe_updated_at: recipe?.updated_at || null, recipe_created_at: recipe?.created_at || null, recipe_author_name: null, recipe_updater_name: null };
    });
    res.json(dishes);
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.get('/api/dishes/:id', auth, async (req, res) => {
  try {
    const { data: dish, error: dErr } = await supabase.from('rcv4_dishes').select(`*, created_by_user:rcv4_users!rcv4_dishes_created_by_fkey(name), updated_by_user:rcv4_users!rcv4_dishes_updated_by_fkey(name)`).eq('id', req.params.id).maybeSingle();
    if (dErr) throw dErr;
    if (!dish) return res.status(404).json({ error: 'Prato não encontrado' });
    const dishOut = { ...dish, created_by_name: dish.created_by_user?.name || null, updated_by_name: dish.updated_by_user?.name || null, created_by_user: undefined, updated_by_user: undefined };
    const { data: recipe, error: rErr } = await supabase.from('rcv4_recipes').select(`*, created_by_user:rcv4_users!rcv4_recipes_created_by_fkey(name), updated_by_user:rcv4_users!rcv4_recipes_updated_by_fkey(name), rcv4_ingredients(*)`).eq('dish_id', dish.id).maybeSingle();
    if (rErr) throw rErr;
    let recipeOut = null;
    if (recipe) {
      recipeOut = { ...recipe, modo: Array.isArray(recipe.modo) ? recipe.modo : (JSON.parse(recipe.modo || '[]')), ingredientes: (recipe.rcv4_ingredients || []).sort((a, b) => a.ordem - b.ordem), created_by_name: recipe.created_by_user?.name || null, updated_by_name: recipe.updated_by_user?.name || null, created_by_user: undefined, updated_by_user: undefined, rcv4_ingredients: undefined };
    }
    res.json({ ...dishOut, recipe: recipeOut });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.post('/api/dishes', auth, canEdit, async (req, res) => {
  try {
    const { name, category, emoji } = req.body;
    if (!name || !category) return res.status(400).json({ error: 'Nome e categoria obrigatórios' });
    const { data, error } = await supabase.from('rcv4_dishes').insert({ name: name.trim(), category: category.trim(), emoji: emoji || '🍽️', created_by: req.user.id, updated_by: req.user.id }).select('id, name, category, emoji').single();
    if (error) throw error;
    await logActivity(req.user.id, req.user.name, 'criar_prato', name.trim(), `Categoria: ${category}`);
    res.json(data);
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.put('/api/dishes/:id', auth, canEdit, async (req, res) => {
  try {
    const { name, category, emoji } = req.body;
    const updates = { updated_by: req.user.id, updated_at: new Date().toISOString() };
    if (name !== undefined) updates.name = name;
    if (category !== undefined) updates.category = category;
    if (emoji !== undefined) updates.emoji = emoji;
    const { error } = await supabase.from('rcv4_dishes').update(updates).eq('id', req.params.id);
    if (error) throw error;
    await logActivity(req.user.id, req.user.name, 'editar_prato', name || '(prato)', null);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.delete('/api/dishes/:id', auth, canEdit, async (req, res) => {
  try {
    const { data: dish } = await supabase.from('rcv4_dishes').select('*').eq('id', req.params.id).maybeSingle();
    if (!dish) return res.status(404).json({ error: 'Prato não encontrado' });
    if (dish.photo_url) await supabase.storage.from(STORAGE_BUCKET).remove([`dishes/${dish.id}/`]);
    const { error } = await supabase.from('rcv4_dishes').delete().eq('id', req.params.id);
    if (error) throw error;
    await logActivity(req.user.id, req.user.name, 'excluir_prato', dish.name, null);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.post('/api/dishes/:id/photo', auth, canEdit, upload.single('photo'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Nenhuma foto enviada' });
    const { data: dish } = await supabase.from('rcv4_dishes').select('*').eq('id', req.params.id).maybeSingle();
    if (!dish) return res.status(404).json({ error: 'Prato não encontrado' });
    if (dish.photo_url) { const oldPath = dish.photo_url.replace(`${SUPABASE_URL}/storage/v1/object/public/${STORAGE_BUCKET}/`, ''); await supabase.storage.from(STORAGE_BUCKET).remove([oldPath]); }
    const ext = path.extname(req.file.originalname).toLowerCase() || '.jpg';
    const storagePath = `dishes/${dish.id}/dish_${Date.now()}${ext}`;
    const { error: uploadErr } = await supabase.storage.from(STORAGE_BUCKET).upload(storagePath, req.file.buffer, { contentType: req.file.mimetype, upsert: true });
    if (uploadErr) throw uploadErr;
    const photoUrl = `${SUPABASE_URL}/storage/v1/object/public/${STORAGE_BUCKET}/${storagePath}`;
    const { error: updateErr } = await supabase.from('rcv4_dishes').update({ photo_url: photoUrl, updated_by: req.user.id, updated_at: new Date().toISOString() }).eq('id', dish.id);
    if (updateErr) throw updateErr;
    await logActivity(req.user.id, req.user.name, 'foto_prato', dish.name, 'Upload de foto');
    res.json({ photo_url: photoUrl });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.delete('/api/dishes/:id/photo', auth, canEdit, async (req, res) => {
  try {
    const { data: dish } = await supabase.from('rcv4_dishes').select('*').eq('id', req.params.id).maybeSingle();
    if (dish?.photo_url) {
      const storagePath = dish.photo_url.replace(`${SUPABASE_URL}/storage/v1/object/public/${STORAGE_BUCKET}/`, '');
      await supabase.storage.from(STORAGE_BUCKET).remove([storagePath]);
      await supabase.from('rcv4_dishes').update({ photo_url: null, updated_by: req.user.id, updated_at: new Date().toISOString() }).eq('id', dish.id);
      await logActivity(req.user.id, req.user.name, 'remover_foto', dish.name, null);
    }
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.post('/api/dishes/:id/recipe', auth, canEdit, async (req, res) => {
  try {
    const { rendimento, tempo_preparo, tempo_forno, custo, ingredientes, modo, observacoes } = req.body;
    const extras = pickRecipeExtras(req.body);
    const dishId = parseInt(req.params.id);
    const { data: dishRow } = await supabase.from('rcv4_dishes').select('name').eq('id', dishId).maybeSingle();
    const dishName = dishRow?.name || '';
    const { data: existing } = await supabase.from('rcv4_recipes').select('id').eq('dish_id', dishId).maybeSingle();
    let recipeId;
    const ingCount = (ingredientes || []).filter(i => i.nome?.trim()).length;
    if (existing) {
      const { error } = await supabase.from('rcv4_recipes').update({ rendimento, tempo_preparo, tempo_forno, custo, modo: modo || [], observacoes, ...extras, updated_by: req.user.id, updated_at: new Date().toISOString() }).eq('id', existing.id);
      if (error) throw error;
      recipeId = existing.id;
      await supabase.from('rcv4_ingredients').delete().eq('recipe_id', recipeId);
      await logActivity(req.user.id, req.user.name, 'editar_receita', dishName, `${ingCount} ingrediente(s) · ${(modo || []).length} passo(s)`);
    } else {
      const { data: newRecipe, error } = await supabase.from('rcv4_recipes').insert({ dish_id: dishId, rendimento, tempo_preparo, tempo_forno, custo, modo: modo || [], observacoes, ...extras, created_by: req.user.id, updated_by: req.user.id }).select('id').single();
      if (error) throw error;
      recipeId = newRecipe.id;
      await logActivity(req.user.id, req.user.name, 'criar_receita', dishName, `${ingCount} ingrediente(s) · ${(modo || []).length} passo(s)`);
    }
    const ings = (ingredientes || []).filter(i => i.nome?.trim()).map((ing, i) => ({ recipe_id: recipeId, nome: ing.nome.trim(), qtd: ing.qtd || '', un: ing.un || '', ordem: i }));
    if (ings.length > 0) { const { error } = await supabase.from('rcv4_ingredients').insert(ings); if (error) throw error; }
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.delete('/api/dishes/:id/recipe', auth, canEdit, async (req, res) => {
  try {
    const { data: dishRow } = await supabase.from('rcv4_dishes').select('name').eq('id', req.params.id).maybeSingle();
    const dishName = dishRow?.name || '';
    const { data: recipe } = await supabase.from('rcv4_recipes').select('id').eq('dish_id', req.params.id).maybeSingle();
    if (recipe) { const { error } = await supabase.from('rcv4_recipes').delete().eq('id', recipe.id); if (error) throw error; await logActivity(req.user.id, req.user.name, 'excluir_receita', dishName, null); }
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.get('/api/search/ingredients', auth, async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q) return res.json([]);
    const { data, error } = await supabase.from('rcv4_ingredients').select(`nome, rcv4_recipes!inner(id, rcv4_dishes!inner(id, name, category, emoji, photo_url))`).ilike('nome', `%${q}%`);
    if (error) throw error;
    const seen = new Set(); const results = [];
    for (const ing of data || []) {
      const dish = ing.rcv4_recipes?.rcv4_dishes;
      if (!dish || seen.has(dish.id)) continue;
      seen.add(dish.id);
      results.push({ id: dish.id, name: dish.name, category: dish.category, emoji: dish.emoji, photo_url: dish.photo_url, ingredient_match: ing.nome, has_recipe: 1 });
    }
    results.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
    res.json(results);
  } catch (e) { res.status(500).json({ error: e.message }); }
});


app.get('/api/admin/backup/download', auth, adminOnly, async (req, res) => {
  try {
    const tables = ['rcv4_users','rcv4_dishes','rcv4_recipes','rcv4_ingredients','rcv4_activity_log'];
    const out = { exported_at: new Date().toISOString(), app: 'Receituário Toca do Coelho', tables: {} };
    for (const t of tables) {
      const { data, error } = await supabase.from(t).select('*');
      if (error) throw error;
      out.tables[t] = data || [];
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="backup-receituario-toca-${new Date().toISOString().slice(0,10)}.json"`);
    res.send(JSON.stringify(out, null, 2));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/admin/backup/list', auth, adminOnly, async (req, res) => {
  res.json([]);
});

app.get('/api/admin/backup/download/:filename', auth, adminOnly, async (req, res) => {
  res.status(404).json({ error: 'Backup automático não configurado neste ambiente. Use Baixar Backup Agora.' });
});

app.post('/api/dishes/:id/review', auth, canEdit, async (req, res) => {
  try {
    const dishId = parseInt(req.params.id);
    const { data: dish, error: dErr } = await supabase.from('rcv4_dishes').select('*').eq('id', dishId).maybeSingle();
    if (dErr) throw dErr;
    if (!dish) return res.status(404).json({ error: 'Prato não encontrado' });
    const { data: recipe, error: rErr } = await supabase.from('rcv4_recipes').select('*, rcv4_ingredients(*)').eq('dish_id', dishId).maybeSingle();
    if (rErr) throw rErr;
    if (!recipe) return res.status(400).json({ error: 'Crie a receita antes de revisar' });
    const payload = { ...recipe, ingredientes: (recipe.rcv4_ingredients || []).sort((a,b) => a.ordem - b.ordem), rcv4_ingredients: undefined };
    const review = await claudeReview(dish, payload);
    const { error: upErr } = await supabase.from('rcv4_recipes').update({ claude_review: review, updated_by: req.user.id, updated_at: new Date().toISOString() }).eq('id', recipe.id);
    if (upErr) throw upErr;
    await logActivity(req.user.id, req.user.name, 'revisar_receita_ia', dish.name, `${review.provider || 'organizador'} · score ${review.score ?? '—'}`);
    res.json(review);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/organizer/status', auth, async (req, res) => {
  res.json({
    claude_enabled: !!process.env.ANTHROPIC_API_KEY,
    model: process.env.CLAUDE_MODEL || 'claude-sonnet-4-20250514',
    fallback: 'organizador_local'
  });
});

app.get('/api/activity', auth, async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const { data, error } = await supabase.from('rcv4_activity_log').select('*').order('created_at', { ascending: false }).limit(limit);
    if (error) throw error;
    res.json(data);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('*', (_, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.listen(PORT, () => console.log(`🐰 Receituário Toca rodando na porta ${PORT}`));
