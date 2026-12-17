/* =====================================================
   KALA VEDIKA – Main Application Logic
   ===================================================== */

/* --- SECURITY: HTML SANITIZER --- */
function sanitizeText(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

let state = {
  founders: [],
  members: [],
  generations: [],
  achievements: [],
  events: [],
  feedback: [],
  contact: {},
  isAdmin: false,
  adminEmail: null
};

let currentMemberFilter = 'all';
let currentGenFilter = 'all';
let currentMemberSearchQuery = '';
let currentAchievementFilter = 'all';
const MAX_ACHIEVEMENT_PHOTOS = 6;
let achCardSlideIndex = {};
let achCardTouchStartX = 0;
let achLightboxState = { id: null, title: '', category: '', photos: [], index: 0, touchStartX: 0 };
let achPhotoDraft = { mode: 'create', existing: [], existingMeta: [], newItems: [], quality: 0.80, maxWidth: 1200 };
let achDraftEditTarget = null;
let quickAdjustTarget = null;

// Elements
const navbar = document.getElementById('navbar');
const navLinks = document.getElementById('navLinks');
const hamburger = document.getElementById('hamburger');
const adminBtn = document.getElementById('adminBtn');
const adminModal = document.getElementById('adminModal');
const dashboardModal = document.getElementById('dashboardModal');
const itemModal = document.getElementById('itemModal');
const toastEl = document.getElementById('toast');

// API Base
const API = '/api';

/* --- AUTH HELPERS --- */
function getAuthHeaders(additionalHeaders = {}) {
  const token = localStorage.getItem('kv_admin_token');
  const headers = { ...additionalHeaders };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
    headers['x-admin-token'] = token;
  }
  return headers;
}

/* --- INIT --- */
document.addEventListener('DOMContentLoaded', async () => {
  initTheme();
  renderGenSubButtons();
  setupScrollEffects();
  setupIntersectionObservers();
  await checkAuthStatus();
  
  await Promise.all([
    fetchFounders(),
    fetchMembers(),
    fetchGenerations(),
    fetchAchievements(),
    fetchEvents(),
    fetchContact()
  ]);
  
  updateStats();
  checkTodayEvent();
});

/* --- SCROLL & NAV --- */
function setupScrollEffects() {
  window.addEventListener('scroll', () => {
    if (window.scrollY > 50) {
      navbar.classList.add('scrolled');
    } else {
      navbar.classList.remove('scrolled');
    }
    
    // Highlight nav links
    const sections = document.querySelectorAll('section');
    let current = '';
    sections.forEach(section => {
      const sectionTop = section.offsetTop;
      if (window.scrollY >= sectionTop - 100) {
        current = section.getAttribute('id');
      }
    });
    
    document.querySelectorAll('.nav-link').forEach(link => {
      link.classList.remove('active');
      if (link.getAttribute('data-section') === current) {
        link.classList.add('active');
      }
    });
  });
}

function toggleMenu() {
  navLinks.classList.toggle('open');
}

function scrollToSection(selector) {
  if (!selector) return;
  const targetId = selector.startsWith('#') ? selector.slice(1) : selector;
  const el = document.getElementById(targetId) || document.querySelector(selector);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (navLinks) navLinks.classList.remove('open');
  }
}
window.scrollToSection = scrollToSection;

document.querySelectorAll('.nav-link').forEach(link => {
  if (link.closest('#membersNavDropdown')) return;
  link.addEventListener('click', (e) => {
    e.preventDefault();
    closeMembersDropdown();
    scrollToSection(link.getAttribute('href'));
  });
});

function toggleMembersDropdown(e) {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  const dropdown = document.getElementById('membersNavDropdown');
  const toggleBtn = document.getElementById('membersDropdownToggle');
  if (!dropdown) return;
  const isOpen = dropdown.classList.toggle('dropdown-open');
  if (toggleBtn) toggleBtn.setAttribute('aria-expanded', String(isOpen));
}

function closeMembersDropdown() {
  const dropdown = document.getElementById('membersNavDropdown');
  const toggleBtn = document.getElementById('membersDropdownToggle');
  if (dropdown) dropdown.classList.remove('dropdown-open');
  if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'false');
}

function handleMembersNavClick(e) {
  if (e) e.preventDefault();
  const dropdown = document.getElementById('membersNavDropdown');
  const toggleBtn = document.getElementById('membersDropdownToggle');
  if (window.innerWidth <= 768) {
    if (dropdown) {
      const isOpen = dropdown.classList.toggle('dropdown-open');
      if (toggleBtn) toggleBtn.setAttribute('aria-expanded', String(isOpen));
    }
    return;
  }
  if (dropdown) {
    const isOpen = dropdown.classList.toggle('dropdown-open');
    if (toggleBtn) toggleBtn.setAttribute('aria-expanded', String(isOpen));
  }
  scrollToSection('#members');
}

document.addEventListener('click', (e) => {
  const dropdown = document.getElementById('membersNavDropdown');
  if (dropdown && !dropdown.contains(e.target)) {
    closeMembersDropdown();
  }
});

const membersNavDropdownEl = document.getElementById('membersNavDropdown');
if (membersNavDropdownEl) {
  membersNavDropdownEl.addEventListener('mouseleave', () => {
    if (window.innerWidth > 768) {
      closeMembersDropdown();
    }
  });
}

/* --- ANIMATIONS --- */
function setupIntersectionObservers() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
      }
    });
  }, { threshold: 0.1 });

  document.querySelectorAll('.about-grid, .contact-grid, .section-header').forEach(el => {
    el.classList.add('reveal');
  });

  document.querySelectorAll('.reveal').forEach(el => {
    observer.observe(el);
  });
}

/* --- API CALLS --- */
async function fetchFounders() {
  try {
    const res = await fetch(`${API}/founders?_t=${Date.now()}`, { credentials: 'include' });
    state.founders = await res.json();
    renderFounders(state.founders);
    updateStats();
  } catch (err) {
    console.error('Error fetching founders:', err);
  }
}

async function fetchMembers() {
  try {
    const res = await fetch(`${API}/members?_t=${Date.now()}`, { credentials: 'include' });
    state.members = await res.json();
    renderGenSubButtons();
    filterMembers(currentMemberFilter);
    updateStats();
  } catch (err) {
    console.error('Error fetching members:', err);
  }
}

async function fetchGenerations() {
  try {
    const res = await fetch(`${API}/generations?_t=${Date.now()}`, { credentials: 'include' });
    if (res.ok) {
      state.generations = await res.json();
      renderGenSubButtons();
      if (dashboardModal.classList.contains('open') && currentAdminTab === 'members') {
        renderDashboardContent();
      }
    }
  } catch (err) {
    console.error('Error fetching generations:', err);
  }
}

async function fetchAchievements() {
  try {
    const res = await fetch(`${API}/achievements?_t=${Date.now()}`, { credentials: 'include' });
    state.achievements = await res.json();
    filterAchievements(currentAchievementFilter);
  } catch (err) {
    console.error('Error fetching achievements:', err);
  }
}

async function fetchEvents() {
  try {
    const res = await fetch(`${API}/events?_t=${Date.now()}`, { credentials: 'include' });
    state.events = await res.json();
    renderCalendar();
  } catch (err) {
    console.error('Error fetching events:', err);
  }
}

async function fetchContact() {
  try {
    const res = await fetch(`${API}/contact?_t=${Date.now()}`, { credentials: 'include' });
    state.contact = await res.json();
    renderContact();
  } catch (err) {
    console.error('Error fetching contact:', err);
  }
}

function renderContact() {
  const loc = document.getElementById('contact-location-display');
  const email = document.getElementById('contact-email-display');
  const phone = document.getElementById('contact-phone-display');
  const hours = document.getElementById('contact-hours-display');
  
  if (loc && state.contact.location) loc.innerHTML = sanitizeText(state.contact.location).replace(/\n/g, '<br>');
  if (email && state.contact.email) email.innerHTML = sanitizeText(state.contact.email).replace(/\n/g, '<br>');
  if (phone && state.contact.phone) phone.innerHTML = sanitizeText(state.contact.phone).replace(/\n/g, '<br>');
  if (hours && state.contact.hours) hours.innerHTML = sanitizeText(state.contact.hours).replace(/\n/g, '<br>');
}

async function fetchFeedback() {
  if (!state.isAdmin) return;
  try {
    const res = await fetch(`${API}/feedback?_t=${Date.now()}`, {
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    state.feedback = await res.json();
  } catch (err) {
    console.error('Error fetching feedback:', err);
  }
}

function renderAllPublicSections() {
  renderFounders(state.founders);
  renderGenSubButtons();
  filterMembers(currentMemberFilter);
  filterAchievements(currentAchievementFilter);
  renderCalendar();
}

/* --- RENDER FUNCTIONS --- */
function renderFounders(data) {
  const container = document.getElementById('foundersGrid');
  if (!data || data.length === 0) {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">🎭</div><p>No founders listed yet.</p></div>`;
    return;
  }
  
  container.innerHTML = data.map(f => `
    <div class="founder-card reveal" style="position:relative;">
      ${state.isAdmin ? `
        <div class="card-admin-actions">
          <button class="card-admin-btn card-admin-edit" onclick="event.stopPropagation(); openEditModal('founders', '${f._id}')" title="Edit Founder">✏️</button>
          <button class="card-admin-btn card-admin-del" onclick="event.stopPropagation(); deleteItem('founders', '${f._id}')" title="Delete Founder">🗑️</button>
        </div>
      ` : ''}
      <div class="founder-photo">
        ${f.photo ? `<img src="${sanitizeText(f.photo)}" alt="${sanitizeText(f.name)}" loading="lazy" onerror="this.onerror=null; this.parentElement.innerHTML='<div class=\'founder-photo-placeholder\'>👤</div><div class=\'founder-order-badge\'>${sanitizeText(String(f.display_order))}</div>';">` : `<div class="founder-photo-placeholder">👤</div>`}
        <div class="founder-order-badge">${sanitizeText(String(f.display_order))}</div>
      </div>
      <div class="founder-info">
        <h3 class="founder-name">${sanitizeText(f.name)}</h3>
        <div class="founder-designation">${sanitizeText(f.designation)}</div>
        ${f.department ? `<div class="founder-dept">${sanitizeText(f.department)}</div>` : ''}
        ${f.bio ? `<div class="founder-bio">${sanitizeText(f.bio)}</div>` : ''}
        ${f.year ? `<div class="founder-year">Since ${sanitizeText(f.year)}</div>` : ''}
      </div>
    </div>
  `).join('');
  
  setupIntersectionObservers();
}

function handleMemberSearch(query) {
  currentMemberSearchQuery = (query || '').trim().toLowerCase();
  const clearBtn = document.getElementById('memberSearchClearBtn');
  if (clearBtn) {
    clearBtn.style.display = currentMemberSearchQuery ? 'flex' : 'none';
  }
  renderMembers();
}

function clearMemberSearch() {
  const input = document.getElementById('memberSearchInput');
  if (input) {
    input.value = '';
    input.focus();
  }
  currentMemberSearchQuery = '';
  const clearBtn = document.getElementById('memberSearchClearBtn');
  if (clearBtn) clearBtn.style.display = 'none';
  renderMembers();
}

function filterMembers(roleFilter) {
  currentMemberFilter = roleFilter || 'all';
  
  document.querySelectorAll('#membersFilter .filter-btn').forEach(btn => {
    btn.classList.remove('active');
    if (btn.getAttribute('onclick') && btn.getAttribute('onclick').includes(`'${currentMemberFilter}'`)) {
      btn.classList.add('active');
    }
  });

  renderMembers();
}

function parseGenOrder(genStr) {
  const m = String(genStr || '').trim().match(/^(?:gen\s*)?(\d+)$/i);
  return m ? parseInt(m[1], 10) : Number.MAX_SAFE_INTEGER;
}

function getAvailableGenerations() {
  const map = new Map();
  for (const g of (state.generations || [])) {
    const name = String(g && g.name ? g.name : g || '').trim();
    if (name) {
      map.set(name, Number.isFinite(g && g.order) ? g.order : parseGenOrder(name));
    }
  }
  for (const m of (state.members || [])) {
    const name = String(m.gen || '').trim();
    if (name && !map.has(name)) {
      map.set(name, parseGenOrder(name));
    }
  }
  return Array.from(map.entries())
    .map(([name, order]) => ({ name, order }))
    .sort((a, b) => (a.order !== b.order ? a.order - b.order : a.name.localeCompare(b.name)));
}

function renderGenSubButtons() {
  const members = state.members || [];
  const genCounts = {};
  for (const m of members) {
    const g = String(m.gen || '').trim();
    if (g) genCounts[g] = (genCounts[g] || 0) + 1;
  }

  const availableGens = getAvailableGenerations();
  if (currentGenFilter !== 'all' && !availableGens.some(g => g.name.toLowerCase() === currentGenFilter.toLowerCase())) {
    currentGenFilter = 'all';
  }

  const navGrid = document.getElementById('navGenSubButtons');
  if (navGrid) {
    let navHtml = `<button type="button" class="nav-sub-btn ${currentGenFilter === 'all' ? 'active' : ''}" data-gen="all" onclick="selectMemberGen('all', true)">All <span class="gen-count-pill">${members.length}</span></button>`;
    for (const g of availableGens) {
      const genName = g.name;
      const count = genCounts[genName] || 0;
      const activeClass = currentGenFilter === genName ? 'active' : '';
      navHtml += `<button type="button" class="nav-sub-btn ${activeClass}" data-gen="${sanitizeText(genName)}" onclick="selectMemberGen('${sanitizeText(genName)}', true)">${sanitizeText(genName)} <span class="gen-count-pill">${count}</span></button>`;
    }
    navGrid.innerHTML = navHtml;
  }

  const sectionFilter = document.getElementById('membersGenFilter');
  if (sectionFilter) {
    let secHtml = `<button type="button" class="gen-filter-btn ${currentGenFilter === 'all' ? 'active' : ''}" data-gen="all" onclick="selectMemberGen('all', false)">All Gens <span class="gen-count-pill">${members.length}</span></button>`;
    for (const g of availableGens) {
      const genName = g.name;
      const count = genCounts[genName] || 0;
      const activeClass = currentGenFilter === genName ? 'active' : '';
      secHtml += `<button type="button" class="gen-filter-btn ${activeClass}" data-gen="${sanitizeText(genName)}" onclick="selectMemberGen('${sanitizeText(genName)}', false)">${sanitizeText(genName)} <span class="gen-count-pill">${count}</span></button>`;
    }
    sectionFilter.innerHTML = secHtml;
  }
}

function selectMemberGen(gen, fromNav = false) {
  currentGenFilter = gen || 'all';

  document.querySelectorAll('#navGenSubButtons .nav-sub-btn, #membersGenFilter .gen-filter-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-gen') === currentGenFilter);
  });

  renderMembers();

  if (fromNav) {
    closeMembersDropdown();
    scrollToSection('#members');
  }
}

