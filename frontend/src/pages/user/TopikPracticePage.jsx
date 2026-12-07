import React from "react";
import { ClipboardList, PenLine } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import TopikGeneralTab from "./TopikGeneralTab";
import TopikWritingTab from "./TopikWritingTab";

const TABS = [
  { id: "general", label: "Luyện đề tổng hợp", icon: ClipboardList },
  { id: "writing", label: "Luyện viết câu 53 & 54", icon: PenLine },
];

export default function TopikPracticePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") === "writing" ? "writing" : "general";

  const selectTab = (tab) => {
    const nextParams = new URLSearchParams(searchParams);
    if (tab === "general") nextParams.delete("tab");
    else nextParams.set("tab", tab);
    setSearchParams(nextParams, { replace: false });
  };

  return (
    <div className="w-full flex-1">
      <div className="mx-auto w-full max-w-6xl px-4 pt-5 md:px-6 md:pt-7">
        <div
          role="tablist"
          aria-label="Chọn nội dung luyện thi TOPIK"
          className="grid grid-cols-2 gap-2 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-1.5 sm:inline-flex sm:w-auto sm:gap-1"
        >
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`topik-tab-${id}`}
              aria-selected={activeTab === id}
              aria-controls={`topik-panel-${id}`}
              onClick={() => selectTab(id)}
              className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 py-2 text-center text-xs font-semibold transition sm:px-5 sm:text-sm ${
                activeTab === id
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-emerald-900 hover:bg-white hover:text-emerald-700"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      <section
        id="topik-panel-general"
        role="tabpanel"
        aria-labelledby="topik-tab-general"
        hidden={activeTab !== "general"}
      >
        <TopikGeneralTab />
      </section>
      <section
        id="topik-panel-writing"
        role="tabpanel"
        aria-labelledby="topik-tab-writing"
        hidden={activeTab !== "writing"}
      >
        <TopikWritingTab />
      </section>
    </div>
  );
}
