// ─── AUTH CHECK ───────────────────────────────────────────────────────────────
const token = localStorage.getItem('inv_token');
if (!token) window.location.replace('/');

let currentUser = null;
let allCategories = [];
let allProducts = [];
let allTeams = [];
let allUsers = [];
let appSettings = {};

// ─── API HELPERS ──────────────────────────────────────────────────────────────

async function api(method, url, body) {
  const opts = {
    method,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
  };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(url, opts);
  if (res.status === 401) {
    localStorage.removeItem('inv_token');
    localStorage.removeItem('inv_user');
    window.location.replace('/');
    return;
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Erro desconhecido');
  return data;
}

const get  = url        => api('GET',    url);
const post = (url, b)   => api('POST',   url, b);
const put  = (url, b)   => api('PUT',    url, b);
const del  = url        => api('DELETE', url);

// ─── TOAST ────────────────────────────────────────────────────────────────────

function toast(msg, isError = false) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'toast show' + (isError ? ' toast-error' : '');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 3000);
}

// ─── MODAL HELPERS ────────────────────────────────────────────────────────────

function openModal(id) {
  document.getElementById(id).classList.add('active');
}
function closeModal(id, event) {
  if (event && event.target !== document.getElementById(id)) return;
  document.getElementById(id).classList.remove('active');
}

// ─── ESCAPE HTML ─────────────────────────────────────────────────────────────

function esc(str) {
  const d = document.createElement('div');
  d.textContent = String(str ?? '');
  return d.innerHTML;
}

// ─── NAVIGATION ───────────────────────────────────────────────────────────────

function navigate(section) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const sec = document.getElementById(`section-${section}`);
  if (sec) sec.classList.add('active');
  const nav = document.querySelector(`[data-section="${section}"]`);
  if (nav) nav.classList.add('active');

  if (section === 'dashboard') loadDashboard();
  else if (section === 'products') loadProducts();
  else if (section === 'categories') loadCategories();
  else if (section === 'users') loadUsers();
  else if (section === 'teams') loadTeams();
  else if (section === 'settings') loadSettings();
}

document.querySelectorAll('.nav-item').forEach(item => {
  item.addEventListener('click', e => {
    e.preventDefault();
    navigate(item.dataset.section);
  });
});

// ─── ROLE DISPLAY ─────────────────────────────────────────────────────────────

const roleLabels = { admin: 'Admin', editor: 'Editor', viewer: 'Visualizador' };
const roleBadge = r => {
  const cls = r === 'admin' ? 'badge-purple' : r === 'editor' ? 'badge-blue' : 'badge-gray';
  return `<span class="badge ${cls}">${roleLabels[r] || r}</span>`;
};

function can(action) {
  if (!currentUser) return false;
  if (currentUser.role === 'admin') return true;
  if (currentUser.role === 'editor') return ['edit_products', 'edit_categories'].includes(action);
  return false;
}

// ─── INIT ─────────────────────────────────────────────────────────────────────

async function init() {
  try {
    currentUser = await get('/api/auth/me');
  } catch {
    localStorage.removeItem('inv_token');
    window.location.replace('/');
    return;
  }

  if (!currentUser) return; // 401 already triggered redirect inside api()

  document.getElementById('user-name').textContent = currentUser.name;
  document.getElementById('user-role-label').textContent = roleLabels[currentUser.role] || currentUser.role;
  document.getElementById('user-avatar').textContent = currentUser.name.charAt(0).toUpperCase();

  if (currentUser.role === 'admin') {
    document.querySelectorAll('.admin-only').forEach(el => el.style.display = '');
  }

  if (currentUser.role !== 'viewer') {
    document.querySelectorAll('.editor-action').forEach(el => el.style.display = '');
  }

  allCategories = await get('/api/categories');
  appSettings = await get('/api/settings');
  document.getElementById('company-name').textContent = appSettings.companyName || 'Gestão de Estoque';

  await loadDashboard();
  buildCategoryFilters();
}

// ─── DASHBOARD ────────────────────────────────────────────────────────────────

let donutChartInstance = null;

