let filter = 'All products';
const grid = document.querySelector('#products');
const search = document.querySelector('#search');
const detailsDialog = document.querySelector('#details');
const cartDialog = document.querySelector('#cart-dialog');
const customerAuthDialog = document.querySelector('#customer-auth-dialog');
const whatsappPreviewDialog = document.querySelector('#whatsapp-preview-dialog');

let currentCustomer = null;
let pendingWhatsAppEnquiry = false;

const money = n => '₹' + Number(n).toLocaleString('en-IN');

/* Cart Management */
function getCart() {
  try {
    return JSON.parse(localStorage.getItem('bm_cart') || '[]');
  } catch {
    return [];
  }
}

function saveCart(cart) {
  localStorage.setItem('bm_cart', JSON.stringify(cart));
  updateCartBadges();
}

function updateCartBadges() {
  const cart = getCart();
  const totalCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const badge = document.querySelector('#cart-count-badge');
  if (badge) badge.textContent = totalCount;
  const drawerCount = document.querySelector('#cart-drawer-count');
  if (drawerCount) drawerCount.textContent = totalCount;
}

let pendingCartItem = null;

function addToCart(productId, qty = 1) {
  const p = products.find(prod => prod.id === productId);
  if (!p || p.stock === 'out') {
    alert('This product is currently out of stock.');
    return;
  }

  // Require account login before adding to cart
  if (!currentCustomer) {
    pendingCartItem = { productId, qty };
    if (detailsDialog && detailsDialog.open) detailsDialog.close();
    openCustomerAuth('login');
    const status = document.querySelector('#login-form .auth-status');
    if (status) {
      status.textContent = 'Please log in to add items to your cart.';
      status.style.color = 'var(--grey-dark)';
    }
    return;
  }

  const cart = getCart();
  const existing = cart.find(item => item.id === productId);
  if (existing) {
    existing.quantity = Math.max(1, existing.quantity + qty);
  } else {
    cart.push({
      id: p.id,
      name: p.name,
      price: p.price,
      img: p.img,
      category: p.category,
      quantity: Math.max(1, qty)
    });
  }
  saveCart(cart);
  openCart();
}

function updateCartQuantity(productId, newQty) {
  let cart = getCart();
  if (newQty <= 0) {
    cart = cart.filter(item => item.id !== productId);
  } else {
    const item = cart.find(i => i.id === productId);
    if (item) item.quantity = newQty;
  }
  saveCart(cart);
  renderCartDrawer();
}

function removeFromCart(productId) {
  const cart = getCart().filter(item => item.id !== productId);
  saveCart(cart);
  renderCartDrawer();
}

let savedCartScrollY = 0;

function openCart() {
  savedCartScrollY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
  renderCartDrawer();
  if (cartDialog && !cartDialog.open) cartDialog.showModal();
}

function closeCart() {
  if (cartDialog && cartDialog.open) {
    cartDialog.close();
  }
  window.scrollTo({ top: savedCartScrollY, behavior: 'instant' });
}

function renderCartDrawer() {
  const cart = getCart();
  const container = document.querySelector('#cart-items-container');
  const footer = document.querySelector('#cart-drawer-footer');
  const totalAmount = document.querySelector('#cart-total-amount');

  if (!cart.length) {
    container.innerHTML = '<div class="cart-empty-message"><p>Your shopping cart is empty.</p><p style="font-size:13px;color:var(--grey-mid);">Explore our phones and accessories to add items.</p></div>';
    if (footer) footer.style.display = 'none';
    return;
  }

  if (footer) footer.style.display = 'block';
  let total = 0;
  let html = '';

  for (const item of cart) {
    const lineTotal = item.price * item.quantity;
    total += lineTotal;
    html += `
      <div class="cart-item">
        <img class="cart-item-img" src="${item.img}" alt="${item.name}">
        <div class="cart-item-info">
          <h4>${item.name}</h4>
          <span class="item-unit-price">${money(item.price)} each</span>
          <div class="item-subtotal">Subtotal: ${money(lineTotal)}</div>
        </div>
        <div class="cart-item-actions">
          <div class="qty-control">
            <button type="button" class="qty-btn" onclick="updateCartQuantity('${item.id}', ${item.quantity - 1})">-</button>
            <span class="qty-display">${item.quantity}</span>
            <button type="button" class="qty-btn" onclick="updateCartQuantity('${item.id}', ${item.quantity + 1})">+</button>
          </div>
          <button type="button" class="remove-cart-item" onclick="removeFromCart('${item.id}')">Remove</button>
        </div>
      </div>
    `;
  }

  container.innerHTML = html;
  if (totalAmount) totalAmount.textContent = money(total);
}

