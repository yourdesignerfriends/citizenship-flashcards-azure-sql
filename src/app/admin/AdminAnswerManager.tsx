"use client";

import { useState, type FormEvent } from "react";
import type {
  AdminAnswer,
  AdminAnswerCategory,
} from "@/lib/data/admin-answers";
import styles from "./page.module.css";

type AdminAnswerManagerProps = {
  initialCategories: AdminAnswerCategory[];
};

type Feedback = {
  kind: "success" | "error";
  message: string;
};

// I check unknown JSON values before using them in the interface.
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// I read API responses and show the server's validation message when an action fails.
async function readApiResponse(response: Response): Promise<unknown> {
  let payload: unknown = null;

  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const message =
      isRecord(payload) && typeof payload.error === "string"
        ? payload.error
        : `The request failed with status ${response.status}.`;

    throw new Error(message);
  }

  return payload;
}

// I verify that a successful add or edit response contains an answer.
function parseSavedAnswer(payload: unknown): AdminAnswer {
  if (!isRecord(payload) || !isRecord(payload.answer)) {
    throw new Error("The server returned an invalid answer.");
  }

  const answer = payload.answer;

  if (typeof answer.id !== "number" || typeof answer.text !== "string") {
    throw new Error("The server returned an invalid answer.");
  }

  return { id: answer.id, text: answer.text };
}

