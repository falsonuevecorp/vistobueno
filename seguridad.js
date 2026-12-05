/* VistoBueno · seguridad común (05/12/2026).
   Anti-encuadre: nadie puede meter nuestras páginas dentro de otra web para engañar con clics falsos. */
(function () {
  if (window.top !== window.self) {
    document.documentElement.style.display = 'none';
    try { window.top.location = window.self.location.href; } catch (e) { /* si el navegador lo impide, la página queda oculta */ }
  }
})();