async function loadDashboard() {
  allProducts = await get('/api/products');
  allCategories = await get('/api/categories');

  const threshold = appSettings.minStockThreshold ?? 5;
  const active    = allProducts.filter(p => p.status === 'active' && p.quantity > threshold);
  const lowStock  = allProducts.filter(p => p.status === 'active' && p.quantity > 0 && p.quantity <= threshold);
  const outStock  = allProducts.filter(p => p.quantity === 0 && p.status === 'active');
  const inactive  = allProducts.filter(p => p.status === 'inactive');
  const totalValue = allProducts.reduce((s, p) => s + p.price * p.quantity, 0);
  const cur = appSettings.currency || 'R$';

  document.getElementById('dash-stats').innerHTML = `
    <div class="stat-card"><div class="stat-icon">📦</div><div><div class="stat-label">Total de produtos</div><div class="stat-value">${allProducts.length}</div></div></div>
    <div class="stat-card"><div class="stat-icon">✅</div><div><div class="stat-label">Ativos</div><div class="stat-value">${allProducts.filter(p=>p.status==='active').length}</div></div></div>
    <div class="stat-card"><div class="stat-icon">⚠️</div><div><div class="stat-label">Estoque baixo</div><div class="stat-value">${lowStock.length}</div></div></div>
    <div class="stat-card"><div class="stat-icon">🚫</div><div><div class="stat-label">Sem estoque</div><div class="stat-value">${outStock.length}</div></div></div>
    <div class="stat-card"><div class="stat-icon">💰</div><div><div class="stat-label">Valor em estoque</div><div class="stat-value">${cur} ${totalValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</div></div></div>
  `;

  // ── Donut chart ──
  const chartColors = ['#22c55e', '#f59e0b', '#ef4444', '#94a3b8'];
  const chartData   = [active.length, lowStock.length, outStock.length, inactive.length];
  const chartLabels = ['Normal', 'Estoque baixo', 'Sem estoque', 'Inativo'];

  const ctx = document.getElementById('dash-donut-chart').getContext('2d');
  if (donutChartInstance) donutChartInstance.destroy();
  donutChartInstance = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: chartLabels,
      datasets: [{ data: chartData, backgroundColor: chartColors, borderWidth: 2, borderColor: '#fff' }],
    },
    options: {
      cutout: '68%',
      plugins: { legend: { display: false }, tooltip: { callbacks: {
        label: ctx => ` ${ctx.label}: ${ctx.raw} produto(s)`,
      }}},
    },
  });

  document.getElementById('dash-chart-legend').innerHTML = chartLabels.map((label, i) => `
    <div class="legend-item">
      <span class="legend-dot" style="background:${chartColors[i]}"></span>
      <span class="legend-label">${label}</span>
      <span class="legend-value">${chartData[i]}</span>
    </div>`).join('');

  // ── Low stock panel (top 5 by qty ascending, active only) ──
  const lowStockSorted = allProducts
    .filter(p => p.status === 'active' && p.quantity <= threshold)
    .sort((a, b) => a.quantity - b.quantity)
    .slice(0, 5);

  const listEl = document.getElementById('dash-lowstock-list');
  if (lowStockSorted.length === 0) {
    listEl.innerHTML = '<div class="lowstock-empty">✅ Nenhum produto com estoque baixo</div>';
  } else {
    listEl.innerHTML = lowStockSorted.map(p => {
      const qtyColor = p.quantity === 0 ? 'background:#fee2e2;color:#c53030' : 'background:#fef9c3;color:#92400e';
      const catLabel = p.parentCategoryName ? `${p.parentCategoryName} › ${p.categoryName}` : p.categoryName;
      return `<div class="lowstock-item" onclick="goToProductsByCategory(${p.parentCategoryId || p.categoryId || ''})" title="Ver produtos">
        <span class="lowstock-qty" style="${qtyColor}">${p.quantity}</span>
        <div class="lowstock-info">
          <div class="lowstock-name">${esc(p.name)}</div>
          <div class="lowstock-cat">${esc(catLabel)} · ${esc(p.unit)}</div>
        </div>
        <span style="color:#a0aec0;font-size:12px">›</span>
      </div>`;
    }).join('');
  }

  // ── Category table ──
  const parentCats = allCategories.filter(c => c.parentId === null);
  const tbody = document.getElementById('dash-categories-tbody');

  if (parentCats.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6"><div class="empty-state"><div class="empty-icon">🗂️</div><p>Nenhuma categoria cadastrada</p></div></td></tr>';
    return;
  }

  tbody.innerHTML = parentCats.map(cat => {
    const subIds = allCategories.filter(c => c.parentId === cat.id).map(c => c.id);
    const allIds = [cat.id, ...subIds];
    const catProducts = allProducts.filter(p => allIds.includes(p.categoryId));
    const catActive = catProducts.filter(p => p.status === 'active').length;
    const catInactive = catProducts.filter(p => p.status === 'inactive').length;
    const catValue = catProducts.reduce((s, p) => s + p.price * p.quantity, 0);
    return `<tr>
      <td class="cell-bold">${esc(cat.name)}</td>
      <td><span class="cell-clickable" onclick="goToProductsByCategory(${cat.id})">${catProducts.length} produto(s)</span></td>
      <td>${catActive}</td>
      <td>${catInactive}</td>
      <td>${cur} ${catValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
      <td></td>
    </tr>`;
  }).join('');
}

