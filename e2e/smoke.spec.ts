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

    // Start a practice session
    await page.getByRole('button', { name: /开始刷题/ }).first().click();
    await expect(page.getByRole('button', { name: '调节字号与行距' })).toBeVisible({ timeout: 10_000 });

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
});
