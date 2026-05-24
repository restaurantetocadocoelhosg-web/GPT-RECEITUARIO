const { createClient } = require('@supabase/supabase-js');
const bcrypt = require('bcryptjs');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌ SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY são obrigatórios!');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false },
  db: { schema: 'public' }
});

// ── SEED ADMIN ───────────────────────────────────────
async function seedAdmin() {
  try {
    const { data } = await supabase
      .from('rcv4_users')
      .select('id')
      .eq('username', 'admin')
      .maybeSingle();

    if (data) return; // already exists

    const adminPass = process.env.ADMIN_PASS;
    if (!adminPass) {
      console.warn('⚠️  ADMIN_PASS não definido — seed do admin ignorado.');
      return;
    }
    const hash = bcrypt.hashSync(adminPass, 10);
    const { error } = await supabase.from('rcv4_users').insert({
      name: 'Administrador',
      username: 'admin',
      password: hash,
      role: 'admin',
    });
    if (error) throw error;
    console.log('✅ Admin criado');
  } catch (e) {
    console.warn('⚠️  seedAdmin:', e.message);
  }
}

// ── SEED DISHES ──────────────────────────────────────
async function seedDishes() {
  try {
    const { count } = await supabase
      .from('rcv4_dishes')
      .select('id', { count: 'exact', head: true });

    if (count > 0) return;

    const dishes = [
      // Molhos e Caldos
      { name: 'Molho Madeira', category: 'Molhos e Caldos', emoji: '🫙' },
      { name: 'Molho Branco', category: 'Molhos e Caldos', emoji: '🥛' },
      { name: 'Alho Batido (base)', category: 'Molhos e Caldos', emoji: '🧄' },
      { name: 'Abacaxi em Calda (para Lombo)', category: 'Molhos e Caldos', emoji: '🍍' },
      // Proteína Bovina
      { name: 'Costela Gaúcha', category: 'Proteína Bovina', emoji: '🥩' },
      { name: 'Carne Assada ao Molho Madeira', category: 'Proteína Bovina', emoji: '🥩' },
      { name: 'Picadinho do Zeca', category: 'Proteína Bovina', emoji: '🍲' },
      { name: 'Bife a Rolê', category: 'Proteína Bovina', emoji: '🥩' },
      { name: 'Bife Grelhado Acebolado', category: 'Proteína Bovina', emoji: '🥩' },
      { name: 'Medalhão de Frango', category: 'Proteína Bovina', emoji: '🥩' },
      { name: 'Rabada com Batata e Agrião', category: 'Proteína Bovina', emoji: '🍲' },
      { name: 'Cupim', category: 'Proteína Bovina', emoji: '🥩' },
      // Proteína Ave
      { name: 'Frango Assado', category: 'Proteína Ave', emoji: '🍗' },
      { name: 'Frango Grelhado', category: 'Proteína Ave', emoji: '🍗' },
      { name: 'Filé de Frango à Milanesa', category: 'Proteína Ave', emoji: '🍗' },
      { name: 'Parmegiana de Frango', category: 'Proteína Ave', emoji: '🍗' },
      { name: 'Strogonoff de Frango', category: 'Proteína Ave', emoji: '🍗' },
      { name: 'Frango Ensopado com Quiabo', category: 'Proteína Ave', emoji: '🍗' },
      { name: 'Frango Surprise', category: 'Proteína Ave', emoji: '🍗' },
      { name: 'Frango Assado ao Alho-Poró', category: 'Proteína Ave', emoji: '🍗' },
      { name: 'Fricassê de Frango', category: 'Proteína Ave', emoji: '🍗' },
      { name: 'Panqueca de Frango com Catupiry', category: 'Proteína Ave', emoji: '🥞' },
      // Proteína Suína
      { name: 'Costelinha Suína com Barbecue', category: 'Proteína Suína', emoji: '🍖' },
      { name: 'Costelinha Suína Frita/Ensopada', category: 'Proteína Suína', emoji: '🍖' },
      { name: 'Costela Suína Assada no Limão', category: 'Proteína Suína', emoji: '🍖' },
      { name: 'Pernil Assado ao Molho da Casa', category: 'Proteína Suína', emoji: '🍖' },
      { name: 'Isca de Lombo na Cebola Rocha', category: 'Proteína Suína', emoji: '🍖' },
      { name: 'Linguiça Mineira', category: 'Proteína Suína', emoji: '🌭' },
      { name: 'Linguiça Mineira Acebolada', category: 'Proteína Suína', emoji: '🌭' },
      { name: 'Linguiça Toscana Grelhada', category: 'Proteína Suína', emoji: '🌭' },
      // Peixe / Frutos do Mar
      { name: 'Filé de Peixe à Belle Munière', category: 'Peixe / Frutos do Mar', emoji: '🐟' },
      { name: 'Filé de Peixe à Portuguesa', category: 'Peixe / Frutos do Mar', emoji: '🐟' },
      { name: 'Filé de Peixe à Doré', category: 'Peixe / Frutos do Mar', emoji: '🐟' },
      { name: 'Peixe ao Molho Tártaro', category: 'Peixe / Frutos do Mar', emoji: '🐟' },
      { name: 'Moqueca de Peixe ao Molho Branco', category: 'Peixe / Frutos do Mar', emoji: '🐟' },
      { name: 'Bacalhau a Portuguesa', category: 'Peixe / Frutos do Mar', emoji: '🐟' },
      { name: 'Bacalhau Gratinado', category: 'Peixe / Frutos do Mar', emoji: '🐟' },
      { name: 'Moqueca de Frutos do Mar', category: 'Peixe / Frutos do Mar', emoji: '🦐' },
      { name: 'Camarão na Moranga', category: 'Peixe / Frutos do Mar', emoji: '🦐' },
      { name: 'Camarão a Paulista', category: 'Peixe / Frutos do Mar', emoji: '🦐' },
      { name: 'Chuchu com Camarão', category: 'Peixe / Frutos do Mar', emoji: '🦐' },
      { name: 'Polvo à Lagareiro', category: 'Peixe / Frutos do Mar', emoji: '🐙' },
      { name: 'Risoto de Frutos do Mar', category: 'Peixe / Frutos do Mar', emoji: '🍚' },
      { name: 'Gurjão de Peixe Crocante', category: 'Peixe / Frutos do Mar', emoji: '🐟' },
      // Acompanhamentos
      { name: 'Arroz Branco', category: 'Acompanhamento', emoji: '🍚' },
      { name: 'Arroz Integral', category: 'Acompanhamento', emoji: '🍚' },
      { name: 'Arroz Verde', category: 'Acompanhamento', emoji: '🍚' },
      { name: 'Arroz a Grega', category: 'Acompanhamento', emoji: '🍚' },
      { name: 'Feijão Preto', category: 'Acompanhamento', emoji: '🫘' },
      { name: 'Feijão Carioca / Vermelho', category: 'Acompanhamento', emoji: '🫘' },
      { name: 'Feijão Tropeiro', category: 'Acompanhamento', emoji: '🫘' },
      { name: 'Feijoada', category: 'Acompanhamento', emoji: '🍲' },
      { name: 'Baião de 2', category: 'Acompanhamento', emoji: '🍲' },
      { name: 'Mocotó / Dobradinha', category: 'Acompanhamento', emoji: '🍲' },
      { name: 'Macarrão Espaguete Alho e Óleo', category: 'Acompanhamento', emoji: '🍝' },
      { name: 'Purê de Batata', category: 'Acompanhamento', emoji: '🥔' },
      { name: 'Purê Bicolor', category: 'Acompanhamento', emoji: '🥔' },
      { name: 'Batata Doce Chips', category: 'Acompanhamento', emoji: '🍠' },
      { name: 'Batata Rústica', category: 'Acompanhamento', emoji: '🥔' },
      { name: 'Legumes Salteados', category: 'Acompanhamento', emoji: '🥦' },
      { name: 'Legumes a Vapor', category: 'Acompanhamento', emoji: '🥦' },
      { name: 'Abóbora Refogada', category: 'Acompanhamento', emoji: '🎃' },
      { name: 'Carne Moída Refogada com Quiabo', category: 'Acompanhamento', emoji: '🥬' },
      { name: 'Cuzcuz Marroquino', category: 'Acompanhamento', emoji: '🫙' },
      { name: 'Ovos Poché / Fritos / Gratinados', category: 'Acompanhamento', emoji: '🍳' },
      { name: 'Carne Seca Latilhada', category: 'Acompanhamento', emoji: '🥩' },
      // Quiche / Torta
      { name: 'Torta Trançada de Camarão com Alho-Poró', category: 'Quiche / Torta', emoji: '🥧' },
      { name: 'Quiche de Cebola e Bacon', category: 'Quiche / Torta', emoji: '🥧' },
      { name: 'Quiche', category: 'Quiche / Torta', emoji: '🥧' },
      { name: 'Empadão', category: 'Quiche / Torta', emoji: '🥧' },
      { name: 'Kibe Recheado com Creme de Queijo', category: 'Quiche / Torta', emoji: '🫓' },
      // Massa / Nhoque
      { name: 'Lasanha Bolonhesa', category: 'Massa / Nhoque', emoji: '🍝' },
      { name: 'Lasanha de Queijo e Presunto', category: 'Massa / Nhoque', emoji: '🍝' },
      { name: 'Lasanha (Camarão)', category: 'Massa / Nhoque', emoji: '🍝' },
      { name: 'Canelone / Rondeli', category: 'Massa / Nhoque', emoji: '🍝' },
      { name: 'Nhoque ao Molho Gorgonzola', category: 'Massa / Nhoque', emoji: '🍝' },
      { name: 'Nhoque de Aipim', category: 'Massa / Nhoque', emoji: '🍝' },
      // Salada
      { name: 'Salada Verde (Alface, Rúcula, Agrião)', category: 'Salada', emoji: '🥗' },
      { name: 'Salpicão', category: 'Salada', emoji: '🥗' },
      { name: 'Salada Tropical', category: 'Salada', emoji: '🥗' },
      { name: 'Salada Caesar', category: 'Salada', emoji: '🥗' },
      { name: 'Vinagrete', category: 'Salada', emoji: '🥗' },
      // Sobremesa
      { name: 'Pudim de Leite Condensado', category: 'Sobremesa', emoji: '🍮' },
      { name: 'Mousse de Chocolate', category: 'Sobremesa', emoji: '🍫' },
      { name: 'Mousse de Maracujá', category: 'Sobremesa', emoji: '🍮' },
      { name: 'Bolo de Cenoura', category: 'Sobremesa', emoji: '🍰' },
      { name: 'Bolo de Milho', category: 'Sobremesa', emoji: '🌽' },
      { name: 'Brigadeirão', category: 'Sobremesa', emoji: '🍫' },
      { name: 'Gelatina Colorida', category: 'Sobremesa', emoji: '🟡' },
    ];

    const { error } = await supabase.from('rcv4_dishes').insert(dishes);
    if (error) { console.warn('⚠️  Seed dishes:', error.message); return; }

    // Seed sample recipes
    const sampleRecipes = [
      {
        name: 'Molho Madeira',
        rendimento: '2 L', tempo_preparo: '10 min', tempo_forno: '30 min', custo: '',
        ingredientes: [
          { nome: 'Manteiga', qtd: '100', un: 'g' },
          { nome: 'Farinha de trigo', qtd: '80', un: 'g' },
          { nome: 'Caldo de carne', qtd: '2', un: 'L' },
          { nome: 'Vinho Madeira', qtd: '200', un: 'ml' },
          { nome: 'Champignon fatiado', qtd: '200', un: 'g' },
          { nome: 'Sal e pimenta', qtd: 'a gosto', un: '' },
        ],
        modo: [
          'Derreta a manteiga, acrescente a farinha e mexa até dourar (roux).',
          'Adicione o caldo de carne aos poucos, mexendo sem parar.',
          'Acrescente o vinho Madeira e o champignon.',
          'Cozinhe por 30 min em fogo baixo até engrossar.',
          'Ajuste sal e pimenta.',
        ],
        observacoes: 'Usar vinho madeira de boa qualidade.',
      },
      {
        name: 'Molho Branco',
        rendimento: '1,5 L', tempo_preparo: '5 min', tempo_forno: '15 min', custo: '',
        ingredientes: [
          { nome: 'Manteiga', qtd: '80', un: 'g' },
          { nome: 'Farinha de trigo', qtd: '80', un: 'g' },
          { nome: 'Leite integral', qtd: '1,5', un: 'L' },
          { nome: 'Noz-moscada', qtd: 'a gosto', un: '' },
          { nome: 'Sal', qtd: 'a gosto', un: '' },
        ],
        modo: [
          'Derreta a manteiga em fogo médio.',
          'Adicione a farinha e mexa por 2 minutos.',
          'Acrescente o leite aos poucos, mexendo sempre.',
          'Cozinhe até engrossar. Tempere com noz-moscada e sal.',
        ],
        observacoes: '',
      },
      {
        name: 'Frango Assado',
        rendimento: 'Dia comum: 20 pçs', tempo_preparo: '15 min + 15 min marinada', tempo_forno: '1h a 180–200°C', custo: '',
        ingredientes: [
          { nome: 'Coxa e sobrecoxa', qtd: 'conforme produção', un: '' },
          { nome: 'Água de alho', qtd: '500', un: 'ml' },
          { nome: 'Alho batido', qtd: '2', un: 'col sopa' },
          { nome: 'Colorau', qtd: '50', un: 'g' },
          { nome: 'Caldo de galinha', qtd: '110', un: 'g' },
          { nome: 'Óleo', qtd: '100', un: 'ml' },
        ],
        modo: [
          'Limpar o frango: retirar pezinho e excesso de pele.',
          'Misturar: água de alho, alho batido, colorau, caldo de galinha e óleo.',
          'Colocar o frango na assadeira, despejar o tempero e misturar bem.',
          'Marinar por 15 minutos se possível.',
          'Assar em forno pré-aquecido a 180–200°C por 1 hora até dourar.',
          'Virar na metade do tempo para dourar por igual.',
        ],
        observacoes: '',
      },
      {
        name: 'Arroz Branco',
        rendimento: '4 kg', tempo_preparo: '5 min', tempo_forno: 'Até a água secar', custo: '',
        ingredientes: [
          { nome: 'Arroz', qtd: '4', un: 'kg' },
          { nome: 'Alho batido', qtd: '200', un: 'g' },
          { nome: 'Folhas de louro', qtd: '4', un: 'un' },
          { nome: 'Água', qtd: '10', un: 'L' },
          { nome: 'Sal', qtd: 'a gosto', un: '' },
        ],
        modo: [
          'Tempere a água com alho, louro e sal. Deixe ferver.',
          'Acrescente o arroz.',
          'Aguarde a água secar. Um pouco antes de terminar, retire do fogo.',
          'Escorra em escorredor grande. Abra um buraco no meio para esfriar.',
        ],
        observacoes: '',
      },
      {
        name: 'Pudim de Leite Condensado',
        rendimento: '1 forma grande', tempo_preparo: '15 min', tempo_forno: '40 min banho-maria', custo: '',
        ingredientes: [
          { nome: 'Ovos', qtd: '4', un: 'un' },
          { nome: 'Leite condensado', qtd: '2', un: 'cx' },
          { nome: 'Leite integral (1½ medida da cx)', qtd: '~600', un: 'ml' },
          { nome: 'Açúcar (calda)', qtd: '6', un: 'col sopa' },
        ],
        modo: [
          'Calda: na forma do pudim, derreta o açúcar em fogo médio até caramelizar. Reserve.',
          'Bata ovos, leite condensado e leite no liquidificador.',
          'Despeje na forma sobre a calda.',
          'Tampe com papel-alumínio vedado e asse em banho-maria por 40 min em temperatura baixa.',
          'Retire do forno e leve à geladeira até firmar.',
        ],
        observacoes: 'Sirva bem gelado.',
      },
    ];

    for (const r of sampleRecipes) {
      const { data: dishRow } = await supabase.from('rcv4_dishes').select('id').eq('name', r.name).maybeSingle();
      if (!dishRow) continue;

      const { data: recipeRow, error: recErr } = await supabase
        .from('rcv4_recipes')
        .insert({
          dish_id: dishRow.id,
          rendimento: r.rendimento,
          tempo_preparo: r.tempo_preparo,
          tempo_forno: r.tempo_forno,
          custo: r.custo,
          modo: r.modo,
          observacoes: r.observacoes,
        })
        .select('id')
        .single();

      if (recErr) { console.warn('Seed recipe error:', recErr.message); continue; }

      const ings = r.ingredientes.map((ing, i) => ({
        recipe_id: recipeRow.id,
        nome: ing.nome,
        qtd: ing.qtd,
        un: ing.un,
        ordem: i,
      }));
      await supabase.from('rcv4_ingredients').insert(ings);
    }

    console.log('✅ Dados iniciais inseridos.');
  } catch (e) {
    console.warn('⚠️  seedDishes:', e.message);
  }
}

// ── BOOT ─────────────────────────────────────────────
async function boot() {
  try {
    // Check if tables exist
    const { error } = await supabase.from('rcv4_users').select('id').limit(1);
    if (error && (error.message.includes('relation') || error.message.includes('does not exist') || error.code === 'PGRST200' || error.code === 'PGRST205')) {
      console.error('\n❌ Tabelas do Receituário não encontradas no Supabase!');
      console.error('   Execute o arquivo setup.sql no Supabase SQL Editor antes de iniciar o servidor.');
      console.error('   URL: https://supabase.com/dashboard/project/zuwdgyvbuaocbzckhhlm/sql/new\n');
      process.exit(1);
    }

    await seedAdmin();
    await seedDishes();
    console.log('✅ Banco Supabase pronto.');
  } catch (e) {
    console.error('❌ Erro na inicialização do banco:', e.message);
    process.exit(1);
  }
}

boot();

module.exports = { supabase };