function goToProductsByCategory(catId) {
  navigate('products');
  setTimeout(() => {
    const sel = document.getElementById('prod-cat-filter');
    sel.value = catId;
    onCategoryFilterChange();
  }, 50);
}

// ─── PRODUCTS ─────────────────────────────────────────────────────────────────

async function loadProducts() {
  const search = document.getElementById('prod-search').value;
  const catFilter = document.getElementById('prod-cat-filter').value;
  const subcatFilter = document.getElementById('prod-subcat-filter').value;
  const statusFilter = document.getElementById('prod-status-filter').value;

  const params = new URLSearchParams();
  if (search) params.set('search', search);

  if (subcatFilter !== 'all') {
    params.set('categoryId', subcatFilter);
  } else if (catFilter !== 'all') {
    params.set('categoryId', catFilter);
  }

  if (statusFilter !== 'all') params.set('status', statusFilter);

  const products = await get('/api/products?' + params.toString());
  allProducts = products;

  const cur = appSettings.currency || 'R$';
  const threshold = appSettings.minStockThreshold ?? 5;

  // Mini stats
  const totalVal = products.reduce((s, p) => s + p.price * p.quantity, 0);
  const lowStockCount = products.filter(p => p.status === 'active' && p.quantity > 0 && p.quantity <= threshold).length;
  const inactiveCount = products.filter(p => p.status === 'inactive').length;
  const outCount = products.filter(p => p.quantity === 0).length;
  const miniEl = document.getElementById('prod-mini-stats');
  if (miniEl) {
    miniEl.innerHTML = `
      <div class="mini-stat"><span class="mini-stat-icon">📦</span><div><div class="mini-stat-label">Total</div><div class="mini-stat-value">${products.length}</div></div></div>
      <div class="mini-stat"><span class="mini-stat-icon">⚠️</span><div><div class="mini-stat-label">Estoque baixo</div><div class="mini-stat-value" style="color:#d97706">${lowStockCount}</div></div></div>
      <div class="mini-stat"><span class="mini-stat-icon">🚫</span><div><div class="mini-stat-label">Sem estoque</div><div class="mini-stat-value" style="color:#dc2626">${outCount}</div></div></div>
      <div class="mini-stat"><span class="mini-stat-icon">💰</span><div><div class="mini-stat-label">Valor em estoque</div><div class="mini-stat-value" style="font-size:14px">${cur} ${totalVal.toLocaleString('pt-BR',{minimumFractionDigits:2})}</div></div></div>
    `;
  }

  const tbody = document.getElementById('products-tbody');

  if (products.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7"><div class="empty-state"><div class="empty-icon">🔍</div><p>Nenhum produto encontrado</p></div></td></tr>';
    return;
  }

  tbody.innerHTML = products.map(p => {
    const statusBadge = p.status === 'active'
      ? `<span class="badge badge-green">Ativo</span>`
      : `<span class="badge badge-gray">Inativo</span>`;
    const qtyBadge = p.quantity === 0
      ? `<span class="badge badge-red">0</span>`
      : p.quantity <= appSettings.minStockThreshold
        ? `<span class="badge badge-yellow">${p.quantity}</span>`
        : p.quantity;
    const catLabel = p.parentCategoryName
      ? `${esc(p.parentCategoryName)} › ${esc(p.categoryName)}`
      : esc(p.categoryName);

    const canEdit = can('edit_products');
    const isAdmin = currentUser.role === 'admin';

    return `<tr>
      <td class="cell-code">${esc(p.code)}</td>
      <td class="cell-bold">${esc(p.name)}</td>
      <td class="cell-muted">${catLabel}</td>
      <td>${cur} ${p.price.toFixed(2)}</td>
      <td>${qtyBadge} <small class="cell-muted">${esc(p.unit)}</small></td>
      <td>${statusBadge}</td>
      <td>
        <div class="actions-cell">
          <button class="btn btn-icon btn-history" onclick="openStockHistory(${p.id})" title="Histórico de estoque">📋</button>
          ${canEdit ? `<button class="btn btn-icon btn-stock" onclick="openStockModal(${p.id})" title="Ajustar estoque">📥</button>` : ''}
          ${canEdit ? `<button class="btn btn-icon btn-edit" onclick="openProductModal(${p.id})" title="Editar">✏️</button>` : ''}
          ${isAdmin ? `<button class="btn btn-icon btn-delete" onclick="deleteProduct(${p.id})" title="Excluir">🗑️</button>` : ''}
        </div>
      </td>
    </tr>`;
  }).join('');
}

