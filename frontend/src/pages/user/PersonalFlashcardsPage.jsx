import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Layers, Pencil, Plus, Search, Trash2 } from "lucide-react";
import {
  createPersonalDeckRequest,
  deletePersonalDeckRequest,
  getPersonalDecksRequest,
  getPersonalFlashcardErrorMessage,
  updatePersonalDeckRequest,
} from "../../api/personalFlashcards";

const emptyForm = { title: "", description: "" };

export default function PersonalFlashcardsPage() {
  const [decks, setDecks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [editingDeck, setEditingDeck] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deletingDeck, setDeletingDeck] = useState(null);
  const requestIdRef = useRef(0);

  const loadDecks = useCallback(async ({ showLoading = true } = {}) => {
    const requestId = ++requestIdRef.current;
    if (showLoading) setLoading(true);
    try {
      const items = await getPersonalDecksRequest();
      if (requestId === requestIdRef.current) {
        setDecks(items);
        setError("");
      }
    } catch (err) {
      if (requestId === requestIdRef.current) {
        setError(getPersonalFlashcardErrorMessage(err));
      }
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const requestId = ++requestIdRef.current;
    getPersonalDecksRequest()
      .then((items) => {
        if (requestId === requestIdRef.current) {
          setDecks(items);
          setError("");
        }
      })
      .catch((err) => {
        if (requestId === requestIdRef.current) {
          setError(getPersonalFlashcardErrorMessage(err));
        }
      })
      .finally(() => {
        if (requestId === requestIdRef.current) setLoading(false);
      });
    return () => { requestIdRef.current += 1; };
  }, []);

  const visibleDecks = useMemo(() => {
    const keyword = query.trim().toLocaleLowerCase();
    return decks.filter((deck) => `${deck.title} ${deck.description ?? ""}`.toLocaleLowerCase().includes(keyword));
  }, [decks, query]);

  function openForm(deck = null) {
    setEditingDeck(deck);
    setFormOpen(true);
    setForm(deck ? { title: deck.title, description: deck.description ?? "" } : emptyForm);
    setError("");
  }

  async function handleSave(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const body = { title: form.title, description: form.description || null };
      if (editingDeck) await updatePersonalDeckRequest(editingDeck.id, body);
      else await createPersonalDeckRequest(body);
      setFormOpen(false);
      await loadDecks();
    } catch (err) {
      setError(getPersonalFlashcardErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deletingDeck) return;
    setSaving(true);
    try {
      await deletePersonalDeckRequest(deletingDeck.id);
      setDeletingDeck(null);
      await loadDecks();
    } catch (err) {
      setError(getPersonalFlashcardErrorMessage(err));
      setDeletingDeck(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 md:px-6">
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Không gian học riêng</p><h1 className="mt-2 text-2xl font-bold text-gray-900">Flashcard của tôi</h1><p className="mt-2 text-sm text-gray-500">Tạo bộ thẻ riêng để lưu và ôn tập từ vựng của bạn.</p></div>
        <button type="button" onClick={() => openForm()} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"><Plus className="h-4 w-4" />Tạo bộ thẻ mới</button>
      </header>

      <label className="relative mb-5 block sm:max-w-sm"><span className="sr-only">Tìm bộ thẻ</span><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm bộ thẻ..." className="h-10 w-full rounded-xl border border-gray-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" /></label>

      {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {loading ? <p className="rounded-xl border border-gray-200 bg-white p-5 text-sm text-gray-500">Đang tải...</p> : visibleDecks.length === 0 ? <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center"><Layers className="mx-auto h-8 w-8 text-gray-300" /><p className="mt-3 text-sm font-semibold text-gray-700">{decks.length === 0 ? "Bạn chưa có bộ flashcard nào. Hãy tạo bộ thẻ đầu tiên!" : "Không tìm thấy bộ thẻ phù hợp."}</p></div> : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{visibleDecks.map((deck) => <article key={deck.id} className="flex min-h-52 flex-col rounded-2xl border border-gray-200 bg-white p-5 shadow-sm"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="truncate font-bold text-gray-900">{deck.title}</h2><p className="mt-1 line-clamp-2 min-h-10 text-sm text-gray-500">{deck.description || "Chưa có mô tả."}</p></div><span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">{deck.cardCount ?? 0} thẻ</span></div><div className="mt-auto flex items-center justify-between gap-2 pt-5"><Link to={`/my-flashcards/${deck.id}`} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700">Học &amp; quản lý</Link><div className="flex gap-1"><button type="button" onClick={() => openForm(deck)} aria-label={`Sửa ${deck.title}`} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-emerald-700"><Pencil className="h-4 w-4" /></button><button type="button" onClick={() => setDeletingDeck(deck)} aria-label={`Xóa ${deck.title}`} className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button></div></div></article>)}</div>}

      {formOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/30 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setFormOpen(false); }}><form onSubmit={handleSave} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"><h2 className="text-lg font-bold text-gray-900">{editingDeck ? "Chỉnh sửa bộ thẻ" : "Tạo bộ thẻ mới"}</h2><label className="mt-5 block text-sm font-semibold text-gray-700">Tên bộ thẻ<input required maxLength={100} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} className="mt-1.5 h-10 w-full rounded-lg border border-gray-200 px-3 font-normal outline-none focus:border-emerald-500" /></label><label className="mt-4 block text-sm font-semibold text-gray-700">Mô tả<textarea maxLength={300} rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className="mt-1.5 w-full rounded-lg border border-gray-200 p-3 font-normal outline-none focus:border-emerald-500" /></label>{error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}<div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700">Hủy</button><button disabled={saving} type="submit" className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{saving ? "Đang lưu..." : "Lưu bộ thẻ"}</button></div></form></div>}

      {deletingDeck && <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/30 p-4"><section role="dialog" aria-modal="true" className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"><h2 className="text-lg font-bold text-gray-900">Xóa bộ thẻ?</h2><p className="mt-2 text-sm text-gray-600">Bộ “{deletingDeck.title}” và toàn bộ thẻ bên trong sẽ bị xóa.</p><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setDeletingDeck(null)} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700">Hủy</button><button type="button" disabled={saving} onClick={handleDelete} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">Xóa bộ thẻ</button></div></section></div>}
    </div>
  );
}
