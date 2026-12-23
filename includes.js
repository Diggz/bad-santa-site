/* ========================================
   Bad Santa — Shared Nav, Footer & Scripts
   ======================================== */
(function () {
  /* --- Detect current page for active state --- */
  var path = window.location.pathname.split('/').pop() || 'index.html';
  var isHome = (path === '' || path === 'index.html');

  function href(target) {
    /* On the home page, #anchors work directly; on sub-pages, prepend index.html */
    if (target.startsWith('#')) return isHome ? target : 'index.html' + target;
    return target;
  }

  function norm(p) { return p.replace(/^\//, '').replace(/\.html$/, ''); }
  function active(page) {
    return norm(path) === norm(page) ? ' class="active"' : '';
  }

  var ticketUrl = href('#tour');

  /* --- Nav items --- */
  var navItems = [
    { label: 'The Elves', url: '#elves', anchor: true },
    { label: 'History & Lore', url: 'history.html' },
    { label: 'Buzz', url: 'buzz.html' },
    { label: 'The Naughty List', url: '/thenaughtylist' },
    { label: 'BSAE Merch', url: 'https://store.badsantaandtheangryelves.com', external: true },
    { label: 'Book the Band', url: 'book.html' }
  ];

  /* --- Build desktop nav links --- */
  var desktopLinks = '';
  navItems.forEach(function (item) {
    var url = item.anchor ? href(item.url) : item.url;
    var ext = item.external ? ' target="_blank" rel="noopener"' : '';
    desktopLinks += '<a href="' + url + '"' + ext + (item.anchor ? '' : active(item.url)) + '>' + item.label + '</a>';
  });
  /* GET TICKETS button (replaces old Support CTA) */
  desktopLinks += '<a href="' + ticketUrl + '" class="topbar-cta" style="text-decoration:none;background:var(--blood);color:var(--bone);padding:8px 18px;border-radius:4px;font-weight:700;">2026 Tour Dates</a>';
  /* Share button (desktop) */
  desktopLinks += '<button class="share-btn" onclick="sharesite(this)" aria-label="Share">'
    + '<svg viewBox="0 0 24 24"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>'
    + '<span class="share-toast">Link copied!</span>'
    + '</button>';

  /* --- Build mobile menu links --- */
  var mobileLinks = '';
  var closeMenu = "document.querySelector('.mobile-menu').classList.remove('open');document.querySelector('.hamburger').classList.remove('open');";
  navItems.forEach(function (item) {
    var url = item.anchor ? href(item.url) : item.url;
    var onclick = (item.anchor && isHome) ? ' onclick="' + closeMenu + '"' : '';
    var ext = item.external ? ' target="_blank" rel="noopener"' : '';
    mobileLinks += '<a href="' + url + '"' + ext + onclick + '>' + item.label + '</a>';
  });
  mobileLinks += '<a href="' + ticketUrl + '" onclick="' + closeMenu + '" class="topbar-cta" style="background:var(--blood);color:var(--bone);padding:12px 20px;border-radius:4px;font-weight:700;text-align:center;">2026 Tour Dates</a>';
  /* Share button (mobile) */
  mobileLinks += '<button class="mobile-share-btn" onclick="sharesite(this)">'
    + '<svg viewBox="0 0 24 24"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>'
    + ' Share</button>';

  /* --- Topbar HTML --- */
  var brandUrl = isHome ? '#' : 'index.html';
  var topbar = '<div class="topbar">'
    + '<a href="' + brandUrl + '" class="topbar-brand" style="text-decoration:none;">Bad Santa And The Angry Elves</a>'
    + '<div class="topbar-links">' + desktopLinks + '</div>'
    + '<button class="hamburger" onclick="document.querySelector(\'.mobile-menu\').classList.toggle(\'open\');this.classList.toggle(\'open\');" aria-label="Menu">'
    + '<span></span><span></span><span></span></button>'
    + '</div>'
    + '<div class="mobile-menu">' + mobileLinks + '</div>';

  /* --- Sticky mobile ticket bar --- */
  var stickyBar = '<div class="sticky-ticket-bar">'
    + '<a href="' + ticketUrl + '">2026 Tour Dates</a>'
    + '</div>';

  /* --- Footer HTML --- */
  var footer = '<footer>'
    + '<div class="footer-links">'
    + '<a href="https://www.facebook.com/BadSantaandTheAngryElves" target="_blank">Facebook</a>'
    + '<a href="https://www.instagram.com/badsantaandtheangryelves/" target="_blank">Instagram</a>'
    + '<a href="https://www.youtube.com/@BadSantaandtheAngryElves" target="_blank">YouTube</a>'
    + '<a href="epk.html">Listen</a>'
    + '<a href="buzz.html">Buzz</a>'
    + '<a href="/thenaughtylist">The Naughty List</a>'
    + '<a href="history.html">History &amp; Lore</a>'
    + '<a href="book.html">Book the Band</a>'
    + '</div>'
    + '<div class="copyright">Bad Santa and the Angry Elves &middot; Orlando, FL &middot; est. 2010 &middot; Smells Like Christmas Spirit 2026</div>'
    + '</footer>';

  /* --- Inject --- */
  var navTarget = document.getElementById('site-nav');
  var footerTarget = document.getElementById('site-footer');
  if (navTarget) navTarget.innerHTML = topbar;
  if (footerTarget) footerTarget.innerHTML = footer;

  /* --- Inject sticky mobile bar (only on home page) --- */
  if (isHome) {
    document.body.insertAdjacentHTML('beforeend', stickyBar);
  }

  /* --- Share function (global) --- */
  window.sharesite = function (btn) {
    var data = {
      title: 'Bad Santa and the Angry Elves',
      text: 'Mythical Cabaret Rock Opera — Smells Like Christmas Spirit 2026',
      url: 'https://badsantaandtheangryelves.com'
    };
    if (navigator.share) {
      navigator.share(data).catch(function () {});
    } else {
      navigator.clipboard.writeText(data.url).then(function () {
        var toast = btn.querySelector('.share-toast');
        if (!toast) {
          toast = document.createElement('span');
          toast.className = 'share-toast';
          toast.textContent = 'Link copied!';
          btn.appendChild(toast);
        }
        toast.classList.add('show');
        setTimeout(function () { toast.classList.remove('show'); }, 2000);
      });
    }
  };
})();
