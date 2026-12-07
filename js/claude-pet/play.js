import * as THREE from '../lib/pet/three.module.js';
import { RoomAudio, TRACKS } from './audio.js';

const smooth = value => value * value * value * (value * (value * 6 - 15) + 10);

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
  stall: '南街茶摊热气腾腾 · 电量 +14',
  holo: '全息门廊倒映青石板，通往深巷茶廊的赛博夜色真好看',
  alley: '走进深巷茶廊，赛博茶终端与暖灯相映成趣 · 电量 +14'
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
    this.album = { visits: [], treasures: 0, bubbles: 0 };
    try {
      const saved = JSON.parse(localStorage.getItem('cl-pet-courtyard-v1'));
      if (saved) {
        this.album.visits = [...new Set((Array.isArray(saved.visits) ? saved.visits : []).filter(id => this.items.some(item => item.id === id)))];
        for (const key of ['treasures', 'bubbles']) {
          if (Number.isFinite(saved[key])) this.album[key] = THREE.MathUtils.clamp(Math.floor(saved[key]), 0, 99999);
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
      <div class="cl-pet-tricks"><button type="button" data-action="trick:shake">握个爪</button><button type="button" data-action="trick:stretch">伸懒腰</button><button type="button" data-action="trick:watch">歪头看</button><button type="button" data-action="trick:shakeOff">抖抖雨</button></div>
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
    this.progress.innerHTML = '<span></span><button type="button" data-action="cancel-activity" aria-label="停止当前活动">×</button><div><i></i></div>';
    pet.hud.append(this.progress);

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

  toggleDoor(doorId, forceOpen, quiet = false) {
    const door = this.pet.world?.doors?.[doorId];
    if (!door) return false;
    const targetOpen = forceOpen !== undefined ? Boolean(forceOpen) : !door.isOpen;
    if (quiet) {
      door.setOpen(targetOpen);
      if (!targetOpen) door.ignoreAutoUntil = this.pet.time + 6.0;
      this.refreshDoors();
      return true;
    }
    if (targetOpen === door.isOpen && !this.doorTask) return true;
    // Have the puppy run up to the door (from whichever side it's on!) and push it open or shut with its paw!
    this.interrupt(() => {
      const pos = this.pet.cat.root.position;
      const dOut = door.approachOut ? Math.hypot(pos.x - door.approachOut.x, pos.z - door.approachOut.z) : Infinity;
      const dIn = door.approachIn ? Math.hypot(pos.x - door.approachIn.x, pos.z - door.approachIn.z) : Infinity;
      const rawApproach = (dIn < dOut ? door.approachIn : door.approachOut) || door.center;
      const approach = this.pet.navigation.nearest(rawApproach);
      this.doorTask = {
        doorId,
        door,
        targetOpen,
        approach,
        focus: door.center.clone(),
        stage: 'walk',
        start: this.pet.time,
        pushStart: 0,
        toggled: false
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

  handle(action) {
    const pet = this.pet;
    if (action.startsWith('door:')) { return this.toggleDoor(action.slice(5)); }
    if (action.startsWith('visit:')) { this.visit(action.slice(6)); return true; }
    if (action.startsWith('trick:')) {
      const pose = action.slice(6);
      if (!['shake', 'stretch', 'watch', 'shakeOff'].includes(pose)) return true;
      this.interrupt(() => {
        this.trick = pose;
        pet.setState('trick', pose === 'stretch' ? 4.8 : 3.8);
        this.closePanel();
        if (pose === 'shakeOff') {
          pet.world.spawnFootSplash(pet.cat.root.position.x, pet.cat.root.position.z, 1.15, pet.time);
        }
        pet.toast({
          shake: '把小爪交给你',
          stretch: '前爪伸一伸，尾巴摇一摇',
          watch: '咦，屋檐上好像有光呢',
          shakeOff: '哗啦啦——把身上的小雨珠全抖掉'
        }[pose]);
      });
      return true;
    }
    if (action === 'explore') {
      this.panel.hidden = !this.panel.hidden;
      pet.host.classList.toggle('cl-pet-exploring', !this.panel.hidden);
      pet.host.querySelector('[data-action="explore"]').setAttribute('aria-expanded', String(!this.panel.hidden));
      if (!this.panel.hidden) this.panel.querySelector('button').focus();
      else pet.host.querySelector('[data-action="explore"]').focus();
    } else if (action === 'cancel-activity') {
      this.interrupt(() => pet.setState('idle', 3));
    } else if (action === 'follow') {
      const next = pet.skyView ? true : !pet.followPet;
      pet.cameraDirector.follow(next);
      pet.toast(pet.followPet ? '已锁定跟随小狗 · 拖动鼠标也会紧跟着它' : '已切换自由视角');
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
      this.startHunt();
    } else if (action === 'next-treasure') {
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

  visit(id, automatic = false) {
    const item = this.items.find(entry => entry.id === id);
    if (!item) return;
    if (item.unlockAudio && !automatic && !this.audio.enabled) this.audio.setEnabled(true);
    this.interrupt(() => {
      this.active = item;
      this.startedWalking = this.pet.time;
      this.automatic = automatic;
      this.pet.target.copy(item.approach);
      this.pet.setState('visit');
      this.pet.marker.position.set(item.approach.x, item.approach.y + .025, item.approach.z);
      this.pet.marker.visible = true;
      this.pet.toast(`前往${item.detail} · ${item.label}`);
      if (!automatic) {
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

    let object = hit?.object, id, bubble, treasure, dog, command, doorId;
    while (object) {
      id ||= object.userData.activityId || object.userData.activity;
      bubble ??= object.userData.bubbleIndex ?? object.userData.bubble;
      treasure ??= object.userData.treasure;
      dog ||= object === pet.cat.root;
      command ||= object.userData.activityCommand;
      doorId ||= object.userData.doorId;
      object = object.parent;
    }

    const door = doorId ? pet.world?.doors?.[doorId] : null;
    const item = this.items.find(entry => entry.id === id);
    const label = dog
      ? '摸摸小狗'
      : door
        ? (door.isOpen ? `轻掩${door.label}` : `推开${door.label}`)
        : item?.label || (command ? '灵枢充能座' : bubble !== undefined ? '点亮祈愿流萤 +1' : treasure !== undefined ? '去拾取这盏星灯' : '');

    this.tooltip.hidden = !label || !this.panel.hidden || event.pointerType === 'touch';
    this.tooltip.textContent = label;
    this.tooltip.style.left = Math.min(innerWidth - 170, Math.max(12, event.clientX + 16)) + 'px';
    this.tooltip.style.top = Math.min(innerHeight - 44, event.clientY + 20) + 'px';
    pet.renderer.domElement.style.cursor = label ? 'pointer' : 'grab';

    if (!click) return false;
    this.tooltip.hidden = true;
    if (dog) { pet.command('pet'); return true; }
    if (door) { this.toggleDoor(doorId); return true; }
    if (command) { pet.command(command); return true; }
    if (bubble !== undefined) {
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
    if (item) { this.visit(item.id); return true; }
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
      const tCrouch = tr.enter ? .18 : .14;
      const tFlight = tr.enter ? .44 : .40;
      const tLand = .16;
      const total = tCrouch + tFlight + tLand;

      const travelYaw = Math.atan2(tr.to.x - tr.from.x, tr.to.z - tr.from.z);
      const targetYaw = tr.enter ? tr.faceYaw : travelYaw;
      const turn = Math.atan2(Math.sin(targetYaw - tr.angle), Math.cos(targetYaw - tr.angle));
      const oldAngle = pet.cat.root.rotation.y;
      pet.cat.root.rotation.y = tr.angle + turn * smooth(Math.min(1, elapsed / (tCrouch + tFlight * .85)));
      pet.turnSpeed = dt > 0 ? (pet.cat.root.rotation.y - oldAngle) / dt : 0;

      if (elapsed < tCrouch) {
        position.copy(tr.from);
        pose = elapsed < tCrouch * .30 ? 'idle' : 'crouch';
      } else if (elapsed < tCrouch + tFlight) {
        jumpProgress = THREE.MathUtils.clamp((elapsed - tCrouch) / tFlight, 0, 1);
        const hEase = jumpProgress * (1.10 - .10 * jumpProgress);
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
      // 4 crisp physical phases: align/crouch -> parabolic leap -> cushioned landing
      const tCrouch = transfer.enter ? .26 : .30;
      const tFlight = transfer.enter ? .52 : .48;
      const tLand = .22;
      const total = tCrouch + tFlight + tLand;

      const direction = Math.atan2(transfer.to.x - transfer.from.x, transfer.to.z - transfer.from.z);
      const turn = Math.atan2(Math.sin(direction - transfer.angle), Math.cos(direction - transfer.angle));
      const oldAngle = pet.cat.root.rotation.y;
      pet.cat.root.rotation.y = transfer.angle + turn * smooth(Math.min(1, elapsed / (tCrouch + .08)));
      pet.turnSpeed = dt > 0 ? (pet.cat.root.rotation.y - oldAngle) / dt : 0;

      if (elapsed < tCrouch) {
        position.copy(transfer.from);
        pose = elapsed < tCrouch * .32 ? 'idle' : 'crouch';
      } else if (elapsed < tCrouch + tFlight) {
        jumpProgress = THREE.MathUtils.clamp((elapsed - tCrouch) / tFlight, 0, 1);
        const hEase = jumpProgress * (1.12 - .12 * jumpProgress); // Crisp launch, gentle deceleration onto cushion
        position.x = THREE.MathUtils.lerp(transfer.from.x, transfer.to.x, hEase);
        position.z = THREE.MathUtils.lerp(transfer.from.z, transfer.to.z, hEase);
        const arcH = transfer.enter ? .34 : .22;
        position.y = THREE.MathUtils.lerp(transfer.from.y, transfer.to.y, jumpProgress)
          + 4 * arcH * jumpProgress * (1 - jumpProgress);
        pose = 'jump';
      } else {
        position.copy(transfer.to);
        jumpProgress = 1;
        pose = 'land';
      }

      if (elapsed >= total) {
        position.copy(transfer.to);
        this.onBed = transfer.enter;
        this.transfer = null;
        pet.pathTarget = null;
        if (this.onBed) {
          this.restPhase = this.queued ? 'wake' : 'settle';
          this.restStart = pet.time;
          this.restAngle = pet.cat.root.rotation.y;
          pet.setState(this.queued ? 'waking' : 'settling');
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
        pose = elapsed < .4 ? 'idle' : 'stretch';
        if (elapsed >= 1.15) this.beginTransfer(false);
      } else if (this.restPhase === 'settle') {
        const bed = this.items.find(item => item.id === 'bed');
        const targetYaw = .25; // Cozy diagonal curl facing south-east out of the daybed
        const turn = Math.atan2(Math.sin(targetYaw - this.restAngle), Math.cos(targetYaw - this.restAngle));
        const previous = pet.cat.root.rotation.y;
        pet.cat.root.rotation.y = this.restAngle + turn * smooth(Math.min(1, elapsed / .95));
        pet.turnSpeed = dt > 0 ? (pet.cat.root.rotation.y - previous) / dt : 0;
        pose = elapsed < 1.0 ? 'idle' : 'sleep';
        if (elapsed >= 1.85) {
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
        if ((distXZ < .30 && Math.abs(turn) < .30) || pet.time - task.start > 18) {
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
          task.door.setOpen(task.targetOpen);
          if (!task.targetOpen) task.door.ignoreAutoUntil = pet.time + 6.0;
          this.refreshDoors();
          this.audio.tone(task.targetOpen ? 523.25 : 349.23, .22, .16);
          pet.toast(task.targetOpen
            ? `小狗用前爪推开了${task.door.label}`
            : `小狗抬起小爪，把${task.door.label}轻轻掩上啦`);
        }
        if (pushElapsed >= .96) {
          this.doorTask = null;
          pet.setState('idle', 3);
          pet.cameraDirector.release();
        }
      }
    } else if (pet.state === 'trick' && this.trick) {
      handled = true;
      pose = this.trick;
      speed = pet.moveTo(null, dt, 0);
      if (pet.time >= pet.stateUntil) {
        pet.stats.affection = Math.min(100, pet.stats.affection + 2);
        this.trick = null;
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
      } else if (pet.time - this.startedWalking > 45) {
        this.interrupt(() => pet.setState('idle', 3));
        pet.toast('前路被雨雾挡住啦，换个去处逛逛吧');
      }
    } else if (pet.state === 'interact' && this.active) {
      handled = true;
      pose = this.active.pose;
      speed = this.onPerch ? 0 : pet.moveTo(null, dt, 0);
      if (this.active.id === 'puddle' && !pet.reduced && pet.time > (this.nextPuddleSplash || 0)) {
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

    this.progress.hidden = !handled;
    if (handled) {
      this.progress.querySelector('span').textContent = this.perchTransfer
        ? (this.perchTransfer.enter ? `轻盈跃上 · ${this.perchTransfer.item.label}` : '轻轻跳下来啦')
        : this.transfer
        ? (this.transfer.enter ? '轻盈跃上刺绣软榻' : '轻轻跳下软榻，马上来')
        : this.onBed
          ? (this.restPhase === 'wake' ? '醒来啦 · 伸个懒腰再出发' : this.restPhase === 'settle' ? '转个身，找最暖的位置' : '正厅暖阁甜梦中 · 点其他景物叫醒')
          : this.doorTask
            ? (this.doorTask.targetOpen ? `正在推开${this.doorTask.door.label}` : `正在轻掩${this.doorTask.door.label}`)
            : this.trick
            ? '和小狗的雨夜默契'
            : pet.state === 'treasure'
              ? '正在庭院寻星'
              : pet.state === 'visit'
                ? `前往 · ${this.active?.label}`
                : this.active?.label || '';
      this.progress.querySelector('i').style.width = (
        pet.state === 'interact' ? Math.min(100, (pet.time - this.started) / this.active.duration * 100) : 100
      ) + '%';
    }

    const isRain = pet.world.getWeather() === 'rain';
    this.audio.update(isRain || Boolean(this.onBed && this.restPhase !== 'wake'), isRain ? 1 : 0);
    this.props.setMusic(this.audio.playing);
    // Smart puppy proximity auto-open: respects ignoreAutoUntil cooldown after deliberate close!
    if (pet.world?.doors && !pet.falling) {
      for (const [id, door] of Object.entries(pet.world.doors)) {
        if (!door.isOpen && this.doorTask?.doorId !== id && pet.time >= (door.ignoreAutoUntil || 0)) {
          const dist = Math.hypot(position.x - door.center.x, position.z - door.center.z);
          if (dist < 1.48) {
            door.setOpen(true);
            this.refreshDoors();
            this.audio.tone(523.25, .2, .14);
            pet.toast(`小狗轻轻推开了${door.label}`);
          }
        }
      }
    }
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
      off: '已关闭', loading: '加载中', playing: '播放中', paused: '已暂停', error: '播放失败'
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
    this.closePanel();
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
