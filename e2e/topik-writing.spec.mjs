import { expect, test } from "@playwright/test";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const IMAGE_FIXTURE =
  process.env.TEST_WRITING_IMAGE || join(__dirname, "fixtures", "test-image.png");

const LEARNER_EMAIL = process.env.TEST_LEARNER_EMAIL || "";
const LEARNER_PASSWORD = process.env.TEST_LEARNER_PASSWORD || "";
const MOCK_API = process.env.E2E_MOCK_API === "1";
const MOCK_AI = MOCK_API || process.env.E2E_MOCK_AI === "1";
const REAL_OCR = process.env.E2E_REAL_OCR === "1";

async function setupAuth(page) {
  if (MOCK_API) {
    await page.addInitScript(() => {
      window.localStorage.setItem("kt_access_token", "e2e-mock-token");
    });
    await page.route("**/api/v1/auth/me", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            id: "e2e-learner",
            email: "e2e@example.com",
            name: "Học viên E2E",
            role: "USER",
          },
        }),
      });
    });
    return;
  }

  await page.goto("/auth");
  await page.getByPlaceholder("name@example.com").fill(LEARNER_EMAIL);
  await page.getByPlaceholder("Nhập mật khẩu của bạn").fill(LEARNER_PASSWORD);
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL((url) => !url.pathname.startsWith("/auth"));
}

async function setupGradeMockIfNeeded(page) {
  if (!MOCK_AI) return;
  await page.route("**/api/v1/ai/topik/grade-writing", async (route) => {
    const body = route.request().postDataJSON();
    const maxScore = body?.questionNumber === 54 ? 50 : 30;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: {
          score: maxScore === 50 ? 41 : 25,
          maxScore,
          criteria: [
            {
              name: "Nội dung & hoàn thành nhiệm vụ",
              score: maxScore === 50 ? 17 : 11,
              maxScore: maxScore === 50 ? 20 : 12,
              commentVi: "Nêu được luận điểm chính và bám sát đề bài.",
            },
            {
              name: "Từ vựng & ngữ pháp",
              score: maxScore === 50 ? 24 : 14,
              maxScore: maxScore === 50 ? 30 : 18,
              commentVi: "Sử dụng cấu trúc câu phù hợp văn phong viết TOPIK II.",
            },
          ],
          corrections: [
            {
              original: "국20",
              corrected: "한국 20",
              explanationVi: "Nên tách rõ danh từ và số liệu để câu tự nhiên hơn.",
            },
          ],
          modelEssay: "한국 사회에서는 최근 20년간 다양한 변화가 나타났다.",
          overallFeedbackVi: "Bài viết rõ ý, cần chú ý ngắt khoảng trắng chuẩn WonGoJi.",
        },
      }),
    });
  });
}

async function setupOcrMockIfNeeded(page) {
  if (REAL_OCR) return;
  await page.route("**/api/v1/ai/topik/ocr-writing", async (route) => {
    const emptyRow = () => Array(25).fill("");
    const rows = Array.from({ length: 12 }, (_, idx) => {
      if (idx !== 0) return emptyRow();
      const first = emptyRow();
      first[0] = " ";
      first[1] = "한";
      first[2] = "국";
      first[3] = "사";
      first[4] = "회";
      return first;
    });
    const confidences = rows.map((row) => row.map((cell) => (cell.trim() ? 0.96 : 0)));
    confidences[0][3] = 0.52;

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: {
          rows,
          confidences,
          flags: [
            [
              { column: 3, low_conf: true, needs_input: false },
              { column: 5, low_conf: false, needs_input: true },
            ],
            ...Array.from({ length: 11 }, () => []),
          ],
          alignWarning: true,
          elapsedMs: 118,
        },
      }),
    });
  });
}

async function clickFourBitmapCorners(canvas) {
  await canvas.scrollIntoViewIfNeeded();
  const points = await canvas.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const cssWidth = rect.width - el.clientLeft * 2;
    const cssHeight = rect.height - el.clientTop * 2;
    const scale = Math.min(cssWidth / el.width, cssHeight / el.height);
    const renderedWidth = el.width * scale;
    const renderedHeight = el.height * scale;
    const offsetX = rect.left + el.clientLeft + (cssWidth - renderedWidth) / 2;
    const offsetY = rect.top + el.clientTop + (cssHeight - renderedHeight) / 2;
    return [
      { x: offsetX + renderedWidth * 0.15, y: offsetY + renderedHeight * 0.15 },
      { x: offsetX + renderedWidth * 0.85, y: offsetY + renderedHeight * 0.15 },
      { x: offsetX + renderedWidth * 0.85, y: offsetY + renderedHeight * 0.85 },
      { x: offsetX + renderedWidth * 0.15, y: offsetY + renderedHeight * 0.85 },
    ];
  });

  for (const pt of points) {
    await canvas.page().mouse.click(pt.x, pt.y);
  }
}

