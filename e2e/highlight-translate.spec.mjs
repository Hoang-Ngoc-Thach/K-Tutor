import { expect, test } from "@playwright/test";

const LEARNER_EMAIL = process.env.TEST_LEARNER_EMAIL || "";
const LEARNER_PASSWORD = process.env.TEST_LEARNER_PASSWORD || "";

async function loginThroughUi(page, email, password) {
  await page.goto("/auth");
  await page.getByPlaceholder("name@example.com").fill(email);
  await page.getByPlaceholder("Nhập mật khẩu của bạn").fill(password);
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL((url) => !url.pathname.startsWith("/auth"));
}

test.describe("Highlight Translate & Save to Flashcard E2E", () => {
  test.skip(
    !LEARNER_EMAIL || !LEARNER_PASSWORD,
    "Set TEST_LEARNER_EMAIL and TEST_LEARNER_PASSWORD before running.",
  );

  test("Learner can highlight Korean text, translate via Gemini, and save to personal deck", async ({
    page,
  }) => {
    const deckTitle = `E2E Translate ${Date.now()}`;

    // 1. Login and create a temporary personal deck with one Korean word to highlight
    await loginThroughUi(page, LEARNER_EMAIL, LEARNER_PASSWORD);
    await page.goto("/my-flashcards");
    await page.getByRole("button", { name: "Tạo bộ thẻ mới" }).click();
    await page.getByLabel("Tên bộ thẻ").fill(deckTitle);
    await page.getByRole("button", { name: "Lưu bộ thẻ" }).click();

    const deckCard = page.locator("article", { hasText: deckTitle });
    await expect(deckCard).toBeVisible();
    await deckCard.getByRole("link", { name: "Học & quản lý" }).click();
    await page.waitForURL(/\/my-flashcards\/.+/);

    await page.getByRole("button", { name: "Thêm thẻ mới" }).click();
    await page.getByLabel("Từ tiếng Hàn").fill("감사합니다");
    await page.getByLabel("Nghĩa tiếng Việt").fill("Cảm ơn");
    await page.getByRole("button", { name: "Lưu thẻ" }).click();

    const wordHeading = page.locator("article h2", { hasText: "감사합니다" });
    await expect(wordHeading).toBeVisible();

    // 2. Programmatically highlight the Korean text and trigger mouseup
    await wordHeading.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      el.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    });

    // 3. Click floating "Dịch & Lưu" button
    const translateBtn = page.getByRole("button", { name: "Dịch & Lưu" });
    await expect(translateBtn).toBeVisible();
    await translateBtn.click();

    // 4. Verify translation popover opens and loads result from backend/Gemini
    const popover = page.getByRole("region", { name: "Tra cứu từ tiếng Hàn" });
    await expect(popover).toBeVisible();
    const saveCardBtn = popover.getByRole("button", { name: "Lưu thẻ" });
    await expect(saveCardBtn).toBeEnabled({ timeout: 20_000 });

    // 5. Save translated card to the temporary deck
    await saveCardBtn.click();
    await expect(popover.getByText("Đã lưu vào bộ thẻ!")).toBeVisible();

    // 6. Close popover and clean up temporary deck
    await page.keyboard.press("Escape");
    await expect(popover).toBeHidden();

    await page.getByRole("link", { name: "Bộ flashcard của tôi" }).click();
    await page.waitForURL("**/my-flashcards");
    await page.getByRole("button", { name: `Xóa ${deckTitle}` }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Xóa bộ thẻ" })
      .click();
    await expect(page.locator("article", { hasText: deckTitle })).toBeHidden();
  });
});
