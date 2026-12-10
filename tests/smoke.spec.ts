import { test, expect } from "../playwright-fixture";

test("login page renders the access-key form", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: /authenticate/i })).toBeVisible();
});
