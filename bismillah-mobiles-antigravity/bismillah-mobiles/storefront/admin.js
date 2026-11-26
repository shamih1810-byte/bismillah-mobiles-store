// Bismillah Mobiles - Professional Admin Dashboard Script
const byId = id => document.getElementById(id);
const editor = byId('editor');
const statusBanner = byId('status-banner');
const statusText = byId('status-text');

let catalog = { products: [], slides: [], featured: [] };
let version = null;
let active = null;
let customersList = [];
let currentCategoryFilter = 'all';
let currentSearchQuery = '';

const defaults = {
  Smartphones: 'phone.svg',
  Audio: 'audio.svg',
  Wearables: 'watch.svg',
  Accessories: 'charger.svg'
};

// --- TAB NAVIGATION ---
function switchTab(tabId) {
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tabId);
  });
  document.querySelectorAll('.tab-pane').forEach(pane => {
    pane.classList.toggle('active', pane.id === 'pane-' + tabId);
  });
  if (location.hash !== '#' + tabId) {
    history.replaceState(null, '', '#' + tabId);
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.querySelectorAll('.nav-item').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

document.querySelectorAll('[data-jump]').forEach(el => {
  el.addEventListener('click', () => switchTab(el.dataset.jump));
});

byId('btn-quick-add')?.addEventListener('click', () => switchTab('add-product'));
byId('btn-view-all-products')?.addEventListener('click', () => switchTab('edit-products'));

// Check initial hash
window.addEventListener('load', () => {
  const hash = location.hash.replace('#', '');
  if (['overview', 'add-product', 'edit-products', 'slider', 'customers'].includes(hash)) {
    switchTab(hash);
  }
});

// --- HELPER FUNCTIONS ---
function formatPrice(num) {
  return '₹' + Number(num || 0).toLocaleString('en-IN');
}

function showStatus(text, isError = false) {
  if (!text) {
    statusBanner.hidden = true;
    return;
  }
  statusBanner.hidden = false;
  statusText.textContent = text;
  statusBanner.style.background = isError ? '#fef2f2' : '#eff6ff';
  statusBanner.style.color = isError ? '#991b1b' : '#1e40af';
  statusBanner.style.borderColor = isError ? '#fecaca' : '#bfdbfe';
}

function message(form, text, isError = false) {
  const out = form.querySelector('output');
  if (out) {
    out.textContent = text;
    out.style.color = isError ? '#dc2626' : '#16a34a';
  }
}

const controls = form => form.elements;

// Populate product options in select elements
function fillProductOptions(select, selectedId) {
  select.replaceChildren(
    new Option('Select a product…', ''),
    ...catalog.products.map(p => {
      const label = `${p.name} (${formatPrice(p.price)})${p.stock === 'out' ? ' · Out of stock' : ''}`;
      return new Option(label, p.id, false, p.id === selectedId);
    })
  );
}

// --- OVERVIEW TAB UPDATES ---
function updateOverview() {
  const products = catalog.products || [];
  const inStock = products.filter(p => p.stock !== 'out').length;
  const outStock = products.length - inStock;

  byId('kpi-total-products').textContent = products.length;
  byId('kpi-stock-split').textContent = `${inStock} In Stock · ${outStock} Out of Stock`;
  byId('kpi-slider-count').textContent = (catalog.slides || []).length;
  byId('kpi-featured-count').textContent = (catalog.featured || []).length;
  byId('kpi-customers-count').textContent = customersList.length;

  byId('nav-product-count').textContent = products.length;
  byId('nav-customer-count').textContent = customersList.length;

  // Render recent products in overview table
  const tbody = byId('overview-products-body');
  if (!products.length) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#64748b;padding:24px;">No products in catalogue yet.</td></tr>';
    return;
  }

  tbody.innerHTML = products.slice(0, 8).map(p => {
    const isOut = p.stock === 'out';
    const thumb = p.img || '/assets/' + (defaults[p.category] || 'phone.svg');
    return `
      <tr>
        <td>
          <div style="display:flex;align-items:center;gap:12px;">
            <img src="${thumb}" alt="" style="width:38px;height:38px;object-fit:contain;background:#f8fafc;border-radius:6px;border:1px solid #e2e8f0;padding:2px;">
            <div>
              <strong style="color:#1e293b;">${p.name}</strong>
              ${p.tag ? `<br><small style="color:#f59e0b;font-weight:600;font-size:11px;">${p.tag}</small>` : ''}
            </div>
          </div>
        </td>
        <td>${p.category}</td>
        <td><strong>${formatPrice(p.price)}</strong></td>
        <td>
          <span class="status-badge ${isOut ? 'out' : 'in'}">
            ${isOut ? 'Out of Stock' : 'In Stock'}
          </span>
        </td>
        <td>
          <button type="button" class="btn-secondary" style="padding:4px 10px;font-size:12px;" onclick="window.editProductById('${p.id}')">Edit</button>
        </td>
      </tr>
    `;
  }).join('');
}

