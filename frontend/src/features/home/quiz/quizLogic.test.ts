/** Home mini-quiz flow (S-01): one question at a time, judged by the S-02 rules. */
import { describe, expect, it } from "vitest";
import { answerQuiz, currentQuestion, QUIZ_QUESTIONS, quizOutcome, toEligibilityAnswers, type QuizAnswers } from "./quizLogic";

const TODAY = new Date(2026, 11, 5);

const answerAll = (values: boolean[]): QuizAnswers => values.reduce<QuizAnswers>((acc, value) => answerQuiz(acc, value), []);

describe("quiz flow", () => {
  it("asks the four questions in order, then stops", () => {
    let answers: QuizAnswers = [];
    const asked: string[] = [];
    for (let i = 0; i < QUIZ_QUESTIONS.length; i += 1) {
      asked.push(currentQuestion(answers) ?? "");
      answers = answerQuiz(answers, true);
    }
    expect(asked).toEqual(["age", "weight", "wellToday", "interval"]);
    expect(currentQuestion(answers)).toBeNull();
  });

  it("ignores extra answers once complete", () => {
    const done = answerAll([true, true, true, true]);
    expect(answerQuiz(done, false)).toBe(done);
  });

  it("has no outcome until every question is answered", () => {
    expect(quizOutcome(answerAll([true, true, true]), TODAY)).toBeNull();
  });
});

describe("quiz outcome (uses evaluateEligibility)", () => {
  it("is 'likely' when every answer is Yes", () => {
    expect(quizOutcome(answerAll([true, true, true, true]), TODAY)).toBe("likely");
  });

  it.each([
    ["age", [false, true, true, true]],
    ["weight", [true, false, true, true]],
    ["not well today", [true, true, false, true]],
    ["donated recently", [true, true, true, false]],
  ])("is 'notNow' when the answer about %s is No", (_label, values) => {
    expect(quizOutcome(answerAll(values), TODAY)).toBe("notNow");
  });

  it("maps a recent donation to a date one month ago", () => {
    expect(toEligibilityAnswers([true, true, true, false], TODAY).last_donation).toBe("2026-11-05");
  });
});
