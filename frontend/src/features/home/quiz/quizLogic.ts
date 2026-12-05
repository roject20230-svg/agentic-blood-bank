/**
 * Home mini-quiz (S-01 "Who can donate?"): four yes/no questions, one at a
 * time. No rules of its own: the answers are turned into the same input the
 * full check uses and judged by evaluateEligibility (S-02), so the quiz can
 * never disagree with the real eligibility rules.
 */
import { addDays, toIsoDay } from "@/lib/dates";
import { evaluateEligibility, MIN_AGE, MIN_WEIGHT_KG } from "@/features/eligibility/logic";
import type { EligibilityAnswers } from "@/features/eligibility/types";

/** The questions, in order (keys of t.home.quiz.questions). */
export const QUIZ_QUESTIONS = ["age", "weight", "wellToday", "interval"] as const;
export type QuizQuestion = (typeof QUIZ_QUESTIONS)[number];

/** Answers given so far, in question order (true = "Yes"). */
export type QuizAnswers = readonly boolean[];

export type QuizOutcome = "likely" | "notNow";

/** Record the answer to the current question (ignored once the quiz is complete). */
export function answerQuiz(answers: QuizAnswers, value: boolean): QuizAnswers {
  return answers.length >= QUIZ_QUESTIONS.length ? answers : [...answers, value];
}

/** The question to show now, or null when every question is answered. */
export function currentQuestion(answers: QuizAnswers): QuizQuestion | null {
  return QUIZ_QUESTIONS[answers.length] ?? null;
}

/**
 * Turn yes/no answers into the full-check input. A "No" becomes a value just
 * outside the allowed range (e.g. age 17, last donation a month ago).
 */
export function toEligibilityAnswers(answers: QuizAnswers, today: Date): EligibilityAnswers {
  const [age = true, weight = true, wellToday = true, interval = true] = answers;
  return {
    age: age ? MIN_AGE : MIN_AGE - 1,
    weight_kg: weight ? MIN_WEIGHT_KG : MIN_WEIGHT_KG - 1,
    feels_well: wellToday,
    last_donation: interval ? null : toIsoDay(addDays(today, -30)),
    antibiotics_last_7_days: false,
    recent: [],
    conditions: [],
  };
}

/** The result once all four questions are answered; null before that. */
export function quizOutcome(answers: QuizAnswers, today: Date = new Date()): QuizOutcome | null {
  if (answers.length < QUIZ_QUESTIONS.length) return null;
  return evaluateEligibility(toEligibilityAnswers(answers, today), today).status === "eligible" ? "likely" : "notNow";
}
