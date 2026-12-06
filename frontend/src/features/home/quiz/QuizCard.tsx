/**
 * Mini eligibility quiz (S-01, own lazy chunk): red-gradient card, one yes/no
 * question at a time with progress dots, then a result that links to the full
 * check (S-02). The decision comes from quizLogic → evaluateEligibility, so it
 * always matches the real rules. The question area is a polite live region,
 * so screen readers hear each new question and the result.
 */
import { AnimatePresence, m } from "motion/react";
import { useRef, useState } from "react";
import { useRoutePath } from "@/app/paths";
import { Button, ButtonLink, Icon } from "@/design-system";
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { cn } from "@/lib/cn";
import { answerQuiz, currentQuestion, QUIZ_QUESTIONS, quizOutcome, type QuizAnswers } from "./quizLogic";

const FADE = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -10 },
  transition: { duration: 0.2 },
} as const;

export default function QuizCard() {
  const { t, lang } = useI18n();
  const q = t.home.quiz;
  const to = useRoutePath();
  const [answers, setAnswers] = useState<QuizAnswers>([]);
  const question = currentQuestion(answers);
  const outcome = quizOutcome(answers);
  const total = QUIZ_QUESTIONS.length;
  const region = useRef<HTMLDivElement>(null);
  // The clicked button disappears with its question: once the next one has
  // faded in, put keyboard focus on its first button (only after a click here).
  const wantsFocus = useRef(false);
  // Called when an entering block finishes (not when the old one exits).
  const focusFirstButton = () => {
    if (!wantsFocus.current) return;
    wantsFocus.current = false;
    region.current?.querySelector<HTMLElement>("button, a")?.focus();
  };
  const answer = (value: boolean) => {
    wantsFocus.current = true;
    setAnswers((prev) => answerQuiz(prev, value));
  };
  const restart = () => {
    wantsFocus.current = true;
    setAnswers([]);
  };

  return (
    <section aria-labelledby="quiz-title" className="flex flex-col gap-5 rounded-lg bg-deep p-6 text-surface shadow-raised md:p-8">
      <div>
        <h3 id="quiz-title" className="flex items-center gap-2 text-h4 font-bold">
          <Icon name="activity" size={22} className="text-gold-light" />
          {q.title}
        </h3>
        <p className="mt-1 text-sm text-surface/85">{q.lead}</p>
      </div>

      {/* Progress dots: done = gold, current = white, upcoming = faint. */}
      <div className="flex items-center gap-2" aria-hidden="true">
        {QUIZ_QUESTIONS.map((key, index) => (
          <span
            key={key}
            className={cn(
              "h-2 rounded-full transition-[background-color,opacity] duration-200",
              index < answers.length ? "w-6 bg-gold-light" : index === answers.length ? "w-6 bg-surface" : "w-2 bg-surface/35",
            )}
          />
        ))}
      </div>

      <div ref={region} aria-live="polite" className="min-h-[9.5rem]">
        <AnimatePresence mode="wait" initial={false}>
          {question ? (
            <m.div key={question} {...FADE} onAnimationComplete={(definition) => definition === FADE.animate && focusFirstButton()} className="flex flex-col gap-5">
              <div>
                <p className="text-xs font-semibold tracking-wide text-surface/80">
                  {interpolate(q.progress, { n: formatNumber(answers.length + 1, lang), total: formatNumber(total, lang) })}
                </p>
                <p className="mt-1 text-lg font-bold">{q.questions[question]}</p>
              </div>
              <div className="flex gap-3">
                <Button variant="gold" className="min-w-24" onClick={() => answer(true)}>
                  {q.yes}
                </Button>
                <Button variant="outline-light" className="min-w-24" onClick={() => answer(false)}>
                  {q.no}
                </Button>
              </div>
            </m.div>
          ) : (
            <m.div key="result" {...FADE} onAnimationComplete={(definition) => definition === FADE.animate && focusFirstButton()} className="flex flex-col gap-4">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface/15">
                  <Icon name={outcome === "likely" ? "check-circle" : "clock"} size={22} className="text-gold-light" />
                </span>
                <div>
                  <p className="text-lg font-bold">{outcome === "likely" ? q.likelyTitle : q.notNowTitle}</p>
                  <p className="mt-1 text-sm text-surface/90">{outcome === "likely" ? q.likelyText : q.notNowText}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <ButtonLink to={to("eligibility")} variant="gold" trailingIcon="arrow-right">
                  {q.fullCheck}
                </ButtonLink>
                <Button variant="outline-light" leadingIcon="refresh" onClick={restart}>
                  {q.restart}
                </Button>
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
