import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Clock, CheckCircle2, ChevronLeft, ChevronRight, Send, AlertCircle } from 'lucide-react';
import type { Test, TestAttempt } from '../../types/etutor.ts';

interface OnlineTestRunnerProps {
  test: Test;
  subjectName: string;
  onSubmitAnswers: (testId: string, answers: Record<string, number>) => Promise<TestAttempt>;
  onClose: () => void;
}

export function OnlineTestRunner({
  test,
  subjectName,
  onSubmitAnswers,
  onClose,
}: OnlineTestRunnerProps) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [secondsLeft, setSecondsLeft] = useState(test.durationMinutes * 60);
  const [submitting, setSubmitting] = useState(false);
  const [submittedAttempt, setSubmittedAttempt] = useState<TestAttempt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hasAutoSubmitted = useRef(false);

  const handleFinalSubmit = useCallback(async () => {
    if (submitting || submittedAttempt) return;
    setSubmitting(true);
    setError(null);
    try {
      const attempt = await onSubmitAnswers(test.id, answers);
      setSubmittedAttempt(attempt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit examination.');
    } finally {
      setSubmitting(false);
    }
  }, [answers, onSubmitAnswers, submitting, submittedAttempt, test.id]);

  useEffect(() => {
    if (submittedAttempt) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          if (!hasAutoSubmitted.current) {
            hasAutoSubmitted.current = true;
            void handleFinalSubmit();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [handleFinalSubmit, submittedAttempt]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const isLowTime = secondsLeft < 60;

  if (submittedAttempt) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 max-w-2xl mx-auto shadow-sm space-y-5">
        <div className="flex items-center gap-3 text-emerald-700">
          <CheckCircle2 className="w-7 h-7 shrink-0" />
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900">
              Examination Submitted Successfully
            </h2>
            <p className="text-sm text-slate-500">{test.title} · {subjectName}</p>
          </div>
        </div>

        {test.resultsPublished ? (
          <div className="grid grid-cols-3 gap-4 p-4 bg-[#F8FAFC] border border-slate-200 rounded-lg">
            <div>
              <p className="text-xs text-slate-500">Score Obtained</p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                {submittedAttempt.score}/{submittedAttempt.totalMarks}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Percentage</p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-blue-700 mt-1">
                {submittedAttempt.percentage}%
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Questions Answered</p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                {Object.keys(answers).length}/{test.questions.length}
              </p>
            </div>
          </div>
        ) : (
          <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-900">
            Your responses have been recorded. Results will be visible once your teacher publishes them.
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-[#0F2342] hover:bg-[#1E3A5F] text-white text-sm font-medium rounded-lg cursor-pointer"
          >
            Return to Examinations
          </button>
        </div>
      </div>
    );
  }

  const question = test.questions[currentIdx];
  const answeredCount = Object.keys(answers).length;

  return (
    <div className="space-y-5">
      {/* Exam Header Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-blue-700">{subjectName}</p>
          <h2 className="font-display text-lg font-semibold text-slate-900">{test.title}</h2>
        </div>
        <div className="flex items-center gap-4">
          <div
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border font-mono text-base font-semibold tabular-nums ${
              isLowTime
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-slate-50 border-slate-200 text-slate-900'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>
              {mins}:{secs}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 rounded-lg cursor-pointer"
          >
            Exit Exam
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Question Area */}
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between min-h-[340px]">
          {question ? (
            <div className="space-y-5">
              <div className="flex items-center justify-between text-xs text-slate-500 font-mono">
                <span>
                  Question {currentIdx + 1} of {test.questions.length}
                </span>
                <span>{question.marks} Marks</span>
              </div>

              <h3 className="text-base sm:text-lg font-medium text-slate-900 leading-relaxed">
                {question.prompt}
              </h3>

              <div className="space-y-2.5">
                {question.options.map((opt, idx) => {
                  const selected = answers[question.id] === idx;
                  return (
                    <label
                      key={idx}
                      className={`flex items-center gap-3 p-3.5 border rounded-lg cursor-pointer transition-colors ${
                        selected
                          ? 'border-[#2563EB] bg-blue-50/50 text-slate-900'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`q_${question.id}`}
                        checked={selected}
                        onChange={() => setAnswers((prev) => ({ ...prev, [question.id]: idx }))}
                        className="accent-[#2563EB]"
                      />
                      <span className="font-mono text-xs font-semibold text-slate-500 w-5">
                        {String.fromCharCode(65 + idx)}.
                      </span>
                      <span className="text-sm">{opt}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">This test has no questions.</p>
          )}

          <div className="pt-6 mt-6 border-t border-slate-100 flex items-center justify-between">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-lg cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </button>

            {currentIdx < test.questions.length - 1 ? (
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => Math.min(test.questions.length - 1, i + 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2342] hover:bg-[#1E3A5F] rounded-lg cursor-pointer"
              >
                Next
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleFinalSubmit()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-blue-700 disabled:opacity-60 rounded-lg cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {submitting ? 'Submitting...' : 'Submit Examination'}
              </button>
            )}
          </div>
        </div>

        {/* Question Palette */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 h-fit space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-slate-900">Question Navigator</h4>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {answeredCount}/{test.questions.length}
            </span>
          </div>

          <div className="grid grid-cols-5 gap-2">
            {test.questions.map((q, idx) => {
              const isAnswered = answers[q.id] !== undefined;
              const isCurrent = idx === currentIdx;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIdx(idx)}
                  className={`h-9 rounded-lg text-xs font-mono font-semibold border transition-colors cursor-pointer ${
                    isCurrent
                      ? 'border-[#2563EB] bg-[#2563EB] text-white'
                      : isAnswered
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-500">
            <p>Answered: {answeredCount} questions</p>
            <p>Remaining: {test.questions.length - answeredCount} questions</p>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleFinalSubmit()}
            className="w-full py-2.5 px-4 bg-[#0F2342] hover:bg-[#1E3A5F] disabled:opacity-60 text-white text-xs font-medium rounded-lg cursor-pointer"
          >
            {submitting ? 'Submitting...' : 'Finish & Submit Test'}
          </button>
        </div>
      </div>
    </div>
  );
}