test.describe("TOPIK II Writing (53/54) & WonGoJi E2E", () => {
  test.skip(
    !MOCK_API && (!LEARNER_EMAIL || !LEARNER_PASSWORD),
    "Set E2E_MOCK_API=1 or provide TEST_LEARNER_EMAIL and TEST_LEARNER_PASSWORD before running.",
  );

  test("Mode 1: WonGoJi rules, draft row resizing, and AI grading", async ({ page }) => {
    await setupAuth(page);
    await setupGradeMockIfNeeded(page);

    await page.goto("/");
    await page.getByRole("link", { name: "Luyện viết 53/54" }).click();
    await page.waitForURL("**/topik/writing");
    await expect(
      page.getByRole("heading", { name: "Luyện viết câu 53/54" }),
    ).toBeVisible();

    // 1. Prevent leading space at col 0 when not indented
    const cell0 = page.getByLabel("Dòng 1, ô 1");
    await cell0.fill(" ");
    await expect(cell0).toHaveValue("");

    // 2. Indent row 1, type character, then replace while keeping indent prefix
    await page.getByTitle("Thụt đầu dòng").first().click();
    await expect(cell0).toHaveValue(" ");
    await cell0.fill(" 한");
    await expect(cell0).toHaveValue(" 한");
    await cell0.fill(" 국");
    await expect(cell0).toHaveValue(" 국");

    // 3. Two-digit number in a single cell
    const cell1 = page.getByLabel("Dòng 1, ô 2");
    await cell1.fill("20");
    await expect(cell1).toHaveValue("20");

    // 4. Expand draft rows in direct mode without losing content
    await page.getByRole("button", { name: "+4 dòng" }).click();
    await expect(page.getByText("Số dòng bài viết: 16")).toBeVisible();
    await expect(cell0).toHaveValue(" 국");

    // 5. Switch to Question 54, add content at row 16, test shrink confirm (cancel then accept)
    await page.getByLabel("Câu hỏi").selectOption("54");
    await page.getByLabel("Dòng 16, ô 1").fill("끝");

    page.once("dialog", (dialog) => dialog.dismiss());
    await page.locator("#draft-row-count").selectOption("12");
    await expect(page.getByText("Số dòng bài viết: 16")).toBeVisible();
    await expect(page.getByLabel("Dòng 16, ô 1")).toHaveValue("끝");

    page.once("dialog", (dialog) => dialog.accept());
    await page.locator("#draft-row-count").selectOption("12");
    await expect(page.getByText("Số dòng bài viết: 12")).toBeVisible();

    // 6. Submit for AI grading and verify result
    await page.getByRole("button", { name: "Nộp bài chấm điểm AI" }).click();
    await expect(page.getByText("Điểm AI")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("/ 50")).toBeVisible();
    await expect(page.getByText("Nhận xét chung")).toBeVisible();
    await expect(page.getByText("Bài tham khảo")).toBeVisible();

    // 7. Editing matrix invalidates previous grading result
    await page.getByLabel("Dòng 1, ô 3").fill("인");
    await expect(page.getByText("Điểm AI")).toBeHidden();
  });

  test("Mode 2: Upload image, rotate/mark 4 corners, OCR overwrite confirm, edit flagged cell, and grade", async ({
    page,
  }) => {
    await setupAuth(page);
    await setupOcrMockIfNeeded(page);
    await setupGradeMockIfNeeded(page);

    await page.goto("/topik/writing");
    await expect(
      page.getByRole("heading", { name: "Luyện viết câu 53/54" }),
    ).toBeVisible();

    // Enter a draft first to verify OCR row-count separation and overwrite confirmation
    await page.getByLabel("Dòng 1, ô 1").fill("초");

    await page.getByRole("button", { name: "Tải ảnh viết tay" }).click();
    await page.getByLabel("Ảnh bài viết tay").setInputFiles(IMAGE_FIXTURE);

    const canvas = page.locator("canvas");
    await expect(canvas).toBeVisible();

    // Changing OCR row count must NOT resize or wipe the live draft
    await page.getByLabel("Số dòng", { exact: true }).selectOption("16");
    await expect(page.getByText("Số dòng bài viết: 12")).toBeVisible();
    await expect(page.getByLabel("Dòng 1, ô 1")).toHaveValue("초");

    // Mark 4 corners, then rotate 90° and verify corners reset to 0/4
    await clickFourBitmapCorners(canvas);
    await expect(page.getByText("Đã chọn 4/4 góc theo thứ tự TL, TR, BR, BL")).toBeVisible();
    await page.getByRole("button", { name: "Xoay 90°" }).click();
    await expect(page.getByText("Đã chọn 0/4 góc theo thứ tự TL, TR, BR, BL")).toBeVisible();

    // Mark 4 corners again and run OCR
    await clickFourBitmapCorners(canvas);
    await expect(page.getByText("Đã chọn 4/4 góc theo thứ tự TL, TR, BR, BL")).toBeVisible();

    // Decline overwrite first -> draft remains intact
    page.once("dialog", (dialog) => dialog.dismiss());
    await page.getByRole("button", { name: "Nhận diện chữ viết tay" }).click();
    await expect(page.getByLabel("Dòng 1, ô 1")).toHaveValue("초");

    // Accept overwrite on second OCR run
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Nhận diện chữ viết tay" }).click();

    await expect(
      page.getByText("Khung ô vuông chưa được căn chỉnh rõ. Vui lòng kiểm tra và sửa nội dung nhận diện."),
    ).toBeVisible();
    await expect(page.getByLabel("Dòng 1, ô 2")).toHaveValue("한");

    // Verify flagged cells (low_conf amber, needs_input red) and edit missing cell
    await expect(page.getByLabel("Dòng 1, ô 4")).toHaveClass(/bg-amber-50/);
    const missingCell = page.getByLabel("Dòng 1, ô 6");
    await expect(missingCell).toHaveClass(/bg-red-50/);
    await missingCell.fill("는");

    // Grade the reviewed OCR essay
    await page.getByRole("button", { name: "Nộp bài chấm điểm AI" }).click();
    await expect(page.getByText("Điểm AI")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("/ 30")).toBeVisible();
  });
});
