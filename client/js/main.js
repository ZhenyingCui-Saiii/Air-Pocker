'use strict';

window.addEventListener('DOMContentLoaded', () => {
  AirPoker.GameEngine.init();
  AirPoker.EventHandlers.init();

  // 根据 localStorage 中存储的语言偏好初始化按钮激活状态
  const currentLang = AirPoker.I18n.getLang();
  document.querySelectorAll('.lang-btn').forEach(b => {
    b.classList.toggle('lang-btn--active', b.dataset.lang === currentLang);
  });

  AirPoker.Renderer.render(AirPoker.GameEngine.getState());
  console.log('[Air Poker] 空气扑克已加载');
});
