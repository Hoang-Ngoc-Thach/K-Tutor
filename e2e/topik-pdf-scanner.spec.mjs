import { expect, test } from "@playwright/test";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PDF_FIXTURE = join(__dirname, "fixtures", "test-topik.pdf");

const ADMIN_EMAIL = process.env.TEST_ADMIN_EMAIL || "";
const ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD || "";

async function loginThroughUi(page, email, password) {
  await page.goto("/auth");
  await page.getByPlaceholder("name@example.com").fill(email);
  await page.getByPlaceholder("Nhập mật khẩu của bạn").fill(password);
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL((url) => !url.pathname.startsWith("/auth"));
}

test.describe("Admin TOPIK PDF Scanner E2E", () => {
  test.skip(
    !ADMIN_EMAIL || !ADMIN_PASSWORD,
    "Set TEST_ADMIN_EMAIL and TEST_ADMIN_PASSWORD before running.",
  );

  test("Admin can open PDF scanner, render PDF, scan page, crop image, and import answer PDF", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await loginThroughUi(page, ADMIN_EMAIL, ADMIN_PASSWORD);
    await page.goto("/admin/topik/new");
    await expect(
      page.getByRole("heading", { name: "Thêm đề thi TOPIK" }),
    ).toBeVisible();

    // 1. Open PDF scanner split pane
    await page.getByRole("button", { name: "Mở công cụ quét PDF" }).click();
    await expect(
      page.getByRole("heading", { name: "Công cụ quét PDF TOPIK" }),
    ).toBeVisible();

    // 2. Load sample PDF and wait for pdf.js to render page 1 / 1
    await page.getByLabel("Tệp đề thi PDF").setInputFiles(PDF_FIXTURE);
    await expect(page.getByText("1 / 1")).toBeVisible({ timeout: 15_000 });

    // 3. Scan full page via Gemini Vision OCR
    await page.getByRole("button", { name: "Quét cả trang" }).click();
    await expect(page.getByText(/Đã nhập \d+ câu từ trang hiện tại\./)).toBeVisible({
      timeout: 45_000,
    });

    // 4. Drag a region on the canvas and save as question image
    const canvas = page.locator("aside canvas");
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box.x + 20, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x + 220, box.y + 140, { steps: 10 });
    await page.mouse.up();

    await page
      .getByRole("button", { name: "Lưu vùng thành ảnh câu hỏi" })
      .click();
    await expect(
      page.getByText("Đã lưu ảnh và gắn vào câu hỏi hiện tại."),
    ).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('img[alt^="Ảnh câu hỏi "]').first()).toBeVisible();

    // 5. Import answer PDF text
    await page
      .locator("label", { hasText: "Nhập PDF đáp án" })
      .locator('input[type="file"]')
      .setInputFiles(PDF_FIXTURE);
    await expect(
      page.getByText(/Đã ghép \d+ đáp án/),
    ).toBeVisible({ timeout: 20_000 });
  });
});
