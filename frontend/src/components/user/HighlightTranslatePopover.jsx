import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { getAiErrorMessage, translateTextRequest } from "../../api/ai";
import {
  createPersonalCardRequest,
  createPersonalDeckRequest,
  getPersonalDecksRequest,
  getPersonalFlashcardErrorMessage,
} from "../../api/personalFlashcards";
import useSpeak from "../../hooks/useSpeak";
import { useAuth } from "../../context/useAuth";

const HANGUL_PATTERN = /[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/;

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

export default function HighlightTranslatePopover() {
  const { user } = useAuth();
  const isLoggedIn = Boolean(user);
  const { speak, available } = useSpeak();
  const rootRef = useRef(null);
  const popoverRef = useRef(null);
  const requestCounter = useRef(0);
  const currentUserIdRef = useRef(user?.id ?? null);
  const [selection, setSelection] = useState(null);
  const [popoverPosition, setPopoverPosition] = useState({ left: 8, top: 8 });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [decks, setDecks] = useState([]);
  const [deckId, setDeckId] = useState("");
  const [newDeckTitle, setNewDeckTitle] = useState("");
  const [deckLoading, setDeckLoading] = useState(false);
  const [deckLoadFailed, setDeckLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [saveError, setSaveError] = useState("");
  const [backgroundSaveErrors, setBackgroundSaveErrors] = useState([]);

  const close = useCallback(() => {
    requestCounter.current += 1;
    setSelection(null);
    setResult(null);
    setLoading(false);
    setDeckLoading(false);
    setDeckLoadFailed(false);
    setSaving(false);
    setError("");
    setSaveMessage("");
    setSaveError("");
  }, []);

  useEffect(() => {
    currentUserIdRef.current = user?.id ?? null;
    if (!isLoggedIn) {
      setBackgroundSaveErrors([]);
      close();
      return undefined;
    }

    const onSelect = (event) => {
      if (rootRef.current?.contains(event.target)) return;
      if (event.target?.closest?.("input, textarea, [contenteditable='true']")) return;
      const selectedText = window.getSelection()?.toString().trim() ?? "";
      if (selectedText.length < 1 || selectedText.length > 200 || !HANGUL_PATTERN.test(selectedText)) {
        setSelection(null);
        return;
      }
      const browserSelection = window.getSelection();
      const range = browserSelection?.rangeCount ? browserSelection.getRangeAt(0) : null;
      const rect = range?.getBoundingClientRect();
      if (!rect || (!rect.width && !rect.height)) return;
      setSelection({
        text: selectedText,
        left: clamp(rect.left, 8, window.innerWidth - 138),
        top: clamp(rect.bottom + 8, 8, window.innerHeight - 48),
        anchorLeft: rect.left,
        anchorTop: rect.top,
        anchorBottom: rect.bottom,
        open: false,
      });
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") close();
    };
    const onOutside = (event) => {
      if (selection?.open && !rootRef.current?.contains(event.target)) close();
    };

    document.addEventListener("mouseup", onSelect);
    document.addEventListener("keyup", onSelect);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onOutside);
    return () => {
      document.removeEventListener("mouseup", onSelect);
      document.removeEventListener("keyup", onSelect);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onOutside);
    };
  }, [user?.id, isLoggedIn, close, selection?.open]);

  useLayoutEffect(() => {
    if (!selection?.open || !popoverRef.current) return undefined;
    let frame = 0;
    const updatePosition = () => {
      const card = popoverRef.current?.getBoundingClientRect();
      if (!card) return;
      const margin = 8;
      const gap = 12;
      const left = clamp(selection.anchorLeft, margin, window.innerWidth - card.width - margin);
      const spaceBelow = window.innerHeight - selection.anchorBottom - gap - margin;
      const spaceAbove = selection.anchorTop - gap - margin;
      const openBelow = spaceBelow >= card.height || spaceBelow >= spaceAbove;
      const targetTop = openBelow
        ? selection.anchorBottom + gap
        : selection.anchorTop - card.height - gap;
      setPopoverPosition({
        left,
        top: clamp(targetTop, margin, window.innerHeight - card.height - margin),
      });
    };
    const schedulePosition = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(updatePosition);
    };
    updatePosition();
    window.addEventListener("resize", schedulePosition);
    window.addEventListener("scroll", schedulePosition, true);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedulePosition);
      window.removeEventListener("scroll", schedulePosition, true);
    };
  }, [selection, result, loading, error, deckLoading, deckLoadFailed, decks.length, saveError, saveMessage]);

  const loadTranslation = async () => {
    const currentRequest = ++requestCounter.current;
    setSelection((current) => (current ? { ...current, open: true } : current));
    setLoading(true);
    setDeckLoading(true);
    setDeckLoadFailed(false);
    setSaving(false);
    setError("");
    setResult(null);
    setDecks([]);
    setDeckId("");
    setSaveMessage("");
    setSaveError("");
    const [translationOutcome, decksOutcome] = await Promise.allSettled([
        translateTextRequest(selection.text),
        getPersonalDecksRequest(),
    ]);
    if (currentRequest !== requestCounter.current) return;

    if (translationOutcome.status === "rejected") {
      setError(getAiErrorMessage(translationOutcome.reason));
    } else {
      setResult(translationOutcome.value);
      if (decksOutcome.status === "fulfilled") {
        setDecks(decksOutcome.value);
        setDeckId(decksOutcome.value[0]?.id ?? "");
      } else {
        setDeckLoadFailed(true);
        setSaveError(getPersonalFlashcardErrorMessage(decksOutcome.reason));
      }
    }
    setLoading(false);
    setDeckLoading(false);
  };

  const saveCard = async () => {
    if (!result || !selection) return;
    const activeRequest = requestCounter.current;
    const saveUserId = user?.id ?? null;
    if (activeRequest === requestCounter.current) {
      setSaving(true);
      setSaveError("");
      setSaveMessage("");
    }
    try {
      let targetDeckId = deckId;
      if (!targetDeckId) {
        const deck = await createPersonalDeckRequest({ title: newDeckTitle.trim() || "Từ đã lưu" });
        targetDeckId = deck.id;
        if (activeRequest === requestCounter.current) {
          setDecks((current) => [...current, deck]);
          setDeckId(deck.id);
        }
      }
      await createPersonalCardRequest(targetDeckId, {
        word: result.text,
        meaning: result.meaningVi,
        example: null,
      });
      if (activeRequest === requestCounter.current) {
        setSaveMessage("Đã lưu vào bộ thẻ!");
      }
    } catch (saveRequestError) {
      const message = getPersonalFlashcardErrorMessage(saveRequestError);
      if (activeRequest === requestCounter.current) {
        setSaveError(message);
      } else if (saveUserId && currentUserIdRef.current === saveUserId) {
        setBackgroundSaveErrors((current) => [
          ...current,
          { id: `${Date.now()}-${Math.random()}`, word: result.text, message },
        ]);
      }
    } finally {
      if (activeRequest === requestCounter.current) setSaving(false);
    }
  };

  if (!user) return null;

  return (
    <div ref={rootRef}>
      {selection && (!selection.open ? (
        <button type="button" onClick={loadTranslation} style={{ left: selection.left, top: selection.top }} className="fixed z-[100] rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-lg hover:bg-emerald-700">
          Dịch &amp; Lưu
        </button>
      ) : (
        <section ref={popoverRef} aria-label="Tra cứu từ tiếng Hàn" style={popoverPosition} className="fixed z-[100] max-h-[calc(100dvh-1rem)] w-[min(420px,calc(100vw-1rem))] overflow-y-auto rounded-2xl border border-gray-200 bg-white p-4 shadow-2xl sm:p-5">
          <button type="button" onClick={close} aria-label="Đóng" className="absolute right-3 top-3 rounded-lg px-2 py-1 text-gray-500 hover:bg-gray-100">×</button>
          <h2 className="pr-8 text-lg font-bold text-gray-900">Tra cứu tiếng Hàn</h2>
          {loading ? <p className="mt-4 text-sm text-gray-600">Đang dịch...</p> : null}
          {error ? <p role="alert" className="mt-4 text-sm text-red-600">{error}</p> : null}
          {result ? (
            <>
              <div className="mt-4 flex items-center gap-2">
                <p className="break-words text-xl font-bold text-gray-900">{result.text}</p>
                <button type="button" onClick={() => speak(result.text)} disabled={!available} aria-label="Phát âm" title={available ? "Phát âm" : "Trình duyệt chưa có giọng đọc tiếng Hàn"} className="rounded-lg p-2 text-emerald-700 hover:bg-emerald-50 disabled:opacity-40">🔊</button>
              </div>
              {result.partOfSpeech ? <span className="mt-2 inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">{result.partOfSpeech}</span> : null}
              <p className="mt-3 text-base text-gray-800">{result.meaningVi}</p>
              {result.pronunciation ? <p className="mt-1 text-sm text-gray-500">Gợi ý phát âm: {result.pronunciation}</p> : null}
              <div className="mt-5 border-t border-gray-100 pt-4">
                <h3 className="text-sm font-semibold text-gray-900">Lưu vào Flashcard</h3>
                {deckLoading ? <p className="mt-2 text-sm text-gray-500">Đang tải bộ thẻ...</p> : null}
                {!deckLoading && decks.length ? (
                  <label className="mt-3 block text-sm text-gray-700">Chọn bộ thẻ
                    <select value={deckId} onChange={(event) => setDeckId(event.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm">
                      {decks.map((deck) => <option key={deck.id} value={deck.id}>{deck.title}</option>)}
                    </select>
                  </label>
                ) : null}
                {!deckLoading && !deckLoadFailed && !decks.length ? <label className="mt-3 block text-sm text-gray-700">Tên bộ thẻ mới
                  <input value={newDeckTitle} onChange={(event) => setNewDeckTitle(event.target.value)} placeholder="Từ đã lưu" maxLength={100} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                </label> : null}
                {saveError ? <p role="alert" className="mt-2 text-sm text-red-600">{saveError}</p> : null}
                {saveMessage ? <p role="status" className="mt-2 text-sm text-emerald-700">{saveMessage}</p> : null}
                <button type="button" onClick={saveCard} disabled={saving || deckLoading || deckLoadFailed} className="mt-3 w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">{saving ? "Đang lưu..." : "Lưu thẻ"}</button>
              </div>
            </>
          ) : null}
        </section>
      ))}
      {backgroundSaveErrors.length ? (
        <div className="fixed bottom-4 right-4 z-[100] flex max-w-sm flex-col gap-2">
          {backgroundSaveErrors.map((item) => (
            <div key={item.id} role="alert" className="flex items-start gap-3 rounded-xl border border-red-200 bg-white p-4 text-sm text-red-700 shadow-xl">
              <p className="flex-1"><span className="font-semibold">{item.word}: </span>{item.message}</p>
              <button type="button" onClick={() => setBackgroundSaveErrors((current) => current.filter((errorItem) => errorItem.id !== item.id))} aria-label={`Đóng thông báo lỗi lưu ${item.word}`} className="rounded px-1 font-semibold text-red-700 hover:bg-red-50">×</button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
