'use strict';

window.addEventListener('DOMContentLoaded', () => {
  AirPoker.CrazyEngine.init();
  AirPoker.CrazyEventHandlers.init();

  // 同步语言按钮激活状态
  const currentLang = AirPoker.I18n.getLang();
  document.querySelectorAll('.lang-btn').forEach(b => {
    b.classList.toggle('lang-btn--active', b.dataset.lang === currentLang);
  });

  AirPoker.CrazyRenderer.render(AirPoker.CrazyEngine.getState());
});