function buildCategoryFilters() {
  const parents = allCategories.filter(c => c.parentId === null);
  const catSel = document.getElementById('prod-cat-filter');
  const modalCatSel = document.getElementById('p-category');

  catSel.innerHTML = '<option value="all">Todas as categorias</option>';
  modalCatSel.innerHTML = '<option value="">Selecione...</option>';

  parents.forEach(cat => {
    const subs = allCategories.filter(c => c.parentId === cat.id);
    if (subs.length > 0) {
      const og = document.createElement('optgroup');
      og.label = cat.name;
      const o = document.createElement('option');
      o.value = cat.id;
      o.textContent = cat.name + ' (todos)';
      og.appendChild(o);
      subs.forEach(sub => {
        const so = document.createElement('option');
        so.value = sub.id;
        so.textContent = '  › ' + sub.name;
        og.appendChild(so);
      });
      catSel.appendChild(og);
    } else {
      const o = document.createElement('option');
      o.value = cat.id;
      o.textContent = cat.name;
      catSel.appendChild(o);
    }

    const mo = document.createElement('option');
    mo.value = cat.id;
    mo.textContent = cat.name;
    mo.dataset.parentId = 'null';
    modalCatSel.appendChild(mo);

    subs.forEach(sub => {
      const ms = document.createElement('option');
      ms.value = sub.id;
      ms.textContent = '  › ' + sub.name;
      ms.dataset.parentId = cat.id;
      modalCatSel.appendChild(ms);
    });
  });
}

function onCategoryFilterChange() {
  const catVal = document.getElementById('prod-cat-filter').value;
  const subcatSel = document.getElementById('prod-subcat-filter');
  subcatSel.innerHTML = '<option value="all">Todas as subcategorias</option>';

  if (catVal !== 'all') {
    const catId = parseInt(catVal);
    const cat = allCategories.find(c => c.id === catId);
    if (cat) {
      const subs = allCategories.filter(c => c.parentId === catId);
      if (subs.length > 0) {
        subs.forEach(sub => {
          const o = document.createElement('option');
          o.value = sub.id;
          o.textContent = sub.name;
          subcatSel.appendChild(o);
        });
        subcatSel.style.display = '';
      } else {
        subcatSel.style.display = 'none';
      }
    }
  } else {
    subcatSel.style.display = 'none';
  }

  loadProducts();
}

function onModalCategoryChange() {
  // just for future extensibility
}

let editingProductId = null;

function openProductModal(id = null) {
  editingProductId = id;
  const form = document.getElementById('product-form');
  form.reset();
  buildCategoryFilters();

  document.getElementById('modal-product-title').textContent = id ? 'Editar Produto' : 'Novo Produto';
  document.getElementById('p-save-btn').textContent = id ? 'Salvar Alterações' : 'Salvar Produto';
  document.getElementById('u-password-hint') && (document.getElementById('u-password-hint').style.display = id ? '' : 'none');

  if (id) {
    const p = allProducts.find(x => x.id === id);
    if (p) {
      document.getElementById('p-id').value = p.id;
      document.getElementById('p-code').value = p.code;
      document.getElementById('p-name').value = p.name;
      document.getElementById('p-category').value = p.categoryId;
      document.getElementById('p-price').value = p.price;
      document.getElementById('p-status').value = p.status;
      document.getElementById('p-quantity').value = p.quantity;
      document.getElementById('p-unit').value = p.unit;
      document.getElementById('p-description').value = p.description;
    }
  }
  openModal('modal-product');
}

