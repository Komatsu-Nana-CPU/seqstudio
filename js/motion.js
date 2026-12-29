/* SeqStudio — purposeful motion system.
 * Native Web Animations only; every effect is disabled for reduced-motion users.
 */
(function () {
  'use strict';

  var reduceQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var main = document.getElementById('main');
  var dock = document.getElementById('module-dock');

  function reduced() { return !!(reduceQuery && reduceQuery.matches); }

  /* ---------------------------- reveal on scroll ---------------------------- */
  var revealObserver = null;
  function initReveal() {
    var items = document.querySelectorAll('[data-reveal]');
    if (!items.length) return;
    if (!('IntersectionObserver' in window) || reduced()) {
      items.forEach(function (el) { el.classList.add('is-inview'); });
      return;
    }
    revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-inview');
        revealObserver.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -7% 0px' });
    items.forEach(function (el) { revealObserver.observe(el); });
  }

  /* ---------------------------- tab glider ---------------------------- */
  var tabs = document.querySelector('.tabs');
  var glider = tabs ? tabs.querySelector('.tabs__glider') : null;

  function positionGlider(animated) {
    if (!tabs || !glider) return;
    var active = tabs.querySelector('.tab[aria-selected="true"]');
    if (!active) return;
    if (!animated) glider.style.transition = 'none';
    glider.style.width = active.offsetWidth + 'px';
    glider.style.height = active.offsetHeight + 'px';
    glider.style.transform = 'translate3d(' + active.offsetLeft + 'px,' + active.offsetTop + 'px,0)';
    if (tabs.scrollWidth > tabs.clientWidth + 1) {
      var target = active.offsetLeft - (tabs.clientWidth - active.offsetWidth) / 2;
      tabs.scrollTo({
        left: Math.max(0, Math.min(tabs.scrollWidth - tabs.clientWidth, target)),
        behavior: animated && !reduced() ? 'smooth' : 'auto'
      });
    }
    if (!animated) {
      // Force one style flush, then restore the sliding move for later changes.
      void glider.offsetWidth;
      glider.style.transition = '';
    }
  }

  function documentTop(el) {
    var top = 0;
    while (el) { top += el.offsetTop; el = el.offsetParent; }
    return top;
  }

  function scrollToModule() {
    if (!dock) return;
    // The dock's document position is stable even while a result module grows
    // asynchronously. Using it (rather than #main's transient height) avoids
    // stopping short when an alignment or tree result renders after a tick.
    var stickyTop = parseFloat(window.getComputedStyle(dock).top) || 0;
    var target = documentTop(dock) - stickyTop;
    window.scrollTo({ top: Math.max(0, target), behavior: reduced() ? 'auto' : 'smooth' });
  }

  /* ---------------------------- per-module animation ---------------------------- */
  function revealCanvas(canvas, delay) {
    if (!canvas || !canvas.animate) return;
    canvas.animate([
      { clipPath: 'inset(0 100% 0 0)' },
      { clipPath: 'inset(0 0 0 0)' }
    ], {
      duration: 720, delay: delay || 0, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards'
    });
  }

  function animateTree(container) {
    var path = container.querySelector('.tree-branch');
    if (path && path.getTotalLength) {
      var length = path.getTotalLength();
      if (length > 0) {
        path.style.strokeDasharray = length;
        path.style.strokeDashoffset = length;
        var animation = path.animate([
          { strokeDashoffset: length },
          { strokeDashoffset: 0 }
        ], { duration: 1050, delay: 70, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' });
        animation.onfinish = function () {
          path.style.strokeDasharray = '';
          path.style.strokeDashoffset = '';
        };
      }
    }
    var leaves = container.querySelectorAll('.tree-leaf');
    Array.prototype.forEach.call(leaves, function (leaf, index) {
      leaf.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 320, delay: 290 + index * 24, easing: 'ease-out', fill: 'backwards'
      });
    });
    var supports = container.querySelectorAll('.tree-support');
    Array.prototype.forEach.call(supports, function (label) {
      label.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 540, easing: 'ease-out', fill: 'backwards' });
    });
  }

  function playModule(container, moduleName) {
    if (!container || reduced()) return;
    if (container.animate) {
      container.animate([
        { opacity: 0, transform: 'translateY(10px) scale(.997)' },
        { opacity: 1, transform: 'translateY(0) scale(1)' }
      ], { duration: 380, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
    }
    var map = { 'gc-canvas': 10, 'dp-canvas': 30, 'orf-canvas': 20, 'rscu-canvas': 10, 'scatter-canvas': 60 };
    Object.keys(map).forEach(function (id) { revealCanvas(container.querySelector('#' + id), map[id]); });
    if (moduleName === 'phylo') animateTree(container);
    if (moduleName === 'overview') {
      var browser = container.querySelector('.browser-panel');
      if (browser) browser.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'translateY(0)' }],
        { duration: 480, delay: 100, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
    }
  }

  var moduleObserver = null;
  var moduleRenderCount = 0;

  function afterRender(container, moduleName, preserveScroll) {
    positionGlider(true);
    if (!container || reduced()) return;
    if (preserveScroll) {
      // Sequence/selection edits stay in place: only a brief, quiet content
      // fade acknowledges the changed result. No replay of the module intro.
      if (container.animate) container.animate([{ opacity: .78 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
      return;
    }
    if (moduleObserver) { moduleObserver.disconnect(); moduleObserver = null; }
    moduleRenderCount++;
    var token = moduleRenderCount;
    var run = function () {
      if (token !== moduleRenderCount || !container.isConnected) return;
      playModule(container, moduleName);
    };
    var rect = container.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.94 && rect.bottom > 0) {
      window.requestAnimationFrame(run);
      return;
    }
    if (!('IntersectionObserver' in window)) return;
    moduleObserver = new IntersectionObserver(function (entries) {
      if (!entries.some(function (e) { return e.isIntersecting; })) return;
      moduleObserver.disconnect();
      moduleObserver = null;
      run();
    }, { threshold: 0.04 });
    moduleObserver.observe(container);
  }

  /* ---------------------------- init ---------------------------- */
  function init() {
    window.addEventListener('resize', function () { positionGlider(false); }, { passive: true });
    window.addEventListener('load', function () { positionGlider(false); });
    initReveal();
    if (reduceQuery && reduceQuery.addEventListener) {
      reduceQuery.addEventListener('change', function () {
        if (reduced()) {
          document.querySelectorAll('[data-reveal]').forEach(function (el) { el.classList.add('is-inview'); });
        }
      });
    }
    positionGlider(false);

    if (tabs) {
      tabs.addEventListener('click', function (event) {
        if (event.target.closest && event.target.closest('.tab')) {
          window.requestAnimationFrame(function () { positionGlider(true); });
        }
      });
    }

    document.addEventListener('click', function (event) {
      var link = event.target.closest ? event.target.closest('[data-jump-module]') : null;
      if (!link) return;
      var name = link.getAttribute('data-jump-module');
      var tab = document.querySelector('.tab[data-module="' + name + '"]');
      event.preventDefault();
      if (tab) tab.click();
    });

    var heroImport = document.getElementById('hero-import');
    if (heroImport) {
      heroImport.addEventListener('click', function () {
        var importButton = document.getElementById('import-btn');
        if (importButton) importButton.click();
      });
    }

    // Close the menu-like jump from the hero without triggering a second animation.
    var heroStart = document.getElementById('hero-start');
    if (heroStart) {
      heroStart.addEventListener('click', function (event) {
        event.preventDefault();
        var target = document.getElementById('workspace');
        if (target) window.scrollTo({ top: target.offsetTop, behavior: reduced() ? 'auto' : 'smooth' });
      });
    }
  }

  window.SeqMotion = { afterRender: afterRender, scrollToModule: scrollToModule, positionTabs: positionGlider };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