// I keep the question list read-only while letting the administrator manage answers.
export default function AdminAnswerManager({
  initialCategories,
}: AdminAnswerManagerProps) {
  const [categories, setCategories] = useState(initialCategories);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(
    initialCategories[0]?.id ?? null
  );
  const [selectedQuestionId, setSelectedQuestionId] = useState<number | null>(
    initialCategories[0]?.questions[0]?.id ?? null
  );
  const [searchText, setSearchText] = useState("");
  const [answerDrafts, setAnswerDrafts] = useState<Record<number, string>>({});
  const [newAnswerText, setNewAnswerText] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const selectedCategory =
    categories.find((category) => category.id === selectedCategoryId) ?? null;

  const filteredQuestions =
    selectedCategory?.questions.filter((question) =>
      question.question
        .toLowerCase()
        .includes(searchText.trim().toLowerCase())
    ) ?? [];

  const selectedQuestion =
    selectedCategory?.questions.find(
      (question) => question.id === selectedQuestionId
    ) ?? null;

  // I select the first question whenever the administrator changes category.
  function handleCategoryChange(categoryIdText: string) {
    const categoryId = Number(categoryIdText);
    const category =
      categories.find((item) => item.id === categoryId) ?? null;

    setSelectedCategoryId(category?.id ?? null);
    setSelectedQuestionId(category?.questions[0]?.id ?? null);
    setSearchText("");
    setFeedback(null);
  }

  // I keep the selected question visible in the editor when the search changes.
  function handleSearchChange(value: string) {
    setSearchText(value);

    const normalizedValue = value.trim().toLowerCase();
    const matches =
      selectedCategory?.questions.filter((question) =>
        question.question.toLowerCase().includes(normalizedValue)
      ) ?? [];

    if (!matches.some((question) => question.id === selectedQuestionId)) {
      setSelectedQuestionId(matches[0]?.id ?? null);
    }
  }

  // I replace an answer locally after the server confirms the change.
  function replaceAnswerLocally(savedAnswer: AdminAnswer) {
    setCategories((currentCategories) =>
      currentCategories.map((category) => ({
        ...category,
        questions: category.questions.map((question) => ({
          ...question,
          answers: question.answers.map((answer) =>
            answer.id === savedAnswer.id ? savedAnswer : answer
          ),
        })),
      }))
    );

    setAnswerDrafts((currentDrafts) => ({
      ...currentDrafts,
      [savedAnswer.id]: savedAnswer.text,
    }));
  }

  // I save an edited answer through the development-only API.
  async function saveAnswer(answer: AdminAnswer) {
    const answerText = (answerDrafts[answer.id] ?? answer.text).trim();

    if (answerText.length === 0 || answerText.length > 500) {
      setFeedback({
        kind: "error",
        message: "Answers must contain between 1 and 500 characters.",
      });
      return;
    }

    if (answerText === answer.text) {
      return;
    }

    setIsBusy(true);
    setFeedback(null);

    try {
      const response = await fetch("/api/dev/admin/answers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answerId: answer.id, answerText }),
      });

      const savedAnswer = parseSavedAnswer(await readApiResponse(response));
      replaceAnswerLocally(savedAnswer);
      setFeedback({ kind: "success", message: "Answer updated." });
    } catch (error) {
      setFeedback({
        kind: "error",
        message:
          error instanceof Error ? error.message : "Could not update the answer.",
      });
    } finally {
      setIsBusy(false);
    }
  }

  // I add a new accepted answer to the currently selected question.
  async function addAnswer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedQuestion) {
      return;
    }

    const answerText = newAnswerText.trim();

    if (answerText.length === 0 || answerText.length > 500) {
      setFeedback({
        kind: "error",
        message: "Answers must contain between 1 and 500 characters.",
      });
      return;
    }

    setIsBusy(true);
    setFeedback(null);

    try {
      const response = await fetch("/api/dev/admin/answers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionId: selectedQuestion.id,
          answerText,
        }),
      });

      const savedAnswer = parseSavedAnswer(await readApiResponse(response));

      setCategories((currentCategories) =>
        currentCategories.map((category) => ({
          ...category,
          questions: category.questions.map((question) =>
            question.id === selectedQuestion.id
              ? { ...question, answers: [...question.answers, savedAnswer] }
              : question
          ),
        }))
      );

      setNewAnswerText("");
      setFeedback({ kind: "success", message: "Answer added." });
    } catch (error) {
      setFeedback({
        kind: "error",
        message:
          error instanceof Error ? error.message : "Could not add the answer.",
      });
    } finally {
      setIsBusy(false);
    }
  }

  // I confirm and delete an answer only when another answer will remain.
  async function deleteAnswer(answer: AdminAnswer) {
    if (!selectedQuestion) {
      return;
    }

    if (selectedQuestion.answers.length <= 1) {
      setFeedback({
        kind: "error",
        message: "Each question must keep at least one answer.",
      });
      return;
    }

    const confirmed = window.confirm(
      `Delete this answer?\n\n${answer.text}`
    );

    if (!confirmed) {
      return;
    }

    setIsBusy(true);
    setFeedback(null);

    try {
      const response = await fetch("/api/dev/admin/answers", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answerId: answer.id }),
      });

      await readApiResponse(response);

      setCategories((currentCategories) =>
        currentCategories.map((category) => ({
          ...category,
          questions: category.questions.map((question) => ({
            ...question,
            answers: question.answers.filter(
              (item) => item.id !== answer.id
            ),
          })),
        }))
      );

      setAnswerDrafts((currentDrafts) => {
        const nextDrafts = { ...currentDrafts };
        delete nextDrafts[answer.id];
        return nextDrafts;
      });

      setFeedback({ kind: "success", message: "Answer deleted." });
    } catch (error) {
      setFeedback({
        kind: "error",
        message:
          error instanceof Error ? error.message : "Could not delete the answer.",
      });
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <>
      <section className={styles.panel} aria-labelledby="questions-title">
        <div className={styles.panelHeading}>
          <div>
            <p className={styles.eyebrow}>Step 1</p>
            <h2 className={styles.panelTitle} id="questions-title">
              Choose a question
            </h2>
          </div>
        </div>

        <div className={styles.filters}>
          <label className={styles.field} htmlFor="category-filter">
            <span>Category</span>
            <select
              id="category-filter"
              value={selectedCategoryId ?? ""}
              onChange={(event) => handleCategoryChange(event.target.value)}
            >
              <option value="">Select a category</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.field} htmlFor="question-search">
            <span>Search questions</span>
            <input
              id="question-search"
              type="search"
              value={searchText}
              placeholder="Search by question text"
              onChange={(event) => handleSearchChange(event.target.value)}
              disabled={!selectedCategory}
            />
          </label>
        </div>

        {filteredQuestions.length > 0 ? (
          <ul className={styles.questionList}>
            {filteredQuestions.map((question) => (
              <li key={question.id}>
                <button
                  className={`${styles.questionChoice} ${
                    selectedQuestion?.id === question.id
                      ? styles.questionChoiceSelected
                      : ""
                  }`}
                  type="button"
                  aria-pressed={selectedQuestion?.id === question.id}
                  onClick={() => {
                    setSelectedQuestionId(question.id);
                    setFeedback(null);
                  }}
                >
                  <span>{question.question}</span>
                  <span className={styles.questionAnswerCount}>
                    {question.answers.length}{" "}
                    {question.answers.length === 1 ? "answer" : "answers"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.emptyState}>
            {selectedCategory
              ? "No questions match this category or search."
              : "Select a category to see its questions."}
          </p>
        )}
      </section>

      {feedback && (
        <p
          className={`${styles.feedback} ${
            feedback.kind === "error"
              ? styles.feedbackError
              : styles.feedbackSuccess
          }`}
          role={feedback.kind === "error" ? "alert" : "status"}
        >
          {feedback.message}
        </p>
      )}

      {selectedQuestion ? (
        <section className={styles.panel} aria-labelledby="answers-title">
          <div className={styles.panelHeading}>
            <div>
              <p className={styles.eyebrow}>Step 2</p>
              <h2 className={styles.panelTitle} id="answers-title">
                Accepted answers
              </h2>
            </div>
            <span className={styles.countBadge}>
              {selectedQuestion.answers.length}{" "}
              {selectedQuestion.answers.length === 1 ? "answer" : "answers"}
            </span>
          </div>

          <div className={styles.selectedQuestion}>
            <span className={styles.fieldLabel}>Selected question</span>
            <p>{selectedQuestion.question}</p>
          </div>

          {selectedQuestion.answers.map((answer, index) => {
            const answerText = answerDrafts[answer.id] ?? answer.text;
            const canDelete = selectedQuestion.answers.length > 1;

            return (
              <div className={styles.answerRow} key={answer.id}>
                <label className={styles.field} htmlFor={`answer-${answer.id}`}>
                  <span className={styles.answerLabel}>
                    <span>Answer {index + 1}</span>
                    <span className={styles.answerId}>ID: {answer.id}</span>
                  </span>
                  <input
                    id={`answer-${answer.id}`}
                    type="text"
                    maxLength={500}
                    value={answerText}
                    onChange={(event) =>
                      setAnswerDrafts((currentDrafts) => ({
                        ...currentDrafts,
                        [answer.id]: event.target.value,
                      }))
                    }
                  />
                </label>

                <div className={styles.answerActions}>
                  <button
                    className={styles.saveButton}
                    type="button"
                    disabled={
                      isBusy ||
                      answerText.trim().length === 0 ||
                      answerText.trim() === answer.text
                    }
                    onClick={() => saveAnswer(answer)}
                  >
                    Save
                  </button>
                  <button
                    className={styles.deleteButton}
                    type="button"
                    disabled={isBusy || !canDelete}
                    aria-describedby={
                      canDelete ? undefined : "last-answer-note"
                    }
                    onClick={() => deleteAnswer(answer)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            );
          })}

          {selectedQuestion.answers.length === 1 && (
            <p className={styles.helperText} id="last-answer-note">
              Each question must keep at least one answer, so its last answer
              cannot be deleted.
            </p>
          )}

          {selectedQuestion.answers.length === 0 && (
            <p className={styles.emptyState}>
              This question has no answers yet. Add one below.
            </p>
          )}

          <form className={styles.addAnswer} onSubmit={addAnswer}>
            <label className={styles.field} htmlFor="new-answer">
              <span>Add another accepted answer</span>
              <input
                id="new-answer"
                type="text"
                maxLength={500}
                value={newAnswerText}
                placeholder="Enter a new accepted answer"
                onChange={(event) => setNewAnswerText(event.target.value)}
              />
            </label>
            <button
              className={styles.addButton}
              type="submit"
              disabled={isBusy || newAnswerText.trim().length === 0}
            >
              Add answer
            </button>
          </form>
        </section>
      ) : (
        <p className={styles.emptyState}>
          Choose a question to view and manage its answers.
        </p>
      )}
    </>
  );
}