async function saveProduct(e) {
  e.preventDefault();
  const data = {
    code:        document.getElementById('p-code').value.trim(),
    name:        document.getElementById('p-name').value.trim(),
    categoryId:  parseInt(document.getElementById('p-category').value),
    price:       parseFloat(document.getElementById('p-price').value),
    status:      document.getElementById('p-status').value,
    quantity:    parseInt(document.getElementById('p-quantity').value),
    unit:        document.getElementById('p-unit').value,
    description: document.getElementById('p-description').value.trim(),
  };
  try {
    if (editingProductId) {
      await put(`/api/products/${editingProductId}`, data);
      toast('Produto atualizado com sucesso');
    } else {
      await post('/api/products', data);
      toast('Produto criado com sucesso');
    }
    closeModal('modal-product');
    allCategories = await get('/api/categories');
    buildCategoryFilters();
    await loadProducts();
  } catch (err) {
    toast(err.message, true);
  }
}

async function deleteProduct(id) {
  if (!confirm('Tem certeza que deseja excluir este produto?')) return;
  try {
    await del(`/api/products/${id}`);
    toast('Produto excluído');
    await loadProducts();
  } catch (err) {
    toast(err.message, true);
  }
}

// ─── STOCK HISTORY ────────────────────────────────────────────────────────────

async function openStockHistory(productId) {
  const p = allProducts.find(x => x.id === productId);
  if (!p) return;

  document.getElementById('history-product-name').textContent = `${p.code ? '[' + p.code + '] ' : ''}${p.name}`;
  document.getElementById('history-tbody').innerHTML = '<tr><td colspan="6" class="history-empty">Carregando...</td></tr>';
  document.getElementById('history-summary').innerHTML = '';
  openModal('modal-history');

  const movements = await get(`/api/stock/${productId}`);

  const tbody = document.getElementById('history-tbody');

  if (!movements || movements.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="history-empty">Nenhuma movimentação registrada.</td></tr>';
    return;
  }

  // Sort newest first
  const sorted = [...movements].sort((a, b) => new Date(b.date) - new Date(a.date));

  // Summary stats
  const totalIn  = movements.filter(m => m.type === 'in').reduce((s, m) => s + m.quantity, 0);
  const totalOut = movements.filter(m => m.type === 'out').reduce((s, m) => s + m.quantity, 0);
  const totalAdj = movements.filter(m => m.type === 'adjustment').length;
  document.getElementById('history-summary').innerHTML = `
    <span class="hist-stat hist-in">⬆ Entradas: <strong>${totalIn}</strong></span>
    <span class="hist-stat hist-out">⬇ Saídas: <strong>${totalOut}</strong></span>
    <span class="hist-stat hist-adj">🔧 Ajustes: <strong>${totalAdj}</strong></span>
    <span class="hist-stat">📦 Estoque atual: <strong>${p.quantity} ${p.unit}</strong></span>
  `;

  const typeLabel = { in: 'Entrada', out: 'Saída', adjustment: 'Ajuste' };
  const typeClass = { in: 'hist-badge-in', out: 'hist-badge-out', adjustment: 'hist-badge-adj' };

  tbody.innerHTML = sorted.map(m => {
    const dt = new Date(m.date);
    const dateStr = dt.toLocaleDateString('pt-BR');
    const timeStr = dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const qtyDisplay = m.type === 'in' ? `+${m.quantity}` : m.type === 'out' ? `-${m.quantity}` : `→ ${m.quantity}`;
    const qtyClass   = m.type === 'in' ? 'hist-qty-in' : m.type === 'out' ? 'hist-qty-out' : 'hist-qty-adj';
    return `<tr>
      <td><div class="hist-date">${dateStr}</div><div class="hist-time">${timeStr}</div></td>
      <td><span class="hist-badge ${typeClass[m.type]}">${typeLabel[m.type] || m.type}</span></td>
      <td class="${qtyClass}">${qtyDisplay}</td>
      <td>${m.newQuantity !== undefined ? m.newQuantity : '—'}</td>
      <td class="cell-muted">${esc(m.userName || '—')}</td>
      <td class="cell-muted">${esc(m.notes || '—')}</td>
    </tr>`;
  }).join('');
}

// ─── STOCK ────────────────────────────────────────────────────────────────────

