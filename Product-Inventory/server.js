const express = require('express');
const path = require('path');
const crypto = require('crypto');
const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── DATA STORE ───────────────────────────────────────────────────────────────

let teams = [
  { id: 1, name: 'Administradores', role: 'admin' },
  { id: 2, name: 'Editores', role: 'editor' },
  { id: 3, name: 'Visualizadores', role: 'viewer' },
];
let nextTeamId = 4;

let users = [
  { id: 1, name: 'Admin', email: 'email@gmail.com', password: '123456', role: 'admin', teamId: 1 },
];
let nextUserId = 2;

let categories = [
  { id: 1, name: 'Eletrônicos', parentId: null, description: 'Produtos eletrônicos em geral' },
  { id: 2, name: 'Computadores', parentId: 1, description: 'Notebooks, desktops e acessórios' },
  { id: 3, name: 'Periféricos', parentId: 1, description: 'Mouse, teclado e outros periféricos' },
  { id: 4, name: 'Móveis', parentId: null, description: 'Móveis de escritório' },
  { id: 5, name: 'Cadeiras', parentId: 4, description: 'Cadeiras e bancos' },
  { id: 6, name: 'Mesas', parentId: 4, description: 'Mesas e bancadas' },
  { id: 7, name: 'Papelaria', parentId: null, description: 'Artigos de papelaria e escritório' },
];
let nextCategoryId = 8;

let products = [
  { id: 1, code: 'ELE001', name: 'Laptop Pro 15"', categoryId: 2, price: 1299.99, status: 'active', quantity: 15, description: 'Laptop profissional com processador Intel Core i7, 16GB RAM e SSD 512GB', unit: 'unidade', createdAt: new Date().toISOString() },
  { id: 2, code: 'ELE002', name: 'Mouse Sem Fio', categoryId: 3, price: 29.99, status: 'active', quantity: 42, description: 'Mouse wireless ergonômico com receptor USB nano', unit: 'unidade', createdAt: new Date().toISOString() },
  { id: 3, code: 'ELE003', name: 'Hub USB-C', categoryId: 3, price: 49.99, status: 'active', quantity: 28, description: 'Hub multifunção com 7 portas USB-C e HDMI', unit: 'unidade', createdAt: new Date().toISOString() },
  { id: 4, code: 'MOV001', name: 'Cadeira Ergonômica', categoryId: 5, price: 349.99, status: 'active', quantity: 7, description: 'Cadeira com suporte lombar ajustável e apoio de braços', unit: 'unidade', createdAt: new Date().toISOString() },
  { id: 5, code: 'MOV002', name: 'Mesa Standing', categoryId: 6, price: 599.99, status: 'active', quantity: 3, description: 'Mesa com altura ajustável para trabalho em pé ou sentado', unit: 'unidade', createdAt: new Date().toISOString() },
  { id: 6, code: 'PAP001', name: 'Caderno A4', categoryId: 7, price: 4.99, status: 'active', quantity: 150, description: 'Caderno pautado A4 com 200 folhas, capa dura', unit: 'pacote', createdAt: new Date().toISOString() },
  { id: 7, code: 'PAP002', name: 'Canetas Esferográficas', categoryId: 7, price: 8.99, status: 'inactive', quantity: 0, description: 'Pacote com 10 canetas esferográficas azuis de ponta média', unit: 'pacote', createdAt: new Date().toISOString() },
];
let nextProductId = 8;

let stockMovements = [];
let nextMovementId = 1;

let settings = {
  minStockThreshold: 5,
  currency: 'R$',
  companyName: 'Minha Empresa',
};

// ─── AUTH ─────────────────────────────────────────────────────────────────────

const sessions = new Map();

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

function authMiddleware(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Não autenticado' });
  }
  const token = auth.slice(7);
  const session = sessions.get(token);
  if (!session) return res.status(401).json({ error: 'Sessão inválida' });
  const user = users.find(u => u.id === session.userId);
  if (!user) return res.status(401).json({ error: 'Usuário não encontrado' });
  req.user = user;
  req.token = token;
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }
    next();
  };
}

function safeUser(u) {
  const { password, ...rest } = u;
  return rest;
}

// ─── AUTH ROUTES ──────────────────────────────────────────────────────────────

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  const user = users.find(u => u.email === email && u.password === password);
  if (!user) return res.status(401).json({ error: 'Email ou senha incorretos' });
  const token = generateToken();
  sessions.set(token, { userId: user.id, createdAt: new Date() });
  res.json({ token, user: safeUser(user) });
});

