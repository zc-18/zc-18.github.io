import * as THREE from '../lib/pet/three.module.js';
import { RoomAudio, TRACKS } from './audio.js';

const smooth = value => value * value * value * (value * (value * 6 - 15) + 10);

const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[ch]));

const MESSAGES = {
  tea: '一盏热茶暖心窝 · 电量 +15',
  scroll: '细赏雨夜墨韵画卷，小狗歪头入迷了',
  bed: '刺绣软榻暖融融，听雨入眠好惬意',
  study: '溜进西斋书房，闻着淡淡墨香发呆',
  vat: '莲叶接住檐前雨，清香轻轻散开',
  koi: '电子锦鲤摆尾游过，溅起一圈蓝金涟漪',
  music: '古韵留声机响起，小狗踩起了雨夜节拍',
  bar: '走进东厢茶寮，全息茶壶正缓缓旋转 · 电量 +18',
  kitchen: '钻进西厢茶厨烤烤火，炭炉茶香扑鼻 · 电量 +16',
  puddle: '在霓虹水洼里踩出满地涟漪，开心极了！',
  umbrella: '红油纸伞下抖抖水珠，又干爽精神啦',
  lanterns: '河灯顺曲水飘远，几缕祈愿流萤升起来了',
  gate: '听雨轩门迎客来 · 欢迎回到雨夜小院',
  lionWest: '绣球转了转，小狗也学会了作揖',
  lionEast: '幼狮歪了歪头，小狗交到了新朋友',
  stall: '南街茶摊热气腾腾 · 电量 +14',
  holo: '全息门廊倒映青石板，通往深巷茶廊的赛博夜色真好看',
  alley: '走进深巷茶廊，赛博茶终端与暖灯相映成趣 · 电量 +14',
  sanctuary: '穿过星渊虫洞，浑天仪、祈愿晶树与五位好友的星碑正熠熠生辉！'
};

const TRICK_META = {
  shake: { label: '握个爪', dur: 3.6, toast: '小狗乖巧伸出前爪，把小爪交给你' },
  playBow: { label: '俯身邀玩', dur: 4.2, toast: '前肘压低、尾巴狂摇，小狗在邀请你一起玩呢！' },
  spin: { label: '转圈追尾', dur: 3.4, toast: '咻咻咻——小狗原地欢快转起圈来追尾巴啦！' },
  rollover: { label: '翻肚皮', dur: 4.6, toast: '小狗咕噜一下翻出肚皮，四只小爪在空中蹬啊蹬撒娇～' },
  begSit: { label: '坐立作揖', dur: 4.2, toast: '后腿坐稳，双爪举高高作揖卖萌，太乖啦！' },
  scratchEar: { label: '挠挠耳朵', dur: 3.8, toast: '后爪抬起挠了挠发痒的小蓝耳，一脸享受～' },
  howl: { label: '仰天清唱', dur: 4.0, toast: '嗷呜～小狗仰起脑袋，跟着夜雨唱起一串赛博小调 ♪' },
  shakeOff: { label: '抖抖雨', dur: 3.4, toast: '哗啦啦——把身上的小雨珠全抖掉啦' },
  stretch: { label: '伸懒腰', dur: 4.4, toast: '前爪伸一伸，尾巴摇一摇，浑身舒展啦' },
  watch: { label: '歪头看', dur: 3.8, toast: '咦，屋檐上好像有光呢' }
};

const GUQIN_STRINGS = [
  { idx: 0, name: '一弦', tone: '宫', note: 'C4', freq: 261.63, color: '#5ceeff', hex: 0x5ceeff },
  { idx: 1, name: '二弦', tone: '商', note: 'D4', freq: 293.66, color: '#78f5a8', hex: 0x78f5a8 },
  { idx: 2, name: '三弦', tone: '角', note: 'E4', freq: 329.63, color: '#ffd36b', hex: 0xffd36b },
  { idx: 3, name: '四弦', tone: '徵', note: 'G4', freq: 392.00, color: '#ffad68', hex: 0xffad68 },
  { idx: 4, name: '五弦', tone: '羽', note: 'A4', freq: 440.00, color: '#ff8ec8', hex: 0xff8ec8 },
  { idx: 5, name: '六弦', tone: '少宫', note: 'C5', freq: 523.25, color: '#b594ff', hex: 0xb594ff },
  { idx: 6, name: '七弦', tone: '少商', note: 'D5', freq: 587.33, color: '#78e8ff', hex: 0x78e8ff }
];

const GUQIN_MELODIES = [
  {
    id: 'rain',
    title: '《烟雨清商》',
    steps: [[0, 0], [1, 280], [2, 560], [3, 900], [4, 1200], [5, 1580], [4, 1980], [3, 2280], [2, 2600], [1, 2940], [0, 3320]]
  },
  {
    id: 'plum',
    title: '《梅花三弄·引》',
    steps: [[5, 0], [4, 240], [3, 500], [5, 820], [6, 1140], [5, 1480], [3, 1820], [2, 2120], [3, 2460], [4, 2800], [3, 3180], [0, 3580]]
  },
  {
    id: 'stars',
    title: '《沧海星夜》',
    steps: [[0, 0], [3, 280], [4, 560], [5, 840], [6, 1180], [5, 1500], [4, 1780], [2, 2100], [3, 2420], [5, 2760], [6, 3140]]
  }
];

const TEA_BLENDS = [
  { id: 'longjing', name: '西湖明前龙井', temp: '85℃', aroma: '嫩栗豆香', color: '#78f5a8', hex: 0x78f5a8, desc: '清冽甘鲜，提神醒脑' },
  { id: 'oolong', name: '夜雨桂花乌龙', temp: '95℃', aroma: '幽甜桂香', color: '#ffd36b', hex: 0xffd36b, desc: '花香绕梁，回甘绵长' },
  { id: 'white', name: '陈年福鼎老白茶', temp: '100℃', aroma: '枣香药韵', color: '#ffad68', hex: 0xffad68, desc: '温润醇厚，雨夜最暖胃' },
  { id: 'cybermint', name: '赛博冰霜薄荷', temp: '80℃', aroma: '冷翠青柠', color: '#5ceeff', hex: 0x5ceeff, desc: '微光沁爽，小狗最爱' }
];

const LANTERN_COLORS = [
  { id: 'gold', name: '琥珀暖金', css: '#ffb854', hex: 0xffb854, glow: 0xffaa44 },
  { id: 'cyan', name: '赛博星蓝', css: '#48e8ff', hex: 0x48e8ff, glow: 0x35d8ff },
  { id: 'pink', name: '樱粉流霞', css: '#ff8ec8', hex: 0xff8ec8, glow: 0xff70ba },
  { id: 'jade', name: '翠竹青玉', css: '#6ef0a6', hex: 0x6ef0a6, glow: 0x48e48e }
];

const WISH_PRESETS = [
  '代码一遍过，Bug 全退散',
  '愿夜雨温柔，所念皆如愿',
  '漏洞挖掘灵感源源不断',
  '小狗常伴，岁岁常欢愉'
];

const VENDING_DRINKS = [
  { id: 'osmanthus', name: '冰镇桂花乌龙', tag: '招牌热卖', color: '#ffd36b', hex: 0xffd36b, energy: 14, affection: 3, pose: 'sipTea', react: '品茗微醺', note: '桂香轻盈，冰凉清甜' },
  { id: 'mint', name: '赛博薄荷冷萃', tag: '通宵特调', color: '#5ceeff', hex: 0x5ceeff, energy: 18, affection: 3, pose: 'spin', react: '转圈追尾', note: '瞬间满电，元气转圈' },
  { id: 'peach', name: '星渊蜜桃气泡', tag: '限定风味', color: '#ff8ec8', hex: 0xff8ec8, energy: 12, affection: 5, pose: 'playBow', react: '俯身邀玩', note: '微醺果泡，邀你玩耍' },
  { id: 'ginger', name: '暖炉姜枣奶茶', tag: '雨夜暖饮', color: '#ffad68', hex: 0xffad68, energy: 16, affection: 4, pose: 'begSit', react: '坐立作揖', note: '驱寒暖心，乖巧作揖' }
];

// Each phase starts on the room clock. Closing, pausing or changing destination
// cannot leave a delayed sound, splash or animation callback on the next visit.
const SCENES = {
  lionWest: [[0, 'watch', '盯住绣球'], [.9, 'paw', '抬爪试探'], [1.55, 'admire', '绣球转起来了', 523], [2.65, 'begSit', '向雄狮作揖', 784], [4.65, 'bowGreet', '叮铃，回个礼']],
  lionEast: [[0, 'sniff', '嗅嗅新朋友'], [1.05, 'watch', '幼狮在看我'], [1.55, 'playBow', '一起玩吧', 659], [3.05, 'watch', '它也歪了歪头', 880], [4.3, 'paw', '碰个爪']],
  koi: [[0, 'watch', '追着鱼尾看'], [1.3, 'peekRim', '凑近石槽'], [2, 'pawSplash', '水花惊动了锦鲤', 740], [3.3, 'watch', '鱼游去哪儿了'], [4.25, 'shakeOff', '甩甩水珠']],
  vat: [[0, 'sniff', '闻到荷香'], [1.2, 'peekRim', '探头看荷叶'], [2.55, 'watch', '一滴雨落在叶尖', 880], [3.8, 'paw', '接住水珠']],
  music: [[0, 'watch', '侧耳听'], [1, 'paw', '轻敲节拍'], [1.7, 'grooveDance', '跟着旋律摇摆'], [4.55, 'howl', '跟着哼两句']],
  tea: [[0, 'sitSniff', '闻闻茶香'], [1.4, 'sipTea', '小口品茶'], [4.2, 'sitSip', '回味甘甜']],
  study: [[0, 'sniff', '嗅嗅墨香'], [1.1, 'readBook', '一页一页翻看'], [4.1, 'admire', '抬头回味']],
  bar: [[0, 'watch', '追着壶嘴看'], [1.25, 'pawSwipe', '拨弄茶壶', 587], [3.9, 'sitSniff', '闻闻杯里的香气']],
  puddle: [[0, 'sniff', '瞧瞧倒影'], [1.1, 'pawSplash', '试试水深'], [2.05, 'splashJump', '跳进水洼'], [3.65, 'shakeOff', '甩掉水珠']],
  umbrella: [[0, 'shakeOff', '抖掉雨水'], [1.6, 'watch', '看雨滴滑过伞沿'], [3.25, 'warmCozy', '在伞下歇一会儿']],
  lanterns: [[0, 'watch', '看河灯漂过'], [1.2, 'paw', '碰一碰灯影', 659], [2, 'wish', '默默许愿'], [4.5, 'admire', '目送河灯远去']],
  kitchen: [[0, 'sniff', '闻到焙茶香'], [1.25, 'warmCozy', '靠着暖炉打盹'], [4, 'stretch', '伸个懒腰']],
  stall: [[0, 'sitSniff', '桂花香飘过来了'], [1.8, 'begSit', '讨一块桂花糕'], [3.65, 'bowGreet', '向摊主道谢']],
  gate: [[0, 'watch', '留心巷子里的脚步声'], [1.6, 'bowGreet', '向来客问好'], [3.25, 'paw', '挥挥爪']],
  scroll: [[0, 'watch', '打量画卷'], [1.35, 'admire', '仰头看山色'], [3.5, 'bowGreet', '向画中人行礼']],
  holo: [[0, 'scanHolo', '扫描光幕'], [1.85, 'pawSwipe', '拨动光点', 988], [3.7, 'watch', '追着光点看']],
  alley: [[0, 'readBook', '读一读屏幕'], [1.6, 'typeCode', '敲几下键盘'], [4, 'celebrate', '完成啦', 784]],
  sanctuary: [[0, 'watch', '追着星轨看'], [1.65, 'wish', '许个小愿', 784], [3.65, 'admire', '仰望星空']]
};

