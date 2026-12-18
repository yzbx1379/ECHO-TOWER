/* 《回声之塔》DOM 桩冒烟测试 —— 无浏览器环境下验证 UI 装配与主循环
 * 用最小 DOM/Canvas 存根加载全部脚本，模拟点击标题→选职业→按键移动。
 * 运行： node test/dom-stub.cjs
 *       node test/dom-stub.cjs --debug      （模拟 localStorage.echoTower.debug=1）
 *       node test/dom-stub.cjs --url-debug  （模拟 URL ?debug=1）
 */
'use strict'
const path = require('path')
/* 调试开关在脚本加载期即被 main.js 读取，因此必须在 require 之前决定 */
const URL_DEBUG = process.argv.includes('--url-debug')
const STUB_DEBUG = URL_DEBUG || process.argv.includes('--debug')

/* 注册表与监听表：makeElement / documentStub 在函数体内引用，提前声明以消除前置引用告警；
 * 运行时本来就在定义之后才调用，行为不变。 */
const registry = {}
const docListeners = {}
const winListeners = {}

/* ---------------- 最小 DOM 存根 ---------------- */
function makeClassList() {
  const set = new Set()
  return {
    contains: (c) => set.has(c),
    add: (...cs) => cs.forEach((c) => set.add(c)),
    remove: (...cs) => cs.forEach((c) => set.delete(c)),
    toggle: (c) => (set.has(c) ? set.delete(c) : set.add(c)),
  }
}
let elementCount = 0
/* 焦点桩：真实浏览器里 document.activeElement 由浏览器维护，
 * 这里用模块级变量记录，供「模态框自动聚焦 / 关闭后归还焦点」等断言使用。 */