app.post('/api/auth/logout', authMiddleware, (req, res) => {
  sessions.delete(req.token);
  res.json({ message: 'Logout realizado' });
});

app.get('/api/auth/me', authMiddleware, (req, res) => {
  res.json(safeUser(req.user));
});

// ─── TEAMS ────────────────────────────────────────────────────────────────────

app.get('/api/teams', authMiddleware, (req, res) => {
  res.json(teams);
});

app.post('/api/teams', authMiddleware, requireRole('admin'), (req, res) => {
  const { name, role } = req.body;
  if (!name || !role) return res.status(400).json({ error: 'Nome e perfil são obrigatórios' });
  if (!['admin', 'editor', 'viewer'].includes(role)) return res.status(400).json({ error: 'Perfil inválido' });
  const team = { id: nextTeamId++, name, role };
  teams.push(team);
  res.status(201).json(team);
});

app.put('/api/teams/:id', authMiddleware, requireRole('admin'), (req, res) => {
  const idx = teams.findIndex(t => t.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'Equipe não encontrada' });
  const { name, role } = req.body;
  if (!name || !role) return res.status(400).json({ error: 'Nome e perfil são obrigatórios' });
  if (!['admin', 'editor', 'viewer'].includes(role)) return res.status(400).json({ error: 'Perfil inválido' });
  teams[idx] = { ...teams[idx], name, role };
  res.json(teams[idx]);
});

app.delete('/api/teams/:id', authMiddleware, requireRole('admin'), (req, res) => {
  const id = parseInt(req.params.id);
  const inUse = users.some(u => u.teamId === id);
  if (inUse) return res.status(400).json({ error: 'Não é possível excluir: equipe possui usuários vinculados' });
  const idx = teams.findIndex(t => t.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Equipe não encontrada' });
  teams.splice(idx, 1);
  res.json({ message: 'Equipe excluída' });
});

// ─── USERS ────────────────────────────────────────────────────────────────────

app.get('/api/users', authMiddleware, requireRole('admin'), (req, res) => {
  res.json(users.map(safeUser));
});

app.post('/api/users', authMiddleware, requireRole('admin'), (req, res) => {
  const { name, email, password, role, teamId } = req.body;
  if (!name || !email || !password || !teamId) {
    return res.status(400).json({ error: 'Nome, email, senha e equipe são obrigatórios' });
  }
  if (users.some(u => u.email === email)) {
    return res.status(400).json({ error: 'Email já cadastrado' });
  }
  const team = teams.find(t => t.id === parseInt(teamId));
  if (!team) return res.status(400).json({ error: 'Equipe não encontrada' });
  const userRole = role || team.role;
  const user = { id: nextUserId++, name, email, password, role: userRole, teamId: parseInt(teamId) };
  users.push(user);
  res.status(201).json(safeUser(user));
});

app.put('/api/users/:id', authMiddleware, requireRole('admin'), (req, res) => {
  const idx = users.findIndex(u => u.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'Usuário não encontrado' });
  const { name, email, password, role, teamId } = req.body;
  if (email && users.some(u => u.email === email && u.id !== parseInt(req.params.id))) {
    return res.status(400).json({ error: 'Email já cadastrado' });
  }
  if (teamId) {
    const team = teams.find(t => t.id === parseInt(teamId));
    if (!team) return res.status(400).json({ error: 'Equipe não encontrada' });
  }
  users[idx] = {
    ...users[idx],
    ...(name ? { name } : {}),
    ...(email ? { email } : {}),
    ...(password ? { password } : {}),
    ...(role ? { role } : {}),
    ...(teamId ? { teamId: parseInt(teamId) } : {}),
  };
  res.json(safeUser(users[idx]));
});

