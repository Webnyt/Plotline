import React, { useEffect, useRef, useState } from 'react';
import { X, ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { MediaItem } from '../core/schema';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { MediaPoster } from './MediaPoster';

export interface TasteAnswers {
  genres: string[];
  moods: string[];
  lovedItemIds: string[];
}

interface TasteQuizModalProps {
  userName: string;
  genreOptions: string[];
  moodOptions: string[];
  movieOptions: MediaItem[];
  onFinish: (answers: TasteAnswers) => void;
  onClose: () => void;
}

const STEPS = 3;

/**
 * Three quick questions before the first movie list:
 * 1. genres you enjoy, 2. the mood you're usually in for, 3. movies you've loved.
 */
export const TasteQuizModal: React.FC<TasteQuizModalProps> = ({
  userName,
  genreOptions,
  moodOptions,
  movieOptions,
  onFinish,
  onClose,
}) => {
  const [step, setStep] = useState(0);
  const [genres, setGenres] = useState<string[]>([]);
  const [moods, setMoods] = useState<string[]>([]);
  const [loved, setLoved] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  // Each question starts at the top of its list.
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [step]);
  useEscapeKey(onClose);
  useBodyScrollLock();

  const toggle = (list: string[], set: (v: string[]) => void, value: string) => {
    setError(null);
    set(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  };

  const next = () => {
    if (step === 0 && genres.length === 0) {
      setError('Pick at least one kind of movie.');
      return;
    }
    if (step < STEPS - 1) {
      setStep(step + 1);
      setError(null);
    } else {
      onFinish({ genres, moods, lovedItemIds: loved });
    }
  };

  const firstName = userName.split(/\s+/)[0] || 'there';
  const chip = (active: boolean) =>
    `min-h-[44px] px-4 rounded-full text-sm font-semibold border transition-colors inline-flex items-center gap-1.5 ${
      active
        ? 'bg-[#FF5A5F] border-[#FF5A5F] text-white'
        : 'bg-white border-slate-200 text-slate-700 hover:border-[#FF5A5F]'
    }`;

  const titles = [
    { q: 'What kinds of movies do you enjoy?', hint: 'Pick as many as you like.' },
    { q: 'What mood are you usually in for?', hint: 'Optional. Pick any that fit.' },
    { q: 'Seen any of these? Tap the ones you loved.', hint: 'Optional. This helps us most.' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-sm p-0 sm:p-5 overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-labelledby="taste-quiz-title"
    >
      <div className="w-full max-w-2xl max-h-[94dvh] flex flex-col bg-white sm:rounded-3xl rounded-t-3xl shadow-2xl overflow-hidden">
        <div className="px-5 sm:px-7 pt-5 pb-4 border-b border-slate-100">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[#FF5A5F]">
              Welcome, {firstName} · Question {step + 1} of {STEPS}
            </p>
            <button
              type="button"
              onClick={onClose}
              aria-label="Skip questions"
              className="min-h-[40px] min-w-[40px] rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="mt-3 flex gap-1.5" aria-hidden="true">
            {Array.from({ length: STEPS }).map((_, i) => (
              <span
                key={i}
                className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-[#FF5A5F]' : 'bg-slate-200'}`}
              />
            ))}
          </div>
          <h2 id="taste-quiz-title" className="mt-4 text-xl sm:text-2xl font-extrabold text-slate-900">
            {titles[step].q}
          </h2>
          <p className="text-sm text-slate-500">{titles[step].hint}</p>
        </div>

        <div ref={bodyRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-7 py-5">
          {step === 0 && (
            <div className="flex flex-wrap gap-2">
              {genreOptions.map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={genres.includes(g)}
                  onClick={() => toggle(genres, setGenres, g)}
                  className={chip(genres.includes(g))}
                >
                  {genres.includes(g) && <Check className="w-4 h-4" />}
                  {g}
                </button>
              ))}
            </div>
          )}
          {step === 1 && (
            <div className="flex flex-wrap gap-2">
              {moodOptions.map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={moods.includes(m)}
                  onClick={() => toggle(moods, setMoods, m)}
                  className={chip(moods.includes(m))}
                >
                  {moods.includes(m) && <Check className="w-4 h-4" />}
                  {m}
                </button>
              ))}
            </div>
          )}
          {step === 2 && (
            <ul className="grid grid-cols-3 sm:grid-cols-4 gap-3">
              {movieOptions.map((item) => {
                const on = loved.includes(item.itemId);
                return (
                  <li key={item.itemId}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(loved, setLoved, item.itemId)}
                      className={`relative w-full text-left rounded-2xl overflow-hidden ring-2 transition ${
                        on ? 'ring-[#FF5A5F]' : 'ring-transparent hover:ring-slate-300'
                      }`}
                    >
                      <MediaPoster item={item} size="lg" className="!rounded-none" />
                      {on && (
                        <span className="absolute top-2 right-2 w-7 h-7 rounded-full bg-[#FF5A5F] text-white flex items-center justify-center">
                          <Check className="w-4 h-4" />
                        </span>
                      )}
                      <span className="block px-1.5 py-1.5 text-xs font-bold text-slate-800 line-clamp-1">
                        {item.title}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {error && (
            <p role="alert" className="mt-3 text-sm font-semibold text-red-600">
              {error}
            </p>
          )}
        </div>

        <div className="px-5 sm:px-7 py-3 border-t border-slate-100 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => (step === 0 ? onClose() : setStep(step - 1))}
            className="min-h-[44px] px-4 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100 inline-flex items-center gap-1.5"
          >
            {step === 0 ? (
              'Skip for now'
            ) : (
              <>
                <ArrowLeft className="w-4 h-4" /> Back
              </>
            )}
          </button>
          <button
            type="button"
            onClick={next}
            className="min-h-[44px] px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold inline-flex items-center gap-1.5"
          >
            {step < STEPS - 1 ? (
              <>
                Next <ArrowRight className="w-4 h-4" />
              </>
            ) : (
              'Show my movies'
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