export class RoomPlay {
  constructor(pet) {
    this.pet = pet;
    this.props = pet.world.activities;
    this.items = this.props.items.map(raw => ({
      ...raw,
      label: raw.title,
      detail: raw.zone,
      focus: raw.target,
      pose: raw.action,
      reward: raw.energy ? 5 : 4,
      approach: pet.navigation.nearest(raw.preferred)
    }));
    // Tag star-lantern tokens for direct raycast selection
    this.props.tokens.forEach((mesh, idx) => {
      mesh.userData = { ...mesh.userData, treasure: idx, activityTitle: '拾取星灯' };
    });

    this.audio = new RoomAudio(() => this.refreshAudio());
    this.album = {
      visits: [],
      treasures: 0,
      bubbles: 0,
      bookmarks: {},
      fortunes: [],
      wishes: [],
      teasBrewed: 0
    };
    try {
      const saved = JSON.parse(localStorage.getItem('cl-pet-courtyard-v1'));
      if (saved) {
        this.album.visits = [...new Set((Array.isArray(saved.visits) ? saved.visits : []).filter(id => this.items.some(item => item.id === id)))];
        for (const key of ['treasures', 'bubbles', 'teasBrewed']) {
          if (Number.isFinite(saved[key])) this.album[key] = THREE.MathUtils.clamp(Math.floor(saved[key]), 0, 99999);
        }
        if (saved.bookmarks && typeof saved.bookmarks === 'object') this.album.bookmarks = { ...saved.bookmarks };
        if (Array.isArray(saved.fortunes)) this.album.fortunes = [...new Set(saved.fortunes.filter(x => typeof x === 'string'))];
        if (Array.isArray(saved.wishes)) {
          this.album.wishes = saved.wishes
            .filter(w => w && typeof w.text === 'string')
            .slice(0, 8);
        }
      }
    } catch (_) { /* Play remains available without storage. */ }

    const trackOptions = [{ id: 'auto', title: '自动配乐' }, ...TRACKS];
    const initialTrack = trackOptions.find(t => t.id === this.audio.selection) || trackOptions[0];
    this.panel = document.createElement('div');
    this.panel.className = 'cl-pet-explore';
    this.panel.id = 'cl-pet-explore';
    this.panel.hidden = true;
    this.panel.setAttribute('role', 'region');
    this.panel.setAttribute('aria-label', '听雨轩漫游手册');
    this.panel.innerHTML = `<div class="cl-pet-explore-head"><div class="cl-pet-explore-title"><h3>听雨轩漫游</h3><span class="cl-pet-collection-pill">0 / ${this.items.length}</span></div><button type="button" class="cl-pet-close-btn" data-action="explore" aria-label="收起漫游手册">×</button></div>
      <div class="cl-pet-collection-bar"><span></span></div>
      <div class="cl-pet-section-label">互动动作</div>
      <div class="cl-pet-tricks">${[
        ['shake', '握个爪'], ['playBow', '俯身邀玩'], ['spin', '转圈追尾'], ['rollover', '翻肚皮'],
        ['begSit', '坐立作揖'], ['scratchEar', '挠挠耳朵'], ['howl', '仰天清唱'], ['shakeOff', '抖抖雨']
      ].map(([k, label]) => `<button type="button" data-action="trick:${k}">${label}</button>`).join('')}</div>
      <div class="cl-pet-section-label">雅趣工坊</div>
      <div class="cl-pet-workshops">${[
        ['workshop:book', '翻阅古籍'], ['workshop:guqin', '抚七弦琴'], ['workshop:tea', '工夫茶道'],
        ['workshop:wish', '孔明许愿'], ['workshop:gachapon', '星渊扭蛋'], ['workshop:vending', '赛博茶饮']
      ].map(([act, label]) => `<button type="button" data-action="${act}">${label}</button>`).join('')}</div>
      <div class="cl-pet-activity-list">${this.items.map((item, i) => `<button type="button" data-action="visit:${item.id}" title="${item.detail} · ${item.label}"><span class="cl-pet-activity-number">${String(i + 1).padStart(2, '0')}</span><span class="cl-pet-activity-text">${item.label}<small>${item.detail}</small></span><span class="cl-pet-stamp" aria-hidden="true">○</span></button>`).join('')}</div>
      <div class="cl-pet-explore-foot">
        <div class="cl-pet-doors-row">${[
          ['gate', '正门'], ['hallFront', '正厅'], ['hallBack', '北后门'],
          ['east', '东厢门'], ['eastSide', '东侧门'], ['west', '西厢门'], ['westSide', '西侧门']
        ].map(([id, name]) => `<button type="button" data-action="door:${id}" aria-pressed="true"><span class="cl-pet-door-dot"></span>${name}</button>`).join('')}</div>
        <div class="cl-pet-extra-actions"><button type="button" data-action="hunt">庭院寻星</button><button type="button" data-action="next-treasure" hidden>找星灯</button><button type="button" data-action="quality" aria-pressed="false">省电画质</button></div>
        <div class="cl-pet-music"><button type="button" class="cl-pet-sound-btn" data-action="sound" aria-pressed="false">声音</button><div class="cl-pet-select" data-open="false"><button type="button" class="cl-pet-select-btn" aria-haspopup="listbox" aria-expanded="false" aria-label="选择庭院音乐"><span class="cl-pet-select-label">${initialTrack.title}</span><svg class="cl-pet-select-caret" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button><div class="cl-pet-select-menu" role="listbox" hidden>${trackOptions.map(track => `<button type="button" class="cl-pet-select-opt" role="option" data-value="${track.id}" aria-selected="${track.id === initialTrack.id}">${track.title}<span class="cl-pet-select-check" aria-hidden="true">✓</span></button>`).join('')}</div></div><input class="cl-pet-volume" aria-label="音乐音量" type="range" min="0" max="100" step="1"></div>
      </div>`;

    this.selectWrap = this.panel.querySelector('.cl-pet-select');
    this.selectBtn = this.panel.querySelector('.cl-pet-select-btn');
    this.selectMenu = this.panel.querySelector('.cl-pet-select-menu');
    this.selectLabel = this.panel.querySelector('.cl-pet-select-label');
    this.selectBtn.addEventListener('click', e => {
      e.stopPropagation();
      this.toggleTrackMenu();
    });
    this.selectMenu.addEventListener('click', e => {
      const opt = e.target.closest('.cl-pet-select-opt');
      if (!opt) return;
      e.stopPropagation();
      const val = opt.dataset.value;
      this.audio.select(val);
      this.syncTrackSelect(val);
      this.toggleTrackMenu(false);
    });
    this.onDocPointerDown = e => {
      if (this.selectWrap && !this.selectWrap.contains(e.target)) this.toggleTrackMenu(false);
    };
    this.onDocKeyDown = e => {
      if (e.key === 'Escape' && this.selectWrap?.dataset.open === 'true') {
        e.stopPropagation();
        this.toggleTrackMenu(false);
        this.selectBtn.focus();
        return;
      }
      if (!this.hasOpenModal()) return;
      const el = document.activeElement;
      const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
      if (this.modalType === 'wish' && typing && e.key === 'Enter') {
        e.preventDefault();
        const text = (el.value || '').trim() || WISH_PRESETS[0];
        this.launchWishLantern(text);
        return;
      }
      if (this.modalType === 'book' && this.currentBook && !typing) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          this.turnBookPage(-1);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          this.turnBookPage(1);
        }
      } else if (this.modalType === 'guqin' && !typing && e.key >= '1' && e.key <= '7') {
        e.preventDefault();
        this.pluckGuqinString(Number(e.key) - 1);
      }
    };
    document.addEventListener('pointerdown', this.onDocPointerDown);
    document.addEventListener('keydown', this.onDocKeyDown, true);

    const volSlider = this.panel.querySelector('.cl-pet-volume');
    volSlider.value = this.audio.volume * 100;
    volSlider.style.setProperty('--vol', `${Math.round(this.audio.volume * 100)}%`);
    volSlider.addEventListener('input', e => {
      const pct = Number(e.target.value);
      volSlider.style.setProperty('--vol', `${pct}%`);
      this.audio.setVolume(pct / 100);
    });
    pet.hud.append(this.panel);

    this.tooltip = document.createElement('div');
    this.tooltip.className = 'cl-pet-object-tip';
    this.tooltip.hidden = true;
    pet.hud.append(this.tooltip);

    this.progress = document.createElement('div');
    this.progress.className = 'cl-pet-activity-progress';
    this.progress.hidden = true;
    this.progress.innerHTML = '<span></span><button type="button" class="cl-pet-progress-cta" data-action="progress-cta" hidden></button><button type="button" data-action="cancel-activity" aria-label="停止当前活动">×</button><div><i></i></div>';
    pet.hud.append(this.progress);

    // Interactive glassmorphic modal overlay (Book Reader, Guqin, Tea Ceremony, Wish Lantern, Gachapon, Vending, Friend-Link)
    this.modalBackdrop = document.createElement('div');
    this.modalBackdrop.className = 'cl-pet-modal-backdrop';
    this.modalBackdrop.hidden = true;
    this.modalBackdrop.setAttribute('role', 'dialog');
    this.modalBackdrop.setAttribute('aria-modal', 'true');
    this.modalBackdrop.addEventListener('click', e => this.handleModalClick(e));
    pet.hud.append(this.modalBackdrop);

    this.modalType = null;
    this.modalPose = null;
    this.currentBook = null;
    this.guqinNotes = [];
    this.teaState = null;
    this.wishState = null;
    this.gachaState = null;
    this.vendingState = null;
    this._timers = [];
    this._modalTimers = [];
    this._steepRaf = 0;

    this.refresh();
    this.refreshAudio();
  }

  toggleTrackMenu(force) {
    if (!this.selectWrap) return;
    const open = force !== undefined ? Boolean(force) : this.selectWrap.dataset.open !== 'true';
    this.selectWrap.dataset.open = String(open);
    this.selectBtn.setAttribute('aria-expanded', String(open));
    this.selectMenu.hidden = !open;
  }

  syncTrackSelect(value = this.audio.selection) {
    if (!this.selectMenu) return;
    const opts = this.selectMenu.querySelectorAll('.cl-pet-select-opt');
    let title = '自动配乐';
    for (const opt of opts) {
      const sel = opt.dataset.value === value;
      opt.setAttribute('aria-selected', String(sel));
      if (sel) title = opt.firstChild.textContent.trim();
    }
    if (this.selectLabel) this.selectLabel.textContent = title;
  }

  toggleDoor(doorId, forceOpen, quiet = false, onComplete = null) {
    const door = this.pet.world?.doors?.[doorId];
    if (!door) return false;
    if (!quiet) this.pet.markUserControl();
    const targetOpen = forceOpen !== undefined ? Boolean(forceOpen) : !door.isOpen;
    if (quiet) {
      door.setOpen(targetOpen);
      if (!targetOpen) this.nudgeClearOfDoor(door);
      this.refreshDoors();
      if (onComplete) onComplete();
      return true;
    }
    if (targetOpen === door.isOpen && !this.doorTask) {
      if (onComplete) onComplete();
      return true;
    }
    // Have the puppy run up to whichever side of the door is reachable and push it open or shut!
    this.interrupt(() => {
      const pos = this.pet.cat.root.position;
      const nav = this.pet.navigation;
      const nearDoor = Math.hypot(pos.x - door.center.x, pos.z - door.center.z) < 3.5;
      const cands = [door.approachOut, door.approachIn].filter(Boolean).map(p => {
        const pt = nav.nearest(p, { respectDoors: true });
        const route = nav.findPath(pos, pt, { respectDoors: true });
        let routeDist = Math.hypot(pos.x - pt.x, pos.z - pt.z);
        if (route.reachable && route.points?.length) {
          routeDist = 0;
          let prev = pos;
          for (const wp of route.points) {
            routeDist += Math.hypot(wp.x - prev.x, wp.z - prev.z);
            prev = wp;
          }
        }
        const axisDelta = door.axis === 'z' ? (pos.z - door.center.z) : (pos.x - door.center.x);
        const candDelta = door.axis === 'z' ? (pt.z - door.center.z) : (pt.x - door.center.x);
        const sameSide = nearDoor && Math.abs(axisDelta) > .14 && Math.sign(axisDelta) === Math.sign(candDelta);
        return { pt, reachable: route.reachable, sameSide, dist: routeDist };
      });
      cands.sort((a, b) => (b.reachable - a.reachable) || (b.sameSide - a.sameSide) || (a.dist - b.dist));
      const chosen = cands[0];
      if (!chosen || !chosen.reachable) {
        // Fallback when all routes are blocked by another closed door: toggle directly if very close, else explain
        if (Math.hypot(pos.x - door.center.x, pos.z - door.center.z) < 2.4) {
          this.nudgeClearOfDoor(door);
          door.setOpen(targetOpen);
          this.refreshDoors();
          this.audio.tone(targetOpen ? 523.25 : 349.23, .22, .16);
          this.pet.toast(targetOpen ? `已推开${door.label}` : `已掩上${door.label}`);
          if (onComplete) onComplete();
        } else {
          this.pet.toast('小狗被另一扇紧闭的木门挡住啦，先打开中间的门吧');
        }
        return;
      }
      const approach = chosen.pt;
      this.doorTask = {
        doorId,
        door,
        targetOpen,
        approach,
        focus: door.center.clone(),
        stage: 'walk',
        start: this.pet.time,
        pushStart: 0,
        toggled: false,
        onComplete
      };
      this.pet.target.copy(approach);
      this.pet.setState('door');
      this.pet.marker.position.set(approach.x, approach.y + .025, approach.z);
      this.pet.marker.visible = true;
      this.closePanel();
      this.pet.toast(targetOpen ? `小狗跑去推开${door.label}` : `小狗跑去把${door.label}掩上`);
    });
    return true;
  }

  nudgeClearOfDoor(door) {
    if (!door?.blockBox) return;
    const pos = this.pet.cat.root.position;
    const [x0, x1, z0, z1] = door.blockBox;
    const pad = .36;
    const inBox = pos.x > x0 - pad && pos.x < x1 + pad && pos.z > z0 - pad && pos.z < z1 + pad;
    const inSweep = door.isInSweepZone ? door.isInSweepZone(pos.x, pos.z, .28) : false;
    if (inBox || inSweep) {
      const axisDelta = door.axis === 'z' ? (pos.z - door.center.z) : (pos.x - door.center.x);
      const cands = [door.approachOut, door.approachIn].filter(Boolean).map(pt => {
        const candDelta = door.axis === 'z' ? (pt.z - door.center.z) : (pt.x - door.center.x);
        const sameSide = Math.abs(axisDelta) > .08 && Math.sign(axisDelta) === Math.sign(candDelta);
        return { pt, sameSide, dist: Math.hypot(pos.x - pt.x, pos.z - pt.z) };
      });
      cands.sort((a, b) => (b.sameSide - a.sameSide) || (a.dist - b.dist));
      if (cands[0]) {
        pos.copy(cands[0].pt);
        pos.y = this.pet.world.groundYAt(pos.x, pos.z);
        this.pet.moveVelocity.set(0, 0, 0);
      }
    }
    this.pet.navigation?.resolveDynamicOverlap(pos, .28);
  }

  findBlockingDoor(from, to) {
    const doors = this.pet.world?.doors;
    if (!doors) return null;
    const raw = this.pet.navigation.findPath(from, to, { respectDoors: false });
    if (!raw.points?.length) return null;
    const pts = [from, ...raw.points];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const steps = Math.max(4, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / .22));
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const x = a.x + (b.x - a.x) * u;
        const z = a.z + (b.z - a.z) * u;
        for (const [id, door] of Object.entries(doors)) {
          if (!door || door.isOpen || !door.blockBox) continue;
          const [x0, x1, z0, z1] = door.blockBox;
          if (x >= x0 - .28 && x <= x1 + .28 && z >= z0 - .28 && z <= z1 + .28) {
            return id;
          }
        }
      }
    }
    return null;
  }

  hasOpenModal() {
    return Boolean(this.modalBackdrop && !this.modalBackdrop.hidden);
  }

  _clearModalTimers() {
    for (const id of this._modalTimers) clearTimeout(id);
    this._modalTimers = [];
    if (this._steepRaf) {
      cancelAnimationFrame(this._steepRaf);
      this._steepRaf = 0;
    }
  }

  _scheduleModal(fn, ms) {
    const id = setTimeout(() => {
      this._modalTimers = this._modalTimers.filter(t => t !== id);
      if (this.pet.room && this.hasOpenModal()) fn();
    }, ms);
    this._modalTimers.push(id);
    return id;
  }

  closeModals() {
    this._clearModalTimers();
    if (!this.modalBackdrop || this.modalBackdrop.hidden) return;
    this.modalBackdrop.hidden = true;
    this.modalBackdrop.innerHTML = '';
    this.modalType = null;
    this.modalPose = null;
    if (this.currentBook) {
      this.currentBook = null;
      this.pet.world?.secret?.setActiveBook(null);
    }
    this.teaState = null;
    this.wishState = null;
    this.gachaState = null;
    this.vendingState = null;
    this.pet.renderer?.domElement?.focus({ preventScroll: true });
  }

  // =========================================================================
  // INTERACTIVE MODAL CLICK ROUTER
  // =========================================================================
  handleModalClick(e) {
    if (e.target === this.modalBackdrop || e.target.closest('[data-modal-close]')) {
      this.closeModals();
      return;
    }
    this.pet.markUserControl();

    // Friend modal link
    const friendGo = e.target.closest('[data-friend-go]');
    if (friendGo) {
      const name = friendGo.dataset.friendGo;
      this.closeModals();
      this.pet.toast(`星门开启 · 正在新标签页拜访 ${name} 的博客 ↗`);
      return;
    }

    // 1. 3D Flip-Page Book Reader controls
    if (this.modalType === 'book' && this.currentBook) {
      const selBook = e.target.closest('[data-book-select]');
      if (selBook) { this.openBookModal(selBook.dataset.bookSelect); return; }
      if (e.target.closest('[data-book-page="prev"]')) { this.turnBookPage(-1); return; }
      if (e.target.closest('[data-book-page="next"]')) { this.turnBookPage(1); return; }
      const dot = e.target.closest('[data-book-dot]');
      if (dot) {
        const idx = Number(dot.dataset.bookDot);
        if (idx !== this.currentBook.page) this.turnBookPage(idx - this.currentBook.page);
        return;
      }
      if (e.target.closest('[data-book-bookmark]')) {
        const id = this.currentBook.book.id;
        const pg = this.currentBook.page;
        if (this.album.bookmarks[id] === pg) {
          delete this.album.bookmarks[id];
          this.pet.toast('已取下折角书签');
        } else {
          this.album.bookmarks[id] = pg;
          this.pet.toast(`已在第 ${pg + 1} 页夹入鎏金书签 ✦`);
        }
        this.audio.tone(659.25, .14, .12);
        this.save();
        this.renderBookModal();
        return;
      }
    }

    // 2. 7-String Guqin controls
    if (this.modalType === 'guqin') {
      const strBtn = e.target.closest('[data-guqin-string]');
      if (strBtn) { this.pluckGuqinString(Number(strBtn.dataset.guqinString)); return; }
      const melBtn = e.target.closest('[data-guqin-melody]');
      if (melBtn) { this.playGuqinMelody(melBtn.dataset.guqinMelody); return; }
      if (e.target.closest('[data-guqin-stop]')) {
        this._clearModalTimers();
        this.modalBackdrop.querySelectorAll('.cl-guqin-melody-btn').forEach(b => b.classList.remove('is-playing'));
        this.pet.toast('琴声渐歇，余韵绕梁');
        return;
      }
      if (e.target.closest('[data-guqin-clear]')) {
        this.guqinNotes = [];
        const log = this.modalBackdrop.querySelector('.cl-guqin-score-notes');
        if (log) log.innerHTML = '<span class="cl-guqin-score-empty">轻点琴弦或按键盘 1–7 弹奏雨夜清音…</span>';
        return;
      }
    }

    // 3. 4-Step Gongfu Tea Ceremony controls
    if (this.modalType === 'tea' && this.teaState) {
      const pickTea = e.target.closest('[data-tea-blend]');
      if (pickTea) {
        this.teaState.blend = TEA_BLENDS.find(b => b.id === pickTea.dataset.teaBlend) || TEA_BLENDS[0];
        this.teaState.step = 2;
        this.teaState.pours = 0;
        this.audio.tone(523.25, .16, .13);
        this.renderTeaModal();
        return;
      }
      if (e.target.closest('[data-tea-pour]')) {
        this.pourTeaStep();
        return;
      }
      if (e.target.closest('[data-tea-steep-finish]')) {
        this.finishTeaSteep();
        return;
      }
      if (e.target.closest('[data-tea-reset]')) {
        this.openTeaCeremonyModal();
        return;
      }
    }

    // 4. Kongming Wish Lantern Workshop controls
    if (this.modalType === 'wish' && this.wishState) {
      const colBtn = e.target.closest('[data-wish-color]');
      if (colBtn) {
        const input = this.modalBackdrop.querySelector('.cl-wish-input');
        if (input) this.wishState.draft = input.value;
        this.wishState.color = LANTERN_COLORS.find(c => c.id === colBtn.dataset.wishColor) || LANTERN_COLORS[0];
        this.audio.tone(587.33, .12, .11);
        this.renderWishModal();
        return;
      }
      const preset = e.target.closest('[data-wish-preset]');
      if (preset) {
        this.wishState.draft = preset.dataset.wishPreset;
        const input = this.modalBackdrop.querySelector('.cl-wish-input');
        if (input) input.value = this.wishState.draft;
        this.audio.tone(659.25, .10, .10);
        return;
      }
      if (e.target.closest('[data-wish-launch]')) {
        const input = this.modalBackdrop.querySelector('.cl-wish-input');
        const text = (input?.value || this.wishState.draft || '').trim() || WISH_PRESETS[0];
        this.launchWishLantern(text);
        return;
      }
    }

    // 5. Neon Gachapon Machine controls
    if (this.modalType === 'gachapon' && this.gachaState) {
      if (e.target.closest('[data-gacha-spin]')) {
        this.spinGachapon();
        return;
      }
      if (e.target.closest('[data-gacha-open]')) {
        this.crackGachapon();
        return;
      }
      const codexBtn = e.target.closest('[data-gacha-inspect]');
      if (codexBtn) {
        const fortunes = this.pet.world?.secret?.fortunes || [];
        const f = fortunes.find(it => it.id === codexBtn.dataset.gachaInspect);
        if (f && this.album.fortunes.includes(f.id)) {
          this.gachaState.stage = 'revealed';
          this.gachaState.fortune = f;
          this.gachaState.isNew = false;
          this.audio.tone(659.25, .14, .11);
          this.renderGachaponModal();
        }
        return;
      }
    }

    // 6. Cyber Tea Vending Machine controls
    if (this.modalType === 'vending' && this.vendingState) {
      const drinkBtn = e.target.closest('[data-vending-drink]');
      if (drinkBtn) {
        this.dispenseVendingDrink(drinkBtn.dataset.vendingDrink);
        return;
      }
    }
  }

  // =========================================================================
  // MODAL 0: FRIEND-LINK PORTAL CONFIRMATION
  // =========================================================================
  openFriendModal(friendKey) {
    const friends = this.pet.world?.secret?.friends;
    const f = friends?.find(it => it.key === friendKey);
    if (!f) return;
    this.pet.markUserControl();
    this.closeModals();
    this.closePanel();
    this.modalType = 'friend';
    this.audio.tone(587.33, .16, .14);
    this._schedule(() => this.audio.tone(880, .24, .14), 95);

    this.modalBackdrop.innerHTML = `
      <div class="cl-pet-friend-modal" style="--friend-accent: ${f.accent}">
        <button type="button" class="cl-pet-close-btn cl-pet-modal-x" data-modal-close aria-label="关闭弹窗">×</button>
        <div class="cl-pet-friend-badge">✦ 星渊友链 · 跨次元星门 ✦</div>
        <div class="cl-pet-friend-avatar-wrap">
          <img src="${f.avatar}" alt="${esc(f.name)}" loading="eager" decoding="async">
        </div>
        <h3 class="cl-pet-friend-name">${esc(f.name)}</h3>
        <p class="cl-pet-friend-desc">${esc(f.desc)}</p>
        <div class="cl-pet-friend-url">${esc(f.url)}</div>
        <p class="cl-pet-friend-ask">是否穿过赛博虫洞，前往拜访这位好友的博客？</p>
        <div class="cl-pet-modal-actions">
          <a class="cl-pet-modal-primary" href="${f.url}" target="_blank" rel="noopener noreferrer" data-friend-go="${esc(f.name)}">前往拜访 ↗</a>
          <button type="button" class="cl-pet-modal-secondary" data-modal-close>留在听雨轩</button>
        </div>
      </div>`;
    this.modalBackdrop.hidden = false;
    this.modalBackdrop.querySelector('.cl-pet-modal-primary')?.focus();
  }

  // =========================================================================
  // MODAL 1: 3D PAGE-FLIP CLASSICAL-CYBER BOOK READER
  // =========================================================================
  openBookModal(bookId) {
    const books = this.pet.world?.secret?.books || [];
    const book = books.find(b => b.id === bookId) || books[0];
    if (!book) return;
    this.pet.markUserControl();
    this._clearModalTimers();
    this.closePanel();
    const savedPage = Number.isInteger(this.album.bookmarks[book.id])
      ? THREE.MathUtils.clamp(this.album.bookmarks[book.id], 0, book.pages.length - 1)
      : 0;
    this.modalType = 'book';
    this.modalPose = 'readBook';
    this.currentBook = { book, page: savedPage, flipDir: '' };
    this.pet.world?.secret?.setActiveBook(book.id);
    this.audio.tone(523.25, .15, .13);
    this._schedule(() => this.audio.tone(659.25, .20, .12), 85);
    this.pet.stats.affection = Math.min(100, this.pet.stats.affection + 2);
    this.pet.toast(`从${book.location}取下了${book.title} · 支持 ← / → 翻页`);
    this.renderBookModal();
    this.modalBackdrop.hidden = false;
    this.modalBackdrop.querySelector('[data-modal-close]')?.focus();
  }

  turnBookPage(delta) {
    if (!this.currentBook) return;
    const total = this.currentBook.book.pages.length;
    const next = THREE.MathUtils.clamp(this.currentBook.page + delta, 0, total - 1);
    if (next === this.currentBook.page) return;
    this.currentBook.flipDir = next > this.currentBook.page ? 'next' : 'prev';
    this.currentBook.page = next;
    // Soft paper-rustle ascending/descending chime
    this.audio.tone(this.currentBook.flipDir === 'next' ? 587.33 : 493.88, .10, .10);
    this._scheduleModal(() => this.audio.tone(659.25, .08, .06), 65);
    this.renderBookModal();
  }

  renderBookModal() {
    if (!this.currentBook) return;
    const books = this.pet.world?.secret?.books || [];
    const { book, page, flipDir } = this.currentBook;
    const total = book.pages.length;
    const rawPage = book.pages[page];
    const chapter = typeof rawPage === 'object' ? rawPage.chapter : `第 ${page + 1} 卷`;
    const bodyText = typeof rawPage === 'object' ? rawPage.body : (rawPage || '');
    const isMarked = this.album.bookmarks[book.id] === page;
    const textHtml = bodyText
      .split('\n\n')
      .map(para => `<p>${esc(para).replace(/\n/g, '<br>')}</p>`)
      .join('');
    const flipCls = flipDir === 'next' ? ' is-flip-next' : flipDir === 'prev' ? ' is-flip-prev' : '';
    this.currentBook.flipDir = '';

    this.modalBackdrop.innerHTML = `
      <div class="cl-pet-book-modal" style="--book-accent: ${book.accent}">
        <div class="cl-pet-book-shelf-tabs" role="tablist" aria-label="切换听雨轩藏书">
          ${books.map(b => `<button type="button" role="tab" aria-selected="${b.id === book.id}" class="cl-book-tab${b.id === book.id ? ' is-active' : ''}" data-book-select="${b.id}">${esc(b.shortTitle || b.title.replace(/[《》]/g, '').slice(0, 7))}</button>`).join('')}
        </div>
        <div class="cl-pet-book-head">
          <div class="cl-pet-book-meta">
            <span class="cl-pet-book-tag">${esc(book.tag)}</span>
            <span class="cl-pet-book-loc">${esc(book.location)}</span>
          </div>
          <div class="cl-pet-book-head-right">
            <button type="button" class="cl-book-bookmark-btn${isMarked ? ' is-marked' : ''}" data-book-bookmark title="夹入或取下书签">${isMarked ? '★ 已折角' : '☆ 书签'}</button>
            <button type="button" class="cl-pet-close-btn" data-modal-close aria-label="放回书架">×</button>
          </div>
        </div>
        <h3 class="cl-pet-book-title">${esc(book.title)}</h3>
        <div class="cl-pet-book-stage">
          <div class="cl-pet-book-leaf${flipCls}">
            <div class="cl-pet-book-chapter">
              <span>${esc(chapter)}</span>
              <span class="cl-pet-book-seal">${esc(book.seal || '听雨藏书')}</span>
            </div>
            <div class="cl-pet-book-body">${textHtml}</div>
            ${isMarked ? '<div class="cl-pet-book-ribbon" aria-hidden="true"></div>' : ''}
          </div>
        </div>
        <div class="cl-pet-book-dots">${book.pages.map((_, idx) => `<button type="button" class="cl-book-dot${idx === page ? ' is-current' : ''}${this.album.bookmarks[book.id] === idx ? ' has-mark' : ''}" data-book-dot="${idx}" aria-label="第 ${idx + 1} 页"></button>`).join('')}</div>
        <div class="cl-pet-book-foot">
          <div class="cl-pet-book-pager">
            <button type="button" data-book-page="prev" ${page <= 0 ? 'disabled' : ''}>← 上一页</button>
            <span>第 ${page + 1} / ${total} 页</span>
            <button type="button" data-book-page="next" ${page >= total - 1 ? 'disabled' : ''}>下一页 →</button>
          </div>
          <div class="cl-pet-book-foot-right">
            ${book.link ? `<a class="cl-pet-book-link" href="${book.link}" target="_blank" rel="noopener noreferrer">${esc(book.linkLabel || '前往专栏 ↗')}</a>` : ''}
            <button type="button" class="cl-pet-modal-secondary" data-modal-close>放回书架</button>
          </div>
        </div>
      </div>`;
  }

  // =========================================================================
  // MODAL 2: INTERACTIVE 7-STRING PENTATONIC GUQIN WORKSHOP
  // =========================================================================
  openGuqinModal() {
    this.pet.markUserControl();
    this.closeModals();
    this.closePanel();
    this.modalType = 'guqin';
    this.modalPose = 'strumGuqin';
    this.guqinNotes = [];

    this.modalBackdrop.innerHTML = `
      <div class="cl-pet-workshop-modal cl-guqin-modal">
        <div class="cl-workshop-head">
          <div>
            <span class="cl-workshop-badge">西斋雅乐 · 实时互动</span>
            <h3>七弦古琴台</h3>
          </div>
          <button type="button" class="cl-pet-close-btn" data-modal-close aria-label="收起古琴台">×</button>
        </div>
        <p class="cl-workshop-sub">轻点任意琴弦，或按键盘 <b>1–7</b> 拨动宫商角徵羽，小狗会随琴音摇头伴奏并激起三维音浪 ♫</p>
        <div class="cl-guqin-board">
          <div class="cl-guqin-hui-bar" aria-hidden="true">${'•'.repeat(7).split('').map(() => '<i></i>').join('')}</div>
          ${GUQIN_STRINGS.map(s => `
            <button type="button" class="cl-guqin-string" data-guqin-string="${s.idx}" style="--str-col:${s.color}">
              <span class="cl-guqin-key">${s.idx + 1}</span>
              <span class="cl-guqin-label">${s.name} · <b>${s.tone}</b></span>
              <span class="cl-guqin-wire"><i></i></span>
              <span class="cl-guqin-note">${s.note}</span>
            </button>`).join('')}
        </div>
        <div class="cl-guqin-score">
          <span class="cl-guqin-score-title">减字谱</span>
          <div class="cl-guqin-score-notes"><span class="cl-guqin-score-empty">轻点琴弦或按键盘 1–7 弹奏雨夜清音…</span></div>
          <button type="button" class="cl-guqin-clear-btn" data-guqin-clear>清空</button>
        </div>
        <div class="cl-guqin-presets">
          ${GUQIN_MELODIES.map(m => `<button type="button" class="cl-guqin-melody-btn" data-guqin-melody="${m.id}">♪ ${m.title}</button>`).join('')}
          <button type="button" class="cl-guqin-stop-btn" data-guqin-stop>停止</button>
        </div>
      </div>`;
    this.modalBackdrop.hidden = false;
    this.pet.toast('展开西斋七弦古琴 · 点击琴弦或按 1–7 弹奏 ♫');
    this.modalBackdrop.querySelector('[data-guqin-string="0"]')?.focus();
  }

  pluckGuqinString(idx) {
    const s = GUQIN_STRINGS[idx];
    if (!s) return;
    // Synthesized resonant Guqin fundamental + warm upper octave harmonic
    this.audio.tone(s.freq, .52, .16);
    this._scheduleModal(() => this.audio.tone(s.freq * 2, .22, .055), 35);
    this.pet.world?.secret?.triggerGuqin(s.hex);
    this.pet.stats.affection = Math.min(100, this.pet.stats.affection + .5);

    const btn = this.modalBackdrop.querySelector(`[data-guqin-string="${idx}"]`);
    if (btn) {
      btn.classList.remove('is-plucked');
      void btn.offsetWidth;
      btn.classList.add('is-plucked');
    }
    this.guqinNotes.push(s);
    if (this.guqinNotes.length > 14) this.guqinNotes.shift();
    const log = this.modalBackdrop.querySelector('.cl-guqin-score-notes');
    if (log) {
      log.innerHTML = this.guqinNotes.map(n => `<span class="cl-guqin-pill" style="--str-col:${n.color}">${n.tone}</span>`).join('');
    }
  }

  playGuqinMelody(melodyId) {
    const mel = GUQIN_MELODIES.find(m => m.id === melodyId);
    if (!mel) return;
    this._clearModalTimers();
    this.modalBackdrop.querySelectorAll('.cl-guqin-melody-btn').forEach(b => {
      b.classList.toggle('is-playing', b.dataset.guqinMelody === melodyId);
    });
    this.pet.toast(`正在自动抚奏 ${mel.title} ♫`);
    let maxDelay = 0;
    for (const [strIdx, delay] of mel.steps) {
      maxDelay = Math.max(maxDelay, delay);
      this._scheduleModal(() => this.pluckGuqinString(strIdx), delay);
    }
    this._scheduleModal(() => {
      this.modalBackdrop.querySelectorAll('.cl-guqin-melody-btn').forEach(b => b.classList.remove('is-playing'));
      this.pet.stats.affection = Math.min(100, this.pet.stats.affection + 3);
      this.pet.save();
    }, maxDelay + 550);
  }

  // =========================================================================
  // MODAL 3: 4-STEP INTERACTIVE GONGFU TEA CEREMONY
  // =========================================================================
  openTeaCeremonyModal() {
    this.pet.markUserControl();
    this.closeModals();
    this.closePanel();
    this.modalType = 'tea';
    this.modalPose = 'sitSniff';
    this.teaState = {
      step: 1,
      blend: null,
      pours: 0,
      steepPos: 15,
      steepDir: 1,
      steepQuality: null
    };
    this.renderTeaModal();
    this.modalBackdrop.hidden = false;
    this.audio.tone(440, .14, .12);
    this.pet.toast('正厅紫砂茶席已备好 · 亲手为小狗沏一壶工夫茶吧');
  }

  pourTeaStep() {
    if (!this.teaState || this.teaState.step !== 2) return;
    this.teaState.pours = Math.min(3, this.teaState.pours + 1);
    const tones = [392.00, 493.88, 587.33];
    this.audio.tone(tones[this.teaState.pours - 1], .24, .14);
    this.pet.world?.secret?.triggerTeaCeremonyFx(this.teaState.blend?.hex || 0xffcf70);
    if (this.teaState.pours >= 3) {
      this.teaState.step = 3;
      this.teaState.steepPos = 12;
      this.teaState.steepDir = 1;
      this.renderTeaModal();
      this.startTeaSteepLoop();
    } else {
      this.renderTeaModal();
    }
  }

  startTeaSteepLoop() {
    this._clearModalTimers();
    let last = performance.now();
    const step = now => {
      if (this.modalType !== 'tea' || this.teaState?.step !== 3) { this._steepRaf = 0; return; }
      const dt = Math.min((now - last) / 1000, .06);
      last = now;
      this.teaState.steepPos += this.teaState.steepDir * dt * 66;
      if (this.teaState.steepPos >= 96) { this.teaState.steepPos = 96; this.teaState.steepDir = -1; }
      if (this.teaState.steepPos <= 4) { this.teaState.steepPos = 4; this.teaState.steepDir = 1; }
      const needle = this.modalBackdrop.querySelector('.cl-tea-needle');
      if (needle) needle.style.left = `${this.teaState.steepPos.toFixed(1)}%`;
      this._steepRaf = requestAnimationFrame(step);
    };
    this._steepRaf = requestAnimationFrame(step);
  }

  finishTeaSteep() {
    if (!this.teaState || this.teaState.step !== 3) return;
    this._clearModalTimers();
    const pos = this.teaState.steepPos;
    const perfect = pos >= 56 && pos <= 80;
    this.teaState.steepQuality = perfect ? 'perfect' : 'good';
    this.teaState.step = 4;
    this.modalPose = 'sipTea';
    const energyGain = perfect ? 26 : 18;
    const affGain = perfect ? 9 : 6;
    this.pet.stats.energy = Math.min(100, this.pet.stats.energy + energyGain);
    this.pet.stats.affection = Math.min(100, this.pet.stats.affection + affGain);
    this.album.teasBrewed = (this.album.teasBrewed || 0) + 1;
    this.pet.world?.secret?.triggerTeaCeremonyFx(this.teaState.blend?.hex || 0xffcf70);
    this.audio.tone(523.25, .18, .15);
    this._scheduleModal(() => this.audio.tone(659.25, .20, .14), 100);
    this._scheduleModal(() => this.audio.tone(perfect ? 880 : 783.99, .32, .16), 210);
    this.save();
    this.pet.save();
    this.pet.toast(perfect
      ? `茶韵绝佳！小狗眯眼品完${this.teaState.blend.name} · 电量 +${energyGain} / 亲密 +${affGain}`
      : `温润清香！小狗开心喝完${this.teaState.blend.name} · 电量 +${energyGain} / 亲密 +${affGain}`);
    this.renderTeaModal();
  }

  renderTeaModal() {
    const st = this.teaState;
    if (!st) return;
    const accent = st.blend?.color || '#ffd36b';
    const steps = ['择茶入壶', '三点高冲', '观汤闷泡', '奉茶共饮'];
    let body = '';
    if (st.step === 1) {
      body = `<div class="cl-tea-blends">${TEA_BLENDS.map(b => `
        <button type="button" class="cl-tea-blend-card" data-tea-blend="${b.id}" style="--tea-col:${b.color}">
          <div class="cl-tea-blend-top"><strong>${b.name}</strong><span>${b.temp}</span></div>
          <small>${b.aroma} · ${b.desc}</small>
        </button>`).join('')}</div>`;
    } else if (st.step === 2) {
      const pct = Math.round((st.pours / 3) * 100);
      body = `
        <div class="cl-tea-stage">
          <div class="cl-tea-pot-visual" style="--tea-col:${accent}">
            <div class="cl-tea-fill" style="height:${pct}%"></div>
            <span class="cl-tea-pot-txt">${st.blend.name}<br><small>注水 ${st.pours} / 3</small></span>
          </div>
          <p class="cl-tea-tip">古法「凤凰三点头」：分三次高冲注水，激出 <b>${st.blend.aroma}</b>！</p>
          <button type="button" class="cl-pet-modal-primary" data-tea-pour>高冲注水（第 ${st.pours + 1} / 3 次）</button>
        </div>`;
    } else if (st.step === 3) {
      body = `
        <div class="cl-tea-stage">
          <p class="cl-tea-tip">把握出汤火候：游标进入<b>金色茶韵区</b>时果断出汤！</p>
          <div class="cl-tea-gauge">
            <div class="cl-tea-sweet" style="left:56%;width:24%"></div>
            <div class="cl-tea-needle" style="left:${st.steepPos}%"></div>
          </div>
          <div class="cl-tea-gauge-labels"><span>微淡</span><span>★ 最佳茶韵 ★</span><span>过浓</span></div>
          <button type="button" class="cl-pet-modal-primary" data-tea-steep-finish>立即出汤分茶</button>
        </div>`;
    } else {
      const perf = st.steepQuality === 'perfect';
      body = `
        <div class="cl-tea-stage cl-tea-done">
          <div class="cl-tea-cup-badge" style="--tea-col:${accent}">${perf ? '✦ 茶韵绝佳 · 满盏回甘 ✦' : '✦ 温润入心 · 雨夜好茶 ✦'}</div>
          <h4>${st.blend.name} · 奉茶成功</h4>
          <p class="cl-tea-tip">小狗正晃着耳朵细细品茗，累计已为你沏茶 <b>${this.album.teasBrewed}</b> 壶。</p>
          <div class="cl-pet-modal-actions">
            <button type="button" class="cl-pet-modal-primary" data-tea-reset>再沏一壶</button>
            <button type="button" class="cl-pet-modal-secondary" data-modal-close>收起茶席</button>
          </div>
        </div>`;
    }

    this.modalBackdrop.innerHTML = `
      <div class="cl-pet-workshop-modal cl-tea-modal" style="--tea-col:${accent}">
        <div class="cl-workshop-head">
          <div>
            <span class="cl-workshop-badge">听雨轩正厅 · 工夫茶道</span>
            <h3>雨夜煮茶四步仪</h3>
          </div>
          <button type="button" class="cl-pet-close-btn" data-modal-close aria-label="收起茶席">×</button>
        </div>
        <div class="cl-tea-steps">${steps.map((name, i) => `<span class="${st.step === i + 1 ? 'is-now' : st.step > i + 1 ? 'is-done' : ''}">${i + 1}. ${name}</span>`).join('')}</div>
        ${body}
      </div>`;
  }

  // =========================================================================
  // MODAL 4: KONGMING WISH LANTERN WORKSHOP
  // =========================================================================
  openWishLanternModal() {
    this.pet.markUserControl();
    this.closeModals();
    this.closePanel();
    this.modalType = 'wish';
    this.modalPose = 'wish';
    this.wishState = {
      color: LANTERN_COLORS[0],
      draft: ''
    };
    this.renderWishModal();
    this.modalBackdrop.hidden = false;
    this.modalBackdrop.querySelector('.cl-wish-input')?.focus();
  }

  launchWishLantern(text) {
    const clean = text.slice(0, 28);
    const col = this.wishState?.color || LANTERN_COLORS[0];
    this.pet.world?.secret?.triggerWishingTree({ color: col.hex, glowColor: col.glow });
    this.album.wishes.unshift({ text: clean, color: col.css });
    if (this.album.wishes.length > 8) this.album.wishes.length = 8;
    this.pet.stats.affection = Math.min(100, this.pet.stats.affection + 4);
    this.modalPose = 'howl';
    this.audio.tone(523.25, .18, .14);
    this._scheduleModal(() => this.audio.tone(659.25, .20, .14), 100);
    this._scheduleModal(() => this.audio.tone(880, .36, .16), 210);
    this.save();
    this.pet.save();
    this.wishState.draft = '';
    this.pet.toast(`「${clean}」已化作${col.name}孔明灯升入雨夜天穹 ✦`);
    this.renderWishModal(true);
  }

  renderWishModal(justLaunched = false) {
    const st = this.wishState;
    if (!st) return;
    this.modalBackdrop.innerHTML = `
      <div class="cl-pet-workshop-modal cl-wish-modal" style="--wish-col:${st.color.css}">
        <div class="cl-workshop-head">
          <div>
            <span class="cl-workshop-badge">星渊祈愿树 · 放飞三维孔明灯</span>
            <h3>孔明许愿工坊</h3>
          </div>
          <button type="button" class="cl-pet-close-btn" data-modal-close aria-label="关闭许愿工坊">×</button>
        </div>
        <div class="cl-wish-preview${justLaunched ? ' is-rising' : ''}">
          <div class="cl-wish-lantern-icon" style="--wish-col:${st.color.css}"><span>灯</span></div>
          <div>
            <strong>${st.color.name}孔明灯</strong>
            <small>${justLaunched ? '刚刚升空！抬头看夜空就能看见它缓缓飘远 ✦' : '选一盏心仪灯色，写下心愿并点燃放飞'}</small>
          </div>
        </div>
        <div class="cl-wish-colors">${LANTERN_COLORS.map(c => `
          <button type="button" class="cl-wish-swatch${c.id === st.color.id ? ' is-selected' : ''}" data-wish-color="${c.id}" style="--swatch:${c.css}"><i></i>${c.name}</button>`).join('')}
        </div>
        <input type="text" class="cl-wish-input" maxlength="28" value="${esc(st.draft)}" placeholder="写下你的雨夜心愿（最多 28 字）…">
        <div class="cl-wish-presets">${WISH_PRESETS.map(p => `<button type="button" data-wish-preset="${esc(p)}">${esc(p)}</button>`).join('')}</div>
        <div class="cl-pet-modal-actions">
          <button type="button" class="cl-pet-modal-primary" data-wish-launch>点燃放飞孔明灯 ✦</button>
          <button type="button" class="cl-pet-modal-secondary" data-modal-close>观灯去</button>
        </div>
        ${this.album.wishes.length ? `
          <div class="cl-wish-wall">
            <span class="cl-wish-wall-title">星渊祈愿墙（已放飞 ${this.album.wishes.length} 盏）</span>
            <div class="cl-wish-wall-list">${this.album.wishes.map(w => `<span class="cl-wish-chip" style="--chip-col:${esc(w.color || '#ffb854')}">${esc(w.text)}</span>`).join('')}</div>
          </div>` : ''}
      </div>`;
  }

  // =========================================================================
  // MODAL 5: NEON GACHAPON FORTUNE MACHINE + 6-CARD CODEX
  // =========================================================================
  openGachaponModal() {
    this.pet.markUserControl();
    this.closeModals();
    this.closePanel();
    this.modalType = 'gachapon';
    this.modalPose = 'watch';
    this.gachaState = { stage: 'ready', fortune: null, isNew: false };
    this.renderGachaponModal();
    this.modalBackdrop.hidden = false;
  }

  spinGachapon() {
    if (!this.gachaState || this.gachaState.stage === 'dropping') return;
    const fortune = this.pet.world?.secret?.triggerGachapon();
    if (!fortune) return;
    this.gachaState.stage = 'dropping';
    this.gachaState.fortune = fortune;
    this.renderGachaponModal();
    this.audio.tone(330, .09, .13);
    this._scheduleModal(() => this.audio.tone(392, .09, .13), 120);
    this._scheduleModal(() => this.audio.tone(523.25, .14, .14), 250);
    this._scheduleModal(() => {
      if (!this.gachaState) return;
      this.gachaState.stage = 'capsule';
      this.audio.tone(659.25, .18, .15);
      this.renderGachaponModal();
    }, 620);
  }

  crackGachapon() {
    if (!this.gachaState?.fortune) return;
    const f = this.gachaState.fortune;
    const isNew = !this.album.fortunes.includes(f.id);
    if (isNew) this.album.fortunes.push(f.id);
    this.gachaState.stage = 'revealed';
    this.gachaState.isNew = isNew;
    this.modalPose = f.tier === 'SSR' ? 'begSit' : 'celebrate';
    this.pet.stats.affection = Math.min(100, this.pet.stats.affection + (f.affection || 3));
    this.pet.stats.energy = Math.min(100, this.pet.stats.energy + (f.energy || 6));
    this.audio.tone(587.33, .14, .14);
    this._scheduleModal(() => this.audio.tone(783.99, .16, .15), 95);
    this._scheduleModal(() => this.audio.tone(f.tier === 'SSR' ? 1046.5 : 880, .30, .16), 195);
    this.save();
    this.pet.save();
    this.pet.toast(`${f.badge} · ${f.title}！亲密 +${f.affection} / 电量 +${f.energy}`);
    this.renderGachaponModal();
  }

  renderGachaponModal() {
    const st = this.gachaState;
    if (!st) return;
    const fortunes = this.pet.world?.secret?.fortunes || [];
    let stageHtml = '';
    if (st.stage === 'ready') {
      stageHtml = `
        <div class="cl-gacha-stage">
          <div class="cl-gacha-orb-row"><i></i><i></i><i></i><i></i></div>
          <p class="cl-workshop-sub">转动三维扭蛋金柄，抽取听雨轩限定 SSR / SR / R 祈运签！</p>
          <button type="button" class="cl-pet-modal-primary" data-gacha-spin>转动金柄摇扭蛋 ✦</button>
        </div>`;
    } else if (st.stage === 'dropping') {
      stageHtml = `
        <div class="cl-gacha-stage">
          <div class="cl-gacha-capsule is-dropping" style="--cap-col:${st.fortune.color}"></div>
          <p class="cl-workshop-sub">咔哒咔哒…一颗发光祈运蛋正沿滑道滚落！</p>
        </div>`;
    } else if (st.stage === 'capsule') {
      stageHtml = `
        <div class="cl-gacha-stage">
          <button type="button" class="cl-gacha-capsule is-ready" data-gacha-open style="--cap-col:${st.fortune.color}" aria-label="点击拧开扭蛋"><span>开</span></button>
          <p class="cl-workshop-sub">扭蛋已落入托盘，点击它亲自拧开！</p>
          <button type="button" class="cl-pet-modal-primary" data-gacha-open>拧开扭蛋</button>
        </div>`;
    } else {
      const f = st.fortune;
      stageHtml = `
        <div class="cl-gacha-card" style="--cap-col:${f.color}">
          <div class="cl-gacha-card-top">
            <span class="cl-gacha-tier">${esc(f.badge)}</span>
            ${st.isNew ? '<span class="cl-gacha-new">NEW 图鉴点亮!</span>' : ''}
          </div>
          <h4>${esc(f.title)}</h4>
          <p>${esc(f.text)}</p>
          <small>亲密 +${f.affection} · 电量 +${f.energy}</small>
        </div>
        <div class="cl-pet-modal-actions">
          <button type="button" class="cl-pet-modal-primary" data-gacha-spin>再摇一次</button>
          <button type="button" class="cl-pet-modal-secondary" data-modal-close>收起扭蛋机</button>
        </div>`;
    }

    this.modalBackdrop.innerHTML = `
      <div class="cl-pet-workshop-modal cl-gacha-modal">
        <div class="cl-workshop-head">
          <div>
            <span class="cl-workshop-badge">友链星渊 · 祈运图鉴 ${this.album.fortunes.length} / ${fortunes.length}</span>
            <h3>听雨祈运扭蛋机</h3>
          </div>
          <button type="button" class="cl-pet-close-btn" data-modal-close aria-label="关闭扭蛋机">×</button>
        </div>
        ${stageHtml}
        <div class="cl-gacha-codex">${fortunes.map(f => {
          const got = this.album.fortunes.includes(f.id);
          return `<button type="button" class="cl-gacha-slot${got ? ' is-unlocked' : ''}" data-gacha-inspect="${f.id}" style="--cap-col:${f.color}" ${got ? '' : 'disabled'}><span>${got ? esc(f.tier) : '?'}</span><small>${got ? esc(f.title) : '未解锁'}</small></button>`;
        }).join('')}</div>
      </div>`;
  }

  // =========================================================================
  // MODAL 6: CYBER TEA VENDING DISPENSER
  // =========================================================================
  openVendingModal() {
    this.pet.markUserControl();
    this.closeModals();
    this.closePanel();
    this.modalType = 'vending';
    this.modalPose = 'watch';
    this.vendingState = { dispensed: null };
    this.renderVendingModal();
    this.modalBackdrop.hidden = false;
  }

  dispenseVendingDrink(drinkId) {
    const drink = VENDING_DRINKS.find(d => d.id === drinkId);
    if (!drink) return;
    this.vendingState.dispensed = drink;
    this.modalPose = drink.pose;
    this.pet.world?.secret?.triggerVending(drink.hex);
    this.pet.stats.energy = Math.min(100, this.pet.stats.energy + drink.energy);
    this.pet.stats.affection = Math.min(100, this.pet.stats.affection + drink.affection);
    this.audio.tone(440, .10, .13);
    this._scheduleModal(() => this.audio.tone(587.33, .12, .14), 100);
    this._scheduleModal(() => this.audio.tone(783.99, .22, .15), 210);
    this.pet.save();
    this.pet.toast(`咔哒！赛博茶饮机送出「${drink.name}」· 电量 +${drink.energy}，小狗触发【${drink.react}】`);
    this.renderVendingModal();
  }

  renderVendingModal() {
    const dispensed = this.vendingState?.dispensed;
    this.modalBackdrop.innerHTML = `
      <div class="cl-pet-workshop-modal cl-vending-modal">
        <div class="cl-workshop-head">
          <div>
            <span class="cl-workshop-badge">东厢南廊 · 24H 全息出饮</span>
            <h3>赛博茶饮机</h3>
          </div>
          <button type="button" class="cl-pet-close-btn" data-modal-close aria-label="关闭茶饮机">×</button>
        </div>
        <div class="cl-vending-grid">${VENDING_DRINKS.map(d => `
          <button type="button" class="cl-vending-slot${dispensed?.id === d.id ? ' is-selected' : ''}" data-vending-drink="${d.id}" style="--drink-col:${d.color}">
            <span class="cl-vending-tag">${d.tag}</span>
            <strong>${d.name}</strong>
            <small>${d.note}</small>
            <div class="cl-vending-meta"><span>电量 +${d.energy}</span><span>触发 · ${d.react}</span></div>
          </button>`).join('')}
        </div>
        <div class="cl-vending-chute${dispensed ? ' is-active' : ''}" style="--drink-col:${dispensed?.color || '#5ceeff'}">
          ${dispensed
            ? `<span>✦ 已出饮：<b>${dispensed.name}</b> · 小狗正在【${dispensed.react}】</span>`
            : '<span>点击上方任意饮品槽，立即投币出饮</span>'}
        </div>
      </div>`;
  }

  _schedule(fn, ms) {
    const id = setTimeout(() => {
      this._timers = this._timers.filter(t => t !== id);
      if (this.pet.room) fn();
    }, ms);
    this._timers.push(id);
  }

  interactSecretProp(propKey) {
    const pet = this.pet;
    const secret = pet.world?.secret;
    if (!secret) return false;
    pet.markUserControl();
    if (propKey === 'portal') {
      secret.triggerPortalPulse();
      const inSecret = pet.cat.root.position.z > -13.0 && pet.cat.root.position.x > 4.5 && pet.cat.root.position.x < 9.5;
      const dest = inSecret ? new THREE.Vector3(7.0, 0, -14.35) : new THREE.Vector3(7.0, 0, -11.35);
      const route = pet.navigation.findPath(pet.cat.root.position, dest, { respectDoors: true });
      if (!route.reachable) {
        const blocker = this.findBlockingDoor(pet.cat.root.position, dest);
        if (blocker) {
          this.toggleDoor(blocker, true, false, () => this.interactSecretProp('portal'));
          return true;
        }
      }
      this.interrupt(() => {
        pet.target.copy(dest);
        pet.manualMove = true;
        pet.setState('wander');
        pet.marker.position.set(dest.x, .025, dest.z);
        pet.marker.visible = true;
        this.audio.tone(523.25, .14, .14);
        this._schedule(() => this.audio.tone(659.25, .16, .14), 80);
        this._schedule(() => this.audio.tone(783.99, .22, .14), 160);
        pet.toast(inSecret ? '小狗穿过虫洞，返回幽深古巷 ✦' : '小狗奔向赛博虫洞，即将踏入「友链星渊」！');
      });
      return true;
    }
    if (propKey === 'armillary') {
      secret.triggerArmillary();
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this._schedule(() => this.audio.tone(f, .28, .13), i * 85));
      pet.stats.affection = Math.min(100, pet.stats.affection + 2);
      pet.toast('浑天仪三轴星轨加速共振，青金星象照亮星渊 ✦');
      pet.save();
      return true;
    }
    if (propKey === 'wishingTree') {
      this.openWishLanternModal();
      return true;
    }
    if (propKey === 'gachapon') {
      this.openGachaponModal();
      return true;
    }
    if (propKey === 'windChime') {
      secret.triggerWindChime();
      [1046.5, 1318.5, 1567.98, 1174.66].forEach((f, i) => this._schedule(() => this.audio.tone(f, .32, .11), i * 115));
      pet.toast('青铜檐铃随雨风轻荡，叮咚清音绕梁不绝 ♫');
      return true;
    }
    if (propKey === 'guqin') {
      this.openGuqinModal();
      return true;
    }
    if (propKey === 'vending') {
      this.openVendingModal();
      return true;
    }
    return false;
  }

  interactNearest() {
    const pet = this.pet;
    pet.markUserControl();
    const pos = pet.cat.root.position;
    let best = null;
    const consider = (dist, run) => {
      if (!best || dist < best.dist) best = { dist, run };
    };
    // 1. Nearby doors (priority for E key!)
    for (const [id, door] of Object.entries(pet.world?.doors || {})) {
      const d = Math.hypot(pos.x - door.center.x, pos.z - door.center.z);
      if (d < 2.35) consider(d - .25, () => this.toggleDoor(id));
    }
    // 2. Nearby interactive books
    for (const b of pet.world?.secret?.books || []) {
      const d = Math.hypot(pos.x - b.pos[0], pos.z - b.pos[2]);
      if (d < 2.15) consider(d, () => this.openBookModal(b.id));
    }
    // 3. Nearby friend shrines
    for (const f of pet.world?.secret?.friends || []) {
      const d = Math.hypot(pos.x - f.pos[0], pos.z - f.pos[2]);
      if (d < 2.1) consider(d, () => this.openFriendModal(f.key));
    }
    // 4. Nearby Main Hall tea table -> Gongfu Tea Ceremony
    const teaDist = Math.hypot(pos.x - (-2.0), pos.z - (-9.2));
    if (teaDist < 2.15) consider(teaDist, () => this.openTeaCeremonyModal());
    // 5. Nearby secret props
    const propCoords = [
      ['portal', 7.0, -13.0, 2.3],
      ['armillary', 7.0, -9.1, 2.1],
      ['wishingTree', 5.42, -5.92, 2.1],
      ['gachapon', 8.58, -5.92, 2.1],
      ['windChime', -4.0, -5.1, 2.2],
      ['guqin', -8.92, -12.36, 2.1],
      ['vending', 7.0, 5.2, 2.1]
    ];
    for (const [key, x, z, maxD] of propCoords) {
      const d = Math.hypot(pos.x - x, pos.z - z);
      if (d < maxD) consider(d, () => this.interactSecretProp(key));
    }
    for (const item of this.items) {
      const d = Math.hypot(pos.x - item.focus.x, pos.z - item.focus.z);
      if (d < 1.7 && item.id !== 'tea' && item.id !== 'sanctuary') consider(d, () => this.visit(item.id));
    }
    if (best) {
      best.run();
      return true;
    }
    pet.toast('走近木门、茶席、书架、古琴、许愿树或星碑时按 E 即可互动');
    return false;
  }

  refreshDoors() {
    const doors = this.pet.world?.doors;
    if (!doors || !this.panel) return;
    for (const [id, d] of Object.entries(doors)) {
      const btn = this.panel.querySelector(`[data-action="door:${id}"]`);
      if (!btn || !d) continue;
      btn.setAttribute('aria-pressed', String(d.isOpen));
      btn.title = `${d.label} · 当前${d.isOpen ? '已开' : '已关'}（点击开关）`;
      btn.innerHTML = `<span class="cl-pet-door-dot"></span>${d.shortLabel || d.label}`;
    }
  }

  startTrick(pose, automatic = false) {
    const meta = TRICK_META[pose];
    if (!meta) return false;
    const pet = this.pet;
    if (!automatic) pet.markUserControl();
    this.interrupt(() => {
      this.trick = pose;
      this.trickStart = pet.time;
      this.trickDuration = meta.dur;
      this.trickBaseYaw = pet.cat.root.rotation.y;
      pet.setState('trick', meta.dur);
      if (!automatic) this.closePanel();
      if (pose === 'shakeOff') {
        pet.world.spawnFootSplash(pet.cat.root.position.x, pet.cat.root.position.z, 1.15, pet.time);
        this.audio.tone(320, .14, .11);
      } else if (pose === 'howl') {
        [392.00, 493.88, 587.33, 659.25].forEach((f, i) => this._schedule(() => this.audio.tone(f, .34, .13), i * 165));
      } else if (pose === 'spin') {
        [523.25, 659.25, 783.99].forEach((f, i) => this._schedule(() => this.audio.tone(f, .14, .11), i * 120));
      } else if (pose === 'rollover' || pose === 'begSit' || pose === 'playBow') {
        this.audio.tone(523.25, .14, .12);
        this._schedule(() => this.audio.tone(659.25, .18, .12), 110);
      }
      if (!automatic) pet.toast(meta.toast);
    });
    return true;
  }

  handle(action) {
    const pet = this.pet;
    if (action.startsWith('door:')) { return this.toggleDoor(action.slice(5)); }
    if (action.startsWith('visit:')) { this.visit(action.slice(6)); return true; }
    if (action.startsWith('trick:')) {
      return this.startTrick(action.slice(6), false);
    }
    if (action.startsWith('workshop:')) {
      const kind = action.slice(9);
      if (kind === 'book') this.openBookModal();
      else if (kind === 'guqin') this.openGuqinModal();
      else if (kind === 'tea') this.openTeaCeremonyModal();
      else if (kind === 'wish') this.openWishLanternModal();
      else if (kind === 'gachapon') this.openGachaponModal();
      else if (kind === 'vending') this.openVendingModal();
      return true;
    }
    if (action === 'progress-cta') {
      const actId = this.active?.id;
      if (this.active?.respond) { this.ringBell(); return true; }
      if (actId === 'tea') this.openTeaCeremonyModal();
      else if (actId === 'study') this.openGuqinModal();
      else if (actId === 'lanterns') this.openWishLanternModal();
      return true;
    }
    if (action === 'explore') {
      this.panel.hidden = !this.panel.hidden;
      pet.host.classList.toggle('cl-pet-exploring', !this.panel.hidden);
      pet.host.querySelector('[data-action="explore"]').setAttribute('aria-expanded', String(!this.panel.hidden));
      if (!this.panel.hidden) this.panel.querySelector('button').focus();
      else pet.host.querySelector('[data-action="explore"]').focus();
    } else if (action === 'cancel-activity') {
      pet.markUserControl();
      this.interrupt(() => pet.setState('idle', 3));
    } else if (action === 'follow') {
      const next = pet.skyView ? true : !pet.followPet;
      pet.cameraDirector.follow(next);
      pet.toast(pet.followPet ? '已锁定跟随小狗 · 室内自动贴墙防穿墙' : '已切换全局自由视角 · 可自由穿墙探索全景');
    } else if (action === 'sound') {
      this.audio.toggle();
    } else if (action === 'quality') {
      pet.lowPower = !pet.lowPower;
      pet.world.setLowPower(pet.lowPower);
      pet.width = 0;
      pet.resize();
      this.panel.querySelector('[data-action="quality"]').setAttribute('aria-pressed', String(pet.lowPower));
      pet.toast(pet.lowPower ? '已切换省电画质，运行更轻快' : '已恢复高精雨夜光影');
    } else if (action === 'hunt') {
      pet.markUserControl();
      this.startHunt();
    } else if (action === 'next-treasure') {
      pet.markUserControl();
      const index = this.props.tokens.findIndex(root => root.visible);
      if (index >= 0) this.seek(index);
    } else {
      return false;
    }
    return true;
  }

  closePanel() {
    this.toggleTrackMenu(false);
    this.panel.hidden = true;
    this.pet.host.classList.remove('cl-pet-exploring');
    this.pet.host.querySelector('[data-action="explore"]').setAttribute('aria-expanded', 'false');
    this.tooltip.hidden = true;
  }

  ringBell() {
    if (this.pet.state !== 'interact' || !this.active?.respond || this.pet.time - this.rangAt < .65) return;
    this.rangAt = this.pet.time;
    this.audio.tone(this.active.side > 0 ? 698 : 880, .48, .15);
  }

  visit(id, automatic = false) {
    if (this.active?.id === id && this.active.respond && this.pet.state === 'interact') {
      this.ringBell();
      return;
    }
    const item = this.items.find(entry => entry.id === id);
    if (!item) return;
    if (!automatic) this.pet.markUserControl();
    const route = this.pet.navigation.findPath(this.pet.cat.root.position, item.approach, { respectDoors: true });
    if (!route.reachable) {
      if (automatic) return; // Autonomous wander respects closed doors!
      const blocker = this.findBlockingDoor(this.pet.cat.root.position, item.approach);
      if (blocker) {
        this.toggleDoor(blocker, true, false, () => this.visit(id, false));
        return;
      }
      this.pet.toast('前方的木门紧闭着，先推开门再去看看吧');
      return;
    }
    if (item.unlockAudio && !automatic && !this.audio.enabled) this.audio.setEnabled(true);
    this.interrupt(() => {
      this.active = item;
      this.phase = null;
      this.rangAt = -Infinity;
      this.startedWalking = this.pet.time;
      this.automatic = automatic;
      this.pet.target.copy(item.approach);
      this.pet.setState('visit');
      this.pet.marker.position.set(item.approach.x, item.approach.y + .025, item.approach.z);
      this.pet.marker.visible = true;
      if (!automatic) {
        this.pet.toast(`前往${item.detail} · ${item.label}`);
        this.pet.frameActivity(item);
        this.closePanel();
        this.pet.renderer.domElement.focus({ preventScroll: true });
      }
    });
  }

  interrupt(next = () => {}) {
    const pet = this.pet;
    if (this.transfer || this.perchTransfer) { this.queued = next; return; }
    if (this.onPerch) {
      this.queued = next;
      this.beginPerchTransfer(this.onPerch, false);
      return;
    }
    if (this.onBed) {
      this.queued = next;
      if (this.restPhase !== 'wake') {
        this.restPhase = 'wake';
        this.restStart = pet.time;
        pet.setState('waking');
      }
      return;
    }
    this.active = null;
    this.doorTask = null;
    this.treasure = null;
    this.trick = null;
    this.automatic = false;
    this.props.stop();
    this.restPhase = null;
    pet.cameraDirector?.release();
    pet.cancelBall();
    pet.manualMove = false;
    pet.marker.visible = false;
    pet.pathTarget = null;
    next();
  }

  beginPerchTransfer(item, enter) {
    const perch = item.perch;
    const face = perch.face || item.focus;
    this.perchTransfer = {
      item,
      enter,
      start: this.pet.time,
      from: this.pet.cat.root.position.clone(),
      to: (enter ? perch.landing : item.approach).clone(),
      angle: this.pet.cat.root.rotation.y,
      faceYaw: Math.atan2(face.x - perch.landing.x, face.z - perch.landing.z)
    };
    this.pet.moveVelocity.set(0, 0, 0);
    this.pet.turnSpeed = 0;
    this.pet.cat.resetMotion();
    this.pet.setState(enter ? 'hop-perch' : 'leave-perch');
    this.pet.marker.visible = false;
  }

  beginTransfer(enter) {
    const bed = this.items.find(item => item.id === 'bed');
    this.transfer = {
      enter,
      start: this.pet.time,
      from: this.pet.cat.root.position.clone(),
      to: (enter ? bed.landing : bed.approach).clone(),
      angle: this.pet.cat.root.rotation.y
    };
    this.pet.moveVelocity.set(0, 0, 0);
    this.pet.turnSpeed = 0;
    this.restPhase = null;
    this.pet.cat.resetMotion();
    this.pet.setState(enter ? 'hop-bed' : 'leave-bed');
    this.pet.marker.visible = false;
  }

  award(item) {
    const first = !this.album.visits.includes(item.id);
    if (first) this.album.visits.push(item.id);
    this.pet.stats.affection = Math.min(100, this.pet.stats.affection + item.reward);
    if (item.energy) this.pet.stats.energy = Math.min(100, this.pet.stats.energy + item.energy);
    this.pet.toast((MESSAGES[item.id] || '庭院里藏着新的小惊喜') + (first ? ' · 景致已收录' : ''));
    this.audio.tone(659.25, .48, .22);
    this.refresh();
    this.save();
    this.pet.save();
  }

  startHunt() {
    this.interrupt(() => {
      this.props.placeTokens(this.pet.navigation.nodes);
      this.pet.setState('idle', 24);
      this.closePanel();
      this.refresh();
      this.pet.toast('庭院各处藏好了 3 盏星灯 · 轻点星灯让小狗跑去拾取');
    });
  }

  seek(index) {
    const token = this.props.tokens[index];
    if (!token?.visible) return;
    this.pet.markUserControl();
    this.interrupt(() => {
      this.treasure = index;
      const dest = this.pet.navigation.nearest(token.position);
      this.pet.target.copy(dest);
      this.pet.setState('treasure');
      this.closePanel();
      this.pet.frameActivity({
        approach: dest,
        focus: token.position.clone(),
        cameraOffset: new THREE.Vector3(2.8, 2.2, 4.2)
      });
      this.pet.marker.position.set(dest.x, dest.y + .025, dest.z);
      this.pet.marker.visible = true;
    });
  }

  hit(event, click = false) {
    const pet = this.pet;
    const rect = pet.renderer.domElement.getBoundingClientRect();
    pet.pointer.set(
      (event.clientX - rect.left) / rect.width * 2 - 1,
      -(event.clientY - rect.top) / rect.height * 2 + 1
    );
    pet.raycaster.layers.enable(0);
    pet.raycaster.layers.enable(1);
    pet.raycaster.setFromCamera(pet.pointer, pet.camera);

    const targets = [pet.cat.root, ...this.props.hitProxies, ...this.props.tokens];
    const rawHits = pet.raycaster.intersectObjects(targets, true).filter(h => {
      for (let o = h.object; o; o = o.parent) if (!o.visible) return false;
      return true;
    });

    // Wall / roof / closed-door occlusion check: never allow hovering or clicking through solid walls!
    let hit = null;
    if (rawHits.length) {
      const occluders = pet.world?.getWallOccluders ? pet.world.getWallOccluders() : [];
      const wallHits = occluders.length ? pet.raycaster.intersectObjects(occluders, true) : [];
      const isInsideLeaf = (obj, door) => {
        if (!door?.leafGroups) return false;
        for (let o = obj; o; o = o.parent) {
          if (door.leafGroups.includes(o)) return true;
        }
        return false;
      };
      for (const candidate of rawHits) {
        let candDoorId = null;
        for (let o = candidate.object; o; o = o.parent) {
          if (o.userData?.doorId) { candDoorId = o.userData.doorId; break; }
        }
        const candDoor = candDoorId ? pet.world?.doors?.[candDoorId] : null;
        const blocker = wallHits.find(w => {
          if (w.distance >= candidate.distance - .14) return false;
          if (candDoor && isInsideLeaf(w.object, candDoor)) return false;
          return true;
        });
        if (!blocker) {
          hit = candidate;
          break;
        }
      }
    }

    let object = hit?.object, id, bubble, treasure, dog, command, doorId, friendKey, bookId, secretProp, customTitle;
    while (object) {
      id ||= object.userData.activityId || object.userData.activity;
      bubble ??= object.userData.bubbleIndex ?? object.userData.bubble;
      treasure ??= object.userData.treasure;
      dog ||= object === pet.cat.root;
      command ||= object.userData.activityCommand;
      doorId ||= object.userData.doorId;
      friendKey ||= object.userData.friendKey;
      bookId ||= object.userData.bookId;
      secretProp ||= object.userData.secretProp;
      customTitle ||= object.userData.activityTitle;
      object = object.parent;
    }

    const door = doorId ? pet.world?.doors?.[doorId] : null;
    const item = this.items.find(entry => entry.id === id);
    const label = dog
      ? '摸摸小狗'
      : door
        ? (door.isOpen ? `轻掩${door.label}` : `推开${door.label}`)
        : friendKey || bookId || secretProp
          ? (customTitle || '互动景物')
          : item?.id === 'tea'
            ? (this.onPerch?.id === 'tea' ? '开启正厅工夫茶道 ✦' : `${item.label}（可开启茶道）`)
            : item?.label || (command ? '灵枢充能座' : bubble !== undefined ? '点亮祈愿流萤 +1' : treasure !== undefined ? '去拾取这盏星灯' : '');

    this.tooltip.hidden = !label || !this.panel.hidden || this.hasOpenModal() || event.pointerType === 'touch';
    this.tooltip.textContent = label;
    this.tooltip.style.left = Math.min(innerWidth - 200, Math.max(12, event.clientX + 16)) + 'px';
    this.tooltip.style.top = Math.min(innerHeight - 44, event.clientY + 20) + 'px';
    pet.renderer.domElement.style.cursor = label ? 'pointer' : 'grab';

    if (!click) return false;
    this.tooltip.hidden = true;
    if (dog) { pet.markUserControl(); pet.command('pet'); return true; }
    if (door) { this.toggleDoor(doorId); return true; }
    if (friendKey) { this.openFriendModal(friendKey); return true; }
    if (bookId) { this.openBookModal(bookId); return true; }
    if (secretProp) { this.interactSecretProp(secretProp); return true; }
    if (command) { pet.markUserControl(); pet.command(command); return true; }
    if (bubble !== undefined) {
      pet.markUserControl();
      if (this.props.popOrb(bubble, pet.time, pet.world.fx)) {
        this.album.bubbles++;
        this.audio.tone(880 + bubble * 36, .14, .2);
        pet.toast(`捕捉了一缕祈愿流萤 · 累计 ${this.album.bubbles}`);
        this.refresh();
        this.save();
      }
      return true;
    }
    if (treasure !== undefined) { this.seek(treasure); return true; }
    if (item) {
      if (item.id === 'tea' && this.onPerch?.id === 'tea') {
        this.openTeaCeremonyModal();
        return true;
      }
      this.visit(item.id);
      return true;
    }
    return false;
  }

  update(dt) {
    const pet = this.pet;
    const position = pet.cat.root.position;
    let speed = 0, pose = 'idle', handled = false, jumpProgress = 0;

    if (this.perchTransfer) {
      handled = true;
      const tr = this.perchTransfer;
      const elapsed = pet.time - tr.start;
      const tCrouch = tr.enter ? .26 : .83;
      const tFlight = tr.enter ? .5 : .46;
      const tLand = .23;
      const total = tCrouch + tFlight + tLand;

      const travelYaw = Math.atan2(tr.to.x - tr.from.x, tr.to.z - tr.from.z);
      const targetYaw = tr.enter ? tr.faceYaw : travelYaw;
      const turn = Math.atan2(Math.sin(targetYaw - tr.angle), Math.cos(targetYaw - tr.angle));
      const oldAngle = pet.cat.root.rotation.y;
      pet.cat.root.rotation.y = tr.angle + turn * smooth(Math.min(1, elapsed / (tr.enter ? .25 : .67)));
      pet.turnSpeed = dt > 0 ? (pet.cat.root.rotation.y - oldAngle) / dt : 0;

      if (elapsed < tCrouch) {
        position.copy(tr.from);
        pose = elapsed < tCrouch - .18 ? 'idle' : 'crouch';
      } else if (elapsed < tCrouch + tFlight) {
        jumpProgress = THREE.MathUtils.clamp((elapsed - tCrouch) / tFlight, 0, 1);
        // Rise clear of the seat before reaching forward. Reverse the path on descent.
        const hEase = tr.enter ? jumpProgress ** 1.68 : 1 - (1 - jumpProgress) ** 1.68;
        position.x = THREE.MathUtils.lerp(tr.from.x, tr.to.x, hEase);
        position.z = THREE.MathUtils.lerp(tr.from.z, tr.to.z, hEase);
        const arcH = Math.max(.22, Math.abs(tr.to.y - tr.from.y) * .55 + .18);
        position.y = THREE.MathUtils.lerp(tr.from.y, tr.to.y, jumpProgress)
          + 4 * arcH * jumpProgress * (1 - jumpProgress);
        pose = 'jump';
      } else {
        position.copy(tr.to);
        jumpProgress = 1;
        pose = 'land';
      }

      if (elapsed >= total) {
        position.copy(tr.to);
        this.perchTransfer = null;
        pet.turnSpeed = 0;
        pet.pathTarget = null;
        if (tr.enter) {
          this.onPerch = tr.item;
          pet.cat.root.rotation.y = tr.faceYaw;
          if (this.queued) {
            this.beginPerchTransfer(tr.item, false);
          } else {
            pet.setState('interact', tr.item.duration);
            this.started = pet.time;
            this.props.start(tr.item.id, pet.time);
            pet.toast(tr.item.perch.toast || `${tr.item.detail} · ${tr.item.label}`);
          }
        } else {
          this.onPerch = null;
          this.active = null;
          this.automatic = false;
          this.props.stop();
          pet.setState('idle', 3.2);
          pet.cameraDirector.release();
          const next = this.queued;
          this.queued = null;
          if (next) next();
        }
      }
    } else if (this.transfer) {
      handled = true;
      const transfer = this.transfer;
      const elapsed = pet.time - transfer.start;
      const tCrouch = transfer.enter ? .38 : .47;
      const tFlight = transfer.enter ? .54 : .49;
      const tLand = .32;
      const total = tCrouch + tFlight + tLand;

      const direction = Math.atan2(transfer.to.x - transfer.from.x, transfer.to.z - transfer.from.z);
      const turn = Math.atan2(Math.sin(direction - transfer.angle), Math.cos(direction - transfer.angle));
      const oldAngle = pet.cat.root.rotation.y;
      pet.cat.root.rotation.y = transfer.angle + turn * smooth(Math.min(1, elapsed / (tCrouch - .12)));
      pet.turnSpeed = dt > 0 ? (pet.cat.root.rotation.y - oldAngle) / dt : 0;

      if (elapsed < tCrouch) {
        position.copy(transfer.from);
        pose = elapsed < tCrouch - .21 ? 'idle' : 'crouch';
      } else if (elapsed < tCrouch + tFlight) {
        jumpProgress = THREE.MathUtils.clamp((elapsed - tCrouch) / tFlight, 0, 1);
        const hEase = THREE.MathUtils.lerp(jumpProgress, smooth(jumpProgress), .35);
        position.x = THREE.MathUtils.lerp(transfer.from.x, transfer.to.x, hEase);
        position.z = THREE.MathUtils.lerp(transfer.from.z, transfer.to.z, hEase);
        const arcH = transfer.enter ? .29 : .245;
        position.y = THREE.MathUtils.lerp(transfer.from.y, transfer.to.y, jumpProgress)
          + 4 * arcH * jumpProgress * (1 - jumpProgress);
        pose = 'jump';
      } else {
        position.copy(transfer.to);
        jumpProgress = 1;
        pose = elapsed < tCrouch + tFlight + .13 ? 'land' : 'idle';
      }

      if (elapsed >= total) {
        position.copy(transfer.to);
        this.onBed = transfer.enter;
        this.transfer = null;
        pet.pathTarget = null;
        if (this.onBed) {
          this.restPhase = 'settle';
          this.restStart = pet.time;
          this.restAngle = pet.cat.root.rotation.y;
          pet.setState('settling');
        } else {
          this.active = null;
          this.props.stop();
          pet.setState('idle', 3);
          pet.cameraDirector.release();
          const next = this.queued;
          this.queued = null;
          if (next) next();
        }
        pet.turnSpeed = 0;
      }
    } else if (this.onBed) {
      handled = true;
      const elapsed = pet.time - this.restStart;
      if (this.restPhase === 'wake') {
        pose = elapsed < .48 ? 'idle' : elapsed < 1.18 ? 'stretch' : 'idle';
        if (elapsed >= 1.48) this.beginTransfer(false);
      } else if (this.restPhase === 'settle') {
        const bed = this.items.find(item => item.id === 'bed');
        const targetYaw = .61;
        const turn = Math.atan2(Math.sin(targetYaw - this.restAngle), Math.cos(targetYaw - this.restAngle));
        const previous = pet.cat.root.rotation.y;
        pet.cat.root.rotation.y = this.restAngle + turn * smooth(Math.min(1, elapsed / 1.24));
        pet.turnSpeed = dt > 0 ? (pet.cat.root.rotation.y - previous) / dt : 0;
        pose = elapsed < 1.24 ? 'idle' : elapsed < 1.83 ? 'sniff' : 'sleep';
        if (this.queued && elapsed >= 1.24) {
          this.beginTransfer(false);
        } else if (elapsed >= 3.28) {
          this.restPhase = 'sleep';
          pet.turnSpeed = 0;
          pet.setState('sleep');
          this.award(bed);
        }
      } else {
        pose = 'sleep';
        pet.stats.energy = Math.min(100, pet.stats.energy + dt * 1.4);
      }
    } else if (this.doorTask) {
      handled = true;
      const task = this.doorTask;
      if (task.stage === 'walk') {
        speed = pet.moveTo(task.approach, dt, 1.65, task.focus);
        const distXZ = Math.hypot(position.x - task.approach.x, position.z - task.approach.z);
        const desired = Math.atan2(task.focus.x - position.x, task.focus.z - position.z);
        const turn = Math.atan2(Math.sin(desired - pet.cat.root.rotation.y), Math.cos(desired - pet.cat.root.rotation.y));
        const clearOfSweep = !task.door.isInSweepZone || !task.door.isInSweepZone(position.x, position.z, .26);
        if ((distXZ < .18 && Math.abs(turn) < .28 && clearOfSweep) || pet.time - task.start > 30) {
          task.stage = 'push';
          task.pushStart = pet.time;
          pet.marker.visible = false;
        }
      } else {
        pose = 'pushDoor';
        speed = pet.moveTo(null, dt, 0);
        const pushElapsed = pet.time - task.pushStart;
        if (pushElapsed >= .24 && !task.toggled) {
          task.toggled = true;
          this.nudgeClearOfDoor(task.door);
          task.door.setOpen(task.targetOpen);
          this.refreshDoors();
          this.audio.tone(task.targetOpen ? 523.25 : 349.23, .22, .16);
          pet.toast(task.targetOpen
            ? `小狗用前爪推开了${task.door.label}`
            : `小狗抬起小爪，把${task.door.label}轻轻掩上啦`);
        }
        if (pushElapsed >= .96) {
          const cb = task.onComplete;
          this.doorTask = null;
          pet.setState('idle', 3);
          pet.cameraDirector.release();
          if (cb) cb();
        }
      }
    } else if (this.hasOpenModal() && this.modalPose) {
      handled = true;
      pose = this.modalPose;
      speed = pet.moveTo(null, dt, 0);
      if (this.modalPose === 'spin') {
        pet.cat.root.rotation.y += dt * 4.5;
        pet.turnSpeed = 4.5;
      }
    } else if (pet.state === 'trick' && this.trick) {
      handled = true;
      pose = this.trick;
      speed = pet.moveTo(null, dt, 0);
      if (this.trick === 'spin' && this.trickDuration > 0) {
        const u = THREE.MathUtils.clamp((pet.time - this.trickStart) / this.trickDuration, 0, 1);
        const oldYaw = pet.cat.root.rotation.y;
        pet.cat.root.rotation.y = this.trickBaseYaw + smooth(u) * Math.PI * 4;
        pet.turnSpeed = dt > 0 ? (pet.cat.root.rotation.y - oldYaw) / dt : 0;
      }
      if (pet.time >= pet.stateUntil) {
        pet.stats.affection = Math.min(100, pet.stats.affection + 2);
        this.trick = null;
        pet.turnSpeed = 0;
        pet.setState('idle', 3);
        pet.save();
        pet.cameraDirector.release();
      }
    } else if (pet.state === 'visit' && this.active) {
      handled = true;
      const item = this.active;
      speed = pet.moveTo(item.approach, dt, 1.5, item.focus);
      const distXZ = Math.hypot(position.x - item.approach.x, position.z - item.approach.z);
      const desired = Math.atan2(item.focus.x - position.x, item.focus.z - position.z);
      const turn = Math.atan2(Math.sin(desired - pet.cat.root.rotation.y), Math.cos(desired - pet.cat.root.rotation.y));
      if (distXZ < .22 && Math.abs(turn) < .18 && speed < .25) {
        if (item.id === 'bed') {
          this.beginTransfer(true);
        } else if (item.perch) {
          this.beginPerchTransfer(item, true);
        } else {
          pet.setState('interact', item.duration);
          this.started = pet.time;
          this.props.start(item.id, pet.time);
          pet.marker.visible = false;
          pet.toast(`${item.detail} · ${item.label}`);
          if (item.id === 'umbrella') {
            pet.world.spawnFootSplash(position.x, position.z, 1.15, pet.time);
          }
        }
      } else if (pet.time - this.startedWalking > 75) {
        this.interrupt(() => pet.setState('idle', 3));
        pet.toast('前路被雨雾挡住啦，换个去处逛逛吧');
      }
    } else if (pet.state === 'interact' && this.active) {
      handled = true;
      const { id, respond } = this.active;
      const age = pet.time - this.started;
      const phase = SCENES[id]?.findLast(step => age >= step[0]);
      if (phase && phase !== this.phase) {
        this.phase = phase;
        if (phase[3]) this.audio.tone(phase[3], .33, .11);
        if (id === 'tea' && phase[1] === 'sipTea' && !pet.reduced) pet.world.secret.triggerTeaCeremonyFx();
        if (id === 'sanctuary' && phase[1] === 'wish' && !pet.reduced) pet.world.secret.triggerArmillary();
      }
      const ringAge = pet.time - this.rangAt;
      respond?.(age, pet.reduced, ringAge);
      pose = respond && ringAge < .85 ? 'watch' : phase?.[1] || this.active.pose;
      speed = this.onPerch ? 0 : pet.moveTo(null, dt, 0);
      if (id === 'puddle' && (pose === 'pawSplash' || pose === 'splashJump') && !pet.reduced && pet.time > (this.nextPuddleSplash || 0)) {
        this.nextPuddleSplash = pet.time + .46;
        pet.world.spawnFootSplash(
          position.x + (Math.random() - .5) * .36,
          position.z + (Math.random() - .5) * .36,
          .95 + Math.random() * .35,
          pet.time
        );
      }
      if (this.active.id === 'umbrella' && !pet.reduced && pet.time > (this.nextPuddleSplash || 0)) {
        this.nextPuddleSplash = pet.time + .75;
        pet.world.spawnFootSplash(position.x, position.z, 1.05, pet.time);
      }
      if (pet.time >= pet.stateUntil) {
        const item = this.active;
        this.award(item);
        this.props.stop();
        if (this.onPerch) {
          this.beginPerchTransfer(item, false);
        } else {
          this.active = null;
          this.automatic = false;
          pet.cameraDirector.release();
          pet.setState('idle', 3.5);
        }
      }
    } else if (pet.state === 'treasure' && this.treasure !== null) {
      handled = true;
      speed = pet.moveTo(pet.target, dt, 1.95);
      const distXZ = Math.hypot(position.x - pet.target.x, position.z - pet.target.z);
      if (distXZ < .26) {
        this.props.tokens[this.treasure].visible = false;
        this.treasure = null;
        this.album.treasures++;
        pet.stats.affection = Math.min(100, pet.stats.affection + 4);
        const left = this.props.tokens.filter(token => token.visible).length;
        pet.marker.visible = false;
        pet.setState('celebrate', 2.4);
        pet.cameraDirector.release();
        pet.world.spawnFootSplash(position.x, position.z, 1.2, pet.time);
        pet.toast(left ? `拾到星灯啦 · 庭院还剩 ${left} 盏` : '三盏星灯全收集 · 你和小狗太默契啦！');
        this.audio.tone(783.99, .6, .25);
        this.refresh();
        this.save();
        pet.save();
      }
    }

    const showProgress = handled && !this.hasOpenModal();
    this.progress.hidden = !showProgress;
    if (showProgress) {
      const phaseLabel = this.perchTransfer
        ? (this.perchTransfer.enter ? `轻盈跃上 · ${this.perchTransfer.item.label}` : '轻轻跳下来啦')
        : this.transfer
        ? (this.transfer.enter ? '轻盈跃上刺绣软榻' : '轻轻跳下软榻，马上来')
        : this.onBed
          ? (this.restPhase === 'wake' ? '醒来啦 · 伸个懒腰再出发' : this.restPhase === 'settle' ? '转个身，找最暖的位置' : '正厅暖阁甜梦中 · 点其他景物叫醒')
          : this.doorTask
            ? (this.doorTask.targetOpen ? `正在推开${this.doorTask.door.label}` : `正在轻掩${this.doorTask.door.label}`)
            : this.trick
            ? (TRICK_META[this.trick]?.label || '和小狗的雨夜默契')
            : pet.state === 'treasure'
              ? '正在庭院寻星'
              : pet.state === 'visit'
                ? `前往 · ${this.active?.label}`
                : this.phase?.[2] || this.active?.label || '';
      const labelEl = this.progress.querySelector('span');
      if (labelEl.textContent !== phaseLabel) labelEl.textContent = phaseLabel;
      const ctaBtn = this.progress.querySelector('.cl-pet-progress-cta');
      if (ctaBtn) {
        const ctaLabel = pet.state === 'interact' && this.active?.respond
          ? '摇铃'
          : pet.state === 'interact' && this.active?.id === 'tea'
          ? '开启茶道'
          : pet.state === 'interact' && this.active?.id === 'study'
            ? '抚七弦琴'
            : pet.state === 'interact' && this.active?.id === 'lanterns'
              ? '放孔明灯'
              : '';
        ctaBtn.hidden = !ctaLabel;
        if (ctaLabel && ctaBtn.textContent !== ctaLabel) ctaBtn.textContent = ctaLabel;
      }
      this.progress.querySelector('i').style.width = (
        pet.state === 'interact' ? Math.min(100, (pet.time - this.started) / this.active.duration * 100) : 100
      ) + '%';
    }

    const isRain = pet.world.getWeather() === 'rain';
    this.audio.update(isRain || Boolean(this.onBed && this.restPhase !== 'wake'), isRain ? 1 : 0);
    this.props.setMusic(this.audio.playing);
    return { handled, speed, pose, jumpProgress };
  }

  refreshAudio() {
    if (!this.panel) return;
    const audio = this.audio;
    const button = this.panel.querySelector('[data-action="sound"]');
    if (!button) return;
    button.setAttribute('aria-pressed', String(audio.enabled));
    button.textContent = audio.status === 'error' ? '重试' : audio.enabled ? '静音' : '声音';
    button.title = (audio.current?.track.title || '雨夜留声机') + ' · ' + ({
      off: '已关闭', loading: '加载中', playing: '播放中', paused: audio.enabled ? '已开启 · 轻点画面开始播放' : '已暂停', error: '播放失败'
    }[audio.status] || '');
  }

  refresh() {
    const count = this.album.visits.length;
    const pill = this.panel.querySelector('.cl-pet-collection-pill');
    if (pill) {
      const extras = [];
      if (this.album.treasures) extras.push(`★${this.album.treasures}`);
      if (this.album.bubbles) extras.push(`✦${this.album.bubbles}`);
      pill.textContent = `${count}/${this.items.length}` + (extras.length ? ` · ${extras.join(' ')}` : '');
    }
    this.panel.querySelector('.cl-pet-collection-bar span').style.width = (count / this.items.length * 100) + '%';
    for (const item of this.items) {
      const button = this.panel.querySelector(`[data-action="visit:${item.id}"]`);
      const complete = this.album.visits.includes(item.id);
      button.classList.toggle('is-collected', complete);
      button.querySelector('.cl-pet-stamp').textContent = complete ? '✓' : '○';
    }
    const nextBtn = this.panel.querySelector('[data-action="next-treasure"]');
    const hasTokens = this.props.tokens.some(token => token.visible);
    nextBtn.hidden = !hasTokens;
    this.panel.querySelector('.cl-pet-extra-actions').classList.toggle('has-three', hasTokens);
    this.refreshDoors();
  }

  save() {
    try { localStorage.setItem('cl-pet-courtyard-v1', JSON.stringify(this.album)); } catch (_) { /* Optional. */ }
  }

  close() {
    this.closeModals();
    this.closePanel();
    for (const id of this._timers || []) clearTimeout(id);
    this._timers = [];
    if (this.onDocPointerDown) document.removeEventListener('pointerdown', this.onDocPointerDown);
    if (this.onDocKeyDown) document.removeEventListener('keydown', this.onDocKeyDown, true);
    this.audio.setActive(false);
    this.save();
    this.props.clear();
    this.active = this.doorTask = this.transfer = this.perchTransfer = this.treasure = this.queued = this.trick = this.restPhase = null;
    this.onBed = false;
    this.onPerch = null;
    this.automatic = false;
    this.progress.hidden = true;
  }
}
