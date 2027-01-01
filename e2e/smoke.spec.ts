import { expect, test } from '@playwright/test';

test.describe('DrillBench E2E smoke tests', () => {
  test('opens dashboard cleanly and handles simultaneous multi-tab open without IndexedDB deadlock', async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const errors: string[] = [];

    const page1 = await context.newPage();
    page1.on('pageerror', (err) => errors.push(`p1: ${err.message}`));
    await page1.goto('/#/dashboard');
    await expect(page1.getByText('DrillBench', { exact: false }).first()).toBeVisible({ timeout: 10_000 });
    await expect(page1.getByText('正在初始化本地研习终端')).toHaveCount(0);

    // Open a second tab simultaneously in the same browser context
    const page2 = await context.newPage();
    page2.on('pageerror', (err) => errors.push(`p2: ${err.message}`));
    await page2.goto('/#/dashboard');
    await expect(page2.getByText('DrillBench', { exact: false }).first()).toBeVisible({ timeout: 10_000 });
    await expect(page2.getByText('IndexedDB', { exact: true })).toHaveCount(0);
    await expect(page2.getByText('本地数据库暂未响应')).toHaveCount(0);

    expect(errors).toEqual([]);
    await context.close();
  });

  test('runs practice flow with typography control, stylus sketch overlay, and SYNC v2.3 settings', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#/practice');
    await expect(page.getByText('顺序 / 专项 / 随机刷题')).toBeVisible({ timeout: 10_000 });

    // Verify note button removed, tag selector replaced by unit scope picker, and option focus does not carry over
    await expect(page.getByText('知识点标签')).toHaveCount(0);
    const fullCountText = await page.locator('strong.font-mono-code.text-base').first().innerText();
    await page.getByRole('button', { name: '单元范围' }).click();
    const unitPanel = page.getByTestId('practice-unit-panel');
    await expect(unitPanel).toBeVisible();
    await unitPanel.locator('button[data-unit-chip="true"]').first().click();
    const filteredCountText = await page.locator('strong.font-mono-code.text-base').first().innerText();
    expect(Number(filteredCountText)).toBeLessThan(Number(fullCountText));
    await unitPanel.getByRole('button', { name: '清空', exact: true }).click();
    await unitPanel.getByRole('button', { name: '收起', exact: true }).click();
    await expect(unitPanel).toBeHidden();

    // Start a practice session
    await page.getByRole('button', { name: /开始刷题/ }).first().click();
    await expect(page.getByRole('button', { name: '调节字号与行距' })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTitle('个人笔记 (N)')).toHaveCount(0);
    await expect(page.getByRole('button', { name: '从题库删去本题' })).toBeVisible();

    // Selecting option A, submitting to reveal result, copying Good Learning prompt, and moving to next question
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByRole('button', { name: /^A\s/ }).first().click();
    await page.getByRole('button', { name: /提交答案/ }).click();
    await expect(page.getByText('让 Gemini 深度剖析本题')).toHaveCount(0);
    const copyGLBtn = page.getByRole('button', { name: '复制 Good Learning 解析提示词' });
    await expect(copyGLBtn).toBeVisible();
    await copyGLBtn.click();
    await expect(page.getByRole('button', { name: '已复制，去 Antigravity 粘贴' })).toBeVisible();
    await expect(page.getByText(/已复制 Good Learning 提示词/)).toBeVisible();
    await expect(page.getByText('Antigravity Good Learning 提示词')).toHaveCount(0);
    const copiedPrompt = await page.evaluate(() => navigator.clipboard.readText());
    expect(copiedPrompt).toContain('good-learning skill');
    expect(copiedPrompt).toContain('【题干】');
    expect(copiedPrompt).toContain('【参考答案】');
    expect(copiedPrompt).toContain('【分析要求（按 good-learning 规范）】');

    await page.getByRole('button', { name: '下一题' }).click();
    const activeInOption = await page.evaluate(() => {
      const el = document.activeElement;
      return Boolean(el && el.closest('.touch-target-opt') && el.tagName === 'BUTTON' && el.querySelector('.q-opt-text'));
    });
    expect(activeInOption).toBe(false);

    // Quick delete modal opens and cancels cleanly
    await page.getByRole('button', { name: '从题库删去本题' }).click();
    await expect(page.getByText('确认从题库删去本题')).toBeVisible();
    await page.getByRole('button', { name: '取消', exact: true }).click();
    await expect(page.getByText('确认从题库删去本题')).toBeHidden();

    // Test Reader Typography (Aa popover -> 大号)
    await page.getByRole('button', { name: '调节字号与行距' }).click();
    await page.getByRole('button', { name: '大', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-font-scale', 'lg');
    await page.getByRole('button', { name: '调节字号与行距' }).click();

    // Test Stylus Sketch Overlay toggle & drawing
    await page.getByRole('button', { name: '手写批注' }).click();
    const sketchCanvas = page.getByLabel('手写批注层');
    await expect(sketchCanvas).toBeVisible();
    const box = await sketchCanvas.boundingBox();
    if (box) {
      await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.3, { steps: 6 });
      await page.mouse.up();
    }
    await page.getByRole('button', { name: '完成', exact: true }).click();

    // Verify Settings -> Data Management shows SYNC v2.3
    await page.getByRole('button', { name: /设置与数据备份/ }).click();
    await page.getByRole('button', { name: /数据管理/ }).click();
    await expect(page.getByText('SYNC v2.3')).toBeVisible({ timeout: 5_000 });

    expect(errors).toEqual([]);
  });

  test('shows thumb-zone bottom bar and slide-up answer sheet drawer on tablet portrait', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/#/practice');
    await expect(page.getByText('顺序 / 专项 / 随机刷题')).toBeVisible({ timeout: 10_000 });

    await page.getByRole('button', { name: /开始刷题/ }).first().click();
    const drawerTrigger = page.getByRole('button', { name: '打开答题卡抽屉' });
    await expect(drawerTrigger).toBeVisible({ timeout: 10_000 });

    // Open slide-up drawer & jump to question 2
    await drawerTrigger.click();
    const closeBtn = page.getByRole('button', { name: '关闭答题卡' });
    await expect(closeBtn).toBeVisible();
    await page.getByRole('button', { name: '2', exact: true }).last().click();
    await expect(closeBtn).toBeHidden();
    await expect(drawerTrigger).toContainText('2/');

    expect(errors).toEqual([]);
  });

  test('opens bank prune panel and supports unit pruning confirmation modal', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#/bank');
    await expect(page.getByRole('button', { name: /题库删减/ })).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: /题库删减/ }).click();
    await expect(page.getByText('题库删减管理')).toBeVisible();

    const firstUnitCheckbox = page.locator('label input[type="checkbox"]').first();
    await firstUnitCheckbox.check();
    await page.getByRole('button', { name: /删减已选单元/ }).click();
    await expect(page.getByText('确认删减已选单元')).toBeVisible();
    await page.getByRole('button', { name: '取消', exact: true }).click();
    await expect(page.getByText('确认删减已选单元')).toBeHidden();

    expect(errors).toEqual([]);
  });

  test('prunes extra old questions in the same subject when importing a trimmed bank', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#/bank');
    await expect(page.getByText('题库管理')).toBeVisible({ timeout: 10_000 });

    // Read one existing question's stem & subject via the first row export? Simpler: export JSON via UI or read sample via page
    const beforeTotalText = await page.getByText(/共 \d+ 题 · 当前筛选匹配/).innerText();
    const beforeTotal = Number(beforeTotalText.match(/共 (\d+) 题/)?.[1] ?? '0');
    expect(beforeTotal).toBeGreaterThan(2);

    // Open import modal and upload a JSON containing 1 existing question from "计算机与算法"
    await page.getByRole('main').getByRole('button', { name: '导入 PDF / 题库' }).click();
    const payload = JSON.stringify([
      {
        type: 'single',
        subject: '计算机与算法',
        chapter: '时间复杂度与排序',
        difficulty: 'easy',
        tags: ['二分查找'],
        stem: '阅读下面 Python 二分查找代码，在有序数组长度为 $n$ 时，其最坏时间复杂度和额外空间复杂度分别是：\n```python\ndef binary_search(nums: list[int], target: int) -> int:\n    left, right = 0, len(nums) - 1\n    while left <= right:\n        mid = left + (right - left) // 2\n        if nums[mid] == target:\n            return mid\n        elif nums[mid] < target:\n            left = mid + 1\n        else:\n            right = mid - 1\n    return -1\n```',
        options: [
          { key: 'A', text: '$O(n)$，$O(1)$' },
          { key: 'B', text: '$O(\\log n)$，$O(1)$' },
          { key: 'C', text: '$O(\\log n)$，$O(\\log n)$' },
          { key: 'D', text: '$O(n \\log n)$，$O(1)$' },
        ],
        answer: ['B'],
        explanation: '二分查找每轮将搜索区间折半。',
      },
    ]);

    const fileInput = page.locator('input[type="file"][accept*=".json"]');
    await fileInput.setInputFiles({
      name: 'algo_trimmed.json',
      mimeType: 'application/json',
      buffer: Buffer.from(payload, 'utf8'),
    });

    // Wait for the same-subject prune banner
    const pruneBannerLabel = page.getByText(/导入时删除同科目「计算机与算法」中不在此新题库的多余旧题/);
    await expect(pruneBannerLabel).toBeVisible({ timeout: 10_000 });
    const bannerText = await pruneBannerLabel.innerText();
    const pruneCount = Number(bannerText.match(/（(\d+) 题）/)?.[1] ?? '0');
    expect(pruneCount).toBeGreaterThan(0);

    // Expand preview list, check prune checkbox, and confirm import
    await page.getByRole('button', { name: /查看 \/ 勾选待删旧题/ }).click();
    await page.getByLabel(/导入时删除同科目「计算机与算法」/).check();
    await expect(page.getByRole('button', { name: new RegExp(`删减 ${pruneCount}`) })).toBeVisible();
    await page.getByRole('button', { name: new RegExp(`确认导入.*删减 ${pruneCount}`) }).click();

    await expect(page.getByText(/导入完成：.*删减同科目多余旧题/)).toBeVisible({ timeout: 10_000 });
    await expect(
      page.getByText(`共 ${beforeTotal - pruneCount} 题 · 当前筛选匹配`),
    ).toBeVisible({ timeout: 10_000 });

    expect(errors).toEqual([]);
  });

  test('uses unit scope selectors instead of tag selectors in recite and exam pages', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#/recite');
    await expect(page.getByText('背题 / 考前速刷模式')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('全部标签')).toHaveCount(0);

    await page.getByRole('button', { name: '单元范围' }).click();
    const recitePanel = page.getByTestId('recite-unit-panel');
    await expect(recitePanel).toBeVisible();
    await recitePanel.locator('button[data-unit-chip="true"]').first().click();
    await expect(recitePanel.getByText('已选 1 个')).toBeVisible();
    await recitePanel.getByRole('button', { name: '清空', exact: true }).click();
    await recitePanel.getByRole('button', { name: '收起', exact: true }).click();
    await expect(recitePanel).toBeHidden();

    await page.goto('/#/exam');
    await expect(page.getByText('全真模拟考试')).toBeVisible({ timeout: 10_000 });
    const scopeSelect = page.getByText('抽题范围').locator('..').locator('select');
    await expect(scopeSelect.locator('option', { hasText: '按标签抽取' })).toHaveCount(0);
    await expect(scopeSelect.locator('option', { hasText: '按单元范围抽取（支持多选）' })).toHaveCount(1);
    await scopeSelect.selectOption('chapter');
    await expect(page.getByText(/默认全部 \d+ 个单元/)).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('supports eye-care themes, full-surface option swipe, flashcards mode, and confusable concept drill', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/#/practice');
    await expect(page.getByText('顺序 / 专项 / 随机刷题')).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: /开始刷题/ }).first().click();
    await expect(page.getByRole('button', { name: '调节字号与行距' })).toBeVisible({ timeout: 10_000 });

    // R. Eye-Care Warm Paper & Warm Night themes auto-disable cyber overdrive
    await page.getByRole('button', { name: '调节字号与行距' }).click();
    await page.getByRole('button', { name: '暖纸', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'sepia');
    await expect(page.locator('html')).toHaveAttribute('data-cyber', 'off');
    await page.getByRole('button', { name: '暖夜', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'night-warm');
    await expect(page.locator('html')).toHaveAttribute('data-cyber', 'off');
    await page.getByRole('button', { name: '调节字号与行距' }).click();

    // Full-surface tablet swipe directly on Option A button advances question
    const optionA = page.getByRole('button', { name: /^A\s/ }).first();
    await expect(optionA).toBeVisible();
    await expect(page.getByRole('button', { name: '打开答题卡抽屉' })).toContainText('1/');
    await optionA.evaluate((el) => {
      const mkTouch = (x: number, y: number) =>
        new Touch({
          identifier: 1,
          target: el,
          clientX: x,
          clientY: y,
          pageX: x,
          pageY: y,
        });
      const tStart = mkTouch(340, 420);
      const tMove = mkTouch(220, 424);
      const tEnd = mkTouch(180, 426);
      el.dispatchEvent(
        new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [tStart], targetTouches: [tStart], changedTouches: [tStart] }),
      );
      el.dispatchEvent(
        new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [tMove], targetTouches: [tMove], changedTouches: [tMove] }),
      );
      el.dispatchEvent(
        new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [tEnd] }),
      );
    });
    await expect(page.getByRole('button', { name: '打开答题卡抽屉' })).toContainText('2/');

    // M. Knowledge Flashcards Mode in RecitePage
    await page.goto('/#/recite');
    await expect(page.getByRole('button', { name: '知识点卡片' })).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: '知识点卡片' }).click();
    const card = page.getByTestId('flashcard-surface');
    await expect(card).toBeVisible();
    await expect(card).toContainText('正面 · 问题');
    await card.click();
    await expect(card).toContainText('背面 · 核心要点');
    await expect(card).toContainText('核心结论 / 正确答案');
    await page.getByRole('button', { name: /记住了（标熟）/ }).click();
    await expect(page.getByText(/已标熟\s*1\s*\//)).toBeVisible();

    // P. Confusable Concept Targeted Drill in WrongBookPage
    await page.goto('/#/wrong');
    await expect(page.getByText('智能错题本')).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: /易混淆对照卡/ }).click();
    await page.getByPlaceholder(/概念 A/).fill('二分查找');
    await page.getByPlaceholder(/概念 B/).fill('顺序查找');
    await page.getByPlaceholder(/核心区分要点/).fill('有序折半 O(log n) vs 线性遍历 O(n)');
    await page.getByRole('button', { name: '保存对照卡' }).click();
    await expect(page.getByText('易混概念专项辨析训练')).toBeVisible();
    await expect(page.getByRole('button', { name: /开始易混专项练习 \([1-9]\d*\)/ })).toBeVisible();
    await page.getByRole('button', { name: /开始易混专项练习/ }).click();
    await expect(page.getByText('易混概念专项辨析')).toBeVisible({ timeout: 10_000 });

    expect(errors).toEqual([]);
  });
});
