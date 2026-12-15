import React, { useMemo, useState } from "react";

export default function WonGoJiMatrix({ rows, onChange, flags = [], disabled = false }) {
  const [hint, setHint] = useState("");
  const count = rows.reduce((sum, row) => sum + row.filter(Boolean).join("").trim().length, 0);
  const submission = useMemo(() => rows.map((row) => {
    const indented = row[0]?.startsWith(" ");
    const line = row.join("").replace(/\s+/g, " ").trim();
    return line ? `${indented ? "  " : ""}${line}` : "";
  }).filter(Boolean).join("\n"), [rows]);
  const update = (r, c, value) => {
    setHint("");
    onChange(rows.map((row, rowIndex) => rowIndex === r ? row.map((cell, colIndex) => colIndex === c ? (c === 0 && !cell.startsWith(" ") && /^\s/.test(value) ? value.trimStart().slice(0, 2) : value.slice(0, 2)) : cell) : row));
  };
  const indent = (r) => {
    const row = rows[r];
    if (!row[0]) {
      setHint("");
      onChange(rows.map((current, index) => index === r ? [" ", ...current.slice(1)] : current));
    } else if (!row[row.length - 1]) {
      setHint("");
      onChange(rows.map((current, index) => index === r ? [" ", ...current.slice(0, -1)] : current));
    } else {
      setHint("Hãy xóa ô cuối dòng trước khi thụt đầu dòng để không mất nội dung.");
    }
  };
  return <div className="space-y-3">
    <div className="flex justify-between text-sm text-gray-600"><span>{count} chữ</span><span>{submission.length} ký tự bài làm</span></div>
    {hint && <p className="text-sm text-amber-700">{hint}</p>}
    <div className="max-h-[560px] overflow-auto rounded-xl border bg-white p-3">{rows.map((row, r) => <div key={r} className="mb-1 flex items-center gap-1"><button type="button" disabled={disabled} onClick={() => indent(r)} className="mr-1 w-8 shrink-0 text-xs text-emerald-700 disabled:opacity-40" title="Thụt đầu dòng">↦</button><div className="grid flex-1" style={{ minWidth: `${row.length * 36}px`, gridTemplateColumns: `repeat(${row.length}, minmax(34px, 1fr))` }}>{row.map((value, c) => { const flag = flags.find((item) => item.row === r && item.column === c); return <input key={c} aria-label={`Dòng ${r + 1}, ô ${c + 1}`} disabled={disabled} maxLength={2} value={value} onChange={(event) => update(r, c, event.target.value)} className={`h-9 min-w-0 border text-center text-sm outline-none focus:z-10 focus:border-emerald-500 disabled:cursor-not-allowed disabled:bg-gray-100 ${flag?.low_conf ? "border-amber-400 bg-amber-50" : flag?.needs_input ? "border-red-400 bg-red-50" : "border-gray-200"}`} />; })}</div></div>)}</div>
    <details className="text-sm"><summary className="cursor-pointer text-gray-600">Xem nội dung bài làm</summary><pre className="mt-2 whitespace-pre-wrap rounded-lg bg-gray-50 p-3 font-sans">{submission}</pre></details>
  </div>;
}
