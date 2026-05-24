// Migration script for GitHub Actions
// Creates Supabase tables and helper function

const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('ERROR: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false }
});

// Step 1: Create the rc_run_migration helper function via the admin endpoint
// Step 2: Use it to create all tables

async function main() {
  console.log('Running Supabase migration...');
  console.log('Supabase URL:', SUPABASE_URL);

  // First check if rc_run_migration already exists
  const { data: existingFn } = await supabase.rpc('rc_run_migration', { sql: 'SELECT 1' });

  if (existingFn !== null) {
    console.log('rc_run_migration function exists. Creating tables...');
    await createTables();
    return;
  }

  console.log('rc_run_migration function not found.');
  console.log('Please run setup.sql in the Supabase SQL Editor first.');
  console.log('Then re-run this migration or restart the server.');
  process.exit(1);
}

async function createTables() {
  const tables = [
    `CREATE TABLE IF NOT EXISTS rc_users (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'operador',
      created_at TIMESTAMPTZ DEFAULT NOW()
    )`,
    `CREATE TABLE IF NOT EXISTS rc_dishes (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      emoji TEXT DEFAULT '🍽️',
      photo_url TEXT,
      created_by INTEGER REFERENCES rc_users(id),
      updated_by INTEGER REFERENCES rc_users(id),
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )`,
    `CREATE TABLE IF NOT EXISTS rc_recipes (
      id SERIAL PRIMARY KEY,
      dish_id INTEGER NOT NULL UNIQUE REFERENCES rc_dishes(id) ON DELETE CASCADE,
      rendimento TEXT,
      tempo_preparo TEXT,
      tempo_forno TEXT,
      custo TEXT,
      modo JSONB DEFAULT '[]',
      observacoes TEXT,
      created_by INTEGER REFERENCES rc_users(id),
      updated_by INTEGER REFERENCES rc_users(id),
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )`,
    `CREATE TABLE IF NOT EXISTS rc_ingredients (
      id SERIAL PRIMARY KEY,
      recipe_id INTEGER NOT NULL REFERENCES rc_recipes(id) ON DELETE CASCADE,
      nome TEXT NOT NULL,
      qtd TEXT,
      un TEXT,
      ordem INTEGER DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS rc_activity_log (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES rc_users(id),
      user_name TEXT,
      action TEXT NOT NULL,
      target TEXT,
      details TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )`,
    `ALTER TABLE rc_recipes ADD COLUMN IF NOT EXISTS descricao TEXT`,
    `ALTER TABLE rc_recipes ADD COLUMN IF NOT EXISTS tipo_uso TEXT`,
    `ALTER TABLE rc_recipes ADD COLUMN IF NOT EXISTS rendimento_total TEXT`,
    `ALTER TABLE rc_recipes ADD COLUMN IF NOT EXISTS peso_porcao TEXT`,
    `ALTER TABLE rc_recipes ADD COLUMN IF NOT EXISTS perda_preparo TEXT`,
    `ALTER TABLE rc_recipes ADD COLUMN IF NOT EXISTS custo_total TEXT`,
    `ALTER TABLE rc_recipes ADD COLUMN IF NOT EXISTS custo_kg TEXT`,
    `ALTER TABLE rc_recipes ADD COLUMN IF NOT EXISTS preco_sugerido TEXT`,
    `ALTER TABLE rc_recipes ADD COLUMN IF NOT EXISTS margem_lucro TEXT`,
    `ALTER TABLE rc_recipes ADD COLUMN IF NOT EXISTS alergenicos TEXT`,
    `ALTER TABLE rc_recipes ADD COLUMN IF NOT EXISTS nutricional JSONB DEFAULT '{}'::jsonb`,
    `ALTER TABLE rc_recipes ADD COLUMN IF NOT EXISTS claude_review JSONB DEFAULT '{}'::jsonb`,
  ];

  for (const sql of tables) {
    const { error } = await supabase.rpc('rc_run_migration', { sql });
    if (error && !error.message.includes('already exists')) {
      console.error('Migration error:', error.message);
      process.exit(1);
    }
    console.log('OK:', sql.trim().split('\n')[0].trim());
  }

  console.log('Migration complete!');
}

main().catch(e => {
  console.error('Fatal error:', e.message);
  process.exit(1);
});