function renderMembers() {
  let filtered = state.members || [];

  // 0. Generation Filter
  if (currentGenFilter !== 'all') {
    const targetGen = currentGenFilter.trim().toLowerCase();
    filtered = filtered.filter(m => String(m.gen || '').trim().toLowerCase() === targetGen);
  }
  
  // 1. Role Filter
  if (currentMemberFilter !== 'all') {
    if (currentMemberFilter === 'Secretary') {
      filtered = filtered.filter(m => {
        const r = String(m.role || '').toLowerCase();
        return r.includes('secretary');
      });
    } else if (currentMemberFilter === 'Cultural Head') {
      filtered = filtered.filter(m => {
        const r = String(m.role || '').toLowerCase();
        return r.includes('head');
      });
    } else if (currentMemberFilter === 'Event Coordinator') {
      filtered = filtered.filter(m => {
        const r = String(m.role || '').toLowerCase();
        return r.includes('coordinator');
      });
    } else if (currentMemberFilter === 'Member') {
      filtered = filtered.filter(m => {
        const r = String(m.role || '').toLowerCase();
        return !r.includes('coordinator') && !r.includes('secretary');
      });
    } else {
      filtered = filtered.filter(m => String(m.role || '').toLowerCase() === currentMemberFilter.toLowerCase());
    }
  }

  // 2. Search Query Filter
  if (currentMemberSearchQuery) {
    const q = currentMemberSearchQuery;
    filtered = filtered.filter(m => {
      const name = (m.name || '').toLowerCase();
      const role = (m.role || '').toLowerCase();
      const dept = (m.department || '').toLowerCase();
      const sec = (m.section || '').toLowerCase();
      const roll = (m.roll_no || '').toLowerCase();
      const gen = (m.gen || '').toLowerCase();
      const year = (m.year ? String(m.year) : '').toLowerCase();
      const bio = (m.bio || '').toLowerCase();

      return name.includes(q) ||
             role.includes(q) ||
             dept.includes(q) ||
             sec.includes(q) ||
             roll.includes(q) ||
             gen.includes(q) ||
             year.includes(q) ||
             bio.includes(q);
    });
  }

  // 3. Update Result Meta
  const meta = document.getElementById('membersSearchMeta');
  if (meta) {
    const total = (state.members || []).length;
    const genSuffix = currentGenFilter !== 'all' ? ` in ${sanitizeText(currentGenFilter)}` : '';
    if (currentMemberSearchQuery) {
      meta.innerHTML = `<span class="search-badge">Found <strong>${filtered.length}</strong> of ${total} members matching "${sanitizeText(currentMemberSearchQuery)}"${genSuffix}</span>`;
    } else if (currentGenFilter !== 'all' || currentMemberFilter !== 'all') {
      const roleLabels = {
        'Secretary': 'Secretaries',
        'Cultural Head': 'Heads',
        'Event Coordinator': 'Coordinators',
        'Member': 'Members'
      };
      const roleText = currentMemberFilter !== 'all' ? ` ${sanitizeText(roleLabels[currentMemberFilter] || currentMemberFilter)}` : ' members';
      meta.innerHTML = `<span class="search-badge">Showing <strong>${filtered.length}</strong>${roleText}${genSuffix}</span>`;
    } else {
      meta.innerHTML = `<span class="search-count">Total <strong>${total}</strong> Members</span>`;
    }
  }

  const container = document.getElementById('membersGrid');
  if (!container) return;

  if (!filtered || filtered.length === 0) {
    if (currentMemberSearchQuery) {
      container.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1; padding: 3rem 1rem; text-align: center;">
          <div style="font-size: 2.5rem; margin-bottom: 0.75rem;">🔍</div>
          <h3 style="font-family:'Cinzel', serif; color:var(--gold); margin-bottom: 0.5rem; font-size:1.25rem;">No Members Found</h3>
          <p style="color:var(--text-muted); font-size: 0.9rem; margin-bottom: 1.25rem;">
            No members matched "<strong>${sanitizeText(currentMemberSearchQuery)}</strong>"
            ${currentGenFilter !== 'all' ? ` in <em>${sanitizeText(currentGenFilter)}</em>` : ''}
            ${currentMemberFilter !== 'all' ? ` in category <em>${sanitizeText(currentMemberFilter)}</em>` : ''}.
          </p>
          <button type="button" class="btn-secondary" onclick="clearMemberSearch()" style="display: inline-flex; align-items: center; gap: 0.4rem; padding: 0.5rem 1.2rem; border-radius: 50px;">
            ✕ Clear Search
          </button>
        </div>
      `;
    } else {
      container.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1; padding: 3rem 1rem; text-align: center;">
          <div style="font-size: 2.2rem; margin-bottom: 0.65rem;">👥</div>
          <h3 style="font-family:'Cinzel', serif; color:var(--gold); margin-bottom: 0.45rem; font-size:1.2rem;">No Members Found</h3>
          <p style="color:var(--text-muted); font-size: 0.9rem; margin-bottom: 1.15rem;">
            No members found${currentGenFilter !== 'all' ? ` in <strong>${sanitizeText(currentGenFilter)}</strong>` : ' in this category'}.
          </p>
          ${currentGenFilter !== 'all' ? `<button type="button" class="btn-secondary" onclick="selectMemberGen('all')" style="display: inline-flex; align-items: center; gap: 0.4rem; padding: 0.5rem 1.2rem; border-radius: 50px;">Show All Generations</button>` : ''}
        </div>
      `;
    }
    return;
  }

  container.innerHTML = filtered.map(m => `
    <div class="member-card reveal" style="position:relative;" onclick="showMemberDetails('${m._id}')">
      ${state.isAdmin ? `
        <div class="card-admin-actions">
          ${m.photo ? `<button class="card-admin-btn card-admin-adjust" onclick="event.stopPropagation(); openQuickPhotoAdjust('members', '${m._id}')" title="Adjust Photo">✂️</button>` : ''}
          <button class="card-admin-btn card-admin-edit" onclick="event.stopPropagation(); openEditModal('members', '${m._id}')" title="Edit Member">✏️</button>
          <button class="card-admin-btn card-admin-del" onclick="event.stopPropagation(); deleteItem('members', '${m._id}')" title="Delete Member">🗑️</button>
        </div>
      ` : ''}
      <div class="member-avatar">
        ${m.photo ? `<img src="${sanitizeText(m.photo)}" alt="${sanitizeText(m.name)}" loading="lazy" onerror="this.onerror=null; this.parentElement.innerHTML='<span>${sanitizeText(m.name.charAt(0))}</span>';">` : `<span>${sanitizeText(m.name.charAt(0))}</span>`}
      </div>
      <h3 class="member-name">${sanitizeText(m.name)}</h3>
      <div class="member-role">${sanitizeText(m.role)}</div>
      <div class="member-dept">${sanitizeText(m.department)}</div>
      <div class="member-section">Year ${sanitizeText(String(m.year || '?'))} • Sec ${sanitizeText(m.section)} • ${sanitizeText(m.gen || 'Gen X')}</div>
    </div>
  `).join('');
  
  setupIntersectionObservers();
}

function showMemberDetails(id) {
  const member = state.members.find(m => String(m._id) === String(id));
  if (!member) return;
  
  const content = document.getElementById('itemModalContent');
  content.innerHTML = `
    <div style="text-align: center;">
      <div class="member-avatar" style="width:100%; height:250px; border-radius:12px; font-size:5rem; margin:0 auto 1.5rem;">
        ${member.photo ? `<img src="${sanitizeText(member.photo)}" alt="${sanitizeText(member.name)}" onerror="this.onerror=null; this.parentElement.innerHTML='<span>${sanitizeText(member.name.charAt(0))}</span>';">` : `<span>${sanitizeText(member.name.charAt(0))}</span>`}
      </div>
      <h2 style="font-family:'Cinzel', serif; color:var(--gold); font-size:1.5rem; margin-bottom:0.5rem;">${sanitizeText(member.name)}</h2>
      <div style="color:var(--text-muted); font-weight:600; letter-spacing:0.1em; text-transform:uppercase; font-size:0.8rem; margin-bottom:1rem;">${sanitizeText(member.role)}</div>
      <div style="display:inline-block; border:1px solid rgba(212,168,67,0.3); padding:0.3rem 1rem; border-radius:50px; font-size:0.8rem; margin-bottom:1.5rem;">Year ${sanitizeText(String(member.year || '?'))} • ${sanitizeText(member.department)} • Sec ${sanitizeText(member.section)} • ${sanitizeText(member.roll_no || 'N/A')} • ${sanitizeText(member.gen || 'Gen X')}${member.gender ? ` • ${sanitizeText(member.gender)}` : ''}</div>
      ${member.bio ? `<p style="color:var(--text-muted); font-size:0.95rem; line-height:1.6; text-align:left; background:var(--surface); padding:1.5rem; border-radius:var(--radius-sm); border:1px solid var(--border);">${sanitizeText(member.bio)}</p>` : ''}
      ${state.isAdmin ? `
        <div style="margin-top:1.5rem; display:flex; gap:0.8rem; flex-wrap:wrap;">
          ${member.photo ? `
            <button class="btn-secondary" style="flex:1; display:flex; align-items:center; justify-content:center; gap:0.5rem; padding:0.75rem 1rem; font-size:0.9rem;" onclick="openQuickPhotoAdjust('members', '${member._id}')">
              ✂️ Adjust Photo
            </button>
          ` : ''}
          <button class="btn-primary" style="flex:1; display:flex; align-items:center; justify-content:center; gap:0.5rem; padding:0.75rem 1rem; font-size:0.9rem;" onclick="openEditModal('members', '${member._id}')">
            ✏️ Edit Member
          </button>
          <button class="btn-danger" style="flex:1; display:flex; align-items:center; justify-content:center; gap:0.5rem; padding:0.75rem 1rem; font-size:0.9rem;" onclick="deleteItem('members', '${member._id}')">
            🗑️ Delete Member
          </button>
        </div>
      ` : ''}
    </div>
  `;
  itemModal.classList.add('open');
}

function getAchievementPhotos(a) {
  if (!a) return [];
  if (Array.isArray(a.photos) && a.photos.length > 0) {
    return a.photos.filter(Boolean).slice(0, MAX_ACHIEVEMENT_PHOTOS);
  }
  return a.photo ? [a.photo] : [];
}

function setAchCardSlide(achId, nextIdx) {
  const ach = (state.achievements || []).find(item => String(item._id) === String(achId));
  const photos = getAchievementPhotos(ach);
  if (photos.length === 0) return;

  const idx = ((nextIdx % photos.length) + photos.length) % photos.length;
  achCardSlideIndex[achId] = idx;

  const card = document.querySelector(`.achievement-card[data-ach-id="${achId}"]`);
  if (!card) return;
  const img = card.querySelector('.ach-carousel-img');
  if (img) img.src = photos[idx];
  const counter = card.querySelector('.ach-carousel-count');
  if (counter) counter.innerText = `${idx + 1} / ${photos.length}`;
  card.querySelectorAll('.ach-carousel-dot').forEach((dot, i) => {
    dot.classList.toggle('active', i === idx);
  });
}

function stepAchCardSlide(achId, delta, event) {
  if (event) event.stopPropagation();
  const curr = achCardSlideIndex[achId] || 0;
  setAchCardSlide(achId, curr + delta);
}

function handleAchCardTouchStart(event) {
  if (event.touches && event.touches.length === 1) {
    achCardTouchStartX = event.touches[0].clientX;
  }
}

function handleAchCardTouchEnd(achId, event) {
  if (!event.changedTouches || event.changedTouches.length === 0) return;
  const dx = event.changedTouches[0].clientX - achCardTouchStartX;
  if (Math.abs(dx) >= 35) {
    event.stopPropagation();
    stepAchCardSlide(achId, dx < 0 ? 1 : -1);
  }
}

