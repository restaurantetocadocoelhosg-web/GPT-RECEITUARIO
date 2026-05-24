-- =========================================================
-- RECEITUÁRIOS — Supabase Migration
-- Run this in the Supabase SQL Editor (Studio > SQL Editor)
-- =========================================================

CREATE TABLE IF NOT EXISTS rcv4_users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'operador',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rcv4_dishes (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  emoji TEXT DEFAULT '🍽️',
  photo_url TEXT,
  created_by INTEGER REFERENCES rcv4_users(id),
  updated_by INTEGER REFERENCES rcv4_users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rcv4_recipes (
  id SERIAL PRIMARY KEY,
  dish_id INTEGER NOT NULL UNIQUE REFERENCES rcv4_dishes(id) ON DELETE CASCADE,
  rendimento TEXT,
  tempo_preparo TEXT,
  tempo_forno TEXT,
  custo TEXT,
  modo JSONB DEFAULT '[]',
  observacoes TEXT,
  created_by INTEGER REFERENCES rcv4_users(id),
  updated_by INTEGER REFERENCES rcv4_users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rcv4_ingredients (
  id SERIAL PRIMARY KEY,
  recipe_id INTEGER NOT NULL REFERENCES rcv4_recipes(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  qtd TEXT,
  un TEXT,
  ordem INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS rcv4_activity_log (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES rcv4_users(id),
  user_name TEXT,
  action TEXT NOT NULL,
  target TEXT,
  details TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- =========================================================
-- Create a helper function to allow server.js to run DDL
-- on first boot via the service_role key
-- =========================================================
CREATE OR REPLACE FUNCTION rcv4_run_migration(sql text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  EXECUTE sql;
END;
$$;

-- Revoke access from public, only service_role can call it
REVOKE ALL ON FUNCTION rcv4_run_migration(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION rcv4_run_migration(text) TO service_role;

-- =========================================================
-- Storage bucket (run if not already created)
-- =========================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('receituarios-fotos-v4', 'receituarios-fotos-v4', true)
ON CONFLICT (id) DO NOTHING;


-- Campos avançados da ficha técnica / organizador IA
ALTER TABLE rcv4_recipes ADD COLUMN IF NOT EXISTS descricao TEXT;
ALTER TABLE rcv4_recipes ADD COLUMN IF NOT EXISTS tipo_uso TEXT;
ALTER TABLE rcv4_recipes ADD COLUMN IF NOT EXISTS rendimento_total TEXT;
ALTER TABLE rcv4_recipes ADD COLUMN IF NOT EXISTS peso_porcao TEXT;
ALTER TABLE rcv4_recipes ADD COLUMN IF NOT EXISTS perda_preparo TEXT;
ALTER TABLE rcv4_recipes ADD COLUMN IF NOT EXISTS custo_total TEXT;
ALTER TABLE rcv4_recipes ADD COLUMN IF NOT EXISTS custo_kg TEXT;
ALTER TABLE rcv4_recipes ADD COLUMN IF NOT EXISTS preco_sugerido TEXT;
ALTER TABLE rcv4_recipes ADD COLUMN IF NOT EXISTS margem_lucro TEXT;
ALTER TABLE rcv4_recipes ADD COLUMN IF NOT EXISTS alergenicos TEXT;
ALTER TABLE rcv4_recipes ADD COLUMN IF NOT EXISTS nutricional JSONB DEFAULT '{}'::jsonb;
ALTER TABLE rcv4_recipes ADD COLUMN IF NOT EXISTS claude_review JSONB DEFAULT '{}'::jsonb;