app.delete('/api/users/:id', authMiddleware, requireRole('admin'), (req, res) => {
  const id = parseInt(req.params.id);
  if (id === req.user.id) return res.status(400).json({ error: 'Não é possível excluir seu próprio usuário' });
  const idx = users.findIndex(u => u.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Usuário não encontrado' });
  users.splice(idx, 1);
  res.json({ message: 'Usuário excluído' });
});

// ─── CATEGORIES ───────────────────────────────────────────────────────────────

app.get('/api/categories', authMiddleware, (req, res) => {
  res.json(categories);
});

app.post('/api/categories', authMiddleware, requireRole('admin', 'editor'), (req, res) => {
  const { name, parentId, description } = req.body;
  if (!name) return res.status(400).json({ error: 'Nome é obrigatório' });
  if (parentId) {
    const parent = categories.find(c => c.id === parseInt(parentId));
    if (!parent) return res.status(400).json({ error: 'Categoria pai não encontrada' });
    if (parent.parentId !== null) return res.status(400).json({ error: 'Não é possível criar subcategoria de uma subcategoria' });
  }
  const cat = { id: nextCategoryId++, name, parentId: parentId ? parseInt(parentId) : null, description: description || '' };
  categories.push(cat);
  res.status(201).json(cat);
});

app.put('/api/categories/:id', authMiddleware, requireRole('admin', 'editor'), (req, res) => {
  const idx = categories.findIndex(c => c.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'Categoria não encontrada' });
  const { name, description } = req.body;
  categories[idx] = {
    ...categories[idx],
    ...(name ? { name } : {}),
    ...(description !== undefined ? { description } : {}),
  };
  res.json(categories[idx]);
});

app.delete('/api/categories/:id', authMiddleware, requireRole('admin'), (req, res) => {
  const id = parseInt(req.params.id);
  const cat = categories.find(c => c.id === id);
  if (!cat) return res.status(404).json({ error: 'Categoria não encontrada' });

  const directProducts = products.filter(p => p.categoryId === id);
  if (directProducts.length > 0) {
    return res.status(400).json({
      error: `Não é possível excluir: ${directProducts.length} produto(s) vinculado(s) a esta categoria`,
    });
  }

  if (cat.parentId === null) {
    const subcategories = categories.filter(c => c.parentId === id);
    const subcatsWithProducts = subcategories.filter(sub => products.some(p => p.categoryId === sub.id));
    if (subcatsWithProducts.length > 0) {
      const names = subcatsWithProducts.map(s => `"${s.name}"`).join(', ');
      return res.status(400).json({
        error: `Não é possível excluir: as subcategorias ${names} possuem produtos vinculados. Remova os produtos primeiro.`,
        subcategories: subcatsWithProducts,
      });
    }
    const subIds = subcategories.map(s => s.id);
    subIds.forEach(subId => {
      const subIdx = categories.findIndex(c => c.id === subId);
      if (subIdx !== -1) categories.splice(subIdx, 1);
    });
  }

  const idx = categories.findIndex(c => c.id === id);
  if (idx !== -1) categories.splice(idx, 1);
  res.json({ message: 'Categoria excluída' });
});

// ─── PRODUCTS ─────────────────────────────────────────────────────────────────

function enrichProduct(p) {
  const cat = categories.find(c => c.id === p.categoryId);
  const parentCat = cat?.parentId ? categories.find(c => c.id === cat.parentId) : null;
  return {
    ...p,
    categoryName: cat?.name || 'Sem categoria',
    parentCategoryId: parentCat?.id || null,
    parentCategoryName: parentCat?.name || null,
  };
}

app.get('/api/products', authMiddleware, (req, res) => {
  const { search, categoryId, status } = req.query;
  let result = [...products];

  if (search) {
    const q = search.toLowerCase();
    result = result.filter(p =>
      p.name.toLowerCase().includes(q) ||
      p.code.toLowerCase().includes(q) ||
      (p.description || '').toLowerCase().includes(q)
    );
  }

  if (categoryId && categoryId !== 'all') {
    const catId = parseInt(categoryId);
    const cat = categories.find(c => c.id === catId);
    if (cat && cat.parentId === null) {
      const subIds = categories.filter(c => c.parentId === catId).map(c => c.id);
      result = result.filter(p => p.categoryId === catId || subIds.includes(p.categoryId));
    } else {
      result = result.filter(p => p.categoryId === catId);
    }
  }

  if (status && status !== 'all') {
    result = result.filter(p => p.status === status);
  }

  res.json(result.map(enrichProduct));
});

app.post('/api/products', authMiddleware, requireRole('admin', 'editor'), (req, res) => {
  const { code, name, categoryId, price, status, quantity, description, unit } = req.body;
  if (!code || !name || !categoryId || price === undefined || !status || quantity === undefined || !description) {
    return res.status(400).json({ error: 'Campos obrigatórios: código, nome, categoria, preço, status, quantidade e descrição' });
  }
  if (products.some(p => p.code === code)) {
    return res.status(400).json({ error: 'Código de produto já cadastrado' });
  }
  const cat = categories.find(c => c.id === parseInt(categoryId));
  if (!cat) return res.status(400).json({ error: 'Categoria não encontrada' });

  const product = {
    id: nextProductId++,
    code,
    name,
    categoryId: parseInt(categoryId),
    price: parseFloat(price),
    status,
    quantity: parseInt(quantity),
    description,
    unit: unit || 'unidade',
    createdAt: new Date().toISOString(),
  };
  products.push(product);
  res.status(201).json(enrichProduct(product));
});

