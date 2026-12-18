/**
 * claude-pages.js — 分类页手风琴交互 + 页脚运行计时
 * 经 inject.bottom 注入,位于 pjax 容器(#body-wrap)之外:整个会话只执行一次,
 * 用 document 级事件委托,pjax 换页后无需重新绑定(严禁改成模板内联脚本)。
 */
(() => {
  document.addEventListener('click', (e) => {
    const courtyard = e.target.closest('.about-wrap [data-open-courtyard]');
    if (courtyard) {
      const launcher = document.querySelector('.cl-pet-launch');
      if (launcher) launcher.click();
      return;
    }
    const trigger = e.target.closest('.about-wrap [aria-haspopup="dialog"]');
    if (trigger) {
      const dialog = document.getElementById(trigger.getAttribute('aria-controls'));
      if (!dialog) return;
      if (dialog.id === 'friend-modal') {
        const image = document.querySelector('.about-wrap .avatar-img');
        const quote = document.querySelector('.about-wrap .quote-text');
        dialog.querySelector('textarea').value = [
          '站名：十七.', '链接：https://zichuan.loc.cc/', '头像：' + image.src, '简介：' + quote.textContent
        ].join('\n');
        dialog.querySelector('[data-copy]').textContent = '复制资料';
      }
      dialog.showModal();
      return;
    }
    const copy = e.target.closest('#friend-modal [data-copy]');
    if (copy) {
      const info = copy.closest('dialog').querySelector('textarea');
      const select = () => {
        info.select();
        copy.textContent = '已选中，请手动复制';
      };
      if (!navigator.clipboard) select();
      else navigator.clipboard.writeText(info.value).then(() => { copy.textContent = '已复制'; }, select);
      return;
    }
    if (e.target.matches('.about-wrap dialog')) {
      const box = e.target.getBoundingClientRect();
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) e.target.close();
      return;
    }
    const head = e.target.closest('.claude-fold-head');
    if (!head) return;
    const fold = head.closest('.claude-fold');
    if (!fold) return;
    const open = fold.classList.toggle('is-open');
    head.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
})();

/**
 * 关于页「友链星渊」CSS 3D 展廊。
 * 无 JS 时保留构建期友链卡片；增强后才隐藏降级列表。
 * 状态保存在 WeakMap 中，PJAX 换页后仅初始化新节点，不重复绑定全局事件。
 */
(() => {
  const states = new WeakMap();
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function render(state, next, animate = true) {
    const total = state.items.length;
    state.index = (next % total + total) % total;
    const width = state.orbit.clientWidth || 360;
    const height = state.orbit.clientHeight || 300;
    const compact = width < 440;
    const radiusX = Math.min(154, Math.max(90, width * (compact ? .34 : .33)));
    const radiusY = Math.min(92, Math.max(66, height * .285));
    const centerY = -10;

    const zBase = 10;
    const zSpan = compact ? 64 : 104;
    if (state.core) state.core.style.transform = `translate3d(0, 0, ${(zBase + zSpan * .45).toFixed(1)}px)`;

    state.buttons.forEach((button, i) => {
      const relative = (i - state.index + total) % total;
      const angle = Math.PI / 2 + relative * Math.PI * 2 / total;
      const depth = (Math.sin(angle) + 1) / 2;
      const x = Math.cos(angle) * radiusX;
      const y = centerY + Math.sin(angle) * radiusY;
      const z = zBase + depth * zSpan;
      const scale = (.70 + depth * .30) * (i === state.index ? 1.07 : 1);
      button.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, ${z.toFixed(2)}px) scale(${scale.toFixed(3)})`;
      button.style.zIndex = String(Math.round(10 + depth * 90));
      button.style.opacity = (.56 + depth * .44).toFixed(2);
      button.classList.toggle('is-active', i === state.index);
      button.setAttribute('aria-pressed', i === state.index ? 'true' : 'false');
    });

    state.dots.forEach((dot, i) => {
      dot.classList.toggle('is-active', i === state.index);
      dot.setAttribute('aria-pressed', i === state.index ? 'true' : 'false');
    });

    const item = state.items[state.index];
    state.showcase.style.setProperty('--active-accent', item.accent);
    state.avatar.src = item.avatar;
    state.avatar.alt = `${item.name} 的头像`;
    state.name.textContent = item.name;
    state.host.textContent = item.host;
    state.desc.textContent = item.desc;
    state.link.href = item.href;
    state.link.setAttribute('aria-label', `拜访 ${item.name} 的博客（新标签页）`);
    if (state.count) state.count.textContent = `${String(state.index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
    state.live.textContent = `当前朋友：${item.name}`;

    if (animate && !reducedMotion() && state.card.animate) {
      state.card.getAnimations().forEach(animation => animation.cancel());
      state.card.animate([
        { opacity: .38, transform: 'translateY(6px)' },
        { opacity: 1, transform: 'translateY(0)' }
      ], { duration: 220, easing: 'cubic-bezier(.22,1,.36,1)' });
    }
  }

  function setMode(state, mode) {
    const isGrid = mode === 'grid';
    state.showcase.classList.toggle('is-grid', isGrid);
    state.showcase.querySelectorAll('[data-friend-mode]').forEach(btn => {
      btn.setAttribute('aria-pressed', (btn.dataset.friendMode === mode) ? 'true' : 'false');
    });
    if (state.hint) {
      state.hint.textContent = isGrid
        ? `共 ${state.items.length} 位星渊友邻 · 点击卡片直达博客`
        : '点击星轨头像或左右滑动切换';
    }
    if (!isGrid) render(state, state.index, false);
  }

  function init() {
    document.querySelectorAll('[data-friend-showcase]').forEach(showcase => {
      if (states.has(showcase)) return;
      const links = [...showcase.querySelectorAll('.friend-grid .about-friend')];
      const orbit = showcase.querySelector('[data-friend-orbit]');
      const detail = showcase.querySelector('[data-friend-detail]');
      const controls = showcase.querySelector('[data-friend-controls]');
      const dotsWrap = showcase.querySelector('[data-friend-dots]');
      if (links.length < 2 || !orbit || !detail || !controls) return;

      const items = links.map(link => {
        const image = link.querySelector('img');
        return {
          name: link.querySelector('strong')?.textContent.trim() || link.hostname,
          desc: link.querySelector('.friend-copy > span')?.textContent.trim() || '',
          href: link.href,
          host: link.hostname,
          accent: link.dataset.accent || '#49b1f5',
          avatar: image?.dataset?.lazySrc || image?.currentSrc || image?.src || ''
        };
      });
      const state = {
        showcase, orbit, detail, controls, items, index: 0, buttons: [], dots: [],
        core: orbit.querySelector('.friend-orbit-core'),
        hint: showcase.querySelector('[data-friend-hint]'),
        count: null,
        live: showcase.querySelector('[data-friend-live]'),
        pointerX: null
      };

      items.forEach((item, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'friend-planet';
        button.dataset.friendSelect = String(index);
        button.style.setProperty('--planet-accent', item.accent);
        button.setAttribute('aria-label', `查看 ${item.name}`);
        button.setAttribute('aria-pressed', index === 0 ? 'true' : 'false');
        const image = document.createElement('img');
        image.src = item.avatar;
        image.alt = '';
        image.width = 64;
        image.height = 64;
        image.decoding = 'async';
        image.classList.add('no-lightbox');
        const label = document.createElement('span');
        label.className = 'friend-planet-name';
        label.textContent = item.name;
        button.append(image, label);
        orbit.append(button);
        state.buttons.push(button);

        if (dotsWrap) {
          const dot = document.createElement('button');
          dot.type = 'button';
          dot.className = 'friend-dot';
          dot.dataset.friendSelect = String(index);
          dot.setAttribute('aria-label', `切换到第 ${index + 1} 位朋友：${item.name}`);
          dot.setAttribute('aria-pressed', index === 0 ? 'true' : 'false');
          dotsWrap.append(dot);
          state.dots.push(dot);
        }
      });

      const card = document.createElement('article');
      card.className = 'friend-detail-card';
      card.innerHTML = `
        <div class="friend-detail-meta">
          <span class="friend-detail-tag"><span class="friend-detail-dot" aria-hidden="true"></span>星渊友邻</span>
          <span class="friend-detail-index" data-friend-count>01 / ${String(items.length).padStart(2, '0')}</span>
        </div>
        <div class="friend-detail-top">
          <img data-friend-detail-avatar width="68" height="68" alt="">
          <div><strong data-friend-detail-name></strong><span class="friend-detail-host" data-friend-detail-host></span></div>
        </div>
        <p class="friend-detail-desc" data-friend-detail-desc></p>
        <div class="friend-detail-footer">
          <a class="friend-visit" data-friend-detail-link target="_blank" rel="noopener noreferrer">拜访博客 <i class="fas fa-arrow-up-right-from-square" aria-hidden="true"></i></a>
        </div>`;
      detail.append(card);
      state.card = card;
      state.count = card.querySelector('[data-friend-count]');
      state.avatar = card.querySelector('[data-friend-detail-avatar]');
      state.avatar.classList.add('no-lightbox');
      state.name = card.querySelector('[data-friend-detail-name]');
      state.host = card.querySelector('[data-friend-detail-host]');
      state.desc = card.querySelector('[data-friend-detail-desc]');
      state.link = card.querySelector('[data-friend-detail-link]');

      states.set(showcase, state);
      showcase.classList.add('is-enhanced');
      controls.hidden = false;
      render(state, 0, false);

      showcase.addEventListener('pointerdown', event => {
        if (showcase.classList.contains('is-grid')) return;
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        state.pointerX = event.clientX;
      });
      showcase.addEventListener('pointerup', event => {
        if (state.pointerX === null) return;
        const distance = event.clientX - state.pointerX;
        state.pointerX = null;
        if (Math.abs(distance) > 45) render(state, state.index + (distance < 0 ? 1 : -1));
      });
      showcase.addEventListener('pointercancel', () => { state.pointerX = null; });
    });
  }

  document.addEventListener('click', event => {
    const modeBtn = event.target.closest('[data-friend-mode]');
    if (modeBtn) {
      const state = states.get(modeBtn.closest('[data-friend-showcase]'));
      if (state) setMode(state, modeBtn.dataset.friendMode);
      return;
    }
    const select = event.target.closest('[data-friend-select]');
    if (select) {
      const state = states.get(select.closest('[data-friend-showcase]'));
      if (state) render(state, Number(select.dataset.friendSelect));
      return;
    }
    const navigation = event.target.closest('[data-friend-prev], [data-friend-next]');
    if (!navigation) return;
    const state = states.get(navigation.closest('[data-friend-showcase]'));
    if (state) render(state, state.index + (navigation.hasAttribute('data-friend-next') ? 1 : -1));
  });

  document.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target.closest('input, textarea, select')) return;
    const state = states.get(event.target.closest('[data-friend-showcase]'));
    if (!state || state.showcase.classList.contains('is-grid')) return;
    event.preventDefault();
    render(state, state.index + (event.key === 'ArrowRight' ? 1 : -1));
  });

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      document.querySelectorAll('[data-friend-showcase]').forEach(showcase => {
        const state = states.get(showcase);
        if (state && !showcase.classList.contains('is-grid')) render(state, state.index, false);
      });
    }, 120);
  });

  init();
  document.addEventListener('pjax:complete', init);
})();

