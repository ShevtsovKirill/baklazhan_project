"use client";

import { usePathname } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useToast } from "@/context/ToastContext";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import { ApiError, api } from "@/lib/api";
import styles from "@/styles/feedback/Feedback.module.css";

/**
 * Кнопка «Оставить отзыв» и окно с оценкой → POST /api/feedback.
 * Lab 7, P6: участники хотели сообщить об ошибке или пожелании, но не находили, где это сделать.
 */
export function FeedbackButton({ className }: { className?: string }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setIsOpen(true)}>
        💬 Оставить отзыв
      </button>
      {isOpen && <FeedbackModal onClose={() => setIsOpen(false)} />}
    </>
  );
}

const RATING_HINTS = ["", "Очень плохо", "Плохо", "Нормально", "Хорошо", "Отлично"];

function FeedbackModal({ onClose }: { onClose: () => void }) {
  const pathname = usePathname();
  const { showToast } = useToast();
  const [rating, setRating] = useState(0);
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [isSending, setIsSending] = useState(false);

  useEscapeKey(onClose);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!rating) return setError("Поставьте оценку от 1 до 5");
    setIsSending(true);
    setError("");
    try {
      await api("/feedback", {
        method: "POST",
        body: { rating, message, name: name || undefined, email: email || undefined, page: pathname },
      });
      showToast("💜 Спасибо! Отзыв отправлен");
      onClose();
    } catch (e) {
      const apiError = e as ApiError;
      setError(Object.values(apiError.fieldErrors)[0] ?? apiError.message);
    } finally {
      setIsSending(false);
    }
  }

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <form
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <button type="button" className={styles.close} onClick={onClose} aria-label="Закрыть">
          ✕
        </button>
        <h2 id="feedback-title" className={styles.title}>
          Как вам «Баклажан»?
        </h2>

        <div className={styles.stars} role="radiogroup" aria-label="Оценка">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={rating === value}
              aria-label={`${value} — ${RATING_HINTS[value]}`}
              className={value <= rating ? styles.starOn : styles.star}
              onClick={() => setRating(value)}
            >
              ★
            </button>
          ))}
        </div>
        <div className={styles.ratingHint}>{RATING_HINTS[rating] || "Выберите оценку"}</div>

        <label className={styles.field}>
          <span>Что понравилось, что улучшить?</span>
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={4} maxLength={2000} required />
        </label>
        <div className={styles.row}>
          <label className={styles.field}>
            <span>Имя (необязательно)</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="name" />
          </label>
          <label className={styles.field}>
            <span>E-mail для ответа</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} autoComplete="email" />
          </label>
        </div>

        {error && <div className={styles.error}>{error}</div>}
        <PrimaryButton type="submit" disabled={isSending}>
          {isSending ? "Отправляем…" : "Отправить отзыв"}
        </PrimaryButton>
      </form>
    </div>
  );
}