app.put('/api/products/:id', authMiddleware, requireRole('admin', 'editor'), (req, res) => {
  const idx = products.findIndex(p => p.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'Produto não encontrado' });
  const { code, name, categoryId, price, status, quantity, description, unit } = req.body;
  if (code && products.some(p => p.code === code && p.id !== parseInt(req.params.id))) {
    return res.status(400).json({ error: 'Código de produto já cadastrado' });
  }
  products[idx] = {
    ...products[idx],
    ...(code !== undefined ? { code } : {}),
    ...(name !== undefined ? { name } : {}),
    ...(categoryId !== undefined ? { categoryId: parseInt(categoryId) } : {}),
    ...(price !== undefined ? { price: parseFloat(price) } : {}),
    ...(status !== undefined ? { status } : {}),
    ...(quantity !== undefined ? { quantity: parseInt(quantity) } : {}),
    ...(description !== undefined ? { description } : {}),
    ...(unit !== undefined ? { unit } : {}),
  };
  res.json(enrichProduct(products[idx]));
});

app.delete('/api/products/:id', authMiddleware, requireRole('admin'), (req, res) => {
  const idx = products.findIndex(p => p.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json({ error: 'Produto não encontrado' });
  products.splice(idx, 1);
  res.json({ message: 'Produto excluído' });
});

// ─── STOCK ────────────────────────────────────────────────────────────────────

app.post('/api/stock/adjust', authMiddleware, requireRole('admin', 'editor'), (req, res) => {
  const { productId, type, quantity, notes, date } = req.body;
  if (!productId || !type || quantity === undefined) {
    return res.status(400).json({ error: 'productId, type e quantity são obrigatórios' });
  }
  const productIdx = products.findIndex(p => p.id === parseInt(productId));
  if (productIdx === -1) return res.status(404).json({ error: 'Produto não encontrado' });

  const qty = parseInt(quantity);
  const product = products[productIdx];
  let newQuantity;

  if (type === 'in') {
    newQuantity = product.quantity + qty;
  } else if (type === 'out') {
    if (qty > product.quantity) return res.status(400).json({ error: 'Quantidade de saída maior que o estoque atual' });
    newQuantity = product.quantity - qty;
  } else if (type === 'adjustment') {
    newQuantity = qty;
  } else {
    return res.status(400).json({ error: 'Tipo inválido: use in, out ou adjustment' });
  }

  let newStatus = product.status;
  if (product.status === 'inactive' && newQuantity > 0) {
    newStatus = 'active';
  }

  products[productIdx] = { ...product, quantity: newQuantity, status: newStatus };

  const movement = {
    id: nextMovementId++,
    productId: product.id,
    productName: product.name,
    type,
    quantity: qty,
    newQuantity,
    notes: notes || '',
    userId: req.user.id,
    userName: req.user.name,
    date: date || new Date().toISOString(),
  };
  stockMovements.push(movement);

  res.json({ product: enrichProduct(products[productIdx]), movement, autoActivated: newStatus !== product.status });
});

app.get('/api/stock/:productId', authMiddleware, (req, res) => {
  const movements = stockMovements.filter(m => m.productId === parseInt(req.params.productId));
  res.json(movements);
});

// ─── SETTINGS ─────────────────────────────────────────────────────────────────

app.get('/api/settings', authMiddleware, (req, res) => {
  res.json(settings);
});

app.put('/api/settings', authMiddleware, requireRole('admin'), (req, res) => {
  const { minStockThreshold, currency, companyName } = req.body;
  settings = {
    ...settings,
    ...(minStockThreshold !== undefined ? { minStockThreshold: parseInt(minStockThreshold) } : {}),
    ...(currency ? { currency } : {}),
    ...(companyName !== undefined ? { companyName } : {}),
  };
  res.json(settings);
});

// ─── HTML ROUTES ──────────────────────────────────────────────────────────────

app.get('/app', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'app.html'));
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = 5000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Product Inventory running on port ${PORT}`);
});