function openStockModal(productId) {
  const p = allProducts.find(x => x.id === productId);
  if (!p) return;
  document.getElementById('stock-form').reset();
  document.getElementById('s-product-id').value = p.id;
  document.getElementById('s-product-name').textContent = p.name;
  document.getElementById('s-current-qty').textContent = `${p.quantity} ${p.unit}`;
  // Set default date to now (local datetime-local format)
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  const localDT = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
  document.getElementById('s-date').value = localDT;
  openModal('modal-stock');
}

async function saveStockAdjust(e) {
  e.preventDefault();
  const dateVal = document.getElementById('s-date').value;
  const data = {
    productId: parseInt(document.getElementById('s-product-id').value),
    type:      document.getElementById('s-type').value,
    quantity:  parseInt(document.getElementById('s-quantity').value),
    date:      dateVal ? new Date(dateVal).toISOString() : new Date().toISOString(),
    notes:     document.getElementById('s-notes').value,
  };
  try {
    const result = await post('/api/stock/adjust', data);
    let msg = 'Estoque ajustado com sucesso';
    if (result.autoActivated) msg += ' — produto reativado automaticamente!';
    toast(msg);
    closeModal('modal-stock');
    await loadProducts();
  } catch (err) {
    toast(err.message, true);
  }
}

// ─── CATEGORIES ───────────────────────────────────────────────────────────────

async function loadCategories() {
  allCategories = await get('/api/categories');
  const parents = allCategories.filter(c => c.parentId === null);
  const canEdit = can('edit_categories');
  const isAdmin = currentUser.role === 'admin';
  const container = document.getElementById('categories-tree');

  if (parents.length === 0) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">🗂️</div><p>Nenhuma categoria cadastrada</p></div>';
    return;
  }

  container.innerHTML = parents.map(cat => {
    const subs = allCategories.filter(c => c.parentId === cat.id);
    const subsHtml = subs.map(sub => `
      <div class="cat-row cat-child">
        <span>└</span>
        <div class="cat-name">
          ${esc(sub.name)}
          ${sub.description ? `<div class="cat-desc">${esc(sub.description)}</div>` : ''}
        </div>
        <div class="actions-cell">
          ${canEdit ? `<button class="btn btn-sm btn-edit" onclick="openCategoryModal(${sub.id})">✏️ Editar</button>` : ''}
          ${isAdmin ? `<button class="btn btn-sm btn-delete" onclick="deleteCategory(${sub.id})">🗑️</button>` : ''}
        </div>
      </div>`).join('');

    return `<div class="cat-group">
      <div class="cat-row cat-parent">
        <span>📁</span>
        <div class="cat-name">
          ${esc(cat.name)}
          ${cat.description ? `<div class="cat-desc">${esc(cat.description)}</div>` : ''}
        </div>
        <div class="actions-cell">
          ${canEdit ? `<button class="cat-add-sub" onclick="openCategoryModal(null, ${cat.id})">+ Subcategoria</button>` : ''}
          ${canEdit ? `<button class="btn btn-sm btn-edit" onclick="openCategoryModal(${cat.id})">✏️ Editar</button>` : ''}
          ${isAdmin ? `<button class="btn btn-sm btn-delete" onclick="deleteCategory(${cat.id})">🗑️</button>` : ''}
        </div>
      </div>
      ${subsHtml}
    </div>`;
  }).join('');

  buildCategoryFilters();
}

let editingCategoryId = null;

function openCategoryModal(id = null, defaultParentId = null) {
  editingCategoryId = id;
  const form = document.getElementById('category-form');
  form.reset();

  const parentSel = document.getElementById('c-parent');
  parentSel.innerHTML = '<option value="">Nenhuma (categoria raiz)</option>';
  allCategories.filter(c => c.parentId === null).forEach(cat => {
    const o = document.createElement('option');
    o.value = cat.id;
    o.textContent = cat.name;
    parentSel.appendChild(o);
  });

  document.getElementById('modal-category-title').textContent = id ? 'Editar Categoria' : 'Nova Categoria';
  document.getElementById('c-save-btn').textContent = id ? 'Salvar Alterações' : 'Criar';

  if (id) {
    parentSel.disabled = true;
    const cat = allCategories.find(c => c.id === id);
    if (cat) {
      parentSel.value = cat.parentId || '';
      document.getElementById('c-name').value = cat.name;
      document.getElementById('c-description').value = cat.description || '';
    }
  } else {
    parentSel.disabled = false;
    if (defaultParentId) parentSel.value = defaultParentId;
  }

  openModal('modal-category');
}