// --- PRODUCTS SEARCH & GRID (EDIT PRODUCTS TAB) ---
function renderProductCards() {
  const grid = byId('product-cards-grid');
  const countEl = byId('results-count');
  const query = currentSearchQuery.toLowerCase().trim();
  const category = currentCategoryFilter;

  let filtered = catalog.products || [];

  if (category !== 'all') {
    filtered = filtered.filter(p => p.category === category);
  }

  if (query) {
    filtered = filtered.filter(p =>
      (p.name && p.name.toLowerCase().includes(query)) ||
      (p.detail && p.detail.toLowerCase().includes(query)) ||
      (p.category && p.category.toLowerCase().includes(query)) ||
      (p.id && p.id.toLowerCase().includes(query))
    );
  }

  countEl.textContent = `Showing ${filtered.length} of ${catalog.products.length} products`;

  if (!filtered.length) {
    grid.innerHTML = `
      <div style="grid-column:1/-1;padding:36px 20px;text-align:center;background:#f8fafc;border-radius:10px;border:1px dashed #cbd5e1;color:#64748b;">
        <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2" style="margin:0 auto 10px;display:block;color:#94a3b8;"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
        <strong style="color:#1e293b;display:block;margin-bottom:4px;">No products match your search.</strong>
        <p style="margin:0;font-size:13px;">Try different keywords or clear the category filter.</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = filtered.map(p => {
    const isOut = p.stock === 'out';
    const isSelected = active && active.id === p.id;
    const thumb = p.img || '/assets/' + (defaults[p.category] || 'phone.svg');
    return `
      <div class="product-item-card ${isSelected ? 'selected' : ''}" onclick="window.editProductById('${p.id}')">
        <img class="product-thumb" src="${thumb}" alt="${p.name}">
        <div class="product-details">
          <div class="product-title" title="${p.name}">${p.name}</div>
          <div class="product-meta-line">
            <span>${p.category}</span>
            <span>·</span>
            <span class="product-price">${formatPrice(p.price)}</span>
          </div>
          <span class="status-badge ${isOut ? 'out' : 'in'}">${isOut ? 'Out of stock' : 'In stock'}</span>
        </div>
        <button type="button" class="btn-card-edit" onclick="event.stopPropagation();window.editProductById('${p.id}')">Edit</button>
      </div>
    `;
  }).join('');
}

// Search and Filter Events
const searchInput = byId('product-search-input');
const searchBtn = byId('product-search-btn');
const searchReset = byId('product-search-reset');

function triggerSearch() {
  currentSearchQuery = searchInput.value;
  renderProductCards();
}

searchBtn?.addEventListener('click', triggerSearch);
searchInput?.addEventListener('input', () => {
  currentSearchQuery = searchInput.value;
  renderProductCards();
});
searchInput?.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    triggerSearch();
  }
});

searchReset?.addEventListener('click', () => {
  searchInput.value = '';
  currentSearchQuery = '';
  currentCategoryFilter = 'all';
  document.querySelectorAll('#category-filter-pills .pill-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.category === 'all');
  });
  renderProductCards();
});

// Category Filter Pills
document.querySelectorAll('#category-filter-pills .pill-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#category-filter-pills .pill-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentCategoryFilter = btn.dataset.category;
    renderProductCards();
  });
});

// Direct Dropdown Selector
const picker = byId('product');
picker?.addEventListener('change', () => {
  if (picker.value) window.editProductById(picker.value);
});

// --- EDIT PRODUCT LOGIC ---
const editPanel = byId('edit-panel');
const createForm = byId('create');
const editForm = byId('edit');

window.editProductById = function(id) {
  active = catalog.products.find(p => p.id === id);
  if (!active) return;

  switchTab('edit-products');

  editPanel.hidden = false;
  byId('editing-product-name').textContent = active.name;
  byId('editing-product-id').textContent = `ID: ${active.id} · Category: ${active.category}`;

  picker.value = active.id;

  // Fill form
  editForm.reset();
  const c = controls(editForm);
  for (const k of ['name', 'price', 'category', 'stock', 'detail', 'tag']) {
    if (c[k]) c[k].value = active[k] ?? (k === 'stock' ? 'in' : '');
  }
  if (c.sample) c.sample.checked = !!active.sample;

  const preview = editForm.querySelector('.preview');
  const noPreview = editForm.querySelector('.no-preview-text');
  if (preview) {
    if (active.img) {
      preview.src = active.img;
      preview.hidden = false;
      if (noPreview) noPreview.hidden = true;
    } else {
      preview.hidden = true;
      if (noPreview) noPreview.hidden = false;
    }
  }

  message(editForm, '');
  renderProductCards();

  editPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

byId('btn-close-edit')?.addEventListener('click', () => {
  editPanel.hidden = true;
  active = null;
  picker.value = '';
  renderProductCards();
});

// Delete Product
byId('remove')?.addEventListener('click', () => {
  if (!active) return;
  const targetName = active.name;
  const targetId = active.id;
  if (!confirm(`Are you sure you want to permanently delete "${targetName}" from the store?`)) return;

  runOperation(editForm, async () => {
    const next = structuredClone(catalog);
    next.products = next.products.filter(p => p.id !== targetId);
    next.slides = next.slides.filter(s => s.id !== targetId);
    next.featured = next.featured.filter(x => x !== targetId);

    await saveCatalog(next);

    draft.slides = draft.slides.filter(s => s.id !== targetId);
    draft.featured = draft.featured.filter(x => x !== targetId);

    active = null;
    editPanel.hidden = true;
    fillProductOptions(picker, '');
    renderProductCards();
    updateOverview();
    drawLayout();

    showStatus(`Deleted "${targetName}" successfully.`);
  });
});

// --- REUSABLE FIELD ATTACHMENT & FORM WIRING ---
for (const form of [createForm, editForm]) {
  const fieldsContainer = form.querySelector('.fields-grid');
  fieldsContainer.append(byId('fields').content.cloneNode(true));

  const photoInput = controls(form).photo;
  const previewImg = form.querySelector('.preview');
  const noPreviewText = form.querySelector('.no-preview-text');
  let currentFile, prepared, previewUrl;

  function prepare() {
    if (photoInput.files[0] !== currentFile) {
      currentFile = photoInput.files[0];
      prepared = currentFile ? import('/media.js').then(m => m.picture(currentFile)) : null;
    }
    return prepared;
  }

  photoInput.onchange = async () => {
    const chosen = photoInput.files[0];
    try {
      const blob = await prepare();
      if (chosen !== photoInput.files[0]) return;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = blob ? URL.createObjectURL(blob) : null;
      if (previewUrl) {
        previewImg.src = previewUrl;
        previewImg.hidden = false;
        if (noPreviewText) noPreviewText.hidden = true;
      } else if (form === editForm && active?.img) {
        previewImg.src = active.img;
        previewImg.hidden = false;
        if (noPreviewText) noPreviewText.hidden = true;
      } else {
        previewImg.hidden = true;
        if (noPreviewText) noPreviewText.hidden = false;
      }
      message(form, '');
    } catch (err) {
      if (chosen === photoInput.files[0]) {
        message(form, 'Could not generate local preview. File can still be uploaded if under 10 MB.', true);
      }
    }
  };

  form.onsubmit = e => {
    e.preventDefault();
    runOperation(form, async () => {
      const fields = controls(form);
      const isNew = form === createForm;
      const product = isNew ? { id: 'product-' + crypto.randomUUID() } : { ...active };

      for (const k of ['name', 'detail', 'tag', 'category', 'stock']) {
        if (fields[k]) product[k] = fields[k].value.trim();
      }
      product.price = fields.price.valueAsNumber;
      product.sample = fields.sample.checked;
      product.img = product.img || '/assets/' + (defaults[product.category] || 'phone.svg');

      let blob;
      try {
        blob = await prepare();
      } catch {}

      // Upload image/blob if provided
      if (blob) {
        const upload = await fetch('/api/product-image', { method: 'POST', body: blob });
        if (!upload.ok) {
          const errData = await upload.json().catch(() => ({}));
          throw Error(errData.error || 'Picture upload failed. Please try again.');
        }
        product.img = (await upload.json()).path;
      } else if (photoInput.files[0]) {
        const upload = await fetch('/api/product-image', { method: 'POST', body: photoInput.files[0] });
        if (!upload.ok) {
          const errData = await upload.json().catch(() => ({}));
          throw Error(errData.error || 'File upload failed. Please try again.');
        }
        product.img = (await upload.json()).path;
      }

      const next = structuredClone(catalog);
      if (isNew) {
        next.products.push(product);
      } else {
        const idx = next.products.findIndex(p => p.id === product.id);
        if (idx >= 0) next.products[idx] = product;
      }

      await saveCatalog(next);

      if (isNew) {
        form.reset();
        previewImg.hidden = true;
        if (noPreviewText) noPreviewText.hidden = false;
        currentFile = null;
        prepared = null;
        fillProductOptions(picker, '');
        renderProductCards();
        updateOverview();
        message(form, `✓ Created product "${product.name}" successfully! Form reset.`);
      } else {
        active = product;
        byId('editing-product-name').textContent = product.name;
        fillProductOptions(picker, product.id);
        renderProductCards();
        updateOverview();
        message(form, `✓ Saved changes for "${product.name}".`);
      }
      drawLayout();
    });
  };
}

// --- HOMEPAGE SLIDER & FEATURED LAYOUT ---
const layoutForm = byId('layout');
let draft = { slides: [], featured: [] };

function resetLayout() {
  draft = {
    slides: structuredClone(catalog.slides || []),
    featured: [...(catalog.featured || [])]
  };
  drawLayout();
}

function drawLayout() {
  renderSlidesList();
  renderFeaturedList();
}

function renderSlidesList() {
  const root = byId('slides');
  root.replaceChildren();

  draft.slides.forEach((item, index) => {
    const row = document.createElement('div');
    row.className = 'layout-item-row';

    // Product picker
    const productCol = document.createElement('div');
    productCol.className = 'field-item';
    const productLabel = document.createElement('span');
    productLabel.className = 'field-label';
    productLabel.textContent = `Slide ${index + 1} Target Product`;
    const select = document.createElement('select');
    fillProductOptions(select, item.id);
    select.onchange = () => {
      item.id = select.value;
    };
    productCol.append(productLabel, select);

    // Headline input
    const headlineCol = document.createElement('div');
    headlineCol.className = 'field-item';
    const headlineLabel = document.createElement('span');
    headlineLabel.className = 'field-label';
    headlineLabel.textContent = 'Offer Headline Banner';
    const headlineInput = document.createElement('input');
    headlineInput.value = item.title || '';
    headlineInput.maxLength = 90;
    headlineInput.required = true;
    headlineInput.placeholder = 'e.g. The Pro upgrade.';
    headlineInput.oninput = () => {
      item.title = headlineInput.value;
    };
    headlineCol.append(headlineLabel, headlineInput);

    // Reorder & delete tools
    const tools = document.createElement('div');
    tools.className = 'layout-tools';

    const moveUpBtn = actionBtn('↑ Up', () => moveSlide(index, -1), index === 0);
    const moveDownBtn = actionBtn('↓ Down', () => moveSlide(index, 1), index === draft.slides.length - 1);
    const removeBtn = actionBtn('✕ Remove', () => {
      draft.slides.splice(index, 1);
      drawLayout();
    });
    removeBtn.className = 'btn-danger';

    tools.append(moveUpBtn, moveDownBtn, removeBtn);
    row.append(productCol, headlineCol, tools);
    root.append(row);
  });
}

function moveSlide(index, offset) {
  const target = index + offset;
  if (target < 0 || target >= draft.slides.length) return;
  const temp = draft.slides[index];
  draft.slides[index] = draft.slides[target];
  draft.slides[target] = temp;
  drawLayout();
}

function renderFeaturedList() {
  const root = byId('featured');
  root.replaceChildren();

  draft.featured.forEach((productId, index) => {
    const row = document.createElement('div');
    row.className = 'layout-item-row';

    const col = document.createElement('div');
    col.className = 'field-item';
    col.style.gridColumn = '1 / span 2';
    const label = document.createElement('span');
    label.className = 'field-label';
    label.textContent = `Featured Slot ${index + 1}`;
    const select = document.createElement('select');
    fillProductOptions(select, productId);
    select.onchange = () => {
      draft.featured[index] = select.value;
    };
    col.append(label, select);

    const tools = document.createElement('div');
    tools.className = 'layout-tools';

    const moveUpBtn = actionBtn('↑ Up', () => moveFeatured(index, -1), index === 0);
    const moveDownBtn = actionBtn('↓ Down', () => moveFeatured(index, 1), index === draft.featured.length - 1);
    const removeBtn = actionBtn('✕ Remove', () => {
      draft.featured.splice(index, 1);
      drawLayout();
    });
    removeBtn.className = 'btn-danger';

    tools.append(moveUpBtn, moveDownBtn, removeBtn);
    row.append(col, tools);
    root.append(row);
  });
}

function moveFeatured(index, offset) {
  const target = index + offset;
  if (target < 0 || target >= draft.featured.length) return;
  const temp = draft.featured[index];
  draft.featured[index] = draft.featured[target];
  draft.featured[target] = temp;
  drawLayout();
}

function actionBtn(label, fn, disabled = false) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn-secondary';
  b.textContent = label;
  b.disabled = disabled;
  b.onclick = fn;
  return b;
}

byId('addSlide')?.addEventListener('click', () => {
  const p = active || catalog.products[0];
  if (p) {
    draft.slides.push({ id: p.id, title: p.name });
    drawLayout();
  }
});

byId('addFeatured')?.addEventListener('click', () => {
  const p = catalog.products.find(p => !draft.featured.includes(p.id)) || catalog.products[0];
  if (p) {
    draft.featured.push(p.id);
    drawLayout();
  }
});

layoutForm?.addEventListener('submit', e => {
  e.preventDefault();
  runOperation(layoutForm, async () => {
    await saveCatalog({ ...catalog, ...draft });
    resetLayout();
    updateOverview();
    const out = layoutForm.querySelector('output');
    if (out) out.textContent = '✓ Homepage slider & layout saved successfully!';
  });
});

// --- REGISTERED CUSTOMERS TAB ---
async function loadCustomers() {
  const container = byId('customers-container');
  try {
    const res = await fetch('/api/admin/customers');
    if (!res.ok) throw Error('Could not load customers.');
    const data = await res.json();
    customersList = data.customers || [];
    renderCustomersTable(customersList);
    updateOverview();
  } catch (err) {
    container.innerHTML = `<p style="color:#dc2626;">${err.message}</p>`;
  }
}

function renderCustomersTable(list) {
  const container = byId('customers-container');
  if (!list.length) {
    container.innerHTML = '<p style="color:#64748b;padding:20px;text-align:center;">No customer accounts registered yet.</p>';
    return;
  }

  container.innerHTML = `
    <div class="table-responsive">
      <table class="dash-table">
        <thead>
          <tr>
            <th>Customer Name</th>
            <th>Phone (Call / WhatsApp)</th>
            <th>Email Address</th>
            <th>Registered Date</th>
          </tr>
        </thead>
        <tbody>
          ${list.map(c => {
            const dateStr = c.createdAt
              ? new Date(c.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
              : '—';
            const cleanPhone = (c.phone || '').replace(/[^0-9]/g, '');
            return `
              <tr>
                <td><strong>${c.name}</strong></td>
                <td>
                  <div style="display:flex;align-items:center;gap:10px;">
                    <a href="tel:${c.phone}" class="action-link">${c.phone}</a>
                    ${cleanPhone ? `<a href="https://wa.me/${cleanPhone}" target="_blank" rel="noopener" style="color:#16a34a;font-size:12px;font-weight:600;" title="Message on WhatsApp">WhatsApp &nearr;</a>` : ''}
                  </div>
                </td>
                <td>${c.email}</td>
                <td style="color:#64748b;">${dateStr}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}

// Filter customers
byId('customer-search-input')?.addEventListener('input', e => {
  const q = e.target.value.toLowerCase().trim();
  if (!q) {
    renderCustomersTable(customersList);
    return;
  }
  const filtered = customersList.filter(c =>
    (c.name && c.name.toLowerCase().includes(q)) ||
    (c.phone && c.phone.includes(q)) ||
    (c.email && c.email.toLowerCase().includes(q))
  );
  renderCustomersTable(filtered);
});

// --- API COMMUNICATIONS ---
async function saveCatalog(next) {
  const res = await fetch('/api/admin', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ version, catalog: next })
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || 'Save failed.');
  catalog = next;
  version = data.version;
}

async function runOperation(form, operation) {
  if (editor.inert) return;
  editor.inert = true;
  message(form, 'Saving changes…');
  try {
    await operation();
  } catch (e) {
    message(form, e.message, true);
  } finally {
    editor.inert = false;
  }
}

// Initial Boot
(async () => {
  try {
    const res = await fetch('/api/admin');
    if (!res.ok) throw Error('Please sign in with the store owner account.');
    ({ catalog, version } = await res.json());

    fillProductOptions(picker, '');
    renderProductCards();
    resetLayout();
    await loadCustomers();
    updateOverview();

    editor.hidden = false;
    showStatus('');
  } catch (e) {
    showStatus(e.message, true);
  }
})();

// Periodic background sync with version checking
async function syncAdmin() {
  if (document.hidden || editor.inert || !version) return;
  try {
    const res = await fetch('/catalog-version');
    if (!res.ok) return;
    const data = await res.json();
    if (data.version !== version) {
      location.reload();
    }
    await loadCustomers();
  } catch {}
}

setInterval(syncAdmin, 20000);
document.addEventListener('visibilitychange', syncAdmin);