/* Product Catalogue Rendering */
function render() {
  if (!grid) return;
  const isShop = document.body.classList.contains('shop-page');
  const sourceList = isShop ? products : (typeof featuredProducts !== 'undefined' ? featuredProducts : products);
  const urlParams = new URLSearchParams(location.search);
  const urlQ = urlParams.get('q') ? urlParams.get('q').toLowerCase().trim() : '';
  const q = search ? search.value.toLowerCase().trim() : urlQ;

  const shown = sourceList.filter(p => {
    const matchesFilter = filter === 'All products' || p.category === filter;
    const matchesQuery = !q || (p.name + ' ' + p.category + ' ' + p.detail).toLowerCase().includes(q);
    return matchesFilter && matchesQuery;
  });

  grid.classList.toggle('filtered', filter !== 'All products' || !!q);

  if (!shown.length) {
    grid.innerHTML = '<div class="empty" style="grid-column:1/-1;padding:50px 20px;text-align:center;background:var(--grey-bg);border-radius:12px;color:var(--grey-mid);">No products found matching your criteria. Try another search or category.</div>';
  } else {
    grid.innerHTML = shown.map(p => {
      const isOut = p.stock === 'out';
      const tagLabel = isOut ? 'Out of stock' : p.tag;
      const tagClass = isOut ? 'tag out-of-stock' : 'tag';
      return `
        <article class="product" data-id="${p.id}">
          <div class="product-image" onclick="showProductDetails('${p.id}')">
            <span class="${tagClass}">${tagLabel}</span>
            <img src="${p.img}" alt="${p.name}" loading="lazy">
          </div>
          <div class="product-copy">
            <span class="category">${p.category}</span>
            <h3 onclick="showProductDetails('${p.id}')">${p.name}</h3>
            <p>${p.detail}</p>
            <div class="product-bottom">
              <span class="price">${money(p.price)}</span>
              <div class="product-actions">
                <button type="button" class="view-btn" onclick="showProductDetails('${p.id}')">View</button>
                <button type="button" class="add-cart-btn" ${isOut ? 'disabled' : ''} onclick="addToCart('${p.id}', 1)">
                  ${isOut ? 'Out of stock' : 'Add to cart'}
                </button>
              </div>
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  const countElem = document.querySelector('#count');
  if (countElem) {
    countElem.textContent = shown.length + (shown.length === 1 ? ' product' : ' products');
  }
}

function selectCategory(c) {
  filter = c;
  document.querySelectorAll('[data-filter]').forEach(b => {
    const isSelected = b.dataset.filter === c;
    b.classList.toggle('selected', isSelected);
    b.setAttribute('aria-pressed', String(isSelected));
  });
  render();
}

/* Product Detail Modal */
window.showProductDetails = function(productId) {
  const p = products.find(prod => prod.id === productId);
  if (!p) return;
  const isOut = p.stock === 'out';
  const content = document.querySelector('#dialog-content');
  content.innerHTML = `
    <img src="${p.img}" alt="${p.name}">
    <span class="section-kicker">${p.sample ? 'SAMPLE · ' : ''}${p.category.toUpperCase()}</span>
    <h2>${p.name}</h2>
    <div>
      <span class="stock-badge ${isOut ? 'stock-out' : 'stock-in'}">${isOut ? 'Out of stock' : 'In stock'}</span>
    </div>
    <p>${p.detail}</p>
    <div class="price">${money(p.price)}</div>
    ${p.sample ? '<p style="font-size:12px;color:var(--grey-mid);font-style:italic;">Sample product model and illustrative pricing.</p>' : ''}
    <div class="detail-actions-row">
      ${!isOut ? `
        <div class="qty-control">
          <button type="button" class="qty-btn" id="detail-qty-minus">-</button>
          <span class="qty-display" id="detail-qty-val">1</span>
          <button type="button" class="qty-btn" id="detail-qty-plus">+</button>
        </div>
        <button type="button" class="button primary" id="detail-add-cart-btn">Add to cart</button>
      ` : `
        <button type="button" class="button primary" disabled style="opacity:0.5;">Out of stock</button>
      `}
      <button type="button" class="button secondary" id="detail-contact-btn">Ask about this</button>
    </div>
  `;

  if (!detailsDialog.open) detailsDialog.showModal();

  let detailQty = 1;
  const qtyVal = document.querySelector('#detail-qty-val');
  const minusBtn = document.querySelector('#detail-qty-minus');
  const plusBtn = document.querySelector('#detail-qty-plus');
  const addBtn = document.querySelector('#detail-add-cart-btn');
  const contactBtn = document.querySelector('#detail-contact-btn');

  if (minusBtn) minusBtn.onclick = () => { if (detailQty > 1) { detailQty--; qtyVal.textContent = detailQty; } };
  if (plusBtn) plusBtn.onclick = () => { detailQty++; qtyVal.textContent = detailQty; };
  if (addBtn) addBtn.onclick = () => { addToCart(p.id, detailQty); detailsDialog.close(); };
  if (contactBtn) contactBtn.onclick = contact;
};

/* Contact Dialog (3 Working Actions) */
function contact() {
  const content = document.querySelector('#dialog-content');
  content.innerHTML = `
    <span class="section-kicker">BISMILLAH MOBILES</span>
    <h2>Let’s get connected.</h2>
    <p>Reach our store directly for instant product support, pricing enquiries, or visits.</p>
    <div class="shop-contact">
      <a class="contact-action-btn" href="tel:+919486475357">
        <span class="contact-icon">📞</span>
        <div>
          <strong>Call 94864 75357</strong>
          <small>Direct phone line: +91 94864 75357</small>
        </div>
      </a>
      <a class="contact-action-btn" href="https://wa.me/917708277641" target="_blank" rel="noopener">
        <span class="contact-icon">💬</span>
        <div>
          <strong>WhatsApp 77082 77641</strong>
          <small>Instant chat: https://wa.me/917708277641</small>
        </div>
      </a>
      <a class="contact-action-btn" href="https://maps.app.goo.gl/huuHxYB6mDpQHqQE8" target="_blank" rel="noopener">
        <span class="contact-icon">📍</span>
        <div>
          <strong>Get directions on Google Maps</strong>
          <small>Visit our store in person</small>
        </div>
      </a>
    </div>
    <button class="button primary" id="back-browse">Continue exploring</button>
  `;
  if (!detailsDialog.open) detailsDialog.showModal();
  document.querySelector('#back-browse').onclick = () => detailsDialog.close();
}

/* Customer Auth Dialog Logic */
async function checkCustomerAuth() {
  try {
    const res = await fetch('/api/customer/me');
    if (!res.ok) return;
    const data = await res.json();
    currentCustomer = data.customer || null;
    updateCustomerAuthUI();
  } catch {
    currentCustomer = null;
  }
}

function updateCustomerAuthUI() {
  const label = document.querySelector('#customer-account-label');
  if (label) {
    if (currentCustomer) {
      label.textContent = currentCustomer.name.split(' ')[0] || 'Account';
    } else {
      label.textContent = 'Log in';
    }
  }
}

function switchAuthTab(mode = 'signup') {
  const signupForm = document.querySelector('#signup-form');
  const loginForm = document.querySelector('#login-form');
  const profileView = document.querySelector('#customer-profile-view');
  const heading = document.querySelector('#auth-heading');

  if (currentCustomer) {
    if (heading) heading.textContent = 'Customer account';
    if (signupForm) {
      signupForm.hidden = true;
      signupForm.setAttribute('inert', '');
      signupForm.style.display = 'none';
    }
    if (loginForm) {
      loginForm.hidden = true;
      loginForm.setAttribute('inert', '');
      loginForm.style.display = 'none';
    }
    if (profileView) {
      profileView.hidden = false;
      profileView.removeAttribute('inert');
      profileView.style.display = 'block';
      const pName = document.querySelector('#profile-name');
      const pPhone = document.querySelector('#profile-phone');
      const pEmail = document.querySelector('#profile-email');
      if (pName) pName.textContent = currentCustomer.name;
      if (pPhone) pPhone.textContent = currentCustomer.phone;
      if (pEmail) pEmail.textContent = currentCustomer.email;
    }
    return;
  }

  if (profileView) {
    profileView.hidden = true;
    profileView.setAttribute('inert', '');
    profileView.style.display = 'none';
  }

  document.querySelectorAll('.auth-status').forEach(el => { el.textContent = ''; });

  if (mode === 'login') {
    if (heading) heading.textContent = 'Log in';
    const submitBtn = document.querySelector('#login-submit-btn');
    if (submitBtn) submitBtn.textContent = pendingWhatsAppEnquiry ? 'Log in & review enquiry' : 'Log in';
    if (loginForm) {
      loginForm.hidden = false;
      loginForm.removeAttribute('inert');
      loginForm.style.display = 'grid';
    }
    if (signupForm) {
      signupForm.hidden = true;
      signupForm.setAttribute('inert', '');
      signupForm.style.display = 'none';
    }
  } else {
    // Default to 'signup'
    if (heading) heading.textContent = 'Create an account';
    if (signupForm) {
      signupForm.hidden = false;
      signupForm.removeAttribute('inert');
      signupForm.style.display = 'grid';
    }
    if (loginForm) {
      loginForm.hidden = true;
      loginForm.setAttribute('inert', '');
      loginForm.style.display = 'none';
    }
  }
}

function openCustomerAuth(mode = 'signup') {
  switchAuthTab(mode);
  if (!customerAuthDialog.open) customerAuthDialog.showModal();
}

/* WhatsApp Enquiry Flow */
async function initiateWhatsAppEnquiry() {
  const cart = getCart();
  if (!cart.length) {
    alert('Your shopping cart is empty. Add products before sending to WhatsApp.');
    return;
  }

  // 1. Check if customer signed in
  if (!currentCustomer) {
    pendingWhatsAppEnquiry = true;
    cartDialog.close();
    openCustomerAuth('signup');
    return;
  }

  // 2. Check latest prices and stock on server
  const notif = document.querySelector('#cart-notification');
  if (notif) notif.hidden = true;

  try {
    const res = await fetch('/api/cart/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: cart })
    });
    const result = await res.json();

    if (!res.ok) throw Error(result.error || 'Cart verification failed.');

    if (!result.valid && result.changes && result.changes.length > 0) {
      // Something changed! Update cart and show notification
      const changesList = [];
      let updatedCart = getCart();

      for (const change of result.changes) {
        if (change.reason === 'removed') {
          changesList.push(`• ${change.name} is no longer in our catalogue and was removed.`);
          updatedCart = updatedCart.filter(i => i.id !== change.id);
        } else if (change.reason === 'out_of_stock') {
          changesList.push(`• ${change.name} is currently out of stock.`);
        } else if (change.reason === 'price_changed') {
          changesList.push(`• ${change.name}: price updated from ${money(change.oldPrice)} to ${money(change.newPrice)}.`);
          const cartItem = updatedCart.find(i => i.id === change.id);
          if (cartItem) cartItem.price = change.newPrice;
        }
      }

      saveCart(updatedCart);
      renderCartDrawer();

      if (notif) {
        notif.innerHTML = `<strong>Cart updated with latest stock and prices:</strong><ul>${changesList.map(c => `<li>${c}</li>`).join('')}</ul><p style="margin:6px 0 0;">Please review your updated cart before proceeding.</p>`;
        notif.hidden = false;
      }
      return;
    }

    // 3. Format WhatsApp message exactly as requested
    const currentCart = getCart();
    let itemsText = '';
    let total = 0;

    for (const item of currentCart) {
      const lineTotal = item.price * item.quantity;
      total += lineTotal;
      itemsText += `${item.name} × ${item.quantity} — ₹${lineTotal.toLocaleString('en-IN')}\n`;
    }

    const message = `Hi Bismillah Mobiles, I’m interested in these products:\n\n${itemsText}\nEstimated total: ₹${total.toLocaleString('en-IN')}\n\nName: ${currentCustomer.name}\nCallback number: ${currentCustomer.phone}\n\nPlease confirm availability and the final price.`;

    document.querySelector('#whatsapp-message-text').textContent = message;
    const whatsappUrl = `https://wa.me/917708277641?text=${encodeURIComponent(message)}`;
    document.querySelector('#whatsapp-proceed-link').href = whatsappUrl;

    cartDialog.close();
    whatsappPreviewDialog.showModal();
  } catch (err) {
    alert('Verification error: ' + err.message);
  }
}

/* Event Listeners Initialization */
document.addEventListener('DOMContentLoaded', () => {
  updateCartBadges();
  checkCustomerAuth();

  // Search input
  if (search) search.oninput = render;

  // Filter buttons on shop page
  document.querySelectorAll('[data-filter]').forEach(b => {
    b.onclick = () => selectCategory(b.dataset.filter);
  });

  // Contact triggers
  document.querySelectorAll('[data-contact]').forEach(b => {
    b.onclick = contact;
  });

  // Cart trigger in header
  const cartTrigger = document.querySelector('#cart-trigger-btn');
  if (cartTrigger) cartTrigger.onclick = openCart;

  // Mobile cart button in header or nav if present
  const mobileCartBtn = document.querySelector('#mobile-cart-btn');
  if (mobileCartBtn) mobileCartBtn.onclick = (e) => { e.preventDefault(); openCart(); };

  // Customer account trigger in header
  const accountBtn = document.querySelector('#customer-account-btn');
  if (accountBtn) accountBtn.onclick = () => openCustomerAuth(currentCustomer ? 'profile' : 'login');

  // Checkout button in cart
  const checkoutBtn = document.querySelector('#send-whatsapp-checkout-btn');
  if (checkoutBtn) checkoutBtn.onclick = initiateWhatsAppEnquiry;

  // Dialog close handlers
  const closeDetails = document.querySelector('#details .close');
  if (closeDetails) closeDetails.onclick = () => detailsDialog.close();
  detailsDialog.onclick = e => { if (e.target === detailsDialog) detailsDialog.close(); };

  const closeDrawer = document.querySelector('.close-drawer');
  if (closeDrawer) closeDrawer.onclick = () => closeCart();
  cartDialog.onclick = e => { if (e.target === cartDialog) closeCart(); };
  cartDialog.addEventListener('cancel', () => {
    setTimeout(() => {
      window.scrollTo({ top: savedCartScrollY, behavior: 'instant' });
    }, 0);
  });

  const closeAuth = document.querySelector('.close-auth');
  if (closeAuth) closeAuth.onclick = () => customerAuthDialog.close();
  customerAuthDialog.onclick = e => { if (e.target === customerAuthDialog) customerAuthDialog.close(); };

  const closePreview = document.querySelector('.close-preview');
  if (closePreview) closePreview.onclick = () => whatsappPreviewDialog.close();
  const backBtn = document.querySelector('#whatsapp-back-btn');
  if (backBtn) backBtn.onclick = () => { whatsappPreviewDialog.close(); openCart(); };

  // Auth switch buttons (footer link is the only control)
  const switchToLogin = document.querySelector('#switch-to-login');
  if (switchToLogin) switchToLogin.onclick = (e) => { e.preventDefault(); switchAuthTab('login'); };
  const switchToSignup = document.querySelector('#switch-to-signup');
  if (switchToSignup) switchToSignup.onclick = (e) => { e.preventDefault(); switchAuthTab('signup'); };

  const profileReturn = document.querySelector('#profile-continue-cart');
  if (profileReturn) profileReturn.onclick = () => { customerAuthDialog.close(); openCart(); };

  // Customer Logout
  const customerLogoutBtn = document.querySelector('#customer-logout-btn');
  if (customerLogoutBtn) {
    customerLogoutBtn.onclick = async () => {
      await fetch('/api/customer/logout', { method: 'POST' });
      currentCustomer = null;
      updateCustomerAuthUI();
      customerAuthDialog.close();
    };
  }

  // Signup form submit
  const signupForm = document.querySelector('#signup-form');
  if (signupForm) {
    signupForm.onsubmit = async e => {
      e.preventDefault();
      const status = signupForm.querySelector('.auth-status');
      status.textContent = 'Creating account…';
      status.style.color = 'var(--grey-dark)';

      const fd = new FormData(signupForm);
      const payload = {
        name: fd.get('name'),
        phone: fd.get('phone'),
        email: fd.get('email'),
        password: fd.get('password')
      };

      try {
        const res = await fetch('/api/customer/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) throw Error(data.error || 'Signup failed.');
        currentCustomer = data.customer;
        updateCustomerAuthUI();
        signupForm.reset();
        customerAuthDialog.close();
        if (pendingCartItem) {
          const itemToAdd = pendingCartItem;
          pendingCartItem = null;
          addToCart(itemToAdd.productId, itemToAdd.qty);
        } else if (pendingWhatsAppEnquiry) {
          pendingWhatsAppEnquiry = false;
          initiateWhatsAppEnquiry();
        } else if (getCart().length > 0) {
          openCart();
        }
      } catch (err) {
        status.textContent = err.message;
        status.style.color = '#c92a2a';
      }
    };
  }

  // Login form submit
  const loginForm = document.querySelector('#login-form');
  if (loginForm) {
    loginForm.onsubmit = async e => {
      e.preventDefault();
      const status = loginForm.querySelector('.auth-status');
      status.textContent = 'Logging in…';
      status.style.color = 'var(--grey-dark)';

      const fd = new FormData(loginForm);
      const payload = {
        email: fd.get('email'),
        password: fd.get('password')
      };

      try {
        const res = await fetch('/api/customer/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) throw Error(data.error || 'Login failed.');

        if (data.role === 'admin' && data.redirect) {
          window.location.href = data.redirect;
          return;
        }

        currentCustomer = data.customer;
        updateCustomerAuthUI();
        loginForm.reset();
        customerAuthDialog.close();
        if (pendingCartItem) {
          const itemToAdd = pendingCartItem;
          pendingCartItem = null;
          addToCart(itemToAdd.productId, itemToAdd.qty);
        } else if (pendingWhatsAppEnquiry) {
          pendingWhatsAppEnquiry = false;
          initiateWhatsAppEnquiry();
        } else if (getCart().length > 0) {
          openCart();
        }
      } catch (err) {
        status.textContent = err.message;
        status.style.color = '#c92a2a';
      }
    };
  }

  // Year in footer
  const yearElem = document.querySelector('#year');
  if (yearElem) yearElem.textContent = new Date().getFullYear();

  render();
});

// Global functions for inline attributes
window.updateCartQuantity = updateCartQuantity;
window.removeFromCart = removeFromCart;
window.addToCart = addToCart;
