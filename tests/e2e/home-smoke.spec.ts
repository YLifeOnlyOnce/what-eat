import { expect, test } from '@playwright/test'

test.describe('首页冒烟', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('http://localhost:5175/')  
    await page.evaluate(() => {
      const prefix = 'ew:v1:'
      const keysToRemove: string[] = []
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i)
        if (key?.startsWith(prefix)) keysToRemove.push(key)
      }
      for (const key of keysToRemove) {
        window.localStorage.removeItem(key)
      }
    })
    await page.reload()
  })

  test('首页空态到创建家庭并回显当前家庭', async ({ page }) => {
    await page.goto('http://localhost:5175/')

    await expect(page.getByText('还没有选择家庭')).toBeVisible()
    await page.getByRole('button', { name: '去选择家庭' }).first().click()
    await expect(page).toHaveURL(/\/families/)

    await page.getByRole('button', { name: '创建家庭' }).first().click()
    await page.getByRole('textbox', { name: '家庭名称' }).fill('自动化测试家庭')
    await page.getByRole('button', { name: '创建并切换' }).click()

    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByText('当前家庭：自动化测试家庭')).toBeVisible()
    await expect(page.getByText(/成员（1）/)).toBeVisible()
  })
})
