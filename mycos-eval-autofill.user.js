// ==UserScript==
// @name         MyCOS 教评自动填写助手
// @namespace    local.codex.mycos
// @version      0.1.0
// @description  在 MyCOS 教评页自动选择“同意”、填写正向评价、提交并进入下一课程/下一教师。
// @match        https://gdupt.mycospxk.com/index.html*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

/*
使用方式：
1. 登录并打开 MyCOS 教评答题页。
2. 安装到 Tampermonkey，或整段复制到浏览器 DevTools Console 执行。
3. 点击右下角“开始自动教评”。

默认策略：
- 单选题选择 value="2"，即本次页面观察到的“同意”（仅次于“非常同意”）。
- 开放评价填写正向短评。
- 正向标签优先选择“受益匪浅”。
- 多教师课程会逐个教师 tab 检查，未提交则补填提交，已提交则跳过。

边界：
- 不处理登录、验证码、账号权限、浏览器安全拦截。
- 依赖当前 MyCOS 页面的 DOM 结构；如果平台改版，需要重新核对选择器。
*/

(function () {
  'use strict';

  const CONFIG = {
    agreeValue: '2',
    comment: '课程内容充实，教师认真负责，讲解清晰，学习收获较大。',
    positiveTags: ['受益匪浅', '师生互动良好', '教学方法多样', '理论联系实际', '教书育人'],
    maxCourses: 80,
    waitMs: 700,
  };

  let running = false;
  let stopRequested = false;
  let panelLog;
  let startButton;
  let stopButton;

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const cleanText = (value) => String(value || '').replace(/\s+/g, ' ').trim();
  const compactText = (value) => cleanText(value).replace(/\s/g, '');
  const elementText = (element) => cleanText(element?.innerText || element?.textContent || element?.value || '');

  function isVisible(element, requireViewport = false) {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    const hasBox = rect.width > 0 && rect.height > 0;
    const displayed = style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
    if (!hasBox || !displayed) return false;
    if (!requireViewport) return true;
    return rect.bottom >= 0 && rect.right >= 0 && rect.top <= window.innerHeight && rect.left <= window.innerWidth;
  }

  function isDisabled(element) {
    return Boolean(element?.disabled) || element?.getAttribute('aria-disabled') === 'true';
  }

  function log(message) {
    const line = `[${new Date().toLocaleTimeString()}] ${message}`;
    console.log(line);
    if (panelLog) {
      panelLog.textContent = `${line}\n${panelLog.textContent}`.slice(0, 6000);
    }
  }

  function clickElement(element) {
    if (!element) return false;
    element.scrollIntoView({ block: 'center', inline: 'center' });
    element.click();
    return true;
  }

  function findButton(labels, { requireViewport = false } = {}) {
    const normalizedLabels = labels.map(compactText);
    return $$('button, .el-button, [role="button"], input[type="button"], input[type="submit"]')
      .filter((element) => isVisible(element, requireViewport))
      .filter((element) => !isDisabled(element))
      .find((element) => normalizedLabels.includes(compactText(elementText(element))));
  }

  function getTeacherTabs() {
    return $$('[role="tab"], .ant-tabs-tab')
      .filter((element) => isVisible(element))
      .map((element) => ({
        element,
        name: elementText(element),
        active: /active/.test(element.className || '') || element.getAttribute('aria-selected') === 'true',
      }))
      .filter((tab) => tab.name);
  }

  function getCourseName() {
    const body = cleanText(document.body.innerText);
    const match = body.match(/任务详情\s*([^距]+?)距结束/);
    return cleanText(match?.[1] || '');
  }

  function getState() {
    const radios = $$(`input[type="radio"]`);
    const buttons = $$('button, .el-button, [role="button"]').filter((element) => isVisible(element));
    return {
      url: location.href,
      course: getCourseName(),
      radioCount: radios.length,
      agreeCount: radios.filter((radio) => radio.value === CONFIG.agreeValue).length,
      checkedCount: radios.filter((radio) => radio.checked).length,
      enabledSubmit: Boolean(findButton(['提 交'])),
      submitted: buttons.some((button) => /已提交/.test(elementText(button))) || cleanText(document.body.innerText).includes('已提交'),
      tabs: getTeacherTabs().map((tab) => ({ name: tab.name, active: tab.active })),
    };
  }

  function setNativeValue(element, value) {
    const prototype = Object.getPrototypeOf(element);
    const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value');
    if (descriptor?.set) {
      descriptor.set.call(element, value);
    } else {
      element.value = value;
    }
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  }

  async function selectAgreeRadios() {
    const radios = $$(`input[type="radio"][value="${CSS.escape(CONFIG.agreeValue)}"]`).filter((radio) => !radio.disabled);
    for (const radio of radios) {
      if (!radio.checked) {
        radio.click();
        radio.dispatchEvent(new Event('change', { bubbles: true }));
        await sleep(20);
      }
    }
    return radios.length;
  }

  function fillComment() {
    const textarea = $$('textarea').find((element) => isVisible(element) && !element.disabled);
    if (!textarea) return false;
    setNativeValue(textarea, CONFIG.comment);
    return true;
  }

  async function pickPositiveTag() {
    const tag = CONFIG.positiveTags
      .map((label) => $$('span.index__card_item--tn687, span, button')
        .filter((element) => isVisible(element))
        .find((element) => elementText(element) === label))
      .find(Boolean);
    if (!tag) return '';
    clickElement(tag);
    await sleep(120);
    return elementText(tag);
  }

  async function closeResultModal() {
    for (let i = 0; i < 4; i += 1) {
      const button = findButton(['确 定', '确定', '确认', '知道了'], { requireViewport: true });
      if (!button) return false;
      clickElement(button);
      await sleep(CONFIG.waitMs);
    }
    return true;
  }

  async function fillAndSubmitCurrentPage() {
    const before = getState();
    if (!before.enabledSubmit) {
      return { submitted: false, reason: before.submitted ? 'already submitted' : 'no submit button', before };
    }

    const agreeCount = await selectAgreeRadios();
    const commentFilled = fillComment();
    const tag = await pickPositiveTag();
    await sleep(200);

    const submitButton = findButton(['提 交']);
    if (!submitButton) {
      return { submitted: false, reason: 'submit disappeared', agreeCount, commentFilled, tag };
    }

    clickElement(submitButton);
    await sleep(CONFIG.waitMs + 500);
    await closeResultModal();
    await sleep(CONFIG.waitMs);

    return {
      submitted: true,
      agreeCount,
      commentFilled,
      tag,
      after: getState(),
    };
  }

  async function processTeacherTabs() {
    const initialTabs = getTeacherTabs();
    const tabNames = [...new Set(initialTabs.map((tab) => tab.name))];

    if (tabNames.length === 0) {
      return [await fillAndSubmitCurrentPage()];
    }

    const results = [];
    for (const name of tabNames) {
      if (stopRequested) break;

      const tab = getTeacherTabs().find((item) => item.name === name);
      if (!tab) {
        results.push({ tab: name, skipped: 'tab not found' });
        continue;
      }

      clickElement(tab.element);
      await sleep(CONFIG.waitMs);

      const state = getState();
      if (state.enabledSubmit) {
        const result = await fillAndSubmitCurrentPage();
        results.push({ tab: name, ...result });
      } else {
        results.push({ tab: name, submitted: false, reason: state.submitted ? 'already submitted' : 'no editable form' });
      }
    }

    return results;
  }

  async function goNextCourse() {
    const before = getState();
    const next = findButton(['下一课程'], { requireViewport: true }) || findButton(['下一课程']);
    if (!next) return false;

    clickElement(next);
    await sleep(CONFIG.waitMs + 700);

    const confirm = findButton(['确 定', '确定', '确认'], { requireViewport: true });
    if (confirm) {
      clickElement(confirm);
      await sleep(CONFIG.waitMs);
    }

    const after = getState();
    return after.url !== before.url || after.course !== before.course || after.enabledSubmit !== before.enabledSubmit;
  }

  async function run() {
    if (running) return;
    running = true;
    stopRequested = false;
    startButton.disabled = true;
    stopButton.disabled = false;

    try {
      log('开始自动教评');

      for (let index = 0; index < CONFIG.maxCourses; index += 1) {
        if (stopRequested) break;

        const state = getState();
        log(`处理课程：${state.course || '(未知课程)'}，单选 ${state.radioCount}，教师 tab ${state.tabs.length}`);

        if (!state.radioCount && !state.enabledSubmit) {
          log('当前页面不像教评答题页，停止');
          break;
        }

        const results = await processTeacherTabs();
        const submittedCount = results.filter((result) => result.submitted).length;
        log(`本页新增提交 ${submittedCount} 项`);

        const moved = await goNextCourse();
        if (!moved) {
          const finalResults = await processTeacherTabs();
          const finalSubmittedCount = finalResults.filter((result) => result.submitted).length;
          if (finalSubmittedCount > 0) {
            log(`补交 ${finalSubmittedCount} 项后再次尝试下一课程`);
            if (await goNextCourse()) continue;
          }

          const finalState = getState();
          log('下一课程未发生变化，通常表示已到最后一项或页面不允许继续');
          break;
        }
      }

      log('自动教评流程结束');
    } catch (error) {
      console.error(error);
      log(`出错：${error?.message || error}`);
    } finally {
      running = false;
      startButton.disabled = false;
      stopButton.disabled = true;
    }
  }

  function createPanel() {
    if (document.getElementById('codex-mycos-autofill-panel')) return;

    const panel = document.createElement('div');
    panel.id = 'codex-mycos-autofill-panel';
    panel.style.cssText = [
      'position:fixed',
      'right:16px',
      'bottom:16px',
      'z-index:2147483647',
      'width:300px',
      'font:13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
      'color:#1f2937',
      'background:#fff',
      'border:1px solid #cbd5e1',
      'box-shadow:0 8px 24px rgba(15,23,42,.18)',
      'border-radius:8px',
      'padding:10px',
    ].join(';');

    const title = document.createElement('div');
    title.textContent = 'MyCOS 教评助手';
    title.style.cssText = 'font-weight:600;margin-bottom:8px';

    startButton = document.createElement('button');
    startButton.textContent = '开始自动教评';
    startButton.style.cssText = 'margin-right:8px;padding:6px 10px;border:1px solid #2563eb;background:#2563eb;color:white;border-radius:6px;cursor:pointer';
    startButton.addEventListener('click', run);

    stopButton = document.createElement('button');
    stopButton.textContent = '停止';
    stopButton.disabled = true;
    stopButton.style.cssText = 'padding:6px 10px;border:1px solid #94a3b8;background:#f8fafc;color:#334155;border-radius:6px;cursor:pointer';
    stopButton.addEventListener('click', () => {
      stopRequested = true;
      log('收到停止请求，当前步骤结束后停止');
    });

    panelLog = document.createElement('pre');
    panelLog.style.cssText = 'height:140px;overflow:auto;white-space:pre-wrap;background:#f8fafc;border:1px solid #e2e8f0;margin:10px 0 0;padding:8px;border-radius:6px';
    panelLog.textContent = '等待开始...\n';

    panel.append(title, startButton, stopButton, panelLog);
    document.body.appendChild(panel);
  }

  createPanel();
})();