/**
 * 页脚运行计时 + 自动年份。
 * #footer 在 #body-wrap 内会被 pjax 整体换掉,所以节点引用不能缓存——
 * 每次 tick 现查 DOM,查不到(如 404 布局)就静默跳过;换页瞬间监听
 * pjax:complete 立即补一次 tick,避免新页脚显示 1 秒占位数字。
 */
(() => {
  const LAUNCH = new Date('2025-12-01T00:00:00+08:00').getTime();
  const pad = (n) => String(n).padStart(2, '0');

  const tick = () => {
    const d = document.getElementById('footer-rt-d');
    if (!d) return;
    let rest = Math.max(0, Date.now() - LAUNCH);
    const days = Math.floor(rest / 864e5);
    rest -= days * 864e5;
    const hours = Math.floor(rest / 36e5);
    rest -= hours * 36e5;
    const mins = Math.floor(rest / 6e4);
    const secs = Math.floor((rest - mins * 6e4) / 1e3);
    d.textContent = days;
    document.getElementById('footer-rt-h').textContent = pad(hours);
    document.getElementById('footer-rt-m').textContent = pad(mins);
    document.getElementById('footer-rt-s').textContent = pad(secs);
    const year = document.getElementById('footer-year');
    if (year) year.textContent = new Date().getFullYear();
  };

  tick();
  setInterval(tick, 1000);
  document.addEventListener('pjax:complete', tick);
})();

// 只在有导览的页面预留画布空间。异步导入期间的 PJAX 换页会使旧请求失效。
(() => {
  let visit = 0;
  let current = null;

  function leave() {
    visit++;
    current?.dispose();
    current = null;
  }

  async function mount() {
    leave();
    const stage = document.querySelector('[data-cl3d]');
    if (!stage) return;
    const id = visit;
    stage.hidden = false;
    stage.inert = true;
    stage.setAttribute('aria-busy', 'true');
    try {
      const { loadGuide } = await import('/js/claude-pages-3d.js');
      const build = await loadGuide(stage.dataset.cl3d);
      if (visit !== id || !stage.isConnected) return;
      current = build(stage);
      stage.hidden = !current;
    } catch (error) {
      stage.hidden = true;
      console.warn('3D 导览暂不可用，可继续使用下方列表。', error);
    } finally {
      if (visit === id) {
        stage.inert = false;
        stage.removeAttribute('aria-busy');
      }
    }
  }

  document.addEventListener('pjax:send', leave);
  document.addEventListener('pjax:complete', mount);
  mount();
})();