async function saveCategory(e) {
  e.preventDefault();
  const data = {
    name:        document.getElementById('c-name').value.trim(),
    parentId:    document.getElementById('c-parent').value || null,
    description: document.getElementById('c-description').value.trim(),
  };
  try {
    if (editingCategoryId) {
      await put(`/api/categories/${editingCategoryId}`, data);
      toast('Categoria atualizada');
    } else {
      await post('/api/categories', data);
      toast('Categoria criada');
    }
    closeModal('modal-category');
    await loadCategories();
  } catch (err) {
    toast(err.message, true);
  }
}

async function deleteCategory(id) {
  const cat = allCategories.find(c => c.id === id);
  const subs = allCategories.filter(c => c.parentId === id);
  let msg = `Excluir a categoria "${cat?.name}"?`;
  if (subs.length > 0) {
    msg += `\n\nIsso também excluirá as subcategorias: ${subs.map(s => s.name).join(', ')}.`;
  }
  if (!confirm(msg)) return;
  try {
    await del(`/api/categories/${id}`);
    toast('Categoria excluída');
    await loadCategories();
  } catch (err) {
    toast(err.message, true);
  }
}

// ─── USERS ────────────────────────────────────────────────────────────────────

async function loadUsers() {
  allUsers = await get('/api/users');
  allTeams = await get('/api/teams');
  const tbody = document.getElementById('users-tbody');

  if (allUsers.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5"><div class="empty-state"><div class="empty-icon">👤</div><p>Nenhum usuário</p></div></td></tr>';
    return;
  }

  tbody.innerHTML = allUsers.map(u => {
    const team = allTeams.find(t => t.id === u.teamId);
    const isSelf = u.id === currentUser.id;
    return `<tr>
      <td class="cell-bold">${esc(u.name)} ${isSelf ? '<span class="badge badge-blue" style="font-size:10px">Você</span>' : ''}</td>
      <td class="cell-muted">${esc(u.email)}</td>
      <td>${roleBadge(u.role)}</td>
      <td class="cell-muted">${esc(team?.name || '—')}</td>
      <td>
        <div class="actions-cell">
          <button class="btn btn-sm btn-edit" onclick="openUserModal(${u.id})">✏️ Editar</button>
          ${!isSelf ? `<button class="btn btn-sm btn-delete" onclick="deleteUser(${u.id})">🗑️</button>` : ''}
        </div>
      </td>
    </tr>`;
  }).join('');
}

let editingUserId = null;

function openUserModal(id = null) {
  editingUserId = id;
  const form = document.getElementById('user-form');
  form.reset();

  const teamSel = document.getElementById('u-team');
  teamSel.innerHTML = '<option value="">Selecione...</option>';
  allTeams.forEach(t => {
    const o = document.createElement('option');
    o.value = t.id;
    o.textContent = `${t.name} (${roleLabels[t.role]})`;
    teamSel.appendChild(o);
  });

  const hint = document.getElementById('u-password-hint');
  if (hint) hint.style.display = id ? '' : 'none';
  const pwdInput = document.getElementById('u-password');
  pwdInput.required = !id;

  document.getElementById('modal-user-title').textContent = id ? 'Editar Usuário' : 'Novo Usuário';
  document.getElementById('u-save-btn').textContent = id ? 'Salvar Alterações' : 'Criar Usuário';

  if (id) {
    const u = allUsers.find(x => x.id === id);
    if (u) {
      document.getElementById('u-id').value = u.id;
      document.getElementById('u-name').value = u.name;
      document.getElementById('u-email').value = u.email;
      document.getElementById('u-team').value = u.teamId;
      document.getElementById('u-role').value = u.role;
    }
  }

  openModal('modal-user');
}

function onTeamChange() {
  const teamId = parseInt(document.getElementById('u-team').value);
  const team = allTeams.find(t => t.id === teamId);
  if (team) {
    document.getElementById('u-role').value = team.role;
  }
}

