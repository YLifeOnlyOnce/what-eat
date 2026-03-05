import { expect, test } from '@playwright/test'

test.describe('Test group', () => {
  test('seed', async ({ page }) => {
    await page.goto('http://localhost:5175')
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByText('家庭').first()).toBeVisible()
  })
})
