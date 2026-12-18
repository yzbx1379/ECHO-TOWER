/* =========================================================================
 * 《回声之塔 ECHO TOWER》 — js/ui.js
 * DOM 界面层：HUD / 提示条 / 天赋三选一 / 商店 / 暂停 / 帮助 / 结算。
 * 浏览器挂 window.EchoUI。
 * ========================================================================= */
;(function () {
  'use strict'
  const D = window.EchoData
  /* —— 国际化辅助：LANG() 取运行时，nm/ds 按当前语言取数据字段 —— */
  const LANG = () => window.EchoLang || { t: (s) => s, isEN: () => false }
  const nm = (x) => LANG().tr(x)
  const ds = (x) => LANG().tr(x, 'desc')

  let root = null,
    hudEls = {}

  function el(tag, cls, html) {
    const e = document.createElement(tag)
    if (cls) e.className = cls
    if (html != null) e.innerHTML = html
    return e
  }

  /* —— 无障碍工具：属性设置全程容错（DOM 桩 / 老浏览器缺 setAttribute 时静默跳过） —— */
  function setAttrs(node, attrs) {
    if (!node || typeof node.setAttribute !== 'function') return
    for (const k in attrs) {
      const v = attrs[k]
      try {
        if (v == null || v === '') node.removeAttribute(k)
        else node.setAttribute(k, String(v))
      } catch (e) {
        /* ignore */
      }
    }
  }

  /* 可聚焦元素：用于模态框自动聚焦与 Tab 焦点陷阱。
   * DOM 桩的 querySelectorAll 只认 .class/#id，选择器无匹配时返回 []，调用方均已容错。 */
  const FOCUS_SEL = 'button, [href], input, textarea, select, [tabindex]'
  function focusables(box) {
    if (!box || typeof box.querySelectorAll !== 'function') return []
    let list = []
    try {
      list = Array.prototype.slice.call(box.querySelectorAll(FOCUS_SEL))
    } catch (e) {
      return []
    }
    return list.filter((n) => {
      if (!n || n.disabled) return false
      try {
        if (typeof n.getAttribute === 'function' && n.getAttribute('tabindex') === '-1') return false
      } catch (e) {
        /* ignore */
      }
      return true
    })
  }

  /* 触屏判定：与 CSS 消费的同一个结果（<html class="touch-ui">）。
   * 旧实现只查 'ontouchstart' in window，与样式表的 (pointer: coarse) 是两套判断，
   * 触屏笔记本上会出现「按键显示了、布局却按桌面排」的错位。 */
  function coarsePointer() {
    try {
      if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true
    } catch (e) {
      /* ignore */
    }
    try {
      if (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) return true
    } catch (e) {
      /* ignore */
    }
    return typeof window !== 'undefined' && 'ontouchstart' in window
  }

  function init() {
    root = document.getElementById('ui-root')
    root.innerHTML = `
      <div id="hud" class="hidden">
        <div id="hud-left">
          <div id="hud-floor" class="hud-chip">第 1 层</div>
          <div id="hud-steps" class="hud-chip">步数 0</div>
          <div id="hud-shards" class="hud-chip">◆ 0/0</div>
        </div>
        <div id="hud-center">
          <div id="hud-hearts"></div>
          <div id="hud-xpbar"><div id="hud-xpfill"></div><span id="hud-lv">Lv.1</span></div>
        </div>
        <div id="hud-right">
          <div id="hud-gold" class="hud-chip">◎ 0</div>
          <div id="hud-dust" class="hud-chip">✦ 0</div>
          <div id="hud-items" class="hud-chip">💣0 ⚿0</div>
        </div>
      </div>
      <canvas id="minimap" width="180" height="120"></canvas>
      <div id="toasts" role="status" aria-live="polite" aria-atomic="false"></div>
      <div id="banner" class="hidden" role="status" aria-live="polite"></div>
      <div id="modal-layer" class="hidden"></div>
      <div id="touch-pad" class="hidden" role="group" aria-label="${LANG().t('方向控制')}">
        <button data-act="up" class="tp-up" aria-label="${LANG().t('向上')}">▲</button>
        <button data-act="left" class="tp-left" aria-label="${LANG().t('向左')}">◀</button>
        <button data-act="right" class="tp-right" aria-label="${LANG().t('向右')}">▶</button>
        <button data-act="down" class="tp-down" aria-label="${LANG().t('向下')}">▼</button>
      </div>
      <div id="action-pad" class="hidden" role="group" aria-label="${LANG().t('动作')}">
        <button data-act="attack" class="ap-main" aria-label="${LANG().t('攻击')}">⚔</button>
        <button data-act="wait" aria-label="${LANG().t('等待一回合')}">⏳</button>
        <button data-act="bomb" aria-label="${LANG().t('投掷炸弹')}">💥</button>
      </div>`
    bindTouch()
    // 点击小地图 = 打开游戏菜单（不与键盘 Esc 冲突，移动端也可用）
    const mm = document.getElementById('minimap')
    if (mm) {
      setAttrs(mm, { role: 'button', tabindex: '0', 'aria-label': LANG().t('打开游戏菜单') })
      const openMenu = () => window.dispatchEvent(new CustomEvent('echo-open-menu'))
      mm.addEventListener('click', openMenu)
      mm.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault()
          openMenu()
        }
      })
    }
  }

  function bindTouch() {
    let lastDir = null
    for (const padId of ['touch-pad', 'action-pad']) {
      const pad = document.getElementById(padId)
      if (!pad) continue
      pad.addEventListener('pointerdown', (ev) => {
        const b = ev.target.closest('button')
        if (!b) return
        const act = b.dataset.act
        window.dispatchEvent(new CustomEvent('echo-vbtn', { detail: { action: act } }))
        lastDir = ['up', 'down', 'left', 'right'].includes(act) ? act : null
      })
      const stop = () => {
        if (lastDir) window.dispatchEvent(new CustomEvent('echo-vbtn-up', { detail: { action: lastDir } }))
        lastDir = null
      }
      pad.addEventListener('pointerup', stop)
      pad.addEventListener('pointercancel', stop)
      pad.addEventListener('pointerleave', stop)
    }
    applyTouchMode(coarsePointer())
    // 混合输入设备（触屏笔记本 / 外接键鼠）切换指针类型时同步布局与按键
    try {
      if (window.matchMedia) {
        const mq = window.matchMedia('(pointer: coarse)')
        const onChange = () => applyTouchMode(coarsePointer())
        if (mq.addEventListener) mq.addEventListener('change', onChange)
        else if (mq.addListener) mq.addListener(onChange)
      }
    } catch (e) {
      /* ignore */
    }
  }

  /* 触屏 UI 单一事实源：JS 决定，CSS 通过 <html class="touch-ui"> 消费，
   * 不再出现「脚本按 ontouchstart 显示按键、样式按 pointer:coarse 排版」的分裂。 */
  function applyTouchMode(on) {
    const html = document.documentElement
    if (html && html.classList) {
      if (on) html.classList.add('touch-ui')
      else html.classList.remove('touch-ui')
    }
    for (const id of ['touch-pad', 'action-pad']) {
      const pad = document.getElementById(id)
      if (!pad || !pad.classList) continue
      if (on) pad.classList.remove('hidden')
      else pad.classList.add('hidden')
    }
  }

  /* 语言切换后重刷静态 aria 标签（模板里的标签只在 init 时写一次）。
   * 全程容错：DOM 桩没有 document.querySelectorAll 时只更新容器级标签。 */
  function refreshA11yLabels() {
    const mm = document.getElementById('minimap')
    if (mm) setAttrs(mm, { 'aria-label': LANG().t('打开游戏菜单') })
    const pad = document.getElementById('touch-pad')
    if (pad) setAttrs(pad, { 'aria-label': LANG().t('方向控制') })
    const apad = document.getElementById('action-pad')
    if (apad) setAttrs(apad, { 'aria-label': LANG().t('动作') })
    const MAP = {
      up: '向上',
      down: '向下',
      left: '向左',
      right: '向右',
      attack: '攻击',
      wait: '等待一回合',
      bomb: '投掷炸弹',
    }
    try {
      if (typeof document.querySelectorAll !== 'function') return
      const btns = document.querySelectorAll('[data-act]')
      for (let i = 0; i < btns.length; i++) {
        const b = btns[i]
        const k = b && b.dataset && b.dataset.act
        if (k && MAP[k]) setAttrs(b, { 'aria-label': LANG().t(MAP[k]) })
      }
    } catch (e) {
      /* ignore */
    }
  }

  /* ---------------- HUD ---------------- */
  function updateHUD(game) {
    if (!game) return
    document.getElementById('hud').classList.remove('hidden')
    const L = game.level
    const shardsGot = L.shards.filter((s) => s.got).length
    hudEls.floor = hudEls.floor || document.getElementById('hud-floor')
    hudEls.steps = hudEls.steps || document.getElementById('hud-steps')
    hudEls.shards = hudEls.shards || document.getElementById('hud-shards')
    hudEls.hearts = hudEls.hearts || document.getElementById('hud-hearts')
    hudEls.gold = hudEls.gold || document.getElementById('hud-gold')
    hudEls.dust = hudEls.dust || document.getElementById('hud-dust')
    hudEls.items = hudEls.items || document.getElementById('hud-items')
    hudEls.xpfill = hudEls.xpfill || document.getElementById('hud-xpfill')
    hudEls.lv = hudEls.lv || document.getElementById('hud-lv')

    hudEls.floor.textContent = LANG().isEN()
      ? `Floor ${game.floor} · ${game.level.biome.en}`
      : `第 ${game.floor} 层 · ${L.biome.name}`
    const stepsTxt = `${LANG().isEN() ? 'Steps' : '步数'} <b>${game.stepsThisFloor}</b> <span class="dim">(${LANG().isEN() ? 'par' : '最短'}≥${Math.max(50, Math.round(L.minSteps))})</span>`
    hudEls.steps.innerHTML = stepsTxt
    hudEls.shards.textContent = `◆ ${shardsGot}/${L.shards.length}`
    hudEls.gold.textContent = `◎ ${game.gold}`
    hudEls.dust.textContent = `✦ ${game.dust}`
    hudEls.items.textContent = `💣${game.bombs} ⚿${game.keys}${game.stats.unlockDash ? ' ⚡' : ''}`

    // 心（1心=2HP）
    let hh = ''
    const hearts = Math.ceil(game.player.maxHp / 2)
    for (let i = 0; i < hearts; i++) {
      const v = game.player.hp - i * 2
      hh += `<span class="heart ${v >= 2 ? 'full' : v === 1 ? 'half' : 'empty'}"></span>`
    }
    hudEls.hearts.innerHTML = hh
    // 读屏用户无法感知心形色块，补一个语义化描述
    setAttrs(hudEls.hearts, {
      role: 'img',
      'aria-label': `${LANG().isEN() ? 'HP' : '生命'} ${Math.max(0, game.player.hp)}/${game.player.maxHp}`,
    })
    const need = D.BAL.xpNeed(game.plv)
    hudEls.xpfill.style.width = `${Math.min(100, (game.xp / need) * 100)}%`
    hudEls.lv.textContent = `Lv.${game.plv}`
  }
  function hideHUD() {
    const h = document.getElementById('hud')
    if (h) h.classList.add('hidden')
  }

  /* ---------------- 提示（统一翻译咽喉点） ---------------- */
  function toast(msg) {
    msg = LANG().t(msg)
    const box = document.getElementById('toasts')
    const t = el('div', 'toast', msg)
    box.appendChild(t)
    while (box.children.length > 4) box.removeChild(box.firstChild)
    setTimeout(() => {
      t.classList.add('out')
      setTimeout(() => t.remove(), 400)
    }, 2600)
  }
  function banner(title, sub, dur) {
    const b = document.getElementById('banner')
    b.innerHTML = `<h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}`
    b.classList.remove('hidden')
    clearTimeout(banner.__t)
    banner.__t = setTimeout(() => b.classList.add('hidden'), dur || 2400)
  }

  /* ---------------- 模态框基座 ----------------
   * 语义化 + 焦点管理：
   *   · role="dialog" / aria-modal / aria-label，读屏能识别为对话框；
   *   · 打开时记住来源焦点并自动聚焦第一个可操作元素，关闭后焦点归还；
   *   · Tab 在框内循环（焦点陷阱），不会跑到底层页面；
   *   · Esc 由 opts.onEsc 决定语义；默认关闭（escCloses:false 时忽略，用于必须选择的弹窗）。
   */
  function modal(contentEl, opts) {
    opts = opts || {}
    const layer = document.getElementById('modal-layer')
    if (!layer) return () => {}
    layer.classList.remove('hidden')
    layer.innerHTML = ''
    const box = el('div', 'modal')
    if (opts.label) setAttrs(box, { 'aria-label': opts.label })
    setAttrs(layer, { role: 'dialog', 'aria-modal': 'true' })
    box.appendChild(contentEl)
    layer.appendChild(box)

    let restore = null
    try {
      restore = document.activeElement || null
    } catch (e) {
      restore = null
    }

    let closed = false
    const close = () => {
      if (closed) return
      closed = true
      layer.classList.add('hidden')
      layer.innerHTML = ''
      layer.onkeydown = null
      setAttrs(layer, { role: '', 'aria-modal': '' })
      delete layer.__esc
      delete layer.__escBlocked
      delete layer.__close
      try {
        if (restore && typeof restore.focus === 'function') restore.focus()
      } catch (e) {
        /* ignore */
      }
      restore = null
    }
    layer.__close = close
    // onEsc 收到 close 句柄，便于「关闭 + 返回上一层」这类组合语义
    layer.__esc = typeof opts.onEsc === 'function' ? () => opts.onEsc(close) : opts.escCloses === false ? null : close
    // escCloses:false 的弹窗要「吞掉 Esc 但不关闭」（如必须抉择的天赋/结算）
    layer.__escBlocked = opts.escCloses === false && typeof opts.onEsc !== 'function'

    // 焦点陷阱：Tab / Shift+Tab 在对话框内循环。
    // 用 onkeydown 赋值而非 addEventListener —— layer 元素跨弹窗复用，
    // 后者会在每次打开时累积监听器。
    layer.onkeydown = (ev) => {
      const isTab = ev.key === 'Tab' || ev.code === 'Tab'
      if (!isTab) return
      const list = focusables(box)
      if (list.length < 2) return
      const first = list[0]
      const last = list[list.length - 1]
      let active = null
      try {
        active = document.activeElement
      } catch (e) {
        active = null
      }
      if (ev.shiftKey && active === first) {
        ev.preventDefault()
        try {
          last.focus()
        } catch (e) {
          /* ignore */
        }
      } else if (!ev.shiftKey && active === last) {
        ev.preventDefault()
        try {
          first.focus()
        } catch (e) {
          /* ignore */
        }
      }
    }

    const list = focusables(box)
    const target = opts.initialFocus && opts.initialFocus.focus ? opts.initialFocus : list[0]
    if (target && typeof target.focus === 'function') {
      try {
        target.focus()
      } catch (e) {
        /* ignore */
      }
    }
    return close
  }

  /* Esc 的统一出口：由输入泵在「有模态框」时调用，返回是否已消费 */
  function handleModalEsc() {
    const layer = document.getElementById('modal-layer')
    if (!layer || layer.classList.contains('hidden')) return false
    if (typeof layer.__esc === 'function') {
      try {
        layer.__esc()
      } catch (e) {
        /* ignore */
      }
      return true
    }
    // 必须抉择的弹窗：Esc 被吞掉，但不关闭
    if (layer.__escBlocked) return true
    if (typeof layer.__close === 'function') {
      layer.__close()
      return true
    }
    return true // 无处理者时也吞掉，避免穿透成暂停菜单
  }

  /* 内容在 modal() 之后才填充时（表格/列表逐项 append），补一次聚焦。
   * 浏览器里让键盘用户一进来就有焦点；DOM 桩下 focusables 返回 []，无事发生。 */
  function focusFirst(box) {
    const list = focusables(box)
    const t = list[0]
    if (t && typeof t.focus === 'function') {
      try {
        t.focus()
      } catch (e) {
        /* ignore */
      }
    }
  }

  /* ---------------- 天赋三选一 ---------------- */
  function openDraft(choices, reason, onPick) {
    const box = el('div', 'draft-box')
    // 天赋是必须做出的选择：Esc 不关闭，避免误触导致成长被跳过
    const close = modal(box, { label: LANG().t('选择天赋'), escCloses: false })
    box.appendChild(el('h3', null, LANG().t(reason || '选择一项天赋')))
    const row = el('div', 'draft-row')
    choices.forEach((t, i) => {
      const card = el('button', 'draft-card')
      card.innerHTML = `<em>${['Ⅰ', 'Ⅱ', 'Ⅲ'][i]}</em><strong>${nm(t)}</strong><span>${ds(t)}</span>`
      card.onclick = () => {
        close()
        onPick(t)
      }
      row.appendChild(card)
    })
    box.appendChild(row)
    focusFirst(box)
  }

  /* ---------------- 商店 ---------------- */
  function openShop(stock, game, onBuy, onClose) {
    const en = LANG().isEN()
    const box = el('div', 'shop-box')
    const close = modal(box, {
      label: en ? 'Echo Shop' : '回声商店',
      onEsc: (closeFn) => {
        closeFn()
        onClose && onClose()
      },
    })
    const refresh = () => {
      box.innerHTML = `<h3>🏪 ${en ? 'Echo Shop' : '回声商店'} <span class="dim">（${en ? 'Gold' : '金币'} ◎${game.gold}）</span></h3>`
      const list = el('div', 'shop-list')
      stock.forEach((it) => {
        if (it.sold) return
        const btn = el('button', 'shop-item' + (game.gold < it.price ? ' poor' : ''))
        btn.innerHTML = `<strong>${nm(it)}</strong><span>${ds(it)}</span><b>◎${it.price}</b>`
        btn.onclick = () => {
          if (onBuy(it)) {
            it.sold = true
            refresh()
          } else window.EchoUI.toast(en ? 'Not enough gold!' : '金币不足！')
        }
        list.appendChild(btn)
      })
      const leave = el('button', 'btn ghost', LANG().isEN() ? 'Leave Shop ▶' : '离开商店 ▶')
      leave.onclick = () => {
        close()
        onClose && onClose()
      }
      box.appendChild(list)
      box.appendChild(leave)
    }
    refresh()
    focusFirst(box)
  }

  /* ---------------- 结算画面 ---------------- */
  function gameOver(sum, meta, onRetry, onTitle) {
    const en = LANG().isEN()
    const box = el('div', 'end-box')
    // 结算必须显式点「再次攀登 / 回到塔门」，Esc 不关闭
    const close = modal(box, { label: en ? 'Run Over' : '本局结束', escCloses: false })
    box.appendChild(el('h2', 'dead-title', en ? 'The Tower kept you here' : '塔将你留在了这里'))
    box.appendChild(
      el(
        'p',
        'end-sub',
        en
          ? `You reached <b>Floor ${sum.floor}</b> · ${sum.steps} steps · ${sum.kills} kills · ◆${sum.shards} shards`
          : `你抵达了 <b>第 ${sum.floor} 层</b> · 共 ${sum.steps} 步 · 击杀 ${sum.kills} · 收集碎片 ◆${sum.shards}`,
      ),
    )
    if (sum.dust > 0)
      box.appendChild(
        el(
          'p',
          'end-dust',
          en
            ? `Dust ✦+${sum.dust} brought home (spend it at Monuments)`
            : `回尘 ✦+${sum.dust} 已带回（可在【塔碑】解锁护符）`,
        ),
      )
    const row = el('div', 'btn-row')
    const again = el('button', 'btn primary', en ? 'Climb Again' : '再次攀登')
    again.onclick = () => {
      close()
      onRetry()
    }
    const home = el('button', 'btn ghost', en ? 'Back to Gate' : '回到塔门')
    home.onclick = () => {
      close()
      onTitle()
    }
    row.append(again, home)
    box.appendChild(row)
    focusFirst(box)
  }
  function victory(sum, onEndless, onTitle) {
    const en = LANG().isEN()
    const box = el('div', 'end-box win')
    const close = modal(box, { label: en ? 'Victory' : '登顶', escCloses: false })
    box.appendChild(el('h2', 'win-title', en ? '⟲ The First Echo falls silent' : '⟲ 初生回声归于寂静'))
    box.appendChild(
      el(
        'p',
        'end-sub',
        en
          ? `All 100 floors cleared! ${sum.steps} steps · ${sum.kills} kills · ${Math.floor(sum.time / 60)}m${sum.time % 60}s`
          : `100 层全部登顶！总步数 ${sum.steps} · 击杀 ${sum.kills} · 用时 ${Math.floor(sum.time / 60)}分${sum.time % 60}秒`,
      ),
    )
    box.appendChild(
      el(
        'p',
        'end-quote',
        en
          ? '\u201cThe Tower remembered your every step. Now it remembers only light.\u201d'
          : '"塔记住了你的每一步，如今，它只记得光。"',
      ),
    )
    const row = el('div', 'btn-row')
    if (onEndless) {
      const btn = el('button', 'btn primary', en ? 'Endless Mode ∞' : '进入无尽模式 ∞')
      btn.onclick = () => {
        close()
        onEndless()
      }
      row.appendChild(btn)
    }
    const home = el('button', 'btn ghost', en ? 'Triumphant Return' : '凯旋归塔')
    home.onclick = () => {
      close()
      onTitle()
    }
    row.append(home)
    box.appendChild(row)
    focusFirst(box)
  }

  /* ---------------- 暂停 / 帮助 ---------------- */
  function pauseMenu(game, opts) {
    const en = LANG().isEN()
    const box = el('div', 'pause-box')
    const close = modal(box, { label: en ? 'Paused' : '暂停' })
    box.appendChild(el('h3', null, en ? '⏸ Paused' : '⏸ 暂停'))
    const relicNames = game.relicIds.length
      ? game.relicIds
          .map((id) => {
            const r = D.RELICS.find((x) => x.id === id)
            return nm(r)
          })
          .join(en ? ', ' : '、')
      : en
        ? 'None'
        : '无'
    const info = el(
      'p',
      'dim small',
      `${en ? 'Floor' : '层数'} ${game.floor} · ${en ? 'Steps' : '步数'} ${game.runStats.stepsTotal} · ${en ? 'Kills' : '击杀'} ${game.runStats.kills}<br>` +
        `${en ? 'Relics' : '遗物'}: ${relicNames}<br>` +
        `${en ? 'Seed' : '种子'} ${game.seed}`,
    )
    box.appendChild(info)
    const row = el('div', 'btn-col')
    const mkBtn = (label, fn, cls) => {
      const b = el('button', 'btn ' + (cls || ''), label)
      b.onclick = fn
      row.appendChild(b)
    }
    mkBtn(en ? 'Resume ▶' : '继续攀爬 ▶', () => close(), 'primary')
    mkBtn(en ? '? How to Play' : '操作说明 ?', () => {
      close()
      help(() => pauseMenu(game, opts))
    })
    // 文案反映「当前状态」，与标题界面一致；旧实现这行把静音态写死成英文，
    // 且文字与图标互相矛盾（🔇 却写 Sound: On）。
    mkBtn(opts.muted ? LANG().t('🔇 声音：关') : LANG().t('🔊 声音：开'), () => {
      close()
      opts.toggleMute()
      pauseMenu(game, opts)
    })
    mkBtn(en ? '🌐 中文' : '🌐 English', () => {
      window.EchoLang.set(window.EchoLang.isEN() ? 'zh' : 'en')
      refreshA11yLabels()
      close()
      pauseMenu(game, opts)
    })
    mkBtn(
      en ? 'Abandon Run → Gate' : '放弃本局 → 塔门',
      () => {
        close()
        opts.quit()
      },
      'ghost',
    )
    box.appendChild(row)
    focusFirst(box)
  }
  function help(onClose) {
    const en = LANG().isEN()
    const box = el('div', 'help-box')
    /* 先填充内容再交给 modal()：这样自动聚焦能命中「明白了」按钮。
     * onClose 旧实现被忽略，导致从暂停菜单进入帮助后回不到暂停，现改为统一返回路径。 */
    let closeRef = null
    const back = () => {
      if (closeRef) closeRef()
      onClose && onClose()
    }
    if (en) {
      box.innerHTML = `
        <h3>❓ Climber's Guide</h3>
        <ul>
          <li><b>Arrows / WASD</b> move (turn-based, <b>hold to repeat</b>) · <b>Space</b> wait · <b>J / F</b> attack · <b>B</b> bomb · <b>Esc/P</b> pause</li>
          <li><b>Attack (J/F)</b> strikes toward your facing: no retaliation damage, cracks chests, shatters echoes. Missing still costs a turn.</li>
          <li><b>Shift+dir</b> Dash (once unlocked): lunge in a line and slam enemies.</li>
          <li><b>Q</b> Time Stop · <b>E</b> Swap/Spark · <b>R</b> Pulse (when unlocked).</li>
          <li><b>Goal:</b> collect every ◆ shard → the exit portal opens → step in (or press Space while standing on it).</li>
          <li><b>Echo:</b> your moves are replayed by a ghost next floor. Bump it and you get hurt; lure it onto spikes or smash it for dust; it can hold pressure plates too!</li>
          <li><b>Charge gates:</b> step on the matching pressure plate — the ⚡ counter tracks progress. Echoes and enemies can charge plates as well!</li>
          <li>Spikes pulse · ice slides · steam pushes · phase walls blink · lanterns light dark floors.</li>
          <li>Every 10th floor is a BOSS: light the four corner runes first, then slay the guardian.</li>
        </ul>`
    } else {
      box.innerHTML = `
        <h3>❓ 攀塔指南</h3>
        <ul>
          <li><b>方向键 / WASD</b> 移动（<b>长按可连走</b>）· <b>空格</b> 等待 · <b>J / F</b> 攻击 · <b>B</b> 炸弹 · <b>Esc/P</b> 暂停</li>
          <li><b>攻击（J/F）</b>朝面向方向挥击：命中敌人<b>不吃反伤</b>，还能劈开宝箱、击碎回声；挥空也消耗回合</li>
          <li><b>Shift+方向</b> 冲撞（解锁后）：直线冲刺撞击敌人（可击退）</li>
          <li><b>Q</b> 时停 · <b>E</b> 置换/星火弹 · <b>R</b> 脉冲（解锁后生效）</li>
          <li><b>目标：</b>收集本层所有 ◆ 回响碎片 → 出口传送门开启 → 踩上离开（站在开启的出口上按等待也可进入）</li>
          <li><b>回声：</b>每层的行动会在下一层被幽灵重演。撞它会受伤；把它引到尖刺上/用攻击与炸弹击碎得回尘；它还能替你压住机关板！</li>
          <li><b>栅栏门：</b>踩压力板充能（板上有 ⚡进度提示），充满即永久开启——回声和敌人也能帮你踩！</li>
          <li>尖刺有节奏 · 冰面会滑 · 蒸汽会推人 · 相位墙周期虚化 · 黑暗层提灯照亮四周</li>
          <li>每 10 层是 BOSS 战：先踩亮四角符文解除护盾，再击败守护者。</li>
        </ul>`
    }
    const b = el('button', 'btn primary', en ? 'Got it' : '明白了')
    box.appendChild(b)
    closeRef = modal(box, { label: en ? "Climber's Guide" : '攀塔指南', onEsc: back })
    b.onclick = back
  }

  /* ---------------- 存档导入/导出 ---------------- */
  function openSaveIO(opts) {
    const en = LANG().isEN()
    const box = el('div', 'saveio-box')
    box.appendChild(el('h3', null, en ? '💾 Save Code' : '💾 存档码'))
    box.appendChild(
      el(
        'p',
        'dim small',
        en
          ? 'Back up your dust / charms / best floor. Paste the code on another device to restore.'
          : '备份你的回尘 / 护符 / 最佳层数。在另一台设备粘贴此码即可恢复。',
      ),
    )
    const ta = el('textarea', 'saveio-code')
    ta.rows = 5
    ta.spellcheck = false
    ta.placeholder = en ? 'Paste a save code here, or click Generate below…' : '在此粘贴存档码，或点击下方「生成」…'
    box.appendChild(ta)
    const row = el('div', 'btn-row')
    const exp = el('button', 'btn', en ? '📋 Generate' : '📋 生成存档码')
    const imp = el('button', 'btn primary', en ? '⬇ Import' : '⬇ 导入')
    const backBtn = el('button', 'btn ghost', en ? '← Back' : '← 返回')
    row.append(exp, imp, backBtn)
    box.appendChild(row)

    let close = null
    const goBack = () => {
      if (close) close()
      opts.onBack && opts.onBack()
    }
    // 初始焦点落在文本框：键盘用户可直接粘贴
    close = modal(box, { label: en ? 'Save Code' : '存档码', onEsc: goBack, initialFocus: ta })

    exp.onclick = () => {
      ta.value = opts.onExport() || ''
      try {
        ta.focus()
        ta.select()
      } catch (e) {
        /* ignore */
      }
    }
    imp.onclick = () => {
      const code = (ta.value || '').trim()
      if (!code) {
        toast(en ? 'Paste a code first' : '请先粘贴存档码')
        return
      }
      if (opts.onImport(code)) goBack()
    }
    backBtn.onclick = goBack
  }

  window.EchoUI = {
    init,
    updateHUD,
    hideHUD,
    toast,
    banner,
    openDraft,
    openShop,
    gameOver,
    victory,
    pauseMenu,
    help,
    openSaveIO,
    handleModalEsc,
    coarsePointer,
    refreshA11yLabels,
    get modalOpen() {
      const l = document.getElementById('modal-layer')
      return l && !l.classList.contains('hidden')
    },
  }
})()
