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

test.describe("Personal Flashcards E2E", () => {
  test.skip(
    !LEARNER_EMAIL || !LEARNER_PASSWORD,
    "Set TEST_LEARNER_EMAIL and TEST_LEARNER_PASSWORD before running.",
  );

  test("Learner can create deck, add/search/study/edit/delete card, and delete deck", async ({
    page,
  }) => {
    const deckTitle = `E2E Deck ${Date.now()}`;

    await loginThroughUi(page, LEARNER_EMAIL, LEARNER_PASSWORD);
    await page.goto("/my-flashcards");
    await expect(
      page.getByRole("heading", { name: "Flashcard của tôi" }),
    ).toBeVisible();

    // 1. Create deck
    await page.getByRole("button", { name: "Tạo bộ thẻ mới" }).click();
    await page.getByLabel("Tên bộ thẻ").fill(deckTitle);
    await page.getByLabel("Mô tả").fill("Bộ thẻ kiểm thử E2E");
    await page.getByRole("button", { name: "Lưu bộ thẻ" }).click();

    const deckCard = page.locator("article", { hasText: deckTitle });
    await expect(deckCard).toBeVisible();
    await expect(deckCard.getByText("0 thẻ")).toBeVisible();

    // 2. Open deck
    await deckCard.getByRole("link", { name: "Học & quản lý" }).click();
    await page.waitForURL(/\/my-flashcards\/.+/);
    await expect(
      page.getByRole("heading", { name: deckTitle }),
    ).toBeVisible();

    // 3. Add card
    await page.getByRole("button", { name: "Thêm thẻ mới" }).click();
    await page.getByLabel("Từ tiếng Hàn").fill("안녕하세요");
    await page.getByLabel("Nghĩa tiếng Việt").fill("Xin chào");
    await page
      .getByLabel("Ví dụ (không bắt buộc)")
      .fill("안녕하세요, 만나서 반갑습니다.");
    await page.getByLabel("Ghi chú (không bắt buộc)").fill("Chào hỏi lịch sự");
    await page.getByRole("button", { name: "Lưu thẻ" }).click();

    await expect(page.getByText("1 thẻ")).toBeVisible();
    const cardItem = page.locator("article", { hasText: "안녕하세요" });
    await expect(cardItem).toBeVisible();
    await expect(cardItem.getByText("Xin chào")).toBeVisible();

    // 4. Search card
    const searchInput = page.getByPlaceholder("Tìm từ, nghĩa, ví dụ...");
    await searchInput.fill("không khớp");
    await expect(page.getByText("Không tìm thấy thẻ phù hợp.")).toBeVisible();
    await searchInput.fill("Xin chào");
    await expect(cardItem).toBeVisible();
    await searchInput.fill("");

    // 5. Study mode: flip & shuffle
    await page.getByRole("button", { name: "Học Flashcard" }).click();
    await expect(page.getByText("1 / 1")).toBeVisible();
    await expect(page.getByText("Từ tiếng Hàn")).toBeVisible();
    await expect(page.getByText("안녕하세요")).toBeVisible();

    await page.getByRole("button", { name: "Lật thẻ", exact: true }).click();
    await expect(page.getByText("Nghĩa tiếng Việt")).toBeVisible();
    await expect(page.getByText("Xin chào")).toBeVisible();

    await page.getByRole("button", { name: "Xáo trộn" }).click();
    await expect(page.getByText("1 / 1")).toBeVisible();

    // 6. Back to list, edit card
    await page.getByRole("button", { name: "Danh sách thẻ" }).click();
    await cardItem.getByRole("button", { name: "Sửa thẻ" }).click();
    await page.getByLabel("Nghĩa tiếng Việt").fill("Xin chào (đã sửa)");
    await page.getByRole("button", { name: "Lưu thẻ" }).click();
    await expect(page.getByText("Xin chào (đã sửa)")).toBeVisible();

    // 7. Delete card
    await page
      .locator("article", { hasText: "안녕하세요" })
      .getByRole("button", { name: "Xóa thẻ" })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Xóa thẻ" })
      .click();
    await expect(
      page.getByText("Bộ thẻ này chưa có thẻ nào. Hãy thêm thẻ đầu tiên!"),
    ).toBeVisible();

    // 8. Go back and delete deck
    await page.getByRole("link", { name: "Bộ flashcard của tôi" }).click();
    await page.waitForURL("**/my-flashcards");
    await page
      .getByRole("button", { name: `Xóa ${deckTitle}` })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Xóa bộ thẻ" })
      .click();
    await expect(page.locator("article", { hasText: deckTitle })).toBeHidden();
  });
});