let docActive = null
function makeElement(tag) {
  const el = {
    tag,
    tagName: String(tag || 'div').toUpperCase(),
    attributes: {},
    isContentEditable: false,
    setAttribute(k, v) {
      this.attributes[k] = String(v)
    },
    getAttribute(k) {
      return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null
    },
    hasAttribute(k) {
      return Object.prototype.hasOwnProperty.call(this.attributes, k)
    },
    removeAttribute(k) {
      delete this.attributes[k]
    },
    children: [],
    style: { setProperty() {}, removeProperty() {} },
    dataset: {},
    __id: ++elementCount,
    className: '',
    innerText: '',
    textContent: '',
    classList: makeClassList(),
    parentNode: null,
    width: 300,
    height: 200,
    clientWidth: 1280,
    clientHeight: 800,
    __dpr: 1,
    listeners: {},
    _inner: '',
    get innerHTML() {
      return this._inner
    },
    set innerHTML(v) {
      this._inner = String(v)
      this.children = []
      const ids = [...this._inner.matchAll(/id="([^"]+)"/g)]
      for (const m of ids) {
        const c = makeElement('div')
        c.id = m[1]
        this.appendChild(c)
      }
      this.__cards = (this._inner.match(/class="(?:class-card|draft-card|charm-card|btn)/g) || []).length
    },
    append(...nodes) {
      nodes.forEach((n) => this.appendChild(n))
    },
    set textContent(v) {
      this._text = String(v)
      this.innerText = String(v)
    },
    get textContent() {
      return this._text ?? ''
    },
    appendChild(c) {
      c.parentNode = this
      this.children.push(c)
      if (c.id) registry[c.id] = c
      return c
    },
    removeChild(c) {
      const i = this.children.indexOf(c)
      if (i >= 0) this.children.splice(i, 1)
    },
    get firstChild() {
      return this.children[0] || null
    },
    getContext() {
      return new Proxy(
        {},
        {
          get(t, k) {
            if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => ({ addColorStop() {} })
            if (k === 'measureText') return () => ({ width: 10 })
            if (typeof k === 'string') return (...a) => undefined
            return undefined
          },
          set() {
            return true
          },
        },
      )
    },
    addEventListener(ev, fn) {
      ;(this.listeners[ev] = this.listeners[ev] || []).push(fn)
    },
    removeEventListener() {},
    click(ev) {
      const e = ev || { target: this, closest: () => this }
      if (typeof this.onclick === 'function') this.onclick(e)
      ;(this.listeners.click || []).forEach((f) => f(e))
    },
    dispatchEvent(ev) {
      ;(this.listeners[ev.type] || []).forEach((f) => f(ev))
      return true
    },
    closest(sel) {
      let n = this
      while (n) {
        if ((n.className || '').includes(sel.replace('.', ''))) return n
        n = n.parentNode
      }
      return null
    },
    querySelector(sel) {
      return findIn(this, sel)[0] || null
    },
    querySelectorAll(sel) {
      return findIn(this, sel)
    },
    focus() {
      docActive = this
    },
    blur() {
      if (docActive === this) docActive = null
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 100, height: 30 }
    },
  }
  Object.defineProperty(el, 'id', { value: '', writable: true })
  return el
}
/* 粗糙选择器：只支持 .class/#tag 匹配已创建元素 */
function matches(el, sel) {
  if (sel.startsWith('#')) return el.id === sel.slice(1)
  if (sel.startsWith('.')) {
    const cls = sel.slice(1)
    const cn = el.className || ''
    if (typeof cn === 'string' && cn.split(/\s+/).includes(cls)) return true
    if (el.classList && el.classList.contains(cls)) return true
    return false
  }
  return false
}
function hasText(el, text) {
  const hay = (el._inner || '') + (el.textContent || '') + (el.innerText || '')
  if (hay.includes(text)) return true
  for (const c of el.children) if (hasText(c, text)) return true
  return false
}
function walk(el, out) {
  out.push(el)
  for (const c of el.children) walk(c, out)
}
function findIn(root, sel) {
  const out = []
  walk(root, out)
  return out.filter((e) => matches(e, sel))
}

const documentStub = {
  get activeElement() {
    return docActive
  },
  set activeElement(v) {
    docActive = v
  },
  getElementById(id) {
    return registry[id] || null
  },
  createElement: makeElement,
  body: makeElement('body'),
  documentElement: Object.assign(makeElement('html'), {
    requestFullscreen() {
      return Promise.resolve()
    },
  }),
  fullscreenElement: null,
  addEventListener(ev, fn) {
    docListeners[ev] = fn
  },
  dispatchEvent() {
    return true
  },
}
global.addEventListener = (ev, fn) => {
  ;(winListeners[ev] = winListeners[ev] || []).push(fn)
}
global.removeEventListener = () => {}
global.dispatchEvent = () => true

/* window/global 环境 */
global.window = global
global.self = global
global.document = documentStub
try {
  global.navigator = { userAgent: 'stub' }
} catch (e) {
  /* Node22 只读 */
}
global.localStorage = {
  _d: {},
  getItem(k) {
    return this._d[k] ?? null
  },
  setItem(k, v) {
    this._d[k] = String(v)
  },
  removeItem(k) {
    delete this._d[k]
  },
}
global.location = { search: URL_DEBUG ? '?debug=1' : '' }
/* 固定中文界面：CI 的 Node 22 全局 navigator 是只读属性，上面的赋值桩不生效，
 * 宿主 navigator.language 为 en-US 会让 i18n 自动切英文，导致下面按中文文案
 * 查找「开始攀登」按钮失败（本机 zh-CN 不复现）。i18n 优先读 localStorage，
 * 预置 lang 可彻底绕过宿主语言差异，保证测试在任意 Node / OS 上确定性一致。 */
localStorage.setItem('echoTower.lang', 'zh')
if (STUB_DEBUG && !URL_DEBUG) localStorage.setItem('echoTower.debug', '1')
/* Base64 编解码：Node 16+ 已全局内置，老环境兜底 */
global.btoa = global.btoa || ((s) => Buffer.from(s, 'binary').toString('base64'))
global.atob = global.atob || ((s) => Buffer.from(s, 'base64').toString('binary'))
global.CustomEvent = class {
  constructor(type, o) {
    this.type = type
    this.detail = o && o.detail
  }
}
global.requestAnimationFrame = () => 0 // 不跑渲染循环
global.performance = { now: () => Date.now() }
let timeouts = []
global.setTimeout = (fn, ms) => {
  timeouts.push(fn)
  return timeouts.length
}
global.clearTimeout = () => {}
global.setInterval = () => 0
global.clearInterval = () => {}

/* 预置 index.html 的静态元素 */
for (const id of ['game', 'minimap', 'ui-root', 'screen-root', 'stage']) {
  const e = makeElement(id === 'game' || id === 'minimap' ? 'canvas' : 'div')
  e.id = id
  registry[id] = e
}

/* ---------------- 加载全部脚本 ---------------- */
window.EchoData = require(path.join(__dirname, '..', 'js', 'data.js'))
window.EchoGen = require(path.join(__dirname, '..', 'js', 'gen.js'))
require(path.join(__dirname, '..', 'js', 'i18n.js'))
require(path.join(__dirname, '..', 'js', 'audio.js'))
require(path.join(__dirname, '..', 'js', 'core.js'))
require(path.join(__dirname, '..', 'js', 'entities.js'))
// systems 按域拆分：mixin 必须先于 systems.js 加载
require(path.join(__dirname, '..', 'js', 'systems.move.js'))
require(path.join(__dirname, '..', 'js', 'systems.combat.js'))
require(path.join(__dirname, '..', 'js', 'systems.hazards.js'))
require(path.join(__dirname, '..', 'js', 'systems.echo.js'))
require(path.join(__dirname, '..', 'js', 'systems.progress.js'))
require(path.join(__dirname, '..', 'js', 'systems.js'))
require(path.join(__dirname, '..', 'js', 'render.js'))
require(path.join(__dirname, '..', 'js', 'ui.js'))
require(path.join(__dirname, '..', 'js', 'prefetch.js'))
// gen.worker.js 由 new Worker() 加载，不在 DOM 桩里 require（依赖 importScripts）
require(path.join(__dirname, '..', 'js', 'main.js'))

/* 触发 boot */
;(winListeners['DOMContentLoaded'] || []).forEach((f) => f())

const UI = global.window.EchoUI
const D = global.window.EchoData
let pass = 0,
  fail = 0
const ok = (c, m) => {
  if (c) {
    pass++
    console.log('✓', m)
  } else {
    fail++
    console.error('✗', m)
  }
}

ok(global.window.EchoGame && typeof global.window.EchoGame.create === 'function', 'EchoGame 已挂载')
ok(window.EchoLang.isEN() === false, 'DOM 桩固定中文界面（不受宿主 navigator.language 影响）')
ok(registry['screen-root'] && !registry['screen-root'].classList.contains('hidden'), '标题界面已显示')

/* 标题按钮存在性：title-btns 内应有 ≥4 个 .btn */
const btns = findIn(registry['screen-root'], '.btn')
ok(btns.length >= 4, `标题按钮数量 ${btns.length} ≥ 4`)

/* 点击“开始攀登” */
const startBtn = btns.find((b) => hasText(b, '开始攀登')) || btns.find((b) => hasText(b, '新的一局'))
ok(!!startBtn, '找到开始按钮')
startBtn.click()
timeouts = [] // 清掉音频延迟
const cards = findIn(registry['screen-root'], '.class-card')
ok(cards.length === 3, `职业卡片数量 ${cards.length} === 3`)

/* 选骑士开局 */
cards.find((c) => hasText(c, '守塔骑士')).click()

/* 直接构造真实游戏并驱动若干回合（绕过 rAF 主循环） */
const game = global.window.EchoGame.create({
  seed: 424242,
  floor: 1,
  classId: 'knight',
  charms: [],
  fx: {
    toast() {},
    shake() {},
    burst() {},
    floatText() {},
    sfx() {},
    hitstop() {},
    flashTile() {},
    updateHUD: () => UI.updateHUD(game),
    onMusicBiome() {},
    onMusicIntensity() {},
    onFloorStart: (lv) => UI.banner(`第 ${lv.floor} 层`, lv.biome.name),
    openDraft: (ch, r) => UI.openDraft(ch, r, (t) => game.applyTalent(t)),
    openShop: (st) => UI.openShop(st, game, () => false),
    onGameOver() {},
    onVictory() {},
  },
})
UI.updateHUD(game)
ok(!registry['hud'].classList.contains('hidden'), 'HUD 显示')
ok(registry['hud-floor'].innerText.includes('第 1 层'), `楼层显示「${registry['hud-floor'].innerText}」`)

/* 走几步 */
const acts = ['right', 'down', 'wait', 'left', 'up', 'right']
for (const a of acts) game.handleAction({ action: a, shift: false })
ok(game.turnCount >= acts.length - 3, `回合推进 turnCount=${game.turnCount}`)

/* 主动攻击：朝面向方向挥击消耗 1 回合且不移动 */
{
  const fx0 = game.player.x,
    fy0 = game.player.y,
    tc = game.turnCount
  game.player.facing = [0, 1] // 朝下
  game.actionAttack()
  ok(game.turnCount === tc + 1, `攻击消耗一回合 (${tc}→${game.turnCount})`)
  ok(game.player.x === fx0 && game.player.y === fy0, '攻击不移动')
}

/* 长按连走：模拟按下方向键 → 延迟后 takeRepeat 应吐出合成动作 */
{
  const C = global.window.EchoCore
  const fire = (code) => {
    const ev = { code, repeat: false, preventDefault() {}, shiftKey: false }
    ;(winListeners['keydown'] || []).forEach((f) => f(ev))
  }
  fire('ArrowRight')
  const immediate = C.popAction()
  ok(immediate && immediate.action === 'right', `按下立即触发一步 (${immediate && immediate.action})`)
  ok(C.takeRepeat(0) == null, '延迟期内不重复')
  const rep = C.takeRepeat(Date.now() + 10000)
  ok(rep && rep.action === 'right', `长按后自动连走 (${rep && rep.action})`)
  const up = { code: 'ArrowRight', repeat: false }
  ;(winListeners['keyup'] || []).forEach((f) => f(up))
  ok(C.takeRepeat(Date.now() + 20000) == null, '松开后停止连走')
}

/* 天赋三选一 UI 打开与选择 */
let picked = null
UI.openDraft([D.TALENTS[0], D.TALENTS[1], D.TALENTS[2]], '测试', (t) => {
  picked = t
})
const draftCards = findIn(documentStub.getElementById('modal-layer'), '.draft-card')
ok(draftCards.length === 3, `天赋卡渲染 ${draftCards.length} === 3`)
draftCards[0].click()
ok(picked != null, '天赋选择回调触发: ' + (picked && picked.name))

/* 商店 UI 渲染 */
UI.openShop(
  D.SHOP_POOL.slice(0, 4).map((it) => ({ ...it, price: 30 })),
  game,
  () => true,
)
const shopItems = findIn(documentStub.getElementById('modal-layer'), '.shop-item')
ok(shopItems.length === 4, `商店货栏渲染 ${shopItems.length} === 4`)
shopItems[0].click() // 买第一件

/* 结算画面 */
UI.gameOver(
  { floor: 7, steps: 300, kills: 12, shards: 15, dust: 20, time: 400 },
  {},
  () => {},
  () => {},
)
ok(hasText(documentStub.getElementById('modal-layer'), '塔将你留在了这里'), '失败结算文案渲染')

/* ---------------- 无障碍与键盘可用性回归 ----------------
 * 这一组锁定三件容易被回归掉的行为：
 *   1) 模态框具备 dialog 语义，且 Esc 语义按弹窗类型区分（必须抉择的不可关）；
 *   2) 表单输入与按钮原生激活不被游戏输入泵抢走；
 *   3) 触屏布局与按键由同一个判定驱动（<html class="touch-ui">）。
 */
{
  const layer = documentStub.getElementById('modal-layer')
  ok(layer.getAttribute('role') === 'dialog', '模态框具备 role=dialog')
  ok(layer.getAttribute('aria-modal') === 'true', '模态框具备 aria-modal=true')
  const endBox = layer.querySelector('.modal')
  ok(
    !!endBox && !!endBox.getAttribute('aria-label'),
    `结算弹窗有 aria-label「${endBox && endBox.getAttribute('aria-label')}」`,
  )
  ok(UI.handleModalEsc() === true && !layer.classList.contains('hidden'), '结算弹窗 Esc 被吞掉但不关闭（必须显式选择）')

  // 帮助弹窗：Esc 可关闭，并把控制权交回 onClose（旧实现会丢失暂停菜单）
  let helpBack = 0
  UI.help(() => helpBack++)
  const helpBox = layer.querySelector('.help-box')
  ok(!!helpBox, '帮助弹窗已打开')
  UI.handleModalEsc()
  ok(layer.classList.contains('hidden'), '帮助弹窗 Esc 可关闭')
  ok(helpBack === 1, `帮助弹窗关闭后回调触发 ${helpBack} 次（返回上一层）`)

  // 天赋弹窗：必须选择，Esc 不关闭
  UI.openDraft([D.TALENTS[0], D.TALENTS[1], D.TALENTS[2]], 'Esc 测试', () => {})
  UI.handleModalEsc()
  ok(!layer.classList.contains('hidden'), '天赋弹窗 Esc 不关闭（避免跳过成长）')
  findIn(layer, '.draft-card')[0].click()

  // 可编辑元素内的按键不进入输入泵
  const C = window.EchoCore
  C.clearActions()
  {
    const ta = { tagName: 'TEXTAREA', isContentEditable: false }
    let prevented = false
    const ev = {
      code: 'KeyW',
      repeat: false,
      target: ta,
      preventDefault() {
        prevented = true
      },
    }
    ;(winListeners['keydown'] || []).forEach((f) => f(ev))
    ok(C.popAction() == null && !prevented, '输入框内输入 W 不被游戏拦截（存档码可正常打字）')
  }
  // 但输入框里的 Esc 仍要能关闭弹窗（它不产生文本，是通用取消键）
  {
    const ta = { tagName: 'TEXTAREA', isContentEditable: false }
    const ev = {
      code: 'Escape',
      repeat: false,
      target: ta,
      preventDefault() {},
    }
    ;(winListeners['keydown'] || []).forEach((f) => f(ev))
    const got = C.popAction()
    ok(got && got.action === 'pause', `输入框内 Esc 仍进入暂停通道 (${got && got.action})`)
  }
  // 按钮上的空格/回车交还浏览器做原生激活
  {
    const btn = { tagName: 'BUTTON' }
    let prevented = false
    const ev = {
      code: 'Space',
      repeat: false,
      target: btn,
      preventDefault() {
        prevented = true
      },
    }
    ;(winListeners['keydown'] || []).forEach((f) => f(ev))
    ok(!prevented && C.popAction() == null, '焦点在按钮上时空格不被拦截（键盘可点按钮）')
  }
  // 游戏区域（body）上的空格仍然是「等待」
  {
    const ev = { code: 'Space', repeat: false, target: { tagName: 'BODY' }, preventDefault() {} }
    ;(winListeners['keydown'] || []).forEach((f) => f(ev))
    const got = C.popAction()
    ok(got && got.action === 'wait', `非表单上的空格仍为等待 (${got && got.action})`)
  }

  // 触屏：JS 判定结果与 <html class="touch-ui"> 及按键可见性三者一致
  {
    const coarse = UI.coarsePointer()
    const hasClass = documentStub.documentElement.classList.contains('touch-ui')
    const padHidden = documentStub.getElementById('touch-pad').classList.contains('hidden')
    ok(
      hasClass === coarse && padHidden === !coarse,
      `触屏判定一致：coarse=${coarse} / class=${hasClass} / 按键隐藏=${padHidden}`,
    )
    // 桩不解析 innerHTML 内的属性，改为对装配模板做静态断言
    const uiHtml = documentStub.getElementById('ui-root')._inner
    ok(/class="tp-up"[^>]*aria-label="向上"/.test(uiHtml), '方向键具备 aria-label（读屏可读）')
    ok(/id="touch-pad"[^>]*role="group"/.test(uiHtml), '触屏方向键为语义分组 role=group')
    ok(/id="toasts"[^>]*aria-live="polite"/.test(uiHtml), '提示条为 aria-live=polite')
    ok(/id="banner"[^>]*aria-live="polite"/.test(uiHtml), '楼层横幅为 aria-live=polite')
  }

  // 画布语义：floor start 后 aria-label 应带楼层信息
  {
    const cv = documentStub.getElementById('game')
    const label = cv.getAttribute('aria-label')
    ok(!!label && /回声之塔|Echo Tower/.test(label), `画布 aria-label 已设置：「${label}」`)
  }
}

/* 暂停菜单的声音开关：文案须反映当前状态，且中文模式下不能漏英文
 * （旧实现静音分支写死 '🔇 Sound: On'，文字还与图标矛盾） */
{
  const layer = documentStub.getElementById('modal-layer')
  UI.pauseMenu(game, { muted: true, toggleMute() {}, quit() {} })
  ok(hasText(layer, '声音：关'), '暂停菜单静音态显示「声音：关」')
  ok(!hasText(layer, 'Sound: On'), '暂停菜单静音态不含写死的英文')
  UI.pauseMenu(game, { muted: false, toggleMute() {}, quit() {} })
  ok(hasText(layer, '声音：开'), '暂停菜单非静音态显示「声音：开」')
  UI.handleModalEsc() // 收掉，避免影响后续用例
}

/* 国际化：切到英文后 toast 应自动翻译 */
window.EchoLang.set('en')
UI.toast('⚙ 机关栅栏开启了！')
{
  const box = document.getElementById('toasts')
  const last = box.children[box.children.length - 1]
  ok(last && last.innerHTML.includes('gate swung open'), `EN toast 翻译: "${last && last.innerHTML}"`)
}
window.EchoLang.set('zh')

/* 存档导入/导出往返 */
{
  const SIO = window.__echoSaveIO
  ok(SIO && typeof SIO.export === 'function' && typeof SIO.import === 'function', '存档导入/导出接口已挂载')
  // 设一个带回尘的 meta + 一局 run
  localStorage._d = {}
  localStorage.setItem(
    'echoTower.meta',
    JSON.stringify({
      v: 1,
      best: 42,
      dust: 99,
      runs: 5,
      wins: 1,
      charmsOwned: [],
      endlessUnlocked: true,
      muted: false,
    }),
  )
  localStorage.setItem(
    'echoTower.run',
    JSON.stringify({
      v: 1,
      seed: 1,
      floor: 3,
      classId: 'knight',
      charms: [],
      relicIds: [],
      gold: 0,
      dust: 0,
      bombs: 0,
      keys: 0,
      xp: 0,
      lv: 1,
      hp: 6,
      bonus: { maxHp: 0, atk: 0 },
      lastRecording: [],
      runStats: { kills: 0, stepsTotal: 0, shardsTotal: 0, startTime: 0 },
      reviveUsed: { phoenix: false, charm: false },
    }),
  )
  const code = SIO.export()
  ok(typeof code === 'string' && code.length > 20, `导出存档码 (len=${code && code.length})`)
  // 清除后导入应恢复
  localStorage.removeItem('echoTower.meta')
  localStorage.removeItem('echoTower.run')
  ok(localStorage.getItem('echoTower.meta') === null, '清除 meta 后为空')
  const imported = SIO.import(code)
  ok(imported === true, '导入返回 true')
  const m = JSON.parse(localStorage.getItem('echoTower.meta'))
  ok(
    m && m.dust === 99 && m.best === 42 && m.v === 1,
    `meta 恢复 dust=${m && m.dust} best=${m && m.best} v=${m && m.v}`,
  )
  const r = JSON.parse(localStorage.getItem('echoTower.run'))
  ok(r && r.floor === 3 && r.classId === 'knight', `run 恢复 floor=${r && r.floor} class=${r && r.classId}`)
  // 篡改码被拒
  const bad = SIO.import('!!!这不是有效存档码!!!')
  ok(bad === false, '篡改码被拒')

  /* 存档码入参校验 / 校验和 / 向后兼容（第四轮） */
  const b64 = (o) => Buffer.from(JSON.stringify(o), 'utf8').toString('base64')
  const OLD = {
    v: 1,
    meta: { v: 1, best: 3, dust: 7, runs: 1, wins: 0, charmsOwned: [], endlessUnlocked: false, muted: false },
    run: { v: 1, seed: 1, floor: 3, classId: 'knight', hp: 6 },
  }
  ok(SIO.import(b64({ ...OLD, run: {} })) === false, '空 run 被字段校验拒绝')
  ok(SIO.import(b64({ ...OLD, run: { seed: 1 } })) === false, '缺必需字段被拒')
  ok(SIO.import(b64({ ...OLD, run: { ...OLD.run, hp: -5 } })) === false, '负 HP 被拒')
  ok(SIO.import(b64({ ...OLD, run: { ...OLD.run, floor: 999999 } })) === false, '荒谬楼层被拒')
  ok(SIO.import(b64(OLD)) === true, '旧 v1 码（无 sum）向后兼容')
  const newCode = SIO.export()
  const decoded = JSON.parse(Buffer.from(newCode, 'base64').toString('utf8'))
  ok(typeof decoded.sum === 'string' && decoded.sum.length > 0, '导出码带 sum 校验和')
  const mid = Math.floor(newCode.length / 2)
  const tampered = newCode.slice(0, mid) + (newCode[mid] === 'A' ? 'B' : 'A') + newCode.slice(mid + 1)
  ok(SIO.import(tampered) === false, '带 sum 的码被篡改后拒绝')
  ok(SIO.import(b64({ ...OLD, sum: 'wrong' })) === false, 'sum 不匹配被拒')
  SIO.import(b64({ ...OLD, run: { ...OLD.run, evil: 'x' } }))
  const stored = JSON.parse(localStorage.getItem('echoTower.run'))
  ok(stored && stored.evil === undefined, '未知字段被白名单丢弃')
  ok(stored && stored.floor === 3 && stored.classId === 'knight', '合法字段完整保留')
  // 缺 meta 的存档码不应抹掉本机已有元进度
  localStorage.setItem(
    'echoTower.meta',
    JSON.stringify({
      v: 1,
      best: 88,
      dust: 123,
      runs: 0,
      wins: 0,
      charmsOwned: [],
      endlessUnlocked: false,
      muted: false,
    }),
  )
  SIO.import(b64({ v: 1, run: OLD.run }))
  const keptMeta = JSON.parse(localStorage.getItem('echoTower.meta'))
  ok(keptMeta && keptMeta.best === 88 && keptMeta.dust === 123, '缺 meta 的码不覆盖本机元进度')
}

/* 存档随机流复现：v1 新增可选 rng 字段，旧存档无该字段时保持原行为 */
{
  const A = window.EchoGame.create({ seed: 777, floor: 3, classId: 'knight' })
  for (let i = 0; i < 37; i++) A.rng()
  const snap = A.snapshot()
  ok(Number.isInteger(snap.rng), `snapshot 含可序列化 rng 状态 (${snap.rng})`)
  const expected = Array.from({ length: 12 }, () => A.rng())
  const B = window.EchoGame.create({ seed: 1, floor: 1, classId: 'ranger' })
  B.restoreFrom(snap)
  const actual = Array.from({ length: 12 }, () => B.rng())
  ok(
    expected.every((v, i) => v === actual[i]),
    '续爬后随机流逐位一致（暴击/掉落/商店可复现）',
  )
  const legacy = Object.assign({}, snap)
  delete legacy.rng
  const C2 = window.EchoGame.create({ seed: 1, floor: 1, classId: 'ranger' })
  let noThrow = true
  try {
    C2.restoreFrom(legacy)
  } catch (e) {
    noThrow = false
  }
  ok(noThrow && C2.floor === 3, '旧存档（无 rng 字段）恢复不抛错且楼层正确')
}

/* 渲染层：离屏缓存脏格消费（炸弹炸墙视觉 bug 回归保障） */
{
  const game = window.EchoGame.create({
    seed: 999,
    floor: 1,
    classId: 'knight',
    fx: {
      toast() {},
      shake() {},
      burst() {},
      floatText() {},
      sfx() {},
      hitstop() {},
      flashTile() {},
      updateHUD() {},
      onMusicBiome() {},
      onMusicIntensity() {},
      onFloorStart() {},
      openDraft() {},
      openShop() {},
      onGameOver() {},
      onVictory() {},
    },
  })
  game.player.px = game.player.x
  game.player.py = game.player.y
  const canvas = document.getElementById('game')
  const ctx = canvas.getContext('2d')
  // 第一次 render：建立离屏缓存
  window.EchoRender.render(ctx, game, canvas, 0)
  ok(game.dirtyCells.size === 0, '初始 dirtyCells 为空')
  // 模拟炸弹炸墙：标记一个脏格（走局部重绘路径）
  game.dirtyCells.add(game.idx(5, 5))
  ok(game.dirtyCells.size === 1, `标记 1 个脏格 (${game.dirtyCells.size})`)
  // 第二次 render：命中缓存，应消费脏格并清空
  window.EchoRender.render(ctx, game, canvas, 0.1)
  ok(game.dirtyCells.size === 0, `脏格已消费 (${game.dirtyCells.size} 剩余)`)
}

/* 色盲友好：门/板组号不依赖色相，且强制渲染 GATE/PLATE 分支不抛错 */
{
  const R = window.EchoRender,
    T = window.EchoGen.T
  const gm = R.groupMark
  ok(typeof gm === 'function', 'groupMark 已导出')
  const marks = [0, 1, 2, 3].map(gm)
  ok(new Set(marks).size === 4, `4 个分组的组号互不相同 (${marks.join('/')})`)
  ok(
    marks.every((m) => /^[1-4]$/.test(m)),
    '组号为 1-4 纯数字（灰度可读）',
  )
  ok(gm(0) === gm(4) && gm(2) === gm(-2), '组号按 4 取模稳定')
  const cg = window.EchoGame.create({ seed: 4242, floor: 1, classId: 'knight' })
  const L = cg.level
  const a = L.grid.findIndex((t) => t === T.FLOOR)
  const b = L.grid.findIndex((t, i) => i > a && t === T.FLOOR)
  L.grid[a] = T.GATE
  L.gates.push({ x: a % L.w, y: Math.floor(a / L.w), group: 2, open: false, charge: 0, need: 2 })
  L.grid[b] = T.PLATE
  L.plates.push({ x: b % L.w, y: Math.floor(b / L.w), group: 2 })
  cg.dirtyCells.add(a)
  cg.dirtyCells.add(b)
  R.render(registry['game'].getContext('2d'), cg, registry['game'], 0)
  ok(true, 'GATE/PLATE 组号绘制分支无异常')
}

/* 调试模式回归：flag 关闭 → 零副作用；开启 → 跳层 / 无敌 / 叠层可用 */
if (STUB_DEBUG) {
  const DBG = window.__echoDebug
  ok(!!(DBG && DBG.enabled === true), `调试 flag 生效并挂载 __echoDebug（${URL_DEBUG ? 'URL' : 'localStorage'} 通路）`)
  const f0 = DBG.state.floor
  ok(f0 >= 1, `调试 API 读到当前楼层 F${f0}`)
  ok(DBG.jump(1) === true && DBG.state.floor === f0 + 1, `跳层 +1 → F${DBG.state.floor}`)
  ok(DBG.jump(-1) === true && DBG.state.floor === f0, `跳层 -1 回到 F${DBG.state.floor}`)
  ok(DBG.toggleInvuln() === true && DBG.state.invuln === true, '开启无敌')
  ok(DBG.toggleInvuln() === false && DBG.state.invuln === false, '关闭无敌')
  /* 键盘通路：真正派发 keydown，验证 main.js 的监听确实注册 */
  const fireDebug = (code) => {
    const ev = { code, repeat: false, preventDefault() {} }
    ;(winListeners['keydown'] || []).forEach((f) => f(ev))
  }
  fireDebug('BracketRight')
  ok(DBG.state.floor === f0 + 1, `键盘 ] 跳层至 F${DBG.state.floor}`)
  fireDebug('KeyI')
  ok(DBG.state.invuln === true, '键盘 I 切换无敌')
  fireDebug('BracketLeft')
  ok(DBG.state.floor === f0, `键盘 [ 回到 F${DBG.state.floor}`)
  /* 边界：F1 不可再往下跳 */
  ok(DBG.jump(-100) === false && DBG.state.floor === 1, '跳层下限钳制在 F1')
  ok(DBG.jump(100) === true && DBG.state.floor === 100, '跳层上限钳制在 F100')
  /* 逻辑层：无敌时伤害被吞掉，关闭后正常扣血 */
  const dg = window.EchoGame.create({ seed: 7, floor: 1, classId: 'knight' })
  dg.debugInvuln = true
  const hp0 = dg.player.hp
  dg.damagePlayer(2, 'contact', null)
  ok(dg.player.hp === hp0, `无敌时 HP 不变 (${dg.player.hp})`)
  dg.debugInvuln = false
  dg.damagePlayer(1, 'water', null)
  ok(dg.player.hp === hp0 - 1, `关闭无敌后正常扣血 (${dg.player.hp})`)
  /* 渲染层：叠层函数可调用且不抛错 */
  window.EchoRender.drawDebugOverlay(registry['game'].getContext('2d'), dg, registry['game'])
  ok(true, '调试叠层绘制无异常')
} else {
  ok(typeof window.__echoDebug === 'undefined', '调试 flag 关闭时不挂载 __echoDebug')
  ok(typeof window.EchoRender.drawDebugOverlay === 'function', '调试叠层已导出但主循环不会调用')
}

/* mixin 方法名唯一性：systems.js 启动期已做冲突拒绝，这里显式核对无静默覆盖 */
{
  const names = (window.EchoSystemsParts || []).flatMap((M) =>
    Object.getOwnPropertyNames(M.prototype).filter((k) => k !== 'constructor'),
  )
  ok(
    names.length === new Set(names).size && window.EchoSystemsMethodCount === names.length,
    `mixin 方法名唯一: ${names.length} 个，无静默覆盖`,
  )
}

/* Worker 失效后状态一致性：用假 Worker + 桩计时器同步触发超时路径 */
{
  const modPath = path.join(__dirname, '..', 'js', 'prefetch.js')
  let terminated = false
  class FakeWorker {
    postMessage() {} // 永不回消息，等超时
    terminate() {
      terminated = true
    }
  }
  global.Worker = FakeWorker
  delete require.cache[require.resolve(modPath)]
  require(modPath)
  const PF = window.EchoPrefetch
  ok(PF.enabled() === true, '假 Worker 下 EchoPrefetch.enabled() 为 true')
  PF.generate(123, 1, { timeoutMs: 10 }) // 不 await：dom-stub 的 setTimeout 是收集器
  const timeoutFn = timeouts[timeouts.length - 1]
  ok(typeof timeoutFn === 'function', '超时回调已注册到桩计时器')
  timeoutFn() // 同步触发超时 → disableWorker
  ok(PF.enabled() === false && PF.stats().enabled === false, '超时后 enabled() 与 stats().enabled 一致为 false')
  ok(terminated === true, '超时后 Worker 已 terminate，不再残留实例')
  ok(PF.generateSync(123, 1).floor === 1, '失效后同步生成仍可用')
  // 恢复成「无 Worker」状态，避免影响后续断言
  delete global.Worker
  delete require.cache[require.resolve(modPath)]
  require(modPath)
}

/* 调试跳层 vs 连续爬塔的 rng 差异：锁定为设计行为，防止被误判为 bug 而改动 */
{
  const g = window.EchoGame.create({ seed: 31415, floor: 1, classId: 'knight' })
  g.nextFloor() // F1 → F2：正常流程保持连续随机流
  const continuous = g.rng.getState()
  const seededF2 = (g.seed ^ (2 * 2654435761)) >>> 0
  ok(continuous !== seededF2, 'nextFloor 保持连续随机流（不等于该层派生种子）')
  g.debugJumpFloor(3) // F2 → F5
  ok(g.rng.getState() === (g.seed ^ (5 * 2654435761)) >>> 0, '调试跳层使用目标层派生种子（可复现布局）')
  g.nextFloor()
  ok(g.rng.getState() !== (g.seed ^ (6 * 2654435761)) >>> 0, '从调试层继续爬仍走连续流')
}

/* 存储不可用（隐私模式 / 配额满）时的降级行为 */
{
  const saved = global.localStorage
  global.localStorage = {
    getItem() {
      throw new Error('blocked')
    },
    setItem() {
      throw new Error('blocked')
    },
    removeItem() {
      throw new Error('blocked')
    },
  }
  let threw = false
  try {
    window.EchoStore.set('probe', '1')
    window.EchoStore.remove('probe')
    ok(window.EchoStore.get('probe') === null, '存储全抛错时读取降级为 null')
  } catch (e) {
    threw = true
  }
  ok(!threw, '存储全抛错时 EchoStore 的 get/set/remove 均不抛异常')
  global.localStorage = saved
}

/* 静态层缓存防回归：同一页面换一局不得复用上一局地图。
 * 实测前置：biome / w/h 只由 floor 决定，不同 seed 的 F1 key 曾完全相同但 grid 不同。 */
{
  const RR = window.EchoRender
  const keyFn = RR.staticLayerKey
  const g1 = window.EchoGame.create({ seed: 111, floor: 1, classId: 'knight' })
  const g2 = window.EchoGame.create({ seed: 999, floor: 1, classId: 'knight' })
  const g3 = window.EchoGame.create({ seed: 111, floor: 1, classId: 'knight' })
  ok(typeof keyFn === 'function', 'staticLayerKey 已导出')
  ok(keyFn(g1) !== keyFn(g2), '不同 seed 的 F1 静态层 key 不同（含 seed）')
  ok(keyFn(g1) === keyFn(g3), '同 seed 同层 key 相同')
  ok(JSON.stringify(g1.level.grid) !== JSON.stringify(g2.level.grid), '前置：不同 seed 的 F1 地图确实不同')

  // render.js 里只有 ensureStaticLayer 会 createElement('canvas')，计数即重建次数
  const origCreate = documentStub.createElement
  let made = 0
  documentStub.createElement = (tag) => {
    if (tag === 'canvas') made++
    return origCreate(tag)
  }
  try {
    const cv = registry['game']
    const ctx = cv.getContext('2d')
    RR.render(ctx, g1, cv, 0)
    const n1 = made
    RR.render(ctx, g2, cv, 0) // 换 seed
    const n2 = made
    RR.render(ctx, g3, cv, 0) // 同 seed 但 level 对象不同
    const n3 = made
    ok(n2 > n1, '换 seed 渲染时静态层被重建（不再显示上一局地图）')
    ok(n3 > n2, '同 seed 换实例时按 level 身份重建')
  } finally {
    documentStub.createElement = origCreate
  }
}

console.log('—'.repeat(40))
if (fail) {
  console.error(`✗ ${fail} 项失败`)
  process.exit(1)
}
console.log(`✓ DOM 桩冒烟测试全部通过（${pass} 项）`)