async function downloadPhotoSrc(src, filenameBase = 'kala-vedika-photo') {
  if (!src) return;
  const safeBase = String(filenameBase || 'kala-vedika-photo')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '_')
    .replace(/^_+|_+$/g, '') || 'kala-vedika-photo';
  try {
    const res = await fetch(src);
    const blob = await res.blob();
    const mimeExt = (blob.type && blob.type.includes('/')) ? blob.type.split('/')[1].split(';')[0] : 'jpg';
    const ext = mimeExt === 'jpeg' ? 'jpg' : mimeExt;
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = `${safeBase}.${ext}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    showToast('Photo downloaded!', 'success');
  } catch (err) {
    const link = document.createElement('a');
    link.href = src;
    link.download = `${safeBase}.jpg`;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
}

function downloadAchCardPhoto(achId, event) {
  if (event) event.stopPropagation();
  const ach = (state.achievements || []).find(item => String(item._id) === String(achId));
  const photos = getAchievementPhotos(ach);
  if (photos.length === 0) return;
  const idx = (achCardSlideIndex[achId] || 0) % photos.length;
  downloadPhotoSrc(photos[idx], `${ach.title || 'achievement'}_photo_${idx + 1}`);
}

function openAchievementLightbox(achId, startIndex = null) {
  const ach = (state.achievements || []).find(item => String(item._id) === String(achId));
  const photos = getAchievementPhotos(ach);
  if (!ach || photos.length === 0) return;

  const idx = startIndex !== null ? startIndex : (achCardSlideIndex[achId] || 0);
  achLightboxState = {
    id: achId,
    title: ach.title || 'Achievement',
    category: ach.category || '',
    photos,
    audio: ach.audio || null,
    audioName: ach.audio_name || ach.title || 'Event Music',
    index: ((idx % photos.length) + photos.length) % photos.length,
    touchStartX: 0
  };
  renderAchievementLightbox();
  const modal = document.getElementById('achievementLightboxModal');
  if (modal) modal.classList.add('open');
}

function renderAchievementLightbox() {
  const { title, category, photos, index, audio, audioName } = achLightboxState;
  const img = document.getElementById('lightboxImg');
  const titleEl = document.getElementById('lightboxTitle');
  const catEl = document.getElementById('lightboxCategory');
  const counterEl = document.getElementById('lightboxCounter');
  const prevBtn = document.getElementById('lightboxPrevBtn');
  const nextBtn = document.getElementById('lightboxNextBtn');
  const dlAllBtn = document.getElementById('lightboxDownloadAllBtn');
  const thumbsEl = document.getElementById('lightboxThumbs');
  const audioBar = document.getElementById('lightboxAudioBar');
  const audioLabel = document.getElementById('lightboxAudioLabel');
  const audioPlayer = document.getElementById('lightboxAudioPlayer');

  if (img) img.src = photos[index] || '';
  if (titleEl) titleEl.innerText = title;
  if (catEl) catEl.innerText = category;
  if (counterEl) counterEl.innerText = `Photo ${index + 1} of ${photos.length}`;

  if (audioBar && audioPlayer) {
    if (audio) {
      audioBar.style.display = 'flex';
      if (audioLabel) audioLabel.innerText = `🎵 ${audioName || title}`;
      if (audioPlayer.getAttribute('src') !== audio) {
        audioPlayer.src = audio;
      }
    } else {
      audioPlayer.pause();
      audioPlayer.removeAttribute('src');
      audioBar.style.display = 'none';
    }
  }

  const showNav = photos.length > 1;
  if (prevBtn) prevBtn.style.display = showNav ? 'flex' : 'none';
  if (nextBtn) nextBtn.style.display = showNav ? 'flex' : 'none';
  if (dlAllBtn) {
    dlAllBtn.style.display = showNav ? 'inline-flex' : 'none';
    dlAllBtn.innerText = `⬇️ All (${photos.length})`;
  }

  if (thumbsEl) {
    if (showNav) {
      thumbsEl.innerHTML = photos.map((src, i) => `
        <button type="button" class="lightbox-thumb-btn ${i === index ? 'active' : ''}" onclick="setAchievementLightboxIndex(${i})">
          <img src="${sanitizeText(src)}" alt="Photo ${i + 1}">
        </button>
      `).join('');
      thumbsEl.style.display = 'flex';
    } else {
      thumbsEl.innerHTML = '';
      thumbsEl.style.display = 'none';
    }
  }
}

function setAchievementLightboxIndex(idx) {
  const len = achLightboxState.photos.length;
  if (len === 0) return;
  achLightboxState.index = ((idx % len) + len) % len;
  renderAchievementLightbox();
}

function stepAchievementLightbox(delta) {
  setAchievementLightboxIndex(achLightboxState.index + delta);
}

function closeAchievementLightbox(event) {
  const modal = document.getElementById('achievementLightboxModal');
  if (!modal) return;
  if (event && event.target !== modal) return;
  const audioPlayer = document.getElementById('lightboxAudioPlayer');
  if (audioPlayer) audioPlayer.pause();
  modal.classList.remove('open');
}

function handleAchAudioPlay(activeEl) {
  document.querySelectorAll('.ach-audio-el').forEach(el => {
    if (el !== activeEl && !el.paused) el.pause();
  });
  const bgMusic = document.getElementById('bgMusic');
  const musicBtn = document.getElementById('musicBtn');
  if (bgMusic && !bgMusic.paused) {
    bgMusic.pause();
    isMusicPlaying = false;
    if (musicBtn) musicBtn.innerText = '🎵';
  }
}

function previewSelectedAudio(input, previewId) {
  const preview = document.getElementById(previewId);
  if (!preview) return;
  if (!input || !input.files || !input.files[0]) {
    preview.innerHTML = '';
    return;
  }
  const file = input.files[0];
  if (file.size > 10 * 1024 * 1024) {
    showToast('Audio file must be 10 MB or smaller', 'error');
    input.value = '';
    preview.innerHTML = '';
    return;
  }
  const form = input.form;
  const nameInput = form ? form.querySelector('input[name="audio_name"]') : null;
  if (nameInput && !nameInput.value.trim() && file.name) {
    nameInput.value = file.name.replace(/\.[^.]+$/, '');
  }
  const url = URL.createObjectURL(file);
  preview.innerHTML = `
    <div style="margin-top:0.5rem; background:var(--surface); padding:0.6rem; border-radius:8px; border:1px solid var(--border);">
      <div style="font-size:0.75rem; color:var(--gold); margin-bottom:0.35rem;">🎵 Selected: ${sanitizeText(file.name)}</div>
      <audio controls src="${url}" style="width:100%; height:34px;"></audio>
    </div>
  `;
}

function handleRemoveAudioToggle(checkbox, fileInputId) {
  const fileInput = document.getElementById(fileInputId);
  if (fileInput) {
    fileInput.disabled = checkbox.checked;
    if (checkbox.checked) fileInput.value = '';
  }
  const preview = document.getElementById('achAudioPreview');
  if (preview && checkbox.checked) preview.innerHTML = '';
}

function downloadCurrentLightboxPhoto() {
  const { title, photos, index } = achLightboxState;
  if (!photos[index]) return;
  downloadPhotoSrc(photos[index], `${title}_photo_${index + 1}`);
}

async function downloadAllLightboxPhotos() {
  const { title, photos } = achLightboxState;
  for (let i = 0; i < photos.length; i++) {
    await downloadPhotoSrc(photos[i], `${title}_photo_${i + 1}`);
    await new Promise(r => setTimeout(r, 200));
  }
}

function handleLightboxTouchStart(event) {
  if (event.touches && event.touches.length === 1) {
    achLightboxState.touchStartX = event.touches[0].clientX;
  }
}

function handleLightboxTouchEnd(event) {
  if (!event.changedTouches || event.changedTouches.length === 0) return;
  const dx = event.changedTouches[0].clientX - achLightboxState.touchStartX;
  if (Math.abs(dx) >= 40 && achLightboxState.photos.length > 1) {
    stepAchievementLightbox(dx < 0 ? 1 : -1);
  }
}

function filterAchievements(category) {
  currentAchievementFilter = category || 'all';
  
  document.querySelectorAll('.achievements-filter .filter-btn').forEach(btn => {
    btn.classList.remove('active');
    if (btn.getAttribute('onclick') && btn.getAttribute('onclick').includes(`'${currentAchievementFilter}'`)) btn.classList.add('active');
  });

  let filtered = state.achievements;
  if (currentAchievementFilter !== 'all') {
    const targetCat = currentAchievementFilter.trim().toLowerCase();
    filtered = state.achievements.filter(a => String(a.category || '').trim().toLowerCase() === targetCat);
  }

  const container = document.getElementById('achievementsGrid');
  if (!filtered || filtered.length === 0) {
    container.innerHTML = `<div class="empty-state"><p>No achievements found.</p></div>`;
    return;
  }

  container.innerHTML = filtered.map(a => {
    const photos = getAchievementPhotos(a);
    const currIdx = photos.length > 0 ? ((achCardSlideIndex[a._id] || 0) % photos.length) : 0;
    achCardSlideIndex[a._id] = currIdx;

    const mediaHtml = photos.length > 0 ? `
      <div class="ach-carousel" ontouchstart="handleAchCardTouchStart(event)" ontouchend="handleAchCardTouchEnd('${a._id}', event)">
        <img
          src="${sanitizeText(photos[currIdx])}"
          alt="${sanitizeText(a.title)}"
          class="ach-carousel-img"
          loading="lazy"
          onclick="openAchievementLightbox('${a._id}')"
          title="Click to view full size"
          onerror="this.onerror=null; this.closest('.ach-carousel').outerHTML='<div class=\'achievement-icon\'>🏆</div>';"
        >
        <div class="ach-carousel-overlay-top">
          ${photos.length > 1 ? `<span class="ach-carousel-count">${currIdx + 1} / ${photos.length}</span>` : '<span></span>'}
          <div class="ach-carousel-tools">
            <button type="button" class="ach-tool-btn" onclick="openAchievementLightbox('${a._id}'); event.stopPropagation();" title="View Full Size">🔍</button>
            <button type="button" class="ach-tool-btn" onclick="downloadAchCardPhoto('${a._id}', event)" title="Download Photo">⬇️</button>
          </div>
        </div>
        ${photos.length > 1 ? `
          <button type="button" class="ach-carousel-arrow ach-prev" onclick="stepAchCardSlide('${a._id}', -1, event)" aria-label="Previous photo">‹</button>
          <button type="button" class="ach-carousel-arrow ach-next" onclick="stepAchCardSlide('${a._id}', 1, event)" aria-label="Next photo">›</button>
          <div class="ach-carousel-dots" onclick="event.stopPropagation()">
            ${photos.map((_, idx) => `<button type="button" class="ach-carousel-dot ${idx === currIdx ? 'active' : ''}" onclick="setAchCardSlide('${a._id}', ${idx})" aria-label="Photo ${idx + 1}"></button>`).join('')}
          </div>
        ` : ''}
      </div>
    ` : `<div class="achievement-icon">🏆</div>`;

    const audioHtml = a.audio ? `
      <div class="ach-audio-box" onclick="event.stopPropagation()">
        <div class="ach-audio-title">🎵 ${sanitizeText(a.audio_name || a.title || 'Event Music')}</div>
        <audio class="ach-audio-el" controls preload="metadata" src="${sanitizeText(a.audio)}" onplay="handleAchAudioPlay(this)"></audio>
      </div>
    ` : '';

    return `
      <div class="achievement-card reveal" data-ach-id="${a._id}" style="position:relative;">
        ${state.isAdmin ? `
          <div class="card-admin-actions">
            ${photos.length > 0 ? `<button class="card-admin-btn card-admin-adjust" onclick="event.stopPropagation(); openQuickPhotoAdjust('achievements', '${a._id}')" title="Adjust Photo">✂️</button>` : ''}
            <button class="card-admin-btn card-admin-edit" onclick="event.stopPropagation(); openEditModal('achievements', '${a._id}')" title="Edit Achievement">✏️</button>
            <button class="card-admin-btn card-admin-del" onclick="event.stopPropagation(); deleteItem('achievements', '${a._id}')" title="Delete Achievement">🗑️</button>
          </div>
        ` : ''}
        ${mediaHtml}
        <div class="achievement-category">${sanitizeText(a.category)}</div>
        <h3 class="achievement-title">${sanitizeText(a.title)}</h3>
        <p class="achievement-desc">${sanitizeText(a.description)}</p>
        ${audioHtml}
        ${a.date ? `<div class="achievement-date">${sanitizeText(formatDate(a.date))}</div>` : ''}
      </div>
    `;
  }).join('');
  
  setupIntersectionObservers();
}

let currentDate = new Date();

function renderCalendar() {
  const container = document.getElementById('calendarGrid');
  const monthYearStr = document.getElementById('calendarMonthYear');
  
  if (!container || !monthYearStr) return;
  
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  
  monthYearStr.innerText = currentDate.toLocaleString('default', { month: 'long', year: 'numeric' });
  
  let html = '';
  
  for (let i = 0; i < firstDay; i++) {
    html += `<div class="calendar-day empty"></div>`;
  }
  
  const today = new Date();
  
  for (let d = 1; d <= daysInMonth; d++) {
    const isToday = today.getDate() === d && today.getMonth() === month && today.getFullYear() === year;
    const cellDateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    
    const dayEvents = state.events.filter(e => e.event_date === cellDateStr);
    
    html += `
      <div class="calendar-day ${isToday ? 'today' : ''}" onclick="handleCalendarClick('${sanitizeText(cellDateStr)}')">
        <div class="calendar-day-num">${d}</div>
        ${dayEvents.map(e => `<div class="event-badge" onclick="event.stopPropagation(); showEventDetails('${e._id}')"> ${sanitizeText(e.title)}</div>`).join('')}
      </div>
    `;
  }
  
  container.innerHTML = html;
}

function prevMonth() {
  currentDate.setMonth(currentDate.getMonth() - 1);
  renderCalendar();
}
function nextMonth() {
  currentDate.setMonth(currentDate.getMonth() + 1);
  renderCalendar();
}

function handleCalendarClick(dateStr) {
  if (state.isAdmin) {
    openCreateModal('events', dateStr);
  }
}

function showEventDetails(id) {
  const e = state.events.find(ev => String(ev._id) === String(id));
  if (!e) return;
  
  const content = document.getElementById('itemModalContent');
  content.innerHTML = `
    <div style="text-align: center;">
      ${e.photo ? `<img src="${sanitizeText(e.photo)}" style="width:100%; max-height:250px; object-fit:cover; border-radius:8px; margin-bottom:1.5rem;" onerror="this.onerror=null; this.style.display='none';">` : ''}
      <div class="event-category-tag" style="display:inline-block; margin-bottom:1rem; padding: 0.3rem 1rem; border-radius: 50px; background: rgba(212,168,67,0.1); border: 1px solid var(--gold); color: var(--gold); font-weight: bold; font-size: 0.8rem; text-transform: uppercase;">${sanitizeText(e.category)}</div>
      <h2 style="font-family:'Cinzel', serif; color:var(--text); font-size:1.8rem; margin-bottom:0.5rem;">${sanitizeText(e.title)}</h2>
      <div style="display:inline-block; border:1px solid rgba(255,255,255,0.1); background: var(--surface2); padding:0.5rem 1rem; border-radius:8px; font-size:0.9rem; margin-bottom:1.5rem; color: var(--gold-light);">
        <span>📅 ${sanitizeText(formatDate(e.event_date))}</span> | <span>🕐 ${sanitizeText(e.event_time)}</span> | <span>📍 ${sanitizeText(e.venue)}</span>
      </div>
      <p style="color:var(--text-muted); font-size:1rem; line-height:1.6; text-align:left; background:var(--surface); padding:1.5rem; border-radius:var(--radius-sm); border:1px solid var(--border);">${sanitizeText(e.description)}</p>
      ${state.isAdmin ? `
        <div style="margin-top:1.5rem; display:flex; gap:0.8rem;">
          <button class="btn-primary" style="flex:1; display:flex; align-items:center; justify-content:center; gap:0.5rem; padding:0.75rem 1rem; font-size:0.9rem;" onclick="openEditModal('events', '${e._id}')">
            ✏️ Edit Event
          </button>
          <button class="btn-danger" style="flex:1; display:flex; align-items:center; justify-content:center; gap:0.5rem; padding:0.75rem 1rem; font-size:0.9rem;" onclick="deleteItem('events', '${e._id}')">
            🗑️ Delete Event
          </button>
        </div>
      ` : ''}
    </div>
  `;
  itemModal.classList.add('open');
}

function checkTodayEvent() {
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth();
  const d = today.getDate();
  const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  
  const todayEvents = state.events.filter(e => e.event_date === dateStr);
  
  if (todayEvents.length > 0) {
    const e = todayEvents[0];
    const content = document.getElementById('todayEventContent');
    content.innerHTML = `
      ${e.photo ? `<img src="${sanitizeText(e.photo)}" style="width:100%; max-height:250px; object-fit:cover; border-radius:8px; margin-bottom:1.5rem;" onerror="this.onerror=null; this.style.display='none';">` : ''}
      <h2 style="font-family:'Cinzel', serif; color:var(--text); font-size:1.8rem; margin-bottom:0.5rem;">${sanitizeText(e.title)}</h2>
      <div style="display:inline-block; border:1px solid var(--border); background: var(--surface2); padding:0.5rem 1rem; border-radius:8px; font-size:0.9rem; margin-bottom:1.5rem; color: var(--gold);">
        <span>🕐 ${sanitizeText(e.event_time || 'All Day')}</span> | <span>📍 ${sanitizeText(e.venue || 'TBA')}</span>
      </div>
      <p style="color:var(--text-muted); font-size:1rem; line-height:1.6; background:var(--surface); padding:1rem; border-radius:var(--radius-sm); border:1px solid var(--border);">${sanitizeText(e.description)}</p>
      <button class="btn-primary" style="margin-top: 1.5rem;" onclick="closeTodayEvent()">Awesome!</button>
    `;
    setTimeout(() => {
      document.getElementById('todayEventModal').classList.add('open');
    }, 1500);
  }
}

function closeTodayEvent(e) {
  const modal = document.getElementById('todayEventModal');
  if (e && e.target !== modal) return;
  modal.classList.remove('open');
}

// Live Clock setup
function updateLiveClock() {
  const clockEl = document.getElementById('liveClock');
  const dateEl = document.getElementById('liveDate');
  if (!clockEl || !dateEl) return;
  
  const now = new Date();
  const timeString = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true });
  const dateString = now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  
  clockEl.innerText = timeString;
  dateEl.innerText = dateString;
}
setInterval(updateLiveClock, 1000);
updateLiveClock();

function updateStats() {
  const memEl = document.getElementById('statMembers');
  const malesEl = document.getElementById('statMales');
  const femalesEl = document.getElementById('statFemales');
  const fndEl = document.getElementById('statFounders');
  const achEl = document.getElementById('statAchievements');
  const evEl = document.getElementById('statEvents');
  
  const members = state.members || [];
  const malesCount = members.filter(m => String(m.gender || '').trim().toLowerCase() === 'male').length;
  const femalesCount = members.filter(m => String(m.gender || '').trim().toLowerCase() === 'female').length;

  if (memEl) memEl.innerText = members.length;
  if (malesEl) malesEl.innerText = malesCount;
  if (femalesEl) femalesEl.innerText = femalesCount;
  if (fndEl) fndEl.innerText = state.founders ? state.founders.length : 0;
  if (achEl) achEl.innerText = state.achievements ? state.achievements.length : 0;
  if (evEl) evEl.innerText = state.events ? state.events.length : 0;
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d)) return dateStr;
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

/* --- ADMIN AUTH --- */
async function checkAuthStatus() {
  try {
    const res = await fetch(`${API}/auth/me?_t=${Date.now()}`, {
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    state.isAdmin = !!data.loggedIn;
    if (state.isAdmin) {
      state.adminEmail = data.email;
      adminBtn.innerText = 'Dashboard';
    } else {
      localStorage.removeItem('kv_admin_token');
      adminBtn.innerText = 'Admin Login';
    }
  } catch (err) {
    console.error('Auth check failed', err);
  }
}

function openAdminModal() {
  if (state.isAdmin) {
    openDashboard();
  } else {
    document.getElementById('loginEmail').value = '';
    document.getElementById('loginPassword').value = '';
    document.getElementById('loginError').innerText = '';
    adminModal.classList.add('open');
  }
}

function closeAdminModal(e) {
  if (e && e.target !== adminModal) return;
  adminModal.classList.remove('open');
}

async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById('loginEmail').value;
  const password = document.getElementById('loginPassword').value;
  const errorEl = document.getElementById('loginError');
  const btn = document.getElementById('loginBtn');
  
  btn.innerText = 'Logging in...';
  btn.disabled = true;
  errorEl.innerText = '';
  
  try {
    const res = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
      credentials: 'include'
    });
    
    const data = await res.json();
    
    if (res.ok && data.success) {
      if (data.token) {
        localStorage.setItem('kv_admin_token', data.token);
      }
      state.isAdmin = true;
      state.adminEmail = data.email;
      adminBtn.innerText = 'Dashboard';
      showToast('Logged in successfully', 'success');
      closeAdminModal();
      renderAllPublicSections();
      openDashboard();
    } else {
      errorEl.innerText = data.error || 'Login failed';
    }
  } catch (err) {
    errorEl.innerText = 'Network error. Try again.';
  } finally {
    btn.innerText = 'Login';
    btn.disabled = false;
  }
}

async function handleLogout() {
  try {
    await fetch(`${API}/auth/logout`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
  } catch (err) {
    console.error('Logout failed', err);
  }
  localStorage.removeItem('kv_admin_token');
  state.isAdmin = false;
  state.adminEmail = null;
  adminBtn.innerText = 'Admin Login';
  closeDashboard();
  renderAllPublicSections();
  showToast('Logged out successfully', 'success');
}

/* --- ADMIN DASHBOARD --- */
let currentAdminTab = 'members';

function openDashboard() {
  if (!state.isAdmin) return;
  document.getElementById('adminEmailDisplay').innerText = state.adminEmail;
  dashboardModal.classList.add('open');
  switchTab(currentAdminTab);
}

function closeDashboard(e) {
  if (e && e.target !== dashboardModal) return;
  dashboardModal.classList.remove('open');
}

function switchTab(tab) {
  currentAdminTab = tab;
  document.querySelectorAll('.dashboard-tabs .tab-btn').forEach(btn => {
    btn.classList.remove('active');
    if (btn.getAttribute('onclick') && btn.getAttribute('onclick').includes(`'${tab}'`)) btn.classList.add('active');
  });
  renderDashboardContent();
}

function renderDashboardContent() {
  const content = document.getElementById('dashboardContent');
  
  let headerHtml = `
    <div class="admin-section-header">
      <h3>Manage ${currentAdminTab.charAt(0).toUpperCase() + currentAdminTab.slice(1)}</h3>
      <div style="display:flex; gap:0.6rem; align-items:center; flex-wrap:wrap;">
        ${currentAdminTab === 'members' ? `<button class="btn-primary" onclick="openCreateGenModal()">+ Create Gen</button>` : ''}
        ${currentAdminTab !== 'feedback' && currentAdminTab !== 'contact' ? `<button class="btn-success" onclick="openCreateModal('${currentAdminTab}')">+ Add New</button>` : ''}
        ${currentAdminTab !== 'contact' ? `<button class="btn-danger" onclick="clearAllItems('${currentAdminTab}')">🗑️ Clear All</button>` : ''}
      </div>
    </div>
  `;
  
  let tableHtml = '';
  
  if (currentAdminTab === 'members') {
    const gens = getAvailableGenerations();
    const genCounts = {};
    for (const m of state.members) {
      const g = String(m.gen || '').trim();
      if (g) genCounts[g] = (genCounts[g] || 0) + 1;
    }
    const genBarHtml = `
      <div class="admin-gens-bar">
        <span class="admin-gens-label">Generations:</span>
        <div class="admin-gens-list">
          ${gens.map(g => {
            const count = genCounts[g.name] || 0;
            return `
              <span class="admin-gen-chip">
                ${sanitizeText(g.name)} (${count})
                ${count === 0 ? `<button type="button" class="admin-gen-del" onclick="deleteGeneration('${sanitizeText(g.name)}')" title="Remove empty ${sanitizeText(g.name)}">✕</button>` : ''}
              </span>
            `;
          }).join('')}
        </div>
      </div>
    `;
    tableHtml = genBarHtml + `
      <table class="admin-table">
        <thead><tr><th>Name</th><th>Gen / Gender</th><th>Dept</th><th>Role</th><th>Actions</th></tr></thead>
        <tbody>
          ${state.members.length === 0 ? '<tr><td colspan="5" style="text-align:center; padding:2rem; color:var(--text-muted);">No members found.</td></tr>' : ''}
          ${state.members.map(m => `
            <tr>
              <td><strong>${sanitizeText(m.name)}</strong></td>
              <td>${sanitizeText(m.gen || '-')} • ${sanitizeText(m.gender || '-')}</td>
              <td>${sanitizeText(m.department)} (${sanitizeText(m.section)})</td>
              <td>${sanitizeText(m.role)}</td>
              <td class="actions">
                ${m.photo ? `<button class="btn-icon btn-edit" onclick="openQuickPhotoAdjust('members', '${m._id}')" title="Adjust Photo">✂️ Photo</button>` : ''}
                <button class="btn-icon btn-edit" onclick="openEditModal('members', '${m._id}')" title="Edit">✏️ Edit</button>
                <button class="btn-icon btn-del" onclick="deleteItem('members', '${m._id}')" title="Delete">🗑️ Delete</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  } else if (currentAdminTab === 'founders') {
    tableHtml = `
      <table class="admin-table">
        <thead><tr><th>Order</th><th>Name</th><th>Designation</th><th>Actions</th></tr></thead>
        <tbody>
          ${state.founders.length === 0 ? '<tr><td colspan="4" style="text-align:center; padding:2rem; color:var(--text-muted);">No founders found.</td></tr>' : ''}
          ${state.founders.map(f => `
            <tr>
              <td>${sanitizeText(String(f.display_order))}</td>
              <td><strong>${sanitizeText(f.name)}</strong></td>
              <td>${sanitizeText(f.designation)}</td>
              <td class="actions">
                <button class="btn-icon btn-edit" onclick="openEditModal('founders', '${f._id}')" title="Edit">✏️ Edit</button>
                <button class="btn-icon btn-del" onclick="deleteItem('founders', '${f._id}')" title="Delete">🗑️ Delete</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  } else if (currentAdminTab === 'achievements') {
    tableHtml = `
      <table class="admin-table">
        <thead><tr><th>Title</th><th>Category</th><th>Photos</th><th>Date</th><th>Actions</th></tr></thead>
        <tbody>
          ${state.achievements.length === 0 ? '<tr><td colspan="5" style="text-align:center; padding:2rem; color:var(--text-muted);">No achievements found.</td></tr>' : ''}
          ${state.achievements.map(a => `
            <tr>
              <td><strong>${sanitizeText(a.title)}</strong></td>
              <td>${sanitizeText(a.category)}</td>
              <td>📷 ${getAchievementPhotos(a).length} / ${MAX_ACHIEVEMENT_PHOTOS}${a.audio ? ' • 🎵' : ''}</td>
              <td>${sanitizeText(a.date)}</td>
              <td class="actions">
                ${getAchievementPhotos(a).length > 0 ? `<button class="btn-icon btn-edit" onclick="openQuickPhotoAdjust('achievements', '${a._id}')" title="Adjust Photo">✂️ Photo</button>` : ''}
                <button class="btn-icon btn-edit" onclick="openEditModal('achievements', '${a._id}')" title="Edit">✏️ Edit</button>
                <button class="btn-icon btn-del" onclick="deleteItem('achievements', '${a._id}')" title="Delete">🗑️ Delete</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  } else if (currentAdminTab === 'events') {
    tableHtml = `
      <table class="admin-table">
        <thead><tr><th>Title</th><th>Date</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
          ${state.events.length === 0 ? '<tr><td colspan="4" style="text-align:center; padding:2rem; color:var(--text-muted);">No events found.</td></tr>' : ''}
          ${state.events.map(e => `
            <tr>
              <td><strong>${sanitizeText(e.title)}</strong></td>
              <td>${sanitizeText(e.event_date)}</td>
              <td><span class="event-status ${sanitizeText(e.status)}">${sanitizeText(e.status)}</span></td>
              <td class="actions">
                <button class="btn-icon btn-edit" onclick="openEditModal('events', '${e._id}')" title="Edit">✏️ Edit</button>
                <button class="btn-icon btn-del" onclick="deleteItem('events', '${e._id}')" title="Delete">🗑️ Delete</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  } else if (currentAdminTab === 'feedback') {
    tableHtml = `
      <div style="display:flex; flex-direction:column; gap:1rem;">
        ${state.feedback.length === 0 ? '<p style="color:var(--text-muted); text-align:center; padding:2rem;">No feedback received yet.</p>' : ''}
        ${state.feedback.map(f => `
          <div style="background:var(--surface); padding:1rem; border-radius:var(--radius-sm); border:1px solid var(--border);">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:0.5rem;">
              <div>
                <strong>${sanitizeText(f.name)}</strong> &lt;${sanitizeText(f.email)}&gt;
                <div style="font-size:0.8rem; color:var(--text-muted);">${sanitizeText(formatDate(f.created_at))}</div>
              </div>
              <button class="btn-icon btn-del" onclick="deleteItem('feedback', '${f._id}')" title="Delete">🗑️ Delete</button>
            </div>
            <p style="color:var(--text-light);">${sanitizeText(f.message)}</p>
          </div>
        `).join('')}
      </div>
    `;
  } else if (currentAdminTab === 'contact') {
    headerHtml = `<div class="admin-section-header"><h3>Update Contact Information</h3></div>`;
    tableHtml = `
      <div style="background:var(--surface); padding:2rem; border-radius:var(--radius-md); border:1px solid var(--border);">
        <form onsubmit="updateContactInfo(event)" style="display:flex; flex-direction:column; gap:1.5rem;">
          <div class="form-group">
            <label>Location</label>
            <textarea id="adminContactLocation" rows="3" required>${state.contact.location || ''}</textarea>
          </div>
          <div class="form-group">
            <label>Email</label>
            <textarea id="adminContactEmail" rows="3" required>${state.contact.email || ''}</textarea>
          </div>
          <div class="form-group">
            <label>Phone</label>
            <textarea id="adminContactPhone" rows="3" required>${state.contact.phone || ''}</textarea>
          </div>
          <div class="form-group">
            <label>Club Hours</label>
            <textarea id="adminContactHours" rows="3" required>${state.contact.hours || ''}</textarea>
          </div>
          <button type="submit" class="btn-success" style="align-self:flex-start;">Save Contact Info</button>
        </form>
      </div>
    `;
  }
  
  content.innerHTML = headerHtml + tableHtml;
}

/* --- CRUD OPERATIONS --- */
async function updateContactInfo(e) {
  e.preventDefault();
  const btn = e.target.querySelector('button[type="submit"]');
  const originalText = btn.innerText;
  btn.innerText = 'Saving...';
  btn.disabled = true;

  const data = {
    location: document.getElementById('adminContactLocation').value,
    email: document.getElementById('adminContactEmail').value,
    phone: document.getElementById('adminContactPhone').value,
    hours: document.getElementById('adminContactHours').value
  };

  try {
    const res = await fetch(`${API}/contact`, {
      method: 'PUT',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data),
      credentials: 'include'
    });
    
    if (res.ok) {
      showToast('Contact info updated successfully', 'success');
      await fetchContact();
    } else {
      showToast('Failed to update contact info', 'error');
    }
  } catch (err) {
    showToast('Network error', 'error');
  } finally {
    btn.innerText = originalText;
    btn.disabled = false;
  }
}

async function deleteItem(type, id) {
  if (!id || id === 'undefined') {
    showToast('Invalid item ID — cannot delete', 'error');
    return;
  }
  if (!confirm(`Are you sure you want to delete this item?`)) return;
  
  try {
    const res = await fetch(`${API}/${type}/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    
    if (res.ok) {
      showToast('Item deleted successfully', 'success');
      closeItemModal();
      
      // Refresh data
      if (type === 'members') { await Promise.all([fetchMembers(), fetchGenerations()]); updateStats(); }
      if (type === 'founders') { await fetchFounders(); updateStats(); }
      if (type === 'achievements') { await fetchAchievements(); updateStats(); }
      if (type === 'events') { await fetchEvents(); updateStats(); }
      if (type === 'feedback') await fetchFeedback();
      
      if (dashboardModal.classList.contains('open')) renderDashboardContent();
    } else if (res.status === 401) {
      localStorage.removeItem('kv_admin_token');
      state.isAdmin = false;
      state.adminEmail = null;
      adminBtn.innerText = 'Admin Login';
      dashboardModal.classList.remove('open');
      closeItemModal();
      renderAllPublicSections();
      showToast('Session expired. Please log in again.', 'error');
    } else {
      const data = await res.json().catch(() => ({}));
      showToast(data.error || 'Failed to delete', 'error');
    }
  } catch (err) {
    showToast('Network error — please try again', 'error');
  }
}

async function clearAllItems(type) {
  if (!confirm(`Are you sure you want to delete ALL ${type}? This cannot be undone.`)) return;
  
  try {
    const res = await fetch(`${API}/${type}/all`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    
    if (res.ok) {
      showToast(`All ${type} deleted successfully`, 'success');
      closeItemModal();
      
      // Refresh data
      if (type === 'members') { await Promise.all([fetchMembers(), fetchGenerations()]); updateStats(); }
      if (type === 'founders') { await fetchFounders(); updateStats(); }
      if (type === 'achievements') { await fetchAchievements(); updateStats(); }
      if (type === 'events') { await fetchEvents(); updateStats(); }
      if (type === 'feedback') await fetchFeedback();
      
      if (dashboardModal.classList.contains('open')) renderDashboardContent();
    } else if (res.status === 401) {
      localStorage.removeItem('kv_admin_token');
      state.isAdmin = false;
      state.adminEmail = null;
      adminBtn.innerText = 'Admin Login';
      dashboardModal.classList.remove('open');
      closeItemModal();
      renderAllPublicSections();
      showToast('Session expired. Please log in again.', 'error');
    } else {
      const data = await res.json().catch(() => ({}));
      showToast(data.error || 'Failed to clear items', 'error');
    }
  } catch (err) {
    showToast('Network error — please try again', 'error');
  }
}

function buildMemberGenFieldHtml(selectedGen = '') {
  const gens = getAvailableGenerations();
  let options = `<option value="" disabled ${!selectedGen ? 'selected' : ''}>-- Select Generation --</option>`;
  let matched = false;
  for (const g of gens) {
    const sel = selectedGen === g.name ? 'selected' : '';
    if (sel) matched = true;
    options += `<option value="${sanitizeText(g.name)}" ${sel}>${sanitizeText(g.name)}</option>`;
  }
  if (selectedGen && !matched) {
    options += `<option value="${sanitizeText(selectedGen)}" selected>${sanitizeText(selectedGen)}</option>`;
  }
  options += `<option value="__custom__">+ Enter New Gen (e.g. Gen 4)...</option>`;

  return `
    <div class="form-group">
      <label>Generation</label>
      <select name="gen" id="memberGenSelect" required onchange="toggleCustomGenInput(this)">${options}</select>
      <div id="customGenInputWrap" style="display:none; margin-top:0.5rem;">
        <input type="text" id="customGenInput" placeholder="Enter generation (e.g. Gen 4 or 4)">
      </div>
    </div>
  `;
}

function toggleCustomGenInput(selectEl) {
  const wrap = document.getElementById('customGenInputWrap');
  const input = document.getElementById('customGenInput');
  if (!wrap || !input) return;
  const isCustom = selectEl && selectEl.value === '__custom__';
  wrap.style.display = isCustom ? 'block' : 'none';
  input.required = isCustom;
  if (isCustom) input.focus();
  else input.value = '';
}

function resolveMemberGenFormValue(form, formData) {
  const genSelect = form.querySelector('select[name="gen"]');
  if (genSelect && genSelect.value === '__custom__') {
    const customInput = form.querySelector('#customGenInput');
    const customVal = customInput ? customInput.value.trim() : '';
    if (!customVal) return false;
    formData.set('gen', customVal);
  }
  return true;
}

function openCreateGenModal() {
  if (!state.isAdmin) return;
  const gens = getAvailableGenerations();
  const maxOrder = gens.reduce((max, g) => (Number.isFinite(g.order) && g.order < Number.MAX_SAFE_INTEGER ? Math.max(max, g.order) : max), 0);
  const suggestedNext = `Gen ${Math.max(4, maxOrder + 1)}`;

  const content = document.getElementById('itemModalContent');
  content.innerHTML = `
    <h2 class="item-modal-title">Create New Generation</h2>
    <p style="color:var(--text-muted); font-size:0.85rem; margin-bottom:1rem;">
      Existing generations: ${gens.map(g => sanitizeText(g.name)).join(', ') || 'None'}
    </p>
    <form onsubmit="handleCreateGenSubmit(event)">
      <div class="form-group">
        <label>Generation Name or Number (Gen 4 onwards)</label>
        <input type="text" id="newGenNameInput" value="${sanitizeText(suggestedNext)}" placeholder="e.g. Gen 4 or 4" required>
      </div>
      <button type="submit" class="btn-primary btn-full">Create Generation</button>
    </form>
  `;
  itemModal.classList.add('open');
}

async function handleCreateGenSubmit(e) {
  e.preventDefault();
  const form = e.target;
  const btn = form.querySelector('button[type="submit"]');
  const input = document.getElementById('newGenNameInput');
  const name = input ? input.value.trim() : '';
  if (!name) return;

  btn.innerText = 'Creating...';
  btn.disabled = true;

  try {
    const res = await fetch(`${API}/generations`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name }),
      credentials: 'include'
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      await fetchGenerations();
      closeItemModal();
      showToast(`${data.name || name} created and added to Members!`, 'success');
      if (dashboardModal.classList.contains('open')) renderDashboardContent();
    } else if (res.status === 401) {
      localStorage.removeItem('kv_admin_token');
      state.isAdmin = false;
      state.adminEmail = null;
      adminBtn.innerText = 'Admin Login';
      dashboardModal.classList.remove('open');
      closeItemModal();
      renderAllPublicSections();
      showToast('Unauthorized: Please log in as Admin first.', 'error');
    } else {
      showToast(data.error || 'Failed to create generation', 'error');
    }
  } catch (err) {
    showToast('Network error — please try again', 'error');
  } finally {
    btn.innerText = 'Create Generation';
    btn.disabled = false;
  }
}

async function deleteGeneration(genName) {
  if (!confirm(`Remove empty generation "${genName}"?`)) return;
  try {
    const res = await fetch(`${API}/generations/${encodeURIComponent(genName)}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      await fetchGenerations();
      showToast(`${genName} removed`, 'success');
      if (dashboardModal.classList.contains('open')) renderDashboardContent();
    } else {
      showToast(data.error || 'Failed to remove generation', 'error');
    }
  } catch (err) {
    showToast('Network error — please try again', 'error');
  }
}

function openCreateModal(type, prefillDate = '') {
  const content = document.getElementById('itemModalContent');
  let formHtml = '';
  
  if (type === 'members') {
    let yearOptions = '<option value="" disabled selected>-- Select Year --</option>';
    for(let i=1; i<=4; i++) yearOptions += `<option value="${i}">Year ${i}</option>`;
    
    formHtml = `
      <h2 class="item-modal-title">Add New Member</h2>
      <form onsubmit="handleFormSubmit(event, 'members')">
        <div class="form-group"><label>Name</label><input type="text" name="name" required></div>
        <div class="form-group"><label>Roll No</label><input type="text" name="roll_no" required></div>
        <div class="form-group"><label>Department</label><input type="text" name="department" required></div>
        <div class="form-group"><label>Section</label><input type="text" name="section" required></div>
        <div class="form-group"><label>Year</label><select name="year" required>${yearOptions}</select></div>
        ${buildMemberGenFieldHtml('')}
        <div class="form-group"><label>Gender</label>
          <select name="gender" required>
            <option value="" disabled selected>-- Select Gender --</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
          </select>
        </div>
        <div class="form-group"><label>Role</label><input type="text" name="role" placeholder="e.g. Member, Secretary, Cultural Head" required></div>
        <div class="form-group"><label>Bio</label><textarea name="bio"></textarea></div>
        <div class="form-group">
          <label>Photo</label>
          <input type="file" name="photo" accept="image/jpeg,image/png,image/webp,image/gif" onchange="previewSelectedPhoto(this, 'createMemberPhotoPreview', 'members')">
          <div id="createMemberPhotoPreview"></div>
        </div>
        <button type="submit" class="btn-primary btn-full">Save Member</button>
      </form>
    `;
  } else if (type === 'events') {
    formHtml = `
      <h2 class="item-modal-title">Add New Event</h2>
      <form onsubmit="handleFormSubmit(event, 'events')">
        <div class="form-group"><label>Title</label><input type="text" name="title" required></div>
        <div class="form-group"><label>Date (YYYY-MM-DD)</label><input type="date" name="event_date" value="${sanitizeText(prefillDate)}" required></div>
        <div class="form-group"><label>Time (e.g. 10:00 AM)</label><input type="text" name="event_time" placeholder="e.g. 10:00 AM"></div>
        <div class="form-group"><label>Venue</label><input type="text" name="venue" required></div>
        <div class="form-group"><label>Category</label><input type="text" name="category" placeholder="e.g. Cultural, Workshop, Competition" required></div>
        <div class="form-group"><label>Status</label>
          <select name="status" required>
            <option value="" disabled selected>-- Select Status --</option>
            <option value="upcoming">Upcoming</option>
            <option value="completed">Completed</option>
          </select>
        </div>
        <div class="form-group"><label>Description</label><textarea name="description" required></textarea></div>
        <div class="form-group">
          <label>Photo</label>
          <input type="file" name="photo" accept="image/jpeg,image/png,image/webp,image/gif" onchange="previewSelectedPhoto(this, 'createEventPhotoPreview', 'events')">
          <div id="createEventPhotoPreview"></div>
        </div>
        <button type="submit" class="btn-primary btn-full">Save Event</button>
      </form>
    `;
  } else if (type === 'achievements') {
    achPhotoDraft = { mode: 'create', existing: [], existingMeta: [], newItems: [], quality: 0.80, maxWidth: 1200 };
    achDraftEditTarget = null;
    formHtml = `
      <h2 class="item-modal-title">Add New Achievement</h2>
      <form onsubmit="handleFormSubmit(event, 'achievements')">
        <div class="form-group"><label>Title</label><input type="text" name="title" required></div>
        <div class="form-group"><label>Category</label><input type="text" name="category" placeholder="e.g. Dance, Music, Drama, Award" required></div>
        <div class="form-group"><label>Date (YYYY-MM-DD)</label><input type="date" name="date" required></div>
        <div class="form-group"><label>Description</label><textarea name="description" required></textarea></div>
        ${buildAchPhotosFormSectionHtml(0)}
        <div class="form-group">
          <label>Event Music / Song (Optional, max 10 MB)</label>
          <input type="text" name="audio_name" placeholder="Song / Music title (optional)" style="margin-bottom:0.5rem;">
          <input type="file" id="createAchAudioFile" name="audio" accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/mp4,audio/aac,.mp3,.wav,.ogg,.m4a,.aac" onchange="previewSelectedAudio(this, 'createAchAudioPreview')">
          <div id="createAchAudioPreview"></div>
        </div>
        <button type="submit" class="btn-primary btn-full">Save Achievement</button>
      </form>
    `;
  } else if (type === 'founders') {
    formHtml = `
      <h2 class="item-modal-title">Add New Founder</h2>
      <form onsubmit="handleFormSubmit(event, 'founders')">
        <div class="form-group"><label>Name</label><input type="text" name="name" required></div>
        <div class="form-group"><label>Designation</label><input type="text" name="designation" required placeholder="e.g. Chief Patron, Founding Director"></div>
        <div class="form-group"><label>Department</label><input type="text" name="department" placeholder="e.g. Principal, Cultural Studies"></div>
        <div class="form-group"><label>Year</label><input type="text" name="year" placeholder="e.g. 2025" required></div>
        <div class="form-group"><label>Display Order</label><input type="number" name="display_order" placeholder="e.g. 1" min="1" required></div>
        <div class="form-group"><label>Bio</label><textarea name="bio"></textarea></div>
        <div class="form-group">
          <label>Photo</label>
          <input type="file" name="photo" accept="image/jpeg,image/png,image/webp,image/gif" onchange="previewSelectedPhoto(this, 'createFounderPhotoPreview', 'founders')">
          <div id="createFounderPhotoPreview"></div>
        </div>
        <button type="submit" class="btn-primary btn-full">Save Founder</button>
      </form>
    `;
  }
  
  content.innerHTML = formHtml;
  if (type === 'achievements') {
    renderAchPhotosDraftPreview();
  }
  itemModal.classList.add('open');
}

/* --- CLIENT IMAGE COMPRESSION --- */
function compressImageFile(file, maxWidth = 800, maxHeight = 800, quality = 0.82) {
  if (!file || !file.type || !file.type.startsWith('image/')) return Promise.resolve(file);
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > maxWidth || height > maxHeight) {
          if (width / height > maxWidth / maxHeight) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#111';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob((blob) => {
          if (blob) {
            resolve(blob);
          } else {
            resolve(file);
          }
        }, 'image/jpeg', quality);
      };
      img.onerror = () => resolve(file);
      img.src = e.target.result;
    };
    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
}

/* --- PHOTO ADJUSTER ENGINE --- */
let currentAdjustedPhotoBlob = null;
let currentAdjustedDataUrl = null;

let photoAdjustState = {
  img: null,
  scale: 1,
  minScale: 0.2,
  maxScale: 4,
  offsetX: 0,
  offsetY: 0,
  rotation: 0,
  isDragging: false,
  dragStartX: 0,
  dragStartY: 0,
  aspectRatio: 1,
  quality: 0.85,
  targetPreviewId: null,
  type: 'members',
  listenersAttached: false
};

function openPhotoAdjustModal() {
  const modal = document.getElementById('photoAdjustModal');
  if (modal) {
    modal.classList.add('open');
    modal.style.display = 'flex';
  }
}

function closePhotoAdjustModal(e) {
  const modal = document.getElementById('photoAdjustModal');
  if (e && e.target !== modal && !e.target.classList.contains('modal-close')) return;
  achDraftEditTarget = null;
  quickAdjustTarget = null;
  const switcher = document.getElementById('quickAdjustAchSwitcher');
  if (switcher) {
    switcher.style.display = 'none';
    switcher.innerHTML = '';
  }
  if (modal) {
    modal.classList.remove('open');
    modal.style.display = 'none';
  }
}

function renderQuickAdjustSwitcher() {
  const switcher = document.getElementById('quickAdjustAchSwitcher');
  if (!switcher) return;
  if (!quickAdjustTarget || quickAdjustTarget.type !== 'achievements' || quickAdjustTarget.photos.length <= 1) {
    switcher.style.display = 'none';
    switcher.innerHTML = '';
    return;
  }
  switcher.style.display = 'flex';
  switcher.innerHTML = quickAdjustTarget.photos.map((_, idx) => `
    <button type="button" class="ratio-btn ${idx === quickAdjustTarget.photoIndex ? 'active' : ''}" onclick="switchQuickAdjustAchPhoto(${idx})">
      Photo ${idx + 1}
    </button>
  `).join('');
}

function switchQuickAdjustAchPhoto(idx) {
  if (!quickAdjustTarget || quickAdjustTarget.type !== 'achievements') return;
  if (idx < 0 || idx >= quickAdjustTarget.photos.length) return;
  quickAdjustTarget.photoIndex = idx;
  renderQuickAdjustSwitcher();
  triggerPhotoAdjust(quickAdjustTarget.photos[idx], 'achievements', '', null, true);
}

async function openQuickPhotoAdjust(type, id, photoIndex = null) {
  if (!state.isAdmin) return;
  let item = (state[type] || []).find(x => String(x._id) === String(id));
  try {
    const res = await fetch(`${API}/${type}/${id}?_t=${Date.now()}`, {
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    if (res.ok) item = await res.json();
  } catch (_) {}

  if (!item) {
    showToast('Item not found', 'error');
    return;
  }

  if (type === 'members') {
    if (!item.photo) {
      showToast('This member has no photo yet. Click Edit to add one.', 'error');
      return;
    }
    quickAdjustTarget = { type: 'members', id, item, photoIndex: 0, photos: [item.photo] };
    renderQuickAdjustSwitcher();
    triggerPhotoAdjust(item.photo, 'members', '', null, true);
  } else if (type === 'achievements') {
    const photos = getAchievementPhotos(item);
    if (photos.length === 0) {
      showToast('This achievement has no photos yet. Click Edit to add photos.', 'error');
      return;
    }
    const idx = photoIndex !== null ? photoIndex : ((achCardSlideIndex[id] || 0) % photos.length);
    quickAdjustTarget = { type: 'achievements', id, item, photoIndex: idx, photos: [...photos] };
    renderQuickAdjustSwitcher();
    triggerPhotoAdjust(photos[idx], 'achievements', '', null, true);
  }
}

function onAdjustCompressInput(val) {
  const pct = Math.min(95, Math.max(35, parseInt(val, 10) || 80));
  photoAdjustState.quality = pct / 100;
  const label = document.getElementById('photoCompressValue');
  if (label) label.innerText = `${pct}% Quality`;
}

function triggerPhotoAdjust(src, type = 'members', targetPreviewId = '', achTarget = null, preserveQuickTarget = false) {
  if (!src) {
    showToast('Please select a photo first to adjust', 'error');
    return;
  }
  
  if (!preserveQuickTarget) {
    quickAdjustTarget = null;
    const switcher = document.getElementById('quickAdjustAchSwitcher');
    if (switcher) {
      switcher.style.display = 'none';
      switcher.innerHTML = '';
    }
  }
  achDraftEditTarget = achTarget;
  photoAdjustState.type = type;
  photoAdjustState.targetPreviewId = targetPreviewId;
  photoAdjustState.rotation = 0;
  
  // Set default aspect ratio based on type
  let defaultRatio = 1;
  if (type === 'founders') defaultRatio = 1.27;
  else if (type === 'events' || type === 'achievements') defaultRatio = 1.77;

  const defaultQuality = type === 'achievements' ? (achPhotoDraft.quality || 0.80) : 0.90;
  photoAdjustState.quality = defaultQuality;
  const compressSlider = document.getElementById('photoCompressSlider');
  const compressLabel = document.getElementById('photoCompressValue');
  const pct = Math.round(defaultQuality * 100);
  if (compressSlider) compressSlider.value = pct;
  if (compressLabel) compressLabel.innerText = `${pct}% Quality`;
  
  // Update ratio buttons UI
  document.querySelectorAll('.adjust-ratio-bar .ratio-btn').forEach(btn => {
    const r = parseFloat(btn.getAttribute('data-ratio'));
    btn.classList.toggle('active', !Number.isNaN(r) && Math.abs(r - defaultRatio) < 0.05);
  });
  
  photoAdjustState.aspectRatio = defaultRatio;
  
  const img = new Image();
  if (src.startsWith('http://') || src.startsWith('https://')) {
    try {
      const parsed = new URL(src);
      if (parsed.origin !== window.location.origin) {
        img.crossOrigin = 'anonymous';
      }
    } catch (_) {
      img.crossOrigin = 'anonymous';
    }
  }

  img.onload = () => {
    photoAdjustState.img = img;
    openPhotoAdjustModal();
    updateCanvasDimensions();
    fitImageToCanvas();
    renderAdjustCanvas();
    setupAdjustCanvasListeners();
  };

  img.onerror = () => {
    // If crossOrigin caused an issue, retry without crossOrigin
    if (img.crossOrigin) {
      const fallbackImg = new Image();
      fallbackImg.onload = () => {
        photoAdjustState.img = fallbackImg;
        openPhotoAdjustModal();
        updateCanvasDimensions();
        fitImageToCanvas();
        renderAdjustCanvas();
        setupAdjustCanvasListeners();
      };
      fallbackImg.onerror = () => {
        showToast('Failed to load image for adjustment', 'error');
      };
      fallbackImg.src = src;
    } else {
      showToast('Failed to load image for adjustment', 'error');
    }
  };
  img.src = src;
}

function setAdjustAspectRatio(ratio, btn) {
  if (ratio === 'free' && photoAdjustState.img) {
    const isRotated90 = photoAdjustState.rotation % 180 !== 0;
    const w = isRotated90 ? photoAdjustState.img.height : photoAdjustState.img.width;
    const h = isRotated90 ? photoAdjustState.img.width : photoAdjustState.img.height;
    photoAdjustState.aspectRatio = Math.max(0.4, Math.min(2.4, w / Math.max(1, h)));
  } else {
    photoAdjustState.aspectRatio = parseFloat(ratio) || 1;
  }
  document.querySelectorAll('.adjust-ratio-bar .ratio-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  updateCanvasDimensions();
  fitImageToCanvas();
  renderAdjustCanvas();
}

function updateCanvasDimensions() {
  const canvas = document.getElementById('photoAdjustCanvas');
  if (!canvas) return;
  const container = canvas.parentElement;
  const containerWidth = Math.min(360, container ? container.clientWidth || 360 : 360);
  const targetH = Math.round(containerWidth / photoAdjustState.aspectRatio);
  
  canvas.width = containerWidth;
  canvas.height = targetH;
}

function fitImageToCanvas() {
  const img = photoAdjustState.img;
  const canvas = document.getElementById('photoAdjustCanvas');
  if (!img || !canvas) return;
  
  const isRotated90 = photoAdjustState.rotation % 180 !== 0;
  const imgW = isRotated90 ? img.height : img.width;
  const imgH = isRotated90 ? img.width : img.height;
  
  const scaleW = canvas.width / imgW;
  const scaleH = canvas.height / imgH;
  const coverScale = Math.max(scaleW, scaleH);
  
  photoAdjustState.scale = coverScale;
  photoAdjustState.minScale = coverScale * 0.4;
  photoAdjustState.maxScale = coverScale * 4;
  photoAdjustState.offsetX = 0;
  photoAdjustState.offsetY = 0;
  
  const slider = document.getElementById('photoZoomSlider');
  if (slider) {
    slider.min = photoAdjustState.minScale;
    slider.max = photoAdjustState.maxScale;
    slider.step = (photoAdjustState.maxScale - photoAdjustState.minScale) / 100;
    slider.value = photoAdjustState.scale;
  }
}

function renderAdjustCanvas() {
  const canvas = document.getElementById('photoAdjustCanvas');
  if (!canvas || !photoAdjustState.img) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  
  ctx.clearRect(0, 0, w, h);
  
  // Dark backdrop
  ctx.fillStyle = '#0b0b14';
  ctx.fillRect(0, 0, w, h);
  
  ctx.save();
  ctx.translate(w / 2 + photoAdjustState.offsetX, h / 2 + photoAdjustState.offsetY);
  ctx.rotate((photoAdjustState.rotation * Math.PI) / 180);
  ctx.scale(photoAdjustState.scale, photoAdjustState.scale);
  
  const img = photoAdjustState.img;
  ctx.drawImage(img, -img.width / 2, -img.height / 2);
  ctx.restore();
  
  // Rule of thirds subtle grid lines
  ctx.strokeStyle = 'rgba(212, 168, 67, 0.3)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(w / 3, 0); ctx.lineTo(w / 3, h);
  ctx.moveTo((2 * w) / 3, 0); ctx.lineTo((2 * w) / 3, h);
  ctx.moveTo(0, h / 3); ctx.lineTo(w, h / 3);
  ctx.moveTo(0, (2 * h) / 3); ctx.lineTo(w, (2 * h) / 3);
  ctx.stroke();
  
  // Circular framing guide if 1:1 (avatar)
  if (Math.abs(photoAdjustState.aspectRatio - 1) < 0.05) {
    ctx.strokeStyle = 'rgba(212, 168, 67, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, Math.min(w, h) / 2 - 4, 0, Math.PI * 2);
    ctx.stroke();
  }
  
  // Border highlight
  ctx.strokeStyle = 'rgba(212, 168, 67, 0.85)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, w - 2, h - 2);
}

function onAdjustZoomInput(val) {
  photoAdjustState.scale = parseFloat(val);
  renderAdjustCanvas();
}

function stepAdjustZoom(delta) {
  const newScale = Math.min(
    Math.max(photoAdjustState.scale + delta, photoAdjustState.minScale),
    photoAdjustState.maxScale
  );
  photoAdjustState.scale = newScale;
  const slider = document.getElementById('photoZoomSlider');
  if (slider) slider.value = newScale;
  renderAdjustCanvas();
}

function rotateAdjustImage() {
  photoAdjustState.rotation = (photoAdjustState.rotation + 90) % 360;
  fitImageToCanvas();
  renderAdjustCanvas();
}

function quickAlignAdjust(mode) {
  const img = photoAdjustState.img;
  const canvas = document.getElementById('photoAdjustCanvas');
  if (!img || !canvas) return;
  
  const isRotated90 = photoAdjustState.rotation % 180 !== 0;
  const imgH = (isRotated90 ? img.width : img.height) * photoAdjustState.scale;
  
  photoAdjustState.offsetX = 0;
  if (mode === 'top') {
    photoAdjustState.offsetY = Math.max(0, (imgH - canvas.height) / 2 - (canvas.height * 0.1));
  } else if (mode === 'center') {
    photoAdjustState.offsetY = 0;
  }
  renderAdjustCanvas();
}

function resetAdjustImage() {
  photoAdjustState.rotation = 0;
  fitImageToCanvas();
  renderAdjustCanvas();
}

function setupAdjustCanvasListeners() {
  if (photoAdjustState.listenersAttached) return;
  const canvas = document.getElementById('photoAdjustCanvas');
  if (!canvas) return;
  
  // Mouse drag
  canvas.addEventListener('mousedown', (e) => {
    photoAdjustState.isDragging = true;
    photoAdjustState.dragStartX = e.clientX - photoAdjustState.offsetX;
    photoAdjustState.dragStartY = e.clientY - photoAdjustState.offsetY;
  });
  
  window.addEventListener('mousemove', (e) => {
    if (!photoAdjustState.isDragging) return;
    photoAdjustState.offsetX = e.clientX - photoAdjustState.dragStartX;
    photoAdjustState.offsetY = e.clientY - photoAdjustState.dragStartY;
    renderAdjustCanvas();
  });
  
  window.addEventListener('mouseup', () => {
    photoAdjustState.isDragging = false;
  });
  
  // Touch drag
  canvas.addEventListener('touchstart', (e) => {
    if (e.touches.length === 1) {
      photoAdjustState.isDragging = true;
      photoAdjustState.dragStartX = e.touches[0].clientX - photoAdjustState.offsetX;
      photoAdjustState.dragStartY = e.touches[0].clientY - photoAdjustState.offsetY;
    }
  }, { passive: true });
  
  canvas.addEventListener('touchmove', (e) => {
    if (!photoAdjustState.isDragging || e.touches.length !== 1) return;
    photoAdjustState.offsetX = e.touches[0].clientX - photoAdjustState.dragStartX;
    photoAdjustState.offsetY = e.touches[0].clientY - photoAdjustState.dragStartY;
    renderAdjustCanvas();
  }, { passive: true });
  
  canvas.addEventListener('touchend', () => {
    photoAdjustState.isDragging = false;
  });
  
  // Mouse wheel zoom
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.08 : 0.92;
    const newScale = Math.min(
      Math.max(photoAdjustState.scale * factor, photoAdjustState.minScale),
      photoAdjustState.maxScale
    );
    photoAdjustState.scale = newScale;
    const slider = document.getElementById('photoZoomSlider');
    if (slider) slider.value = newScale;
    renderAdjustCanvas();
  }, { passive: false });
  
  photoAdjustState.listenersAttached = true;
}

function applyPhotoAdjustment() {
  const img = photoAdjustState.img;
  const displayCanvas = document.getElementById('photoAdjustCanvas');
  if (!img || !displayCanvas) return;
  
  const exportCanvas = document.createElement('canvas');
  const baseWidth = photoAdjustState.type === 'achievements' ? (achPhotoDraft.maxWidth || 1000) : 800;
  exportCanvas.width = baseWidth;
  exportCanvas.height = Math.round(baseWidth / photoAdjustState.aspectRatio);
  
  const ctx = exportCanvas.getContext('2d');
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
  
  const mult = exportCanvas.width / displayCanvas.width;
  ctx.save();
  ctx.translate(
    exportCanvas.width / 2 + photoAdjustState.offsetX * mult,
    exportCanvas.height / 2 + photoAdjustState.offsetY * mult
  );
  ctx.rotate((photoAdjustState.rotation * Math.PI) / 180);
  ctx.scale(photoAdjustState.scale * mult, photoAdjustState.scale * mult);
  ctx.drawImage(img, -img.width / 2, -img.height / 2);
  ctx.restore();
  
  const exportQuality = photoAdjustState.quality || 0.85;
  exportCanvas.toBlob((blob) => {
    if (!blob) {
      showToast('Failed to export adjusted image', 'error');
      return;
    }

    const dataUrl = exportCanvas.toDataURL('image/jpeg', exportQuality);
    const sizeKB = Math.max(1, Math.round(blob.size / 1024));

    if (quickAdjustTarget) {
      const target = quickAdjustTarget;
      const applyBtn = document.querySelector('#photoAdjustModal .adjust-modal-footer .btn-success');
      const prevBtnText = applyBtn ? applyBtn.innerText : '✓ Apply Adjustment';
      if (applyBtn) {
        applyBtn.innerText = 'Saving...';
        applyBtn.disabled = true;
      }

      (async () => {
        try {
          const fd = new FormData();
          if (target.type === 'members') {
            fd.set('photo', blob, 'member_adjusted.jpg');
          } else if (target.type === 'achievements') {
            const nextPhotos = [...target.photos];
            nextPhotos[target.photoIndex] = dataUrl;
            fd.set('existing_photos', JSON.stringify(nextPhotos));
          }
          const res = await fetch(`${API}/${target.type}/${target.id}`, {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: fd,
            credentials: 'include'
          });
          if (res.ok) {
            if (target.type === 'members') {
              await fetchMembers();
              if (itemModal.classList.contains('open')) showMemberDetails(target.id);
            } else if (target.type === 'achievements') {
              await fetchAchievements();
            }
            if (dashboardModal.classList.contains('open')) renderDashboardContent();
            closePhotoAdjustModal();
            showToast(`Photo adjusted & saved (${sizeKB} KB)!`, 'success');
          } else {
            const errData = await res.json().catch(() => ({}));
            showToast(errData.error || 'Failed to save adjusted photo', 'error');
          }
        } catch (_) {
          showToast('Network error while saving photo', 'error');
        } finally {
          if (applyBtn) {
            applyBtn.innerText = prevBtnText;
            applyBtn.disabled = false;
          }
        }
      })();
      return;
    }

    if (achDraftEditTarget) {
      const { kind, index } = achDraftEditTarget;
      if (kind === 'existing' && index >= 0 && index < achPhotoDraft.existing.length) {
        achPhotoDraft.existing[index] = dataUrl;
        achPhotoDraft.existingMeta[index] = { edited: true, sizeKB };
      } else if (kind === 'new' && index >= 0 && index < achPhotoDraft.newItems.length) {
        const prev = achPhotoDraft.newItems[index];
        const editedFile = new File([blob], `achievement_edited_${index + 1}.jpg`, { type: 'image/jpeg' });
        achPhotoDraft.newItems[index] = {
          file: editedFile,
          previewUrl: dataUrl,
          compressed: true,
          edited: true,
          sizeKB,
          originalSizeKB: prev.originalSizeKB || sizeKB
        };
      }
      achDraftEditTarget = null;
      renderAchPhotosDraftPreview();
      closePhotoAdjustModal();
      showToast(`Photo cropped & compressed (${sizeKB} KB)!`, 'success');
      return;
    }
    
    currentAdjustedPhotoBlob = blob;
    currentAdjustedDataUrl = dataUrl;
    
    // Update preview in the form
    const targetId = photoAdjustState.targetPreviewId;
    const container = targetId ? document.getElementById(targetId) : null;
    if (container) {
      container.innerHTML = `
        <div style="margin-top: 0.6rem; display: flex; align-items: center; justify-content: space-between; gap: 0.8rem; background: var(--surface2); padding: 0.6rem 0.9rem; border-radius: var(--radius-sm); border: 1px solid var(--gold);">
          <div style="display:flex; align-items:center; gap:0.8rem;">
            <img src="${currentAdjustedDataUrl}" style="width: 54px; height: 54px; object-fit: cover; border-radius: 6px; border: 1px solid var(--gold);" alt="Adjusted Preview">
            <div>
              <div style="font-size: 0.82rem; color: var(--gold); font-weight: 600;">✓ Photo adjusted &amp; framed!</div>
              <div style="font-size: 0.72rem; color: var(--text-muted);">Compressed to ${sizeKB} KB • Ready to save</div>
            </div>
          </div>
          <button type="button" class="btn-icon btn-edit" onclick="triggerPhotoAdjust(currentAdjustedDataUrl, '${photoAdjustState.type}', '${targetId}')">
            ✂️ Re-adjust
          </button>
        </div>
      `;
    }
    
    // Uncheck remove_photo if checked
    const removePhotoCheckbox = document.querySelector('input[name="remove_photo"]');
    if (removePhotoCheckbox) removePhotoCheckbox.checked = false;
    
    closePhotoAdjustModal();
    showToast('Photo adjusted! Click Save Changes to save.', 'success');
  }, 'image/jpeg', exportQuality);
}

async function openEditModal(type, id) {
  if (!state.isAdmin) return;
  if (!id || id === 'undefined') {
    showToast('Invalid item ID', 'error');
    return;
  }
  
  currentAdjustedPhotoBlob = null;
  currentAdjustedDataUrl = null;
  
  // Always fetch fresh item data with cache-buster so newly updated or cleaned photos reflect immediately
  let item = null;
  try {
    const res = await fetch(`${API}/${type}/${id}?_t=${Date.now()}`, {
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    if (res.ok) {
      item = await res.json();
      if (state[type] && Array.isArray(state[type])) {
        const idx = state[type].findIndex(x => String(x._id) === String(id));
        if (idx !== -1) state[type][idx] = item;
      }
    }
  } catch (_) {}
  
  if (!item && state[type] && Array.isArray(state[type])) {
    item = state[type].find(x => String(x._id) === String(id));
  }
  
  if (!item) {
    showToast('Failed to find item to edit', 'error');
    return;
  }
  
  const content = document.getElementById('itemModalContent');
  let formHtml = '';
  
  if (type === 'members') {
    let yearOptions = '<option value="" disabled>-- Select Year --</option>';
    for (let i = 1; i <= 4; i++) {
      const sel = (String(item.year) === String(i)) ? 'selected' : '';
      yearOptions += `<option value="${i}" ${sel}>Year ${i}</option>`;
    }

    const itemGender = String(item.gender || '').trim().toLowerCase();
    
    formHtml = `
      <h2 class="item-modal-title">Edit Member</h2>
      <form onsubmit="handleEditSubmit(event, 'members', '${item._id}')">
        <div class="form-group"><label>Name</label><input type="text" name="name" value="${sanitizeText(item.name || '')}" required></div>
        <div class="form-group"><label>Roll No</label><input type="text" name="roll_no" value="${sanitizeText(item.roll_no || '')}" required></div>
        <div class="form-group"><label>Department</label><input type="text" name="department" value="${sanitizeText(item.department || '')}" required></div>
        <div class="form-group"><label>Section</label><input type="text" name="section" value="${sanitizeText(item.section || '')}" required></div>
        <div class="form-group"><label>Year</label><select name="year" required>${yearOptions}</select></div>
        ${buildMemberGenFieldHtml(item.gen || '')}
        <div class="form-group"><label>Gender</label>
          <select name="gender" required>
            <option value="" disabled ${!itemGender ? 'selected' : ''}>-- Select Gender --</option>
            <option value="Male" ${itemGender === 'male' ? 'selected' : ''}>Male</option>
            <option value="Female" ${itemGender === 'female' ? 'selected' : ''}>Female</option>
          </select>
        </div>
        <div class="form-group"><label>Role</label><input type="text" name="role" value="${sanitizeText(item.role || '')}" placeholder="e.g. Member, Secretary, Cultural Head" required></div>
        <div class="form-group"><label>Bio</label><textarea name="bio">${sanitizeText(item.bio || '')}</textarea></div>
        <div class="form-group">
          <label>Photo</label>
          ${item.photo ? `
            <div class="current-photo-box" style="background:var(--surface); padding:0.8rem; border-radius:var(--radius-sm); border:1px solid var(--border); margin-bottom:0.75rem;">
              <div style="font-size:0.75rem; color:var(--text-muted); margin-bottom:0.4rem; text-transform:uppercase;">Current Photo:</div>
              <div style="display:flex; align-items:center; justify-content:space-between; gap:1rem; flex-wrap:wrap;">
                <div style="display:flex; align-items:center; gap:0.8rem; flex-wrap:wrap;">
                  <img src="${sanitizeText(item.photo)}" style="width:64px; height:64px; object-fit:cover; border-radius:8px; border:1px solid var(--border);" alt="Current Photo" onerror="this.onerror=null; const b = this.closest('.current-photo-box'); if (b) b.style.display='none';">
                  <button type="button" class="btn-icon btn-edit" onclick="triggerPhotoAdjust('${sanitizeText(item.photo)}', 'members', 'memberPhotoPreview')">
                    ✂️ Adjust Photo
                  </button>
                </div>
                <label style="display:flex; align-items:center; gap:0.4rem; font-size:0.85rem; color:#e57373; cursor:pointer;">
                  <input type="checkbox" name="remove_photo" value="true" onchange="handleRemovePhotoToggle(this, 'memberPhotoFile')"> Remove current photo
                </label>
              </div>
            </div>
            <label style="font-size:0.75rem; color:var(--text-muted); margin-bottom:0.3rem; display:block;">Change / Upload New Photo:</label>
          ` : `
            <label style="font-size:0.75rem; color:var(--text-muted); margin-bottom:0.3rem; display:block;">Add Photo:</label>
          `}
          <input type="file" id="memberPhotoFile" name="photo" accept="image/jpeg,image/png,image/webp,image/gif" onchange="previewSelectedPhoto(this, 'memberPhotoPreview', 'members')">
          <div id="memberPhotoPreview"></div>
        </div>
        <button type="submit" class="btn-primary btn-full">Save Changes</button>
      </form>
    `;
  } else if (type === 'events') {
    formHtml = `
      <h2 class="item-modal-title">Edit Event</h2>
      <form onsubmit="handleEditSubmit(event, 'events', '${item._id}')">
        <div class="form-group"><label>Title</label><input type="text" name="title" value="${sanitizeText(item.title || '')}" required></div>
        <div class="form-group"><label>Date (YYYY-MM-DD)</label><input type="date" name="event_date" value="${sanitizeText(item.event_date || '')}" required></div>
        <div class="form-group"><label>Time (e.g. 10:00 AM)</label><input type="text" name="event_time" value="${sanitizeText(item.event_time || '')}" placeholder="e.g. 10:00 AM"></div>
        <div class="form-group"><label>Venue</label><input type="text" name="venue" value="${sanitizeText(item.venue || '')}" required></div>
        <div class="form-group"><label>Category</label><input type="text" name="category" value="${sanitizeText(item.category || '')}" placeholder="e.g. Cultural, Workshop, Competition" required></div>
        <div class="form-group"><label>Status</label>
          <select name="status" required>
            <option value="upcoming" ${item.status === 'upcoming' ? 'selected' : ''}>Upcoming</option>
            <option value="completed" ${item.status === 'completed' ? 'selected' : ''}>Completed</option>
          </select>
        </div>
        <div class="form-group"><label>Description</label><textarea name="description" required>${sanitizeText(item.description || '')}</textarea></div>
        <div class="form-group">
          <label>Photo</label>
          ${item.photo ? `
            <div class="current-photo-box" style="background:var(--surface); padding:0.8rem; border-radius:var(--radius-sm); border:1px solid var(--border); margin-bottom:0.75rem;">
              <div style="font-size:0.75rem; color:var(--text-muted); margin-bottom:0.4rem; text-transform:uppercase;">Current Photo:</div>
              <div style="display:flex; align-items:center; justify-content:space-between; gap:1rem; flex-wrap:wrap;">
                <div style="display:flex; align-items:center; gap:0.8rem; flex-wrap:wrap;">
                  <img src="${sanitizeText(item.photo)}" style="width:64px; height:64px; object-fit:cover; border-radius:8px; border:1px solid var(--border);" alt="Current Photo" onerror="this.onerror=null; const b = this.closest('.current-photo-box'); if (b) b.style.display='none';">
                  <button type="button" class="btn-icon btn-edit" onclick="triggerPhotoAdjust('${sanitizeText(item.photo)}', 'events', 'eventPhotoPreview')">
                    ✂️ Adjust Photo
                  </button>
                </div>
                <label style="display:flex; align-items:center; gap:0.4rem; font-size:0.85rem; color:#e57373; cursor:pointer;">
                  <input type="checkbox" name="remove_photo" value="true" onchange="handleRemovePhotoToggle(this, 'eventPhotoFile')"> Remove current photo
                </label>
              </div>
            </div>
            <label style="font-size:0.75rem; color:var(--text-muted); margin-bottom:0.3rem; display:block;">Change / Upload New Photo:</label>
          ` : `
            <label style="font-size:0.75rem; color:var(--text-muted); margin-bottom:0.3rem; display:block;">Add Photo:</label>
          `}
          <input type="file" id="eventPhotoFile" name="photo" accept="image/jpeg,image/png,image/webp,image/gif" onchange="previewSelectedPhoto(this, 'eventPhotoPreview', 'events')">
          <div id="eventPhotoPreview"></div>
        </div>
        <button type="submit" class="btn-primary btn-full">Save Changes</button>
      </form>
    `;
  } else if (type === 'achievements') {
    const existingPhotos = getAchievementPhotos(item);
    achPhotoDraft = {
      mode: 'edit',
      existing: [...existingPhotos],
      existingMeta: existingPhotos.map(() => ({ edited: false, sizeKB: null })),
      newItems: [],
      quality: 0.80,
      maxWidth: 1200
    };
    achDraftEditTarget = null;
    formHtml = `
      <h2 class="item-modal-title">Edit Achievement</h2>
      <form onsubmit="handleEditSubmit(event, 'achievements', '${item._id}')">
        <div class="form-group"><label>Title</label><input type="text" name="title" value="${sanitizeText(item.title || '')}" required></div>
        <div class="form-group"><label>Category</label><input type="text" name="category" value="${sanitizeText(item.category || '')}" placeholder="e.g. Dance, Music, Drama, Award" required></div>
        <div class="form-group"><label>Date (YYYY-MM-DD)</label><input type="date" name="date" value="${sanitizeText(item.date || '')}" required></div>
        <div class="form-group"><label>Description</label><textarea name="description" required>${sanitizeText(item.description || '')}</textarea></div>
        ${buildAchPhotosFormSectionHtml(existingPhotos.length)}
        <div class="form-group">
          <label>Event Music / Song (Optional, max 10 MB)</label>
          <input type="text" name="audio_name" value="${sanitizeText(item.audio_name || '')}" placeholder="Song / Music title (optional)" style="margin-bottom:0.5rem;">
          ${item.audio ? `
            <div style="background:var(--surface); padding:0.75rem; border-radius:var(--radius-sm); border:1px solid var(--border); margin-bottom:0.65rem;">
              <div style="font-size:0.75rem; color:var(--text-muted); margin-bottom:0.35rem; text-transform:uppercase;">Current Music / Song:</div>
              <audio controls src="${sanitizeText(item.audio)}" style="width:100%; height:36px; margin-bottom:0.45rem;"></audio>
              <label style="display:flex; align-items:center; gap:0.4rem; font-size:0.85rem; color:#e57373; cursor:pointer;">
                <input type="checkbox" name="remove_audio" value="true" onchange="handleRemoveAudioToggle(this, 'achAudioFile')"> Remove current music/song
              </label>
            </div>
          ` : ''}
          <input type="file" id="achAudioFile" name="audio" accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/mp4,audio/aac,.mp3,.wav,.ogg,.m4a,.aac" onchange="previewSelectedAudio(this, 'achAudioPreview')">
          <div id="achAudioPreview"></div>
        </div>
        <button type="submit" class="btn-primary btn-full">Save Changes</button>
      </form>
    `;
  } else if (type === 'founders') {
    formHtml = `
      <h2 class="item-modal-title">Edit Founder</h2>
      <form onsubmit="handleEditSubmit(event, 'founders', '${item._id}')">
        <div class="form-group"><label>Name</label><input type="text" name="name" value="${sanitizeText(item.name || '')}" required></div>
        <div class="form-group"><label>Designation</label><input type="text" name="designation" value="${sanitizeText(item.designation || '')}" required placeholder="e.g. Chief Patron, Founding Director"></div>
        <div class="form-group"><label>Department</label><input type="text" name="department" value="${sanitizeText(item.department || '')}" placeholder="e.g. Principal, Cultural Studies"></div>
        <div class="form-group"><label>Year</label><input type="text" name="year" value="${sanitizeText(item.year || '')}" placeholder="e.g. 2025" required></div>
        <div class="form-group"><label>Display Order</label><input type="number" name="display_order" value="${item.display_order ?? 0}" min="1" required></div>
        <div class="form-group"><label>Bio</label><textarea name="bio">${sanitizeText(item.bio || '')}</textarea></div>
        <div class="form-group">
          <label>Photo</label>
          ${item.photo ? `
            <div class="current-photo-box" style="background:var(--surface); padding:0.8rem; border-radius:var(--radius-sm); border:1px solid var(--border); margin-bottom:0.75rem;">
              <div style="font-size:0.75rem; color:var(--text-muted); margin-bottom:0.4rem; text-transform:uppercase;">Current Photo:</div>
              <div style="display:flex; align-items:center; justify-content:space-between; gap:1rem; flex-wrap:wrap;">
                <div style="display:flex; align-items:center; gap:0.8rem; flex-wrap:wrap;">
                  <img src="${sanitizeText(item.photo)}" style="width:64px; height:64px; object-fit:cover; border-radius:8px; border:1px solid var(--border);" alt="Current Photo" onerror="this.onerror=null; const b = this.closest('.current-photo-box'); if (b) b.style.display='none';">
                  <button type="button" class="btn-icon btn-edit" onclick="triggerPhotoAdjust('${sanitizeText(item.photo)}', 'founders', 'founderPhotoPreview')">
                    ✂️ Adjust Photo
                  </button>
                </div>
                <label style="display:flex; align-items:center; gap:0.4rem; font-size:0.85rem; color:#e57373; cursor:pointer;">
                  <input type="checkbox" name="remove_photo" value="true" onchange="handleRemovePhotoToggle(this, 'founderPhotoFile')"> Remove current photo
                </label>
              </div>
            </div>
            <label style="font-size:0.75rem; color:var(--text-muted); margin-bottom:0.3rem; display:block;">Change / Upload New Photo:</label>
          ` : `
            <label style="font-size:0.75rem; color:var(--text-muted); margin-bottom:0.3rem; display:block;">Add Photo:</label>
          `}
          <input type="file" id="founderPhotoFile" name="photo" accept="image/jpeg,image/png,image/webp,image/gif" onchange="previewSelectedPhoto(this, 'founderPhotoPreview', 'founders')">
          <div id="founderPhotoPreview"></div>
        </div>
        <button type="submit" class="btn-primary btn-full">Save Changes</button>
      </form>
    `;
  }
  
  content.innerHTML = formHtml;
  if (type === 'achievements') {
    renderAchPhotosDraftPreview();
  }
  itemModal.classList.add('open');
}

function buildAchPhotosFormSectionHtml(initialCount = 0) {
  return `
    <div class="form-group">
      <label>Event Photos (Up to ${MAX_ACHIEVEMENT_PHOTOS}) <span id="achPhotoDraftCount" style="color:var(--gold); font-size:0.78rem;">${initialCount} / ${MAX_ACHIEVEMENT_PHOTOS}</span></label>
      <input type="file" id="achMultiPhotoInput" accept="image/jpeg,image/png,image/webp,image/gif" multiple onchange="handleAchPhotosSelect(this)">
      <div class="ach-compress-bar">
        <select id="achCompressPreset" onchange="onAchCompressPresetChange(this.value)" title="Compression quality before posting">
          <option value="0.90|1600">High Quality (90% • 1600px)</option>
          <option value="0.80|1200" selected>Balanced Compress (80% • 1200px)</option>
          <option value="0.60|900">Compact Compress (60% • 900px)</option>
          <option value="0.45|720">Max Compression (45% • 720px)</option>
        </select>
        <button type="button" class="btn-icon btn-edit" onclick="compressAllAchDraftPhotos()" title="Compress all photos now and preview sizes">🗜️ Compress All</button>
      </div>
      <div id="achPhotoDraftGrid" class="ach-draft-grid"></div>
    </div>
  `;
}

function onAchCompressPresetChange(val) {
  const [qStr, wStr] = String(val || '0.80|1200').split('|');
  achPhotoDraft.quality = parseFloat(qStr) || 0.80;
  achPhotoDraft.maxWidth = parseInt(wStr, 10) || 1200;
}

function compressImageUrl(src, maxWidth = 1200, quality = 0.80) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let width = img.width;
      let height = img.height;
      if (width > maxWidth || height > maxWidth) {
        if (width >= height) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        } else {
          width = Math.round((width * maxWidth) / height);
          height = maxWidth;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#111';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob((blob) => {
        if (!blob) {
          resolve(null);
          return;
        }
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve({ blob, dataUrl, sizeKB: Math.max(1, Math.round(blob.size / 1024)) });
      }, 'image/jpeg', quality);
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function compressAllAchDraftPhotos() {
  const total = achPhotoDraft.existing.length + achPhotoDraft.newItems.length;
  if (total === 0) {
    showToast('Add at least one photo first to compress', 'error');
    return;
  }
  const quality = achPhotoDraft.quality || 0.80;
  const maxWidth = achPhotoDraft.maxWidth || 1200;

  for (let i = 0; i < achPhotoDraft.existing.length; i++) {
    const res = await compressImageUrl(achPhotoDraft.existing[i], maxWidth, quality);
    if (res) {
      achPhotoDraft.existing[i] = res.dataUrl;
      achPhotoDraft.existingMeta[i] = { edited: true, compressed: true, sizeKB: res.sizeKB };
    }
  }
  for (let i = 0; i < achPhotoDraft.newItems.length; i++) {
    const item = achPhotoDraft.newItems[i];
    const res = await compressImageUrl(item.previewUrl, maxWidth, quality);
    if (res) {
      const compFile = new File([res.blob], `achievement_${i + 1}.jpg`, { type: 'image/jpeg' });
      achPhotoDraft.newItems[i] = {
        file: compFile,
        previewUrl: res.dataUrl,
        compressed: true,
        edited: item.edited || false,
        sizeKB: res.sizeKB,
        originalSizeKB: item.originalSizeKB || res.sizeKB
      };
    }
  }
  renderAchPhotosDraftPreview();
  showToast(`Compressed ${total} photo(s) at ${Math.round(quality * 100)}% quality!`, 'success');
}

function editAchDraftPhoto(kind, index) {
  const src = kind === 'existing'
    ? achPhotoDraft.existing[index]
    : (achPhotoDraft.newItems[index] ? achPhotoDraft.newItems[index].previewUrl : '');
  if (!src) return;
  triggerPhotoAdjust(src, 'achievements', '', { kind, index });
}

function handleAchPhotosSelect(input) {
  if (!input || !input.files || input.files.length === 0) return;
  const totalNow = achPhotoDraft.existing.length + achPhotoDraft.newItems.length;
  const remaining = MAX_ACHIEVEMENT_PHOTOS - totalNow;
  if (remaining <= 0) {
    showToast(`Maximum ${MAX_ACHIEVEMENT_PHOTOS} photos allowed per achievement`, 'error');
    input.value = '';
    return;
  }

  const chosen = Array.from(input.files);
  if (chosen.length > remaining) {
    showToast(`Only ${remaining} more photo(s) can be added (max ${MAX_ACHIEVEMENT_PHOTOS})`, 'error');
  }

  chosen.slice(0, remaining).forEach(file => {
    const originalSizeKB = Math.max(1, Math.round(file.size / 1024));
    const reader = new FileReader();
    reader.onload = (ev) => {
      achPhotoDraft.newItems.push({
        file,
        previewUrl: ev.target.result,
        compressed: false,
        edited: false,
        sizeKB: originalSizeKB,
        originalSizeKB
      });
      renderAchPhotosDraftPreview();
    };
    reader.readAsDataURL(file);
  });
  input.value = '';
}

function removeAchDraftPhoto(kind, index) {
  if (kind === 'existing') {
    achPhotoDraft.existing.splice(index, 1);
    achPhotoDraft.existingMeta.splice(index, 1);
  } else {
    achPhotoDraft.newItems.splice(index, 1);
  }
  renderAchPhotosDraftPreview();
}

function renderAchPhotosDraftPreview() {
  const grid = document.getElementById('achPhotoDraftGrid');
  const countEl = document.getElementById('achPhotoDraftCount');
  const total = achPhotoDraft.existing.length + achPhotoDraft.newItems.length;
  if (countEl) countEl.innerText = `${total} / ${MAX_ACHIEVEMENT_PHOTOS}`;
  if (!grid) return;

  if (total === 0) {
    grid.innerHTML = `<div style="grid-column:1 / -1; color:var(--text-muted); font-size:0.8rem; padding:0.5rem 0;">No photos selected yet. You can upload, crop &amp; compress up to ${MAX_ACHIEVEMENT_PHOTOS} event photos.</div>`;
    return;
  }

  const existingHtml = achPhotoDraft.existing.map((src, i) => {
    const meta = achPhotoDraft.existingMeta[i] || {};
    const badgeLabel = meta.sizeKB ? `${meta.sizeKB} KB` : 'Saved';
    return `
      <div class="ach-draft-item">
        <img src="${sanitizeText(src)}" alt="Saved photo ${i + 1}">
        <button type="button" class="ach-draft-remove" onclick="removeAchDraftPhoto('existing', ${i})" title="Remove photo">✕</button>
        <button type="button" class="ach-draft-edit" onclick="editAchDraftPhoto('existing', ${i})" title="Crop, Edit & Compress">✂️ Edit</button>
        <span class="ach-draft-badge ${meta.edited ? 'new' : ''}">${sanitizeText(badgeLabel)}</span>
      </div>
    `;
  }).join('');

  const newHtml = achPhotoDraft.newItems.map((item, i) => {
    const badgeLabel = item.compressed ? `${item.sizeKB} KB` : `New (${item.sizeKB || '?'} KB)`;
    return `
      <div class="ach-draft-item">
        <img src="${sanitizeText(item.previewUrl)}" alt="New photo ${i + 1}">
        <button type="button" class="ach-draft-remove" onclick="removeAchDraftPhoto('new', ${i})" title="Remove photo">✕</button>
        <button type="button" class="ach-draft-edit" onclick="editAchDraftPhoto('new', ${i})" title="Crop, Edit & Compress">✂️ Edit</button>
        <span class="ach-draft-badge new">${sanitizeText(badgeLabel)}</span>
      </div>
    `;
  }).join('');

  grid.innerHTML = existingHtml + newHtml;
}

function previewSelectedPhoto(input, previewContainerId, type = 'members') {
  const container = document.getElementById(previewContainerId);
  if (!container) return;
  currentAdjustedPhotoBlob = null;
  currentAdjustedDataUrl = null;
  if (input.files && input.files[0]) {
    const reader = new FileReader();
    reader.onload = function(e) {
      container.innerHTML = `
        <div style="margin-top: 0.6rem; display: flex; align-items: center; justify-content: space-between; gap: 0.8rem; background: var(--surface2); padding: 0.6rem 0.9rem; border-radius: var(--radius-sm); border: 1px solid var(--border-hover);">
          <div style="display:flex; align-items:center; gap:0.8rem;">
            <img src="${e.target.result}" style="width: 50px; height: 50px; object-fit: cover; border-radius: 6px;" alt="Selected Photo Preview">
            <div>
              <div style="font-size: 0.8rem; color: var(--gold); font-weight: 600;">✓ New photo selected</div>
              <div style="font-size: 0.7rem; color: var(--text-muted);">Adjust zoom, angle &amp; crop</div>
            </div>
          </div>
          <button type="button" class="btn-icon btn-edit" onclick="triggerPhotoAdjust('${e.target.result}', '${type}', '${previewContainerId}')">
            ✂️ Adjust Photo
          </button>
        </div>
      `;
    };
    reader.readAsDataURL(input.files[0]);
  } else {
    container.innerHTML = '';
  }
}

function handleRemovePhotoToggle(checkbox, fileInputId) {
  const fileInput = document.getElementById(fileInputId);
  if (fileInput) {
    fileInput.disabled = checkbox.checked;
    if (checkbox.checked) fileInput.value = '';
  }
  const preview = checkbox.form ? checkbox.form.querySelector('[id$="Preview"]') : null;
  if (preview && checkbox.checked) preview.innerHTML = '';
  if (checkbox.checked) {
    currentAdjustedPhotoBlob = null;
    currentAdjustedDataUrl = null;
  }
}

async function handleEditSubmit(e, type, id) {
  e.preventDefault();
  const form = e.target;
  const btn = form.querySelector('button[type="submit"]');
  const originalText = btn.innerText;
  btn.innerText = 'Updating...';
  btn.disabled = true;
  
  const formData = new FormData(form);
  if (type === 'members' && !resolveMemberGenFormValue(form, formData)) {
    showToast('Please enter a valid generation', 'error');
    btn.innerText = originalText;
    btn.disabled = false;
    return;
  }
  if (type === 'achievements') {
    formData.set('existing_photos', JSON.stringify(achPhotoDraft.existing));
    const maxW = achPhotoDraft.maxWidth || 1200;
    const qual = achPhotoDraft.quality || 0.80;
    for (let i = 0; i < achPhotoDraft.newItems.length; i++) {
      const item = achPhotoDraft.newItems[i];
      const blobToSend = item.compressed ? item.file : await compressImageFile(item.file, maxW, maxW, qual);
      formData.append('photos', blobToSend, `achievement_${i + 1}.jpg`);
    }
  } else {
    const fileInput = form.querySelector('input[type="file"][name="photo"]');
    if (currentAdjustedPhotoBlob) {
      formData.set('photo', currentAdjustedPhotoBlob, 'adjusted_photo.jpg');
      formData.delete('remove_photo');
    } else if (fileInput && fileInput.files && fileInput.files[0]) {
      const compressedBlob = await compressImageFile(fileInput.files[0]);
      formData.set('photo', compressedBlob, 'photo.jpg');
      formData.delete('remove_photo');
    }
  }
  
  try {
    const res = await fetch(`${API}/${type}/${id}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: formData,
      credentials: 'include'
    });
    
    if (res.ok) {
      showToast('Successfully updated', 'success');
      currentAdjustedPhotoBlob = null;
      currentAdjustedDataUrl = null;
      closeItemModal();
      
      // Refresh data
      if (type === 'members') { await Promise.all([fetchMembers(), fetchGenerations()]); updateStats(); }
      if (type === 'founders') { await fetchFounders(); updateStats(); }
      if (type === 'achievements') { await fetchAchievements(); updateStats(); }
      if (type === 'events') { await fetchEvents(); updateStats(); }
      
      if (dashboardModal.classList.contains('open')) renderDashboardContent();
    } else if (res.status === 401) {
      localStorage.removeItem('kv_admin_token');
      state.isAdmin = false;
      state.adminEmail = null;
      adminBtn.innerText = 'Admin Login';
      dashboardModal.classList.remove('open');
      closeItemModal();
      renderAllPublicSections();
      showToast('Unauthorized: Please log in as Admin first.', 'error');
    } else {
      const data = await res.json().catch(() => ({}));
      showToast(data.error || 'Failed to update', 'error');
    }
  } catch (err) {
    showToast('Network error — please try again', 'error');
  } finally {
    btn.innerText = originalText;
    btn.disabled = false;
  }
}

async function handleFormSubmit(e, type) {
  e.preventDefault();
  const form = e.target;
  const btn = form.querySelector('button[type="submit"]');
  btn.innerText = 'Saving...';
  btn.disabled = true;
  
  const formData = new FormData(form);
  if (type === 'members' && !resolveMemberGenFormValue(form, formData)) {
    showToast('Please enter a valid generation', 'error');
    btn.innerText = 'Save';
    btn.disabled = false;
    return;
  }
  if (type === 'achievements') {
    const maxW = achPhotoDraft.maxWidth || 1200;
    const qual = achPhotoDraft.quality || 0.80;
    for (let i = 0; i < achPhotoDraft.newItems.length; i++) {
      const item = achPhotoDraft.newItems[i];
      const blobToSend = item.compressed ? item.file : await compressImageFile(item.file, maxW, maxW, qual);
      formData.append('photos', blobToSend, `achievement_${i + 1}.jpg`);
    }
  } else {
    const fileInput = form.querySelector('input[type="file"][name="photo"]');
    if (currentAdjustedPhotoBlob) {
      formData.set('photo', currentAdjustedPhotoBlob, 'adjusted_photo.jpg');
    } else if (fileInput && fileInput.files && fileInput.files[0]) {
      const compressedBlob = await compressImageFile(fileInput.files[0]);
      formData.set('photo', compressedBlob, 'photo.jpg');
    }
  }
  
  try {
    const res = await fetch(`${API}/${type}`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: formData,
      credentials: 'include'
    });
    
    if (res.ok) {
      showToast('Successfully added', 'success');
      currentAdjustedPhotoBlob = null;
      currentAdjustedDataUrl = null;
      closeItemModal();
      
      // Refresh data
      if (type === 'members') { await Promise.all([fetchMembers(), fetchGenerations()]); updateStats(); }
      if (type === 'founders') { await fetchFounders(); updateStats(); }
      if (type === 'achievements') { await fetchAchievements(); updateStats(); }
      if (type === 'events') { await fetchEvents(); updateStats(); }
      
      if (dashboardModal.classList.contains('open')) renderDashboardContent();
    } else if (res.status === 401) {
      localStorage.removeItem('kv_admin_token');
      state.isAdmin = false;
      state.adminEmail = null;
      adminBtn.innerText = 'Admin Login';
      dashboardModal.classList.remove('open');
      closeItemModal();
      renderAllPublicSections();
      showToast('Unauthorized: Please log in as Admin first.', 'error');
    } else {
      const data = await res.json().catch(() => ({}));
      showToast(data.error || 'Failed to save', 'error');
    }
  } catch (err) {
    showToast('Network error — please try again', 'error');
  } finally {
    btn.innerText = 'Save';
    btn.disabled = false;
  }
}

function closeItemModal(e) {
  if (e && e.target !== itemModal) return;
  currentAdjustedPhotoBlob = null;
  currentAdjustedDataUrl = null;
  itemModal.classList.remove('open');
}

/* --- TOAST --- */
function showToast(message, type = 'success') {
  toastEl.innerText = message;
  toastEl.className = `toast show ${type}`;
  setTimeout(() => {
    toastEl.className = 'toast';
  }, 3000);
}

async function submitFeedbackForm(e) {
  e.preventDefault();
  const btn = document.getElementById('fbSubmitBtn');
  btn.innerText = 'Sending...';
  btn.disabled = true;
  
  const payload = {
    name: document.getElementById('fbName').value,
    email: document.getElementById('fbEmail').value,
    message: document.getElementById('fbMessage').value
  };
  
  try {
    const res = await fetch(`${API}/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      credentials: 'include'
    });
    
    if (res.ok) {
      showToast('Feedback sent successfully!', 'success');
      document.getElementById('fbName').value = '';
      document.getElementById('fbEmail').value = '';
      document.getElementById('fbMessage').value = '';
    } else {
      showToast('Failed to send feedback', 'error');
    }
  } catch (err) {
    showToast('Network error', 'error');
  } finally {
    btn.innerText = 'Send Feedback';
    btn.disabled = false;
  }
}

let isMusicPlaying = false;
function toggleMusic() {
  const bgMusic = document.getElementById('bgMusic');
  const musicBtn = document.getElementById('musicBtn');
  if (isMusicPlaying) {
    bgMusic.pause();
    isMusicPlaying = false;
    musicBtn.innerText = '🎵';
  } else {
    bgMusic.play();
    isMusicPlaying = true;
    musicBtn.innerText = '⏸️';
  }
}

/* --- THEME TOGGLE (DARK / LIGHT MODE) --- */
function initTheme() {
  const savedTheme = localStorage.getItem('kv_theme') || 'dark';
  setTheme(savedTheme, false);
}

function setTheme(theme, notify = true) {
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  localStorage.setItem('kv_theme', theme);
  
  const themeBtn = document.getElementById('themeToggleBtn');
  if (themeBtn) {
    if (theme === 'light') {
      themeBtn.innerText = '🌙';
      themeBtn.title = 'Switch to Dark Mode (Black)';
    } else {
      themeBtn.innerText = '☀️';
      themeBtn.title = 'Switch to Light Mode (White)';
    }
  }
  
  if (notify) {
    showToast(`Switched to ${theme === 'light' ? 'Light' : 'Dark'} Mode`, 'success');
  }
}

function toggleTheme() {
  const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
  const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
  setTheme(nextTheme, true);
}
window.toggleTheme = toggleTheme;
window.initTheme = initTheme;
window.openEditModal = openEditModal;
window.handleEditSubmit = handleEditSubmit;
window.previewSelectedPhoto = previewSelectedPhoto;
window.handleRemovePhotoToggle = handleRemovePhotoToggle;
window.openPhotoAdjustModal = openPhotoAdjustModal;
window.closePhotoAdjustModal = closePhotoAdjustModal;
window.triggerPhotoAdjust = triggerPhotoAdjust;
window.setAdjustAspectRatio = setAdjustAspectRatio;
window.onAdjustZoomInput = onAdjustZoomInput;
window.stepAdjustZoom = stepAdjustZoom;
window.rotateAdjustImage = rotateAdjustImage;
window.quickAlignAdjust = quickAlignAdjust;
window.resetAdjustImage = resetAdjustImage;
window.applyPhotoAdjustment = applyPhotoAdjustment;
window.handleMemberSearch = handleMemberSearch;
window.clearMemberSearch = clearMemberSearch;
window.renderMembers = renderMembers;
window.selectMemberGen = selectMemberGen;
window.toggleMembersDropdown = toggleMembersDropdown;
window.handleMembersNavClick = handleMembersNavClick;
window.openCreateGenModal = openCreateGenModal;
window.handleCreateGenSubmit = handleCreateGenSubmit;
window.deleteGeneration = deleteGeneration;
window.toggleCustomGenInput = toggleCustomGenInput;
window.setAchCardSlide = setAchCardSlide;
window.stepAchCardSlide = stepAchCardSlide;
window.handleAchCardTouchStart = handleAchCardTouchStart;
window.handleAchCardTouchEnd = handleAchCardTouchEnd;
window.downloadAchCardPhoto = downloadAchCardPhoto;
window.openAchievementLightbox = openAchievementLightbox;
window.setAchievementLightboxIndex = setAchievementLightboxIndex;
window.stepAchievementLightbox = stepAchievementLightbox;
window.closeAchievementLightbox = closeAchievementLightbox;
window.downloadCurrentLightboxPhoto = downloadCurrentLightboxPhoto;
window.downloadAllLightboxPhotos = downloadAllLightboxPhotos;
window.handleLightboxTouchStart = handleLightboxTouchStart;
window.handleLightboxTouchEnd = handleLightboxTouchEnd;
window.handleAchPhotosSelect = handleAchPhotosSelect;
window.removeAchDraftPhoto = removeAchDraftPhoto;
window.handleAchAudioPlay = handleAchAudioPlay;
window.previewSelectedAudio = previewSelectedAudio;
window.handleRemoveAudioToggle = handleRemoveAudioToggle;
window.onAdjustCompressInput = onAdjustCompressInput;
window.onAchCompressPresetChange = onAchCompressPresetChange;
window.compressAllAchDraftPhotos = compressAllAchDraftPhotos;
window.editAchDraftPhoto = editAchDraftPhoto;
window.openQuickPhotoAdjust = openQuickPhotoAdjust;
window.switchQuickAdjustAchPhoto = switchQuickAdjustAchPhoto;

document.addEventListener('keydown', (e) => {
  const lightbox = document.getElementById('achievementLightboxModal');
  if (lightbox && lightbox.classList.contains('open')) {
    if (e.key === 'Escape') {
      closeAchievementLightbox();
      return;
    }
    if (e.key === 'ArrowLeft' && achLightboxState.photos.length > 1) {
      stepAchievementLightbox(-1);
      return;
    }
    if (e.key === 'ArrowRight' && achLightboxState.photos.length > 1) {
      stepAchievementLightbox(1);
      return;
    }
  }
  if (e.key === 'Escape' && document.activeElement && document.activeElement.id === 'memberSearchInput') {
    clearMemberSearch();
    document.activeElement.blur();
  }
});
