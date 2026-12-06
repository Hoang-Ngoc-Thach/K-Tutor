import React, { useMemo } from "react";

export default function WonGoJiMatrix({ rows, onChange, flags = [] }) {
  const count = rows.reduce((sum, row) => sum + row.filter(Boolean).join("").length, 0);
  const submission = useMemo(() => rows.map((row) => {
    const indented = row[0] === "　";
    const line = row.join("").replace(/　/g, " ").replace(/\s+/g, " ").trim();
    return line ? `${indented ? "  " : ""}${line}` : "";
  }).filter(Boolean).join("\n"), [rows]);
  const update = (r, c, value) => onChange(rows.map((row, rowIndex) => rowIndex === r ? row.map((cell, colIndex) => colIndex === c ? (c === 0 && !cell.startsWith("　") && /^\s/.test(value) ? "" : value.slice(0, 2)) : cell) : row));
  const indent = (r) => onChange(rows.map((row, rowIndex) => rowIndex === r ? ["　", ...row.slice(1)] : row));
  return <div className="space-y-3"><div className="flex justify-between text-sm text-gray-600"><span>{count} chữ</span><span>{submission.length} ký tự bài làm</span></div><div className="max-h-[560px] overflow-auto rounded-xl border bg-white p-3">{rows.map((row, r) => <div key={r} className="mb-1 flex items-center gap-1"><button type="button" onClick={() => indent(r)} className="mr-1 w-8 shrink-0 text-xs text-emerald-700" title="Thụt đầu dòng">↦</button><div className="grid min-w-[960px] flex-1 grid-cols-[repeat(25,minmax(34px,1fr))]">{row.map((value, c) => { const flag = flags.find((item) => item.row === r && item.column === c); return <input key={c} aria-label={`Dòng ${r + 1}, ô ${c + 1}`} maxLength={2} value={value} onChange={(event) => update(r, c, event.target.value)} className={`h-9 min-w-0 border text-center text-sm outline-none focus:z-10 focus:border-emerald-500 ${flag?.low_conf ? "border-amber-400 bg-amber-50" : flag?.needs_input ? "border-red-400 bg-red-50" : "border-gray-200"}`} />; })}</div></div>)}</div><details className="text-sm"><summary className="cursor-pointer text-gray-600">Xem nội dung bài làm</summary><pre className="mt-2 whitespace-pre-wrap rounded-lg bg-gray-50 p-3 font-sans">{submission}</pre></details></div>;
}
