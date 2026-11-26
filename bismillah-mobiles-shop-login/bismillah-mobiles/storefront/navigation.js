const searchPanel = document.querySelector('#search-panel');
const searchTrigger = document.querySelector('.search-trigger');
const dismissBtn = document.querySelector('.dismiss');
const menu = document.querySelector('.category-menu');

if (searchTrigger && searchPanel) {
  searchTrigger.addEventListener('click', () => {
    searchPanel.showModal();
    const queryInput = document.querySelector('#query');
    if (queryInput) queryInput.focus();
  });
}

if (dismissBtn && searchPanel) {
  dismissBtn.addEventListener('click', () => searchPanel.close());
}

if (menu) {
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) menu.open = false;
  });
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      menu.open = false;
      const sum = menu.querySelector('summary');
      if (sum) sum.focus();
    }
  });
}

if (document.body.classList.contains('shop-page')) {
  const params = new URLSearchParams(location.search);
  const searchInput = document.querySelector('#search');
  if (searchInput && params.get('q')) {
    searchInput.value = params.get('q');
  }
  const category = params.get('category');
  if (typeof products !== 'undefined' && category) {
    const validCategory = products.some(p => p.category === category);
    selectCategory(validCategory ? category : 'All products');
  } else if (typeof selectCategory === 'function') {
    selectCategory('All products');
  }
} else {
  // On homepage, promo buttons navigate to shop with correct filter
  for (const [id, category] of [['accessories', 'Accessories'], ['phones', 'Smartphones']]) {
    const el = document.getElementById(id);
    if (el) {
      el.onclick = () => location.assign('shop.html?category=' + category);
    }
  }
}