async function saveUser(e) {
  e.preventDefault();
  const password = document.getElementById('u-password').value;
  const data = {
    name:   document.getElementById('u-name').value.trim(),
    email:  document.getElementById('u-email').value.trim(),
    role:   document.getElementById('u-role').value,
    teamId: parseInt(document.getElementById('u-team').value),
    ...(password ? { password } : {}),
  };
  try {
    if (editingUserId) {
      await put(`/api/users/${editingUserId}`, data);
      toast('Usuário atualizado');
    } else {
      if (!password) return toast('Senha é obrigatória para novo usuário', true);
      data.password = password;
      await post('/api/users', data);
      toast('Usuário criado');
    }
    closeModal('modal-user');
    await loadUsers();
  } catch (err) {
    toast(err.message, true);
  }
}

async function deleteUser(id) {
  if (!confirm('Excluir este usuário?')) return;
  try {
    await del(`/api/users/${id}`);
    toast('Usuário excluído');
    await loadUsers();
  } catch (err) {
    toast(err.message, true);
  }
}

// ─── TEAMS ────────────────────────────────────────────────────────────────────

async function loadTeams() {
  allTeams = await get('/api/teams');
  allUsers = await get('/api/users');
  const tbody = document.getElementById('teams-tbody');

  if (allTeams.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4"><div class="empty-state"><div class="empty-icon">👥</div><p>Nenhuma equipe</p></div></td></tr>';
    return;
  }

  tbody.innerHTML = allTeams.map(t => {
    const members = allUsers.filter(u => u.teamId === t.id).length;
    return `<tr>
      <td class="cell-bold">${esc(t.name)}</td>
      <td>${roleBadge(t.role)}</td>
      <td class="cell-muted">${members} membro(s)</td>
      <td>
        <div class="actions-cell">
          <button class="btn btn-sm btn-edit" onclick="openTeamModal(${t.id})">✏️ Editar</button>
          <button class="btn btn-sm btn-delete" onclick="deleteTeam(${t.id})">🗑️</button>
        </div>
      </td>
    </tr>`;
  }).join('');
}

let editingTeamId = null;

function openTeamModal(id = null) {
  editingTeamId = id;
  document.getElementById('team-form').reset();
  document.getElementById('modal-team-title').textContent = id ? 'Editar Equipe' : 'Nova Equipe';
  document.getElementById('t-save-btn').textContent = id ? 'Salvar Alterações' : 'Criar Equipe';

  if (id) {
    const t = allTeams.find(x => x.id === id);
    if (t) {
      document.getElementById('t-id').value = t.id;
      document.getElementById('t-name').value = t.name;
      document.getElementById('t-role').value = t.role;
    }
  }
  openModal('modal-team');
}

async function saveTeam(e) {
  e.preventDefault();
  const data = {
    name: document.getElementById('t-name').value.trim(),
    role: document.getElementById('t-role').value,
  };
  try {
    if (editingTeamId) {
      await put(`/api/teams/${editingTeamId}`, data);
      toast('Equipe atualizada');
    } else {
      await post('/api/teams', data);
      toast('Equipe criada');
    }
    closeModal('modal-team');
    await loadTeams();
  } catch (err) {
    toast(err.message, true);
  }
}

async function deleteTeam(id) {
  if (!confirm('Excluir esta equipe?')) return;
  try {
    await del(`/api/teams/${id}`);
    toast('Equipe excluída');
    await loadTeams();
  } catch (err) {
    toast(err.message, true);
  }
}

// ─── SETTINGS ─────────────────────────────────────────────────────────────────

async function loadSettings() {
  appSettings = await get('/api/settings');
  document.getElementById('set-company').value = appSettings.companyName || '';
  document.getElementById('set-currency').value = appSettings.currency || '';
  document.getElementById('set-min-stock').value = appSettings.minStockThreshold ?? 5;
}

async function saveSettings(e) {
  e.preventDefault();
  const data = {
    companyName:       document.getElementById('set-company').value.trim(),
    currency:          document.getElementById('set-currency').value.trim(),
    minStockThreshold: parseInt(document.getElementById('set-min-stock').value),
  };
  try {
    appSettings = await put('/api/settings', data);
    document.getElementById('company-name').textContent = appSettings.companyName || 'Gestão de Estoque';
    toast('Configurações salvas');
  } catch (err) {
    toast(err.message, true);
  }
}

// ─── LOGOUT ───────────────────────────────────────────────────────────────────

async function logout() {
  try { await post('/api/auth/logout', {}); } catch {}
  localStorage.removeItem('inv_token');
  localStorage.removeItem('inv_user');
  window.location.replace('/');
}

// ─── BOOT ─────────────────────────────────────────────────────────────────────

init();
