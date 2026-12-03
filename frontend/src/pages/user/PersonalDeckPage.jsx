import React, { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ChevronLeft, ChevronRight, Pencil, Plus, RotateCw, Search, Shuffle, Trash2, Volume2 } from "lucide-react";
import useSpeak from "../../hooks/useSpeak";
import {
  createPersonalCardRequest,
  deletePersonalCardRequest,
  getPersonalDeckRequest,
  getPersonalFlashcardErrorMessage,
  updatePersonalCardRequest,
} from "../../api/personalFlashcards";

const emptyForm = { word: "", meaning: "", example: "", note: "" };
const EMPTY_CARDS = [];

export default function PersonalDeckPage() {
  const { deckId } = useParams();
  const { speak } = useSpeak();
  const [deck, setDeck] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("list");
  const [query, setQuery] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingCard, setEditingCard] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deletingCard, setDeletingCard] = useState(null);
  const [studyIndex, setStudyIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [shuffleOrder, setShuffleOrder] = useState(null);

  async function loadDeck() {
    setLoading(true);
    try {
      setDeck(await getPersonalDeckRequest(deckId));
      setError("");
    } catch (err) {
      setError(getPersonalFlashcardErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    getPersonalDeckRequest(deckId)
      .then((item) => { if (active) setDeck(item); })
      .catch((err) => { if (active) setError(getPersonalFlashcardErrorMessage(err)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [deckId]);

  const cards = deck?.cards ?? EMPTY_CARDS;
  const studyCards = useMemo(() => {
    if (!shuffleOrder) return cards;
    const byId = new Map(cards.map((card) => [card.id, card]));
    return shuffleOrder.map((id) => byId.get(id)).filter(Boolean);
  }, [cards, shuffleOrder]);
  const currentCard = studyCards[studyIndex];
  const visibleCards = useMemo(() => {
    const keyword = query.trim().toLocaleLowerCase();
    return cards.filter((card) => `${card.word} ${card.meaning} ${card.example ?? ""} ${card.note ?? ""}`.toLocaleLowerCase().includes(keyword));
  }, [cards, query]);

  function openForm(card = null) {
    setEditingCard(card);
    setForm(card ? { word: card.word, meaning: card.meaning, example: card.example ?? "", note: card.note ?? "" } : emptyForm);
    setFormOpen(true);
    setError("");
  }

  async function handleSave(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const body = { ...form, example: form.example || null, note: form.note || null };
    try {
      if (editingCard) await updatePersonalCardRequest(editingCard.id, body);
      else await createPersonalCardRequest(deckId, body);
      setFormOpen(false);
      setStudyIndex(0);
      setFlipped(false);
      setShuffleOrder(null);
      await loadDeck();
    } catch (err) {
      setError(getPersonalFlashcardErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deletingCard) return;
    setSaving(true);
    try {
      await deletePersonalCardRequest(deletingCard.id);
      setDeletingCard(null);
      setStudyIndex(0);
      setFlipped(false);
      setShuffleOrder(null);
      await loadDeck();
    } catch (err) {
      setError(getPersonalFlashcardErrorMessage(err));
      setDeletingCard(null);
    } finally {
      setSaving(false);
    }
  }

  function moveStudy(delta) {
    if (!studyCards.length) return;
    setStudyIndex((index) => (index + delta + studyCards.length) % studyCards.length);
    setFlipped(false);
  }

  function shuffleCards() {
    const ids = cards.map((card) => card.id);
    for (let index = ids.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [ids[index], ids[swapIndex]] = [ids[swapIndex], ids[index]];
    }
    setShuffleOrder(ids);
    setStudyIndex(0);
    setFlipped(false);
  }

  if (loading) return <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-8"><p className="rounded-xl border border-gray-200 bg-white p-5 text-sm text-gray-500">Đang tải...</p></div>;
  if (!deck) return <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-8"><p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error || "Không tìm thấy bộ thẻ."}</p><Link to="/my-flashcards" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-emerald-700"><ArrowLeft className="h-4 w-4" />Quay lại bộ thẻ</Link></div>;

  return (
    <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 md:px-6">
      <Link to="/my-flashcards" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-500 hover:text-emerald-700"><ArrowLeft className="h-4 w-4" />Bộ flashcard của tôi</Link>
      <header className="mt-4"><p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Bộ flashcard cá nhân</p><h1 className="mt-1 text-2xl font-bold text-gray-900">{deck.title}</h1>{deck.description && <p className="mt-2 text-sm text-gray-500">{deck.description}</p>}<p className="mt-2 text-xs font-medium text-gray-500">{cards.length} thẻ</p></header>
      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="mt-6 flex gap-2 border-b border-gray-200"><button type="button" onClick={() => setTab("list")} className={`border-b-2 px-4 py-3 text-sm font-semibold ${tab === "list" ? "border-emerald-600 text-emerald-700" : "border-transparent text-gray-500"}`}>Danh sách thẻ</button><button type="button" onClick={() => setTab("study")} className={`border-b-2 px-4 py-3 text-sm font-semibold ${tab === "study" ? "border-emerald-600 text-emerald-700" : "border-transparent text-gray-500"}`}>Học Flashcard</button></div>

      {tab === "list" ? <section className="pt-5"><div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><label className="relative block sm:max-w-sm"><span className="sr-only">Tìm thẻ</span><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm từ, nghĩa, ví dụ..." className="h-10 w-full rounded-xl border border-gray-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-emerald-500" /></label><button type="button" onClick={() => openForm()} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"><Plus className="h-4 w-4" />Thêm thẻ mới</button></div>
        {visibleCards.length === 0 ? <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">{cards.length ? "Không tìm thấy thẻ phù hợp." : "Bộ thẻ này chưa có thẻ nào. Hãy thêm thẻ đầu tiên!"}</div> : <div className="space-y-3">{visibleCards.map((card) => <article key={card.id} className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5"><div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-bold text-gray-900">{card.word}</h2><button type="button" onClick={() => speak(card.word)} aria-label={`Phát âm ${card.word}`} className="rounded-lg p-1.5 text-emerald-700 hover:bg-emerald-50"><Volume2 className="h-4 w-4" /></button></div><p className="mt-1 text-sm font-medium text-emerald-800">{card.meaning}</p>{card.example && <p className="mt-3 whitespace-pre-line text-sm text-gray-600">{card.example}</p>}{card.note && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">Ghi chú: {card.note}</p>}</div><div className="flex shrink-0 gap-1"><button type="button" onClick={() => openForm(card)} aria-label="Sửa thẻ" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-emerald-700"><Pencil className="h-4 w-4" /></button><button type="button" onClick={() => setDeletingCard(card)} aria-label="Xóa thẻ" className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button></div></div></article>)}</div>}
      </section> : <section className="mx-auto max-w-2xl pt-6">{!currentCard ? <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center"><p className="text-sm text-gray-600">Thêm thẻ vào bộ này để bắt đầu học nhé.</p><button type="button" onClick={() => { setTab("list"); openForm(); }} className="mt-4 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white">Thêm thẻ mới</button></div> : <><div className="mb-3 flex items-center justify-between text-xs font-semibold text-gray-500"><span>Tiến độ học</span><span>{studyIndex + 1} / {studyCards.length}</span></div><button type="button" onClick={() => setFlipped((value) => !value)} aria-label="Lật thẻ flashcard" className="flex min-h-72 w-full flex-col items-center justify-center rounded-3xl border border-emerald-100 bg-white p-8 text-center shadow-sm transition hover:border-emerald-300"><span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">{flipped ? "Nghĩa tiếng Việt" : "Từ tiếng Hàn"}</span>{flipped ? <><span className="mt-5 text-2xl font-bold text-gray-900">{currentCard.meaning}</span>{currentCard.example && <span className="mt-4 whitespace-pre-line text-sm leading-relaxed text-gray-600">{currentCard.example}</span>}{currentCard.note && <span className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{currentCard.note}</span>}</> : <><span className="mt-5 text-4xl font-bold text-gray-900">{currentCard.word}</span><span className="mt-5 inline-flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700"><Volume2 className="h-4 w-4" />Bấm để nghe phát âm</span></>}</button><div className="mt-3 flex justify-center"><button type="button" onClick={() => setFlipped((value) => !value)} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50"><RotateCw className="h-4 w-4" />Lật thẻ</button><button type="button" onClick={() => speak(currentCard.word)} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100"><Volume2 className="h-4 w-4" />Nghe từ</button></div><div className="mt-4 flex items-center justify-between"><button type="button" onClick={() => moveStudy(-1)} className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"><ChevronLeft className="h-4 w-4" />Thẻ trước</button><button type="button" onClick={shuffleCards} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"><Shuffle className="h-4 w-4" />Xáo trộn</button><button type="button" onClick={() => moveStudy(1)} className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">Thẻ sau<ChevronRight className="h-4 w-4" /></button></div></>}</section>}

      {formOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/30 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setFormOpen(false); }}><form onSubmit={handleSave} className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"><h2 className="text-lg font-bold text-gray-900">{editingCard ? "Chỉnh sửa thẻ" : "Thêm thẻ mới"}</h2><label className="mt-4 block text-sm font-semibold text-gray-700">Từ tiếng Hàn<input required maxLength={200} value={form.word} onChange={(event) => setForm({ ...form, word: event.target.value })} className="mt-1.5 h-10 w-full rounded-lg border border-gray-200 px-3 font-normal outline-none focus:border-emerald-500" /></label><label className="mt-3 block text-sm font-semibold text-gray-700">Nghĩa tiếng Việt<input required maxLength={500} value={form.meaning} onChange={(event) => setForm({ ...form, meaning: event.target.value })} className="mt-1.5 h-10 w-full rounded-lg border border-gray-200 px-3 font-normal outline-none focus:border-emerald-500" /></label><label className="mt-3 block text-sm font-semibold text-gray-700">Ví dụ (không bắt buộc)<textarea maxLength={1000} rows={3} value={form.example} onChange={(event) => setForm({ ...form, example: event.target.value })} className="mt-1.5 w-full rounded-lg border border-gray-200 p-3 font-normal outline-none focus:border-emerald-500" /></label><label className="mt-3 block text-sm font-semibold text-gray-700">Ghi chú (không bắt buộc)<textarea maxLength={300} rows={2} value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} className="mt-1.5 w-full rounded-lg border border-gray-200 p-3 font-normal outline-none focus:border-emerald-500" /></label>{error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}<div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700">Hủy</button><button disabled={saving} type="submit" className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{saving ? "Đang lưu..." : "Lưu thẻ"}</button></div></form></div>}
      {deletingCard && <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/30 p-4"><section role="dialog" aria-modal="true" className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"><h2 className="text-lg font-bold text-gray-900">Xóa thẻ này?</h2><p className="mt-2 text-sm text-gray-600">Thẻ “{deletingCard.word}” sẽ bị xóa khỏi bộ thẻ.</p><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setDeletingCard(null)} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700">Hủy</button><button type="button" disabled={saving} onClick={handleDelete} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"><Trash2 className="mr-1 inline h-4 w-4" />Xóa thẻ</button></div></section></div>}
    </div>
  );
}
