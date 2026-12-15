import React from "react";

const GROUPS = [{ id: "listening", label: "Nghe" }, { id: "reading", label: "Đọc" }, { id: "writing", label: "Viết" }];

export default function TopikQuestionPalette({ questions, answers, flagged, currentIndex, onJump, writingAnswers = {} }) {
  const groups = GROUPS.map((group) => ({ ...group, items: questions.map((question, index) => ({ question, index })).filter(({ question }) => question.section === group.id) }));
  return <div>
    <div className="space-y-3">{groups.filter((group) => group.items.length).map((group) => <section key={group.id}>
      <h3 className="mb-1.5 text-xs font-bold text-gray-700">{group.label}</h3>
      <div className="grid grid-cols-5 gap-2">{group.items.map(({ question, index }, skillIndex) => {
        const number = group.id === "writing" ? ([51, 52, 53, 54].includes(Number(question.writingType)) ? Number(question.writingType) : 51 + skillIndex) : skillIndex + 1;
        const writingAnswer = writingAnswers[question.id] ?? "";
        const [firstBlank, secondBlank] = writingAnswer.split("\n");
        const answered = group.id === "writing"
          ? [51, 52].includes(Number(question.writingType))
            ? Boolean(firstBlank?.trim() || secondBlank?.trim())
            : Boolean(writingAnswer.trim())
          : answers[question.id] !== undefined;
        const isFlagged = flagged.includes(question.id);
        const isCurrent = index === currentIndex;
        return <button key={question.id} type="button" onClick={() => onJump(index)} aria-label={`Câu ${number}${answered ? ", đã trả lời" : ""}${isFlagged ? ", đã đánh dấu" : ""}`} aria-current={isCurrent ? "true" : undefined} className={`relative h-9 rounded-lg border text-xs font-semibold transition ${answered ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-gray-200 bg-white text-gray-600 hover:border-emerald-200"} ${isCurrent ? "ring-2 ring-emerald-500 ring-offset-1" : ""}`}>
          {number}{isFlagged && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-400" />}
        </button>;
      })}</div>
    </section>)}</div>
    <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-gray-500"><span>🟩 Đã làm</span><span>⬜ Chưa làm</span><span>🟠 Xem lại</span></div>
  </div>;
}
