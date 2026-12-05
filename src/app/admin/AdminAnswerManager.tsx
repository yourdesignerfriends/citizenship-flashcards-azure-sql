"use client";

import { useState, type FormEvent } from "react";
import type {
  AdminAnswer,
  AdminAnswerCategory,
} from "@/lib/data/admin-answers";
import styles from "./page.module.css";

// I receive the database data from the server-rendered admin page.
type AdminAnswerManagerProps = {
  initialCategories: AdminAnswerCategory[];
};

// I use this type to distinguish successful actions from errors in the UI.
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

  // I parse JSON when available, while allowing error responses without a JSON body.
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    // I prefer the API's error message and fall back to the HTTP status when needed.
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
  // I keep the server data in state so the UI can update after successful changes.
  const [categories, setCategories] = useState(initialCategories);

  // I select the first available category and question when the panel first loads.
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

  // I derive the selected records from their IDs instead of duplicating them in state.
  const selectedCategory =
    categories.find((category) => category.id === selectedCategoryId) ?? null;

  // I filter the current category's questions using the search text.
  const filteredQuestions =
    selectedCategory?.questions.filter((question) =>
      question.question
        .toLowerCase()
        .includes(searchText.trim().toLowerCase())
    ) ?? [];

  // I find the question whose answers are currently shown in the editor.
  const selectedQuestion =
    selectedCategory?.questions.find(
      (question) => question.id === selectedQuestionId
    ) ?? null;

  // I select the first question whenever the administrator changes category.
  function handleCategoryChange(categoryIdText: string) {
    const categoryId = Number(categoryIdText);
    const category =
      categories.find((item) => item.id === categoryId) ?? null;

    // I reset the question and search when the category changes.
    setSelectedCategoryId(category?.id ?? null);
    setSelectedQuestionId(category?.questions[0]?.id ?? null);
    setSearchText("");
    setFeedback(null);
  }

  // I keep the selected question visible in the editor when the search changes.
  function handleSearchChange(value: string) {
    setSearchText(value);

    // I find the questions that match the new search before updating the selection.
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

    // I enforce the same answer length limits as the database and API.
    if (answerText.length === 0 || answerText.length > 500) {
      setFeedback({
        kind: "error",
        message: "Answers must contain between 1 and 500 characters.",
      });
      return;
    }

    // I avoid a database request when the answer has not changed.
    if (answerText === answer.text) {
      return;
    }

    // I disable other actions while the update is in progress and clear old feedback.
    setIsBusy(true);
    setFeedback(null);

    try {
      // I send the answer ID and updated text to the API.
      const response = await fetch("/api/dev/admin/answers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answerId: answer.id, answerText }),
      });

      // I update the UI only after validating the successful response.
      const savedAnswer = parseSavedAnswer(await readApiResponse(response));
      replaceAnswerLocally(savedAnswer);
      setFeedback({ kind: "success", message: "Answer updated." });
    } catch (error) {
      // I show a useful error message if the request or response validation fails.
      setFeedback({
        kind: "error",
        message:
          error instanceof Error ? error.message : "Could not update the answer.",
      });
    } finally {
      // I re-enable the controls whether the request succeeds or fails.
      setIsBusy(false);
    }
  }

  // I add a new accepted answer to the currently selected question.
  async function addAnswer(event: FormEvent<HTMLFormElement>) {
    // I stop the browser from reloading the page when the form is submitted.
    event.preventDefault();

    if (!selectedQuestion) {
      return;
    }

    const answerText = newAnswerText.trim();

    // I reject empty answers and text that exceeds the database column limit.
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
    // I associate the new answer with the question currently being edited.
      const response = await fetch("/api/dev/admin/answers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionId: selectedQuestion.id,
          answerText,
        }),
      });

      // I add the answer to local state only after the API confirms it was saved.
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
    // I stop if no question is selected or if this is its last answer.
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

    // I ask for confirmation before permanently deleting the answer.
    const confirmed = window.confirm(
      `Delete this answer?\n\n${answer.text}`
    );

    if (!confirmed) {
      return;
    }

    setIsBusy(true);
    setFeedback(null);

    try {
    // I send only the answer ID because the API can identify its parent question.
      const response = await fetch("/api/dev/admin/answers", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answerId: answer.id }),
      });

      await readApiResponse(response);

      // I remove the deleted answer from the visible data after the API succeeds.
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

      // I also discard any unsaved draft belonging to the deleted answer.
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
      {/* I let the administrator choose a category and search its read-only questions. */}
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

        {/* I display only matching questions, or explain why the list is empty. */}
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

      {/* I report the result of the most recent add, edit, or delete action. */}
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
        // I show answer controls only after a question has been selected.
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

          {/* I show the selected question as read-only context for its answers. */}
          <div className={styles.selectedQuestion}>
            <span className={styles.fieldLabel}>Selected question</span>
            <p>{selectedQuestion.question}</p>
          </div>

          {/* I render each answer with its database ID and an editable text field. */}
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

                {/* I disable saving unchanged text and prevent deleting the final answer. */}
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

          {/* I explain why Delete is disabled when the question has one answer left. */}
          {selectedQuestion.answers.length === 1 && (
            <p className={styles.helperText} id="last-answer-note">
              Each question must keep at least one answer, so its last answer
              cannot be deleted.
            </p>
          )}

          {/* I explain when no answers exist so the administrator can add one. */}
          {selectedQuestion.answers.length === 0 && (
            <p className={styles.emptyState}>
              This question has no answers yet. Add one below.
            </p>
          )}

          {/* I submit a new accepted answer for the selected question. */}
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