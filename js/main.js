/* =========================================================================
 * 《回声之塔 ECHO TOWER》 — js/main.js
 * 启动与主循环：标题界面 / 职业选择 / 输入泵 / 渲染循环 / 元进度。
 * ========================================================================= */
;(function () {
  'use strict'
  const D = window.EchoData,
    C = window.EchoCore,
    R = window.EchoRender,
    A = window.EchoAudio,
    UI = window.EchoUI,
    L = window.EchoLang

  let canvas, mctx, ctx
  let game = null
  let state = 'title'
  const META_KEY = 'echoTower.meta'

  /* 统一存储封装：隐私模式 / 配额满 / file:// 下 localStorage 访问会抛错。
   * 任何一处裸调用中断都会让「点开始」直接失效，故全部读写走这里；
   * 导出为 EchoStore 供测试在「存储全抛错」环境下断言降级行为。 */
  const store = (window.EchoStore = {
    get(k) {
      try {
        return localStorage.getItem(k)
      } catch (e) {
        return null
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, v)
      } catch (e) {
        /* 静默降级：本次元进度不持久化，本局仍可玩 */
      }
    },
    remove(k) {
      try {
        localStorage.removeItem(k)
      } catch (e) {
        /* ignore */
      }
    },
  })

  /* ---------------- 元进度 ---------------- */
  function loadMeta() {
    let parsed
    try {
      parsed = JSON.parse(store.get(META_KEY)) || {}
    } catch (e) {
      return defaultMeta()
    }
    // 版本迁移：旧存档无 v 视为 v1，补默认字段并回写持久化
    const m = Object.assign(defaultMeta(), parsed)
    if (!m.v) {
      m.v = 1
      saveMeta(m)
    }
    return m
  }
  function defaultMeta() {
    return { v: 1, best: 0, dust: 0, runs: 0, wins: 0, charmsOwned: [], endlessUnlocked: false, muted: false }
  }
  function saveMeta(m) {
    store.set(META_KEY, JSON.stringify(m))
  }
  let meta = loadMeta()

  /* ---------------- 调试模式开关 ----------------
   * 两种开启方式：URL ?debug=1 或 localStorage.echoTower.debug=1。
   * 关闭时不注册监听、不挂全局 API、不绘制叠层，正式玩法路径零变化。
   * 读取全程 try/catch + typeof 保护，DOM 桩 / file:// / 隐私模式都不会抛错。
   */
  const DEBUG_KEY = 'echoTower.debug'
  function debugEnabled() {
    try {
      const q = (typeof window !== 'undefined' && window.location && window.location.search) || ''
      if (/[?&]debug=1(?:&|$)/.test(q)) return true
      if (typeof localStorage !== 'undefined' && store.get(DEBUG_KEY) === '1') return true
    } catch (e) {
      /* 受限环境一律按关闭处理 */
    }
    return false
  }
  const DEBUG = debugEnabled()

  function debugJump(delta) {
    if (!game) return false
    if (!game.debugJumpFloor(delta)) return false
    C.clearActions()
    UI.updateHUD(game)
    return true
  }
  function toggleDebugInvuln() {
    if (!game) return false
    game.debugInvuln = !game.debugInvuln
    UI.toast(
      window.EchoLang.isEN()
        ? `[DEBUG] Invuln ${game.debugInvuln ? 'ON' : 'OFF'}`
        : `[DEBUG] 无敌 ${game.debugInvuln ? 'ON' : 'OFF'}`,
    )
    return game.debugInvuln
  }
  function onDebugKey(e) {
    if (e.repeat || state !== 'playing' || !game || game.over) return
    const code = e.code
    if (code !== 'BracketLeft' && code !== 'BracketRight' && code !== 'KeyI') return
    e.preventDefault()
    if (code === 'KeyI') toggleDebugInvuln()
    else debugJump(code === 'BracketRight' ? 1 : -1)
  }

  /* ---------------- 启动 ---------------- */
  function boot() {
    UI.init()
    canvas = document.getElementById('game')
    ctx = canvas.getContext('2d')
    mctx = document.getElementById('minimap').getContext('2d')
    C.setupCanvas(canvas)
    C.bindInput(canvas)
    // 画布语义：作为图像暴露给读屏，名称随楼层更新（见 setCanvasLabel）
    try {
      canvas.setAttribute('role', 'img')
      canvas.setAttribute('aria-label', L.t('回声之塔'))
    } catch (e) {
      /* DOM 桩忽略 */
    }
    if (DEBUG) {
      window.addEventListener('keydown', onDebugKey)
      window.__echoDebug = {
        enabled: true,
        jump: debugJump,
        toggleInvuln: toggleDebugInvuln,
        get state() {
          return {
            floor: game ? game.floor : null,
            seed: game ? game.seed : null,
            invuln: !!(game && game.debugInvuln),
            steps: game ? game.stepsThisFloor : null,
            opt: game && game.level ? game.level.minSteps : null,
            rec: game ? game.recording.length : null,
          }
        },
      }
    }
    A.setMuted(meta.muted)
    titleScreen()
    requestAnimationFrame(loop)
    /* PWA：注册 service worker（file:// 或沙箱不支持时静默失败） */
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {})
    }
  }

  /* ---------------- 标题 ---------------- */
  function titleScreen() {
    state = 'title'
    game = null
    UI.hideHUD()
    const en = window.EchoLang.isEN()
    const root = document.getElementById('screen-root')
    root.classList.remove('hidden')
    root.innerHTML = `
      <div class="title-wrap">
        <div class="title-echo">⟲</div>
        <h1 class="title-name">${en ? 'ECHO TOWER' : '回声之塔'}</h1>
        <p class="title-en">${en ? '回 声 之 塔' : 'E C H O · T O W E R'}</p>
        <p class="title-sub">${en ? '100 floors · every step you take will be replayed' : '100 层 · 你的每一步都会被重演'}</p>
        <div class="title-stats dim small">${
          en
            ? `Best: Floor ${meta.best} · Dust ✦${meta.dust}${meta.endlessUnlocked ? ' · Endless ∞ unlocked' : ''}`
            : `最佳纪录：第 ${meta.best} 层 · 回尘 ✦${meta.dust}${meta.endlessUnlocked ? ' · 无尽已解锁 ∞' : ''}`
        }</div>
        <div class="btn-col title-btns" id="title-btns"></div>
        <p class="dim tiny">${
          en
            ? 'Arrows/WASD move · Space wait · J/F attack · Esc pause'
            : '方向键/WASD 移动 · 空格等待 · J/F 攻击 · Esc 暂停'
        }</p>
      </div>`
    const btns = root.querySelector('#title-btns')
    const mk = (label, fn, cls) => {
      const b = document.createElement('button')
      b.className = 'btn ' + (cls || '')
      b.textContent = label
      b.onclick = () => {
        A.ensure()
        A.resume()
        A.sfx('ui')
        fn()
      }
      btns.appendChild(b)
    }
    const hasRun = !!store.get('echoTower.run')
    if (hasRun) mk(en ? '▶ Continue Climb' : '▶ 继续攀爬', continueRun, 'primary')
    mk(hasRun ? (en ? 'New Run' : '新的一局') : en ? '▶ Start Climbing' : '▶ 开始攀登', () => classSelect(), 'primary')
    mk(en ? '◈ Monuments (Dust Charms)' : '◈ 塔碑（回尘护符）', charmScreen)
    mk(en ? '? How to Play' : '? 攀塔指南', () => UI.help())
    mk(
      meta.muted ? (en ? '🔊 Sound: On' : '🔇 声音：关') : en ? '🔊 Sound: Off' : '🔊 声音：开',
      () => {
        meta.muted = !meta.muted
        A.setMuted(meta.muted)
        saveMeta(meta)
        titleScreen()
      },
      'ghost',
    )
    mk(
      en ? '🌐 中文' : '🌐 English',
      () => {
        window.EchoLang.set(window.EchoLang.isEN() ? 'zh' : 'en')
        UI.refreshA11yLabels()
        titleScreen()
      },
      'ghost',
    )
    if (document.documentElement.requestFullscreen) {
      mk(
        en ? '🖥 Fullscreen' : '🖥 全屏（横屏推荐）',
        () => {
          if (document.fullscreenElement) document.exitFullscreen()
          else document.documentElement.requestFullscreen().catch(() => {})
        },
        'ghost',
      )
    }
  }

  /* ---------------- 护符（元进度） ---------------- */
  /* ---------------- 存档导入/导出（Base64 JSON + 完整性校验） ----------------
   * 存档码是外部输入：旧版只检查 v===1 与 typeof run === 'object'，实测
   * {} / {floor:999,hp:-5} 都会被接受并写进 localStorage。现在导入前统一
   * 走字段白名单 + 范围校验；导出附带可选 sum（FNV-1a 32 位，防粘贴截断/位翻转）。
   * v 仍为 1：旧码没有 sum，导入时跳过校验和但同样走白名单，保持向后兼容。
   */
  function saveChecksum(v, meta, run) {
    const body = JSON.stringify({ v, meta, run })
    let h = 2166136261
    for (let i = 0; i < body.length; i++) {
      h ^= body.charCodeAt(i)
      h = Math.imul(h, 16777619)
    }
    return (h >>> 0).toString(36)
  }
  const finite = (v) => typeof v === 'number' && Number.isFinite(v)
  const strList = (v, max) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, max) : [])

  function sanitizeMeta(m) {
    const out = defaultMeta()
    if (!m || typeof m !== 'object' || Array.isArray(m)) return out
    const nat = (k) => (finite(m[k]) && m[k] >= 0 ? Math.floor(m[k]) : out[k])
    out.best = nat('best')
    out.dust = nat('dust')
    out.runs = nat('runs')
    out.wins = nat('wins')
    out.charmsOwned = strList(m.charmsOwned, 64)
    out.endlessUnlocked = !!m.endlessUnlocked
    out.muted = !!m.muted
    return out
  }

  /* 只保留 restoreFrom 认识的字段，杜绝任意状态注入 / 原型污染。
   * floor 允许 >100（无尽模式合法，data.js 的 endlessMul 即按 f-100 成长），
   * 只挡荒谬值；lastRecording 限长，避免超大存档码。 */
  function sanitizeRun(r) {
    if (!r || typeof r !== 'object' || Array.isArray(r)) throw new Error('run')
    if (!finite(r.seed)) throw new Error('seed')
    if (!finite(r.floor) || r.floor < 1 || r.floor > 100000) throw new Error('floor')
    if (typeof r.classId !== 'string' || !r.classId) throw new Error('classId')
    if (!finite(r.hp) || r.hp < 0 || r.hp > 10000) throw new Error('hp')
    const out = {
      v: 1,
      seed: Math.floor(r.seed),
      floor: Math.floor(r.floor),
      classId: r.classId,
      hp: r.hp,
      endless: !!r.endless,
      charms: strList(r.charms, 64),
      relicIds: strList(r.relicIds, 64),
      bonus: {
        maxHp: finite(r.bonus && r.bonus.maxHp) ? r.bonus.maxHp : 0,
        atk: finite(r.bonus && r.bonus.atk) ? r.bonus.atk : 0,
      },
    }
    for (const k of ['gold', 'dust', 'bombs', 'keys', 'xp']) out[k] = finite(r[k]) && r[k] >= 0 ? Math.floor(r[k]) : 0
    out.lv = finite(r.lv) && r.lv >= 1 ? Math.floor(r.lv) : 1
    out.runStats = {}
    for (const k of ['kills', 'goldEarned', 'dustEarned', 'stepsTotal', 'shardsTotal', 'startTime'])
      out.runStats[k] = finite(r.runStats && r.runStats[k]) ? r.runStats[k] : 0
    out.reviveUsed = {
      phoenix: !!(r.reviveUsed && r.reviveUsed.phoenix),
      charm: !!(r.reviveUsed && r.reviveUsed.charm),
    }
    out.lastRecording = Array.isArray(r.lastRecording)
      ? r.lastRecording
          .slice(0, 20000)
          .filter((c) => c && (c.t === 'w' || (c.t === 'm' && finite(c.dx) && finite(c.dy))))
      : []
    if (finite(r.rng)) out.rng = Math.floor(r.rng)
    return out
  }

  function exportSaveCode() {
    const m = sanitizeMeta(loadMeta())
    let run = null
    try {
      const raw = JSON.parse(store.get('echoTower.run'))
      if (raw) run = sanitizeRun(raw)
    } catch (e) {
      run = null
    }
    const payload = { v: 1, meta: m, run, sum: saveChecksum(1, m, run) }
    return btoa(unescape(encodeURIComponent(JSON.stringify(payload)))) // UTF-8 安全
  }
  function importSaveCode(code) {
    const en = window.EchoLang.isEN()
    try {
      const payload = JSON.parse(decodeURIComponent(escape(atob(code))))
      if (!payload || payload.v !== 1) throw new Error('version')
      // 旧 v1 码无 sum：跳过校验和，但字段白名单照常执行
      if (typeof payload.sum === 'string' && payload.sum !== saveChecksum(1, payload.meta, payload.run))
        throw new Error('checksum')
      // 只在码里确实带 meta 时覆盖；缺 meta 的码不应抹掉本机已有的元进度
      if (payload.meta && typeof payload.meta === 'object') {
        meta = sanitizeMeta(payload.meta)
        saveMeta(meta)
      }
      if (payload.run && typeof payload.run === 'object') {
        store.set('echoTower.run', JSON.stringify(sanitizeRun(payload.run)))
      }
      UI.toast(en ? '✓ Save restored' : '✓ 存档已恢复')
      return true
    } catch (e) {
      UI.toast(en ? 'Invalid save code' : '存档码无效或已损坏')
      return false
    }
  }
  /* 供自动化测试（dom-stub）直接往返验证；生产环境无副作用 */
  if (typeof window !== 'undefined') window.__echoSaveIO = { export: exportSaveCode, import: importSaveCode }

  function charmScreen() {
    state = 'charms'
    const en = window.EchoLang.isEN()
    const root = document.getElementById('screen-root')
    root.innerHTML = `<div class="title-wrap"><h1 class="title-name small">◈ ${en ? 'Monuments' : '塔碑'}</h1>
      <p class="title-sub">${en ? `Dust ✦${meta.dust} — engrave eternal charms with it` : `回尘 ✦${meta.dust} —— 用它铸刻永恒的护符`}</p><div class="charm-grid" id="charm-grid"></div>
      <button class="btn ghost" id="charm-saveio">💾 ${en ? 'Save Import / Export' : '存档导入 / 导出'}</button>
      <button class="btn ghost" id="charm-back">${en ? '← Back to Gate' : '← 返回塔门'}</button></div>`
    const grid = root.querySelector('#charm-grid')
    for (const ch of D.CHARMS) {
      const owned = meta.charmsOwned.includes(ch.id)
      const cn = L.tr(ch)
      const cd = L.tr(ch, 'desc')
      const card = document.createElement('button')
      card.className = 'charm-card' + (owned ? ' owned' : meta.dust >= ch.cost ? '' : ' locked')
      card.innerHTML = `<strong>${cn}</strong><span>${cd}</span><b>${owned ? (en ? '✓ Engraved' : '✓ 已铸刻') : `✦${ch.cost}`}</b>`
      card.onclick = () => {
        if (owned) return
        if (meta.dust < ch.cost) {
          UI.toast(en ? 'Not enough dust' : '回尘不足')
          return
        }
        meta.dust -= ch.cost
        meta.charmsOwned.push(ch.id)
        saveMeta(meta)
        A.sfx('levelup')
        charmScreen()
      }
      grid.appendChild(card)
    }
    root.querySelector('#charm-back').onclick = titleScreen
    root.querySelector('#charm-saveio').onclick = () => {
      UI.openSaveIO({ onExport: exportSaveCode, onImport: importSaveCode, onBack: charmScreen })
    }
  }

  /* ---------------- 职业选择 ---------------- */
  function classSelect() {
    state = 'classSelect'
    const en = window.EchoLang.isEN()
    const equipped = D.CHARMS.filter((c) => meta.charmsOwned.includes(c.id))
    const root = document.getElementById('screen-root')
    root.innerHTML = `<div class="title-wrap">
      <h1 class="title-name small">${en ? 'Choose Your Warden' : '选择你的守塔人'}</h1>
      ${equipped.length ? `<p class="tiny dim">${en ? 'Charms active: ' : '护符生效：'}${equipped.map((c) => L.tr(c)).join(' · ')}</p>` : ''}
      <div class="class-row" id="class-row"></div>
      <button class="btn ghost" id="cls-back">${en ? '← Back' : '← 返回'}</button></div>`
    const row = root.querySelector('#class-row')
    for (const cls of D.CLASSES) {
      const card = document.createElement('button')
      card.className = 'class-card'
      card.style.setProperty('--cc', cls.color)
      card.innerHTML = `<h3 style="color:${cls.color}">${L.tr(cls)}</h3><p class="en">${cls.en}</p><p>${L.tr(cls, 'desc')}</p>`
      card.onclick = () => startRun(cls.id)
      row.appendChild(card)
    }
    root.querySelector('#cls-back').onclick = titleScreen
  }

  /* ---------------- 画布的可访问名称 ----------------
   * Canvas 对读屏软件是不透明的，这里把「当前层 / 是否 BOSS / 目标」写进 aria-label，
   * 每层更新一次（而非每帧），成本可忽略。 */
  function setCanvasLabel(level) {
    if (!canvas || !level) return
    const en = window.EchoLang.isEN()
    const boss = D.bossOf(level.floor)
    const label = en
      ? `Echo Tower, floor ${level.floor}${boss ? `, boss ${L.tr(boss)}` : `, ${level.biome.en}`}. Collect all shards to open the exit.`
      : `回声之塔 第 ${level.floor} 层${boss ? `，BOSS「${L.tr(boss)}」` : `，${level.biome.name}`}。收集全部碎片以开启出口。`
    try {
      canvas.setAttribute('aria-label', label)
    } catch (e) {
      /* DOM 桩 / 老浏览器忽略 */
    }
  }

  /* ---------------- 开局 / 续爬 ---------------- */
  function makeFx() {
    return {
      toast: (m) => UI.toast(m),
      shake: (m) => C.camera.shake(m),
      burst: (x, y, c, n, o) => C.burst(x, y, c, n, o),
      floatText: (x, y, t, c, b) => C.floatText(x, y, t, c, b),
      sfx: (n) => A.sfx(n),
      hitstop: (d) => C.hitstop.stop(d),
      openDraft: (choices, reason) => {
        UI.openDraft(choices, reason, (t) => game.applyTalent(t))
      },
      openShop: (stock) => {
        UI.openShop(
          stock,
          game,
          (it) => game.buyItem(it),
          () => {},
        )
      },
      onFloorStart: (level) => {
        // 注意：此回调在 EchoGame.create() 构造期间就会触发，此时模块级 game 尚未赋值，
        // 必须只用 level 参数自带的信息。
        setCanvasLabel(level)
        const en = window.EchoLang.isEN()
        const fl = level.floor
        const b = D.bossOf(fl)
        if (b) {
          const bn = L.tr(b)
          UI.banner(`${en ? '⚠ Floor' : '⚠ 第'} ${fl} ${en ? '' : '层'}`, `${bn} — ${b.title}`)
        } else {
          UI.banner(en ? `Floor ${fl}` : `第 ${fl} 层`, `${level.biome.name} · ${level.biome.en}`)
        }
      },
      onMusicBiome: (b) => A.startMusic(b),
      onMusicIntensity: (v) => A.setIntensity(v),
      flashTile: () => {},
      updateHUD: () => UI.updateHUD(game),
      onGameOver: (sum) => finishRun(sum),
      onVictory: (sum) => winRun(sum),
    }
  }

  function startRun(classId) {
    store.remove('echoTower.run')
    meta.runs++
    saveMeta(meta)
    const seed = (Math.random() * 1e9) | 0
    const begin = (level) => {
      game = window.EchoGame.create({
        seed,
        floor: 1,
        classId,
        level,
        charms: meta.charmsOwned.slice(),
        fx: makeFx(),
      })
      enterPlay()
    }
    // Worker 可用（https/localhost）→ 首层异步生成；不可用（file://、DOM 桩）
    // → 完全同步开局，保持「点开始立刻可玩」的既有语义，不引入微任务时序差异。
    const PF = window.EchoPrefetch
    if (PF && PF.enabled()) PF.generate(seed, 1).then(begin, () => begin(null))
    else begin(PF ? PF.generateSync(seed, 1) : null)
  }
  function continueRun() {
    try {
      const s = JSON.parse(store.get('echoTower.run'))
      game = window.EchoGame.create({
        seed: s.seed,
        floor: s.floor,
        classId: s.classId,
        charms: s.charms || [],
        fx: makeFx(),
      })
      game.restoreFrom(s)
      enterPlay()
    } catch (e) {
      console.error(e)
      UI.toast(window.EchoLang.isEN() ? 'Corrupt save — starting a new run' : '存档损坏，开始新的一局')
      classSelect()
    }
  }
  function enterPlay() {
    state = 'playing'
    document.getElementById('screen-root').classList.add('hidden')
    setCanvasLabel(game.level)
    UI.updateHUD(game)
    A.startMusic(game.level.biome)
    const en = window.EchoLang.isEN()
    if (game.floor > 1)
      UI.banner(en ? `Floor ${game.floor}` : `第 ${game.floor} 层`, en ? game.level.biome.en : game.level.biome.name)
    else
      UI.banner(
        en ? 'Floor 1' : '第 1 层',
        en ? 'Collect all ◆ shards, then take the exit' : '收集所有 ◆ 碎片，从出口离开',
      )
    /* 进入楼层后立刻预取下一层：玩家走到出口前 Worker 通常已算完，
     * nextFloor() 保持同步语义，只是 buildLevel 会直接命中缓存。 */
    if (window.EchoPrefetch) window.EchoPrefetch.request(game.seed, game.floor + 1)
  }

  /* ---------------- 终局 ---------------- */
  function finishRun(sum) {
    state = 'over'
    meta.dust += sum.dust
    if (sum.floor > meta.best) meta.best = sum.floor
    saveMeta(meta)
    store.remove('echoTower.run')
    setTimeout(() => UI.gameOver(sum, meta, () => classSelect(), titleScreen), 700)
  }
  function winRun(sum) {
    state = 'victory'
    meta.wins++
    meta.endlessUnlocked = true
    meta.dust += sum.dust
    if (sum.floor > meta.best) meta.best = sum.floor
    saveMeta(meta)
    A.stopMusic()
    A.sfx('win')
    setTimeout(
      () =>
        UI.victory(
          sum,
          () => {
            game.endless = true
            game.over = false
            game.nextFloor()
            enterPlay()
          },
          titleScreen,
        ),
      600,
    )
  }

  /* ---------------- 暂停菜单（Esc 与 ☰ 按钮共用） ---------------- */
  function openPause() {
    A.sfx('ui')
    UI.pauseMenu(game, {
      muted: A.muted,
      toggleMute: () => {
        meta.muted = !meta.muted
        A.setMuted(meta.muted)
        saveMeta(meta)
      },
      quit: () => {
        store.remove('echoTower.run')
        finishRun(Object.assign(game.runSummary(), { dust: 0 }))
      },
    })
  }

  /* ---------------- 输入泵 ---------------- */
  function pump() {
    while (true) {
      const act = C.popAction()
      if (!act) break
      if (state !== 'playing') {
        if (act.action === 'confirm' && state === 'title') {
          /* 忽略 */
        }
        continue
      }
      if (act.action === 'pause') {
        // Esc/P：有弹窗时先关弹窗（键盘用户不必靠 Tab 找按钮），否则开关暂停菜单
        if (UI.modalOpen) UI.handleModalEsc()
        else openPause()
        continue
      }
      if (UI.modalOpen) continue
      if (act.action === 'bomb') {
        game.useBomb()
        continue
      }
      if (act.action === 'attack') {
        game.actionAttack()
        continue
      }
      if (act.action === 'skill1') {
        game.useSkill('freeze')
        continue
      }
      if (act.action === 'skill2') {
        // 游侠优先星火弹（无回声或未充能时），否则尝试置换
        const s = game.stats
        const echoAlive = game.echo && game.echo.alive && game.echo.spawned
        if (game.classId === 'ranger' && (!s.unlockSwap || !echoAlive)) game.useSkill('spark')
        else if (s.unlockSwap) game.useSkill('swap')
        else if (game.classId === 'ranger') game.useSkill('spark')
        else
          UI.toast(
            window.EchoLang.isEN()
              ? 'SWAP not unlocked yet (get it from the talent pool)'
              : '尚未解锁【置换】（天赋池中获得）',
          )
        continue
      }
      if (act.action === 'skill3') {
        game.useSkill('pulse')
        continue
      }
      game.handleAction(act)
    }
  }

  /* ---------------- 主循环 ---------------- */
  let lastT = performance.now()
  function loop(t) {
    const dt = Math.min(0.05, (t - lastT) / 1000)
    lastT = t
    pump()
    // 长按方向连走（弹窗/暂停/结束时自动停）
    if (state === 'playing' && !UI.modalOpen && game && !game.over) {
      const ra = C.takeRepeat(t)
      if (ra) game.handleAction(ra)
    }
    // 平滑动画插值（hitstop 时冻结）
    const effDt = C.hitstop.consume(dt)
    if (game && state === 'playing') {
      const k = Math.min(1, effDt * 15)
      const ents = [game.player, ...game.enemies]
      if (game.echo && game.echo.spawned) ents.push(game.echo)
      for (const be of game.bossEchoes) if (be.spawned) ents.push(be)
      for (const e of ents) {
        e.px += (e.x - e.px) * k
        e.py += (e.y - e.py) * k
        if (Math.abs(e.px - e.x) < 0.01) e.px = e.x
        if (Math.abs(e.py - e.y) < 0.01) e.py = e.y
      }
      C.updateParticles(effDt)
      C.updateFloaters(effDt)
      R.render(ctx, game, canvas, t / 1000)
      R.drawMinimap(mctx, game, document.getElementById('minimap'))
      if (DEBUG) R.drawDebugOverlay(ctx, game, canvas)
    }
    requestAnimationFrame(loop)
  }

  window.addEventListener('echo-open-menu', () => {
    if (state === 'playing' && game && !game.over && !UI.modalOpen) openPause()
  })
  /* 切到后台标签页时静音（WebAudio 不会自动停），回到前台恢复用户原本的静音设置 */
  document.addEventListener('visibilitychange', () => {
    try {
      A.setMuted(document.hidden ? true : !!meta.muted)
    } catch (e) {
      /* ignore */
    }
  })
  window.addEventListener('DOMContentLoaded', boot)
})()
