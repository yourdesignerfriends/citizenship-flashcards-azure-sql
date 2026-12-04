"use client";

import Link from "next/link";
import { useState } from "react";
import type { FlashcardQuestion } from "@/lib/data/flashcards";
import styles from "./FlashcardDeck.module.css";

type FlashcardDeckProps = {
  questions: FlashcardQuestion[];
};

// I manage the active card, its visible side, and the completion screen for this study session.
export default function FlashcardDeck({ questions }: FlashcardDeckProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [isComplete, setIsComplete] = useState(false);

  // I return to the question side whenever the learner moves to another card.
  function goToQuestion(index: number) {
    setCurrentIndex(index);
    setIsFlipped(false);
  }

  // I show the completion screen after the learner advances past the final card.
  function goToNextQuestion() {
    if (currentIndex === questions.length - 1) {
      setIsComplete(true);
      return;
    }

    goToQuestion(currentIndex + 1);
  }

  // I reset the deck so the learner can study the category again from the beginning.
  function restartDeck() {
    setCurrentIndex(0);
    setIsFlipped(false);
    setIsComplete(false);
  }

  // I show a separate ending screen with options to restart or choose another category.
  if (isComplete) {
    return (
      <section className={styles.deck} aria-labelledby="completion-title">
        <div className={styles.completionPanel}>
          <div className={styles.completionContent}>
            <span className={styles.confetti} aria-hidden="true">
              🎉
            </span>
            <p className={styles.completionLabel}>Flashcards</p>
            <h2 className={styles.completionTitle} id="completion-title">
              Completed!
            </h2>
            <p className={styles.cardCount}>
              {questions.length} {questions.length === 1 ? "card" : "cards"}
            </p>
          </div>

          <div className={styles.completionActions}>
            <button
              className={styles.restartButton}
              type="button"
              onClick={restartDeck}
            >
              Restart
            </button>
            <Link className={styles.categoriesLink} href="/categories">
              Back to categories
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const question = questions[currentIndex];

  // I let the learner turn the current card over and read its accepted answers.
  function renderAnswer() {
    if (question.answers.length === 0) {
      return (
        <>
          <p className={styles.sideLabel}>Answer</p>
          <p className={styles.cardText}>No answer available yet.</p>
        </>
      );
    }

    return (
      <>
        <p className={styles.sideLabel}>
          {question.answers.length > 1 ? "Accepted answers" : "Answer"}
        </p>
        <ul className={styles.answerList}>
          {question.answers.map((answer) => (
            <li key={answer.id}>{answer.text}</li>
          ))}
        </ul>
      </>
    );
  }

  return (
    <section className={styles.deck} aria-label="Flashcards">
      {/* I keep both faces in the card so CSS can flip it while hiding the inactive side from assistive technology. */}
      <div className={styles.cardScene}>
        <div className={`${styles.card} ${isFlipped ? styles.flipped : ""}`}>
          <div
            className={`${styles.face} ${styles.front}`}
            aria-hidden={isFlipped}
          >
            <p className={styles.sideLabel}>Question</p>
            <p className={styles.cardText}>{question.question}</p>
          </div>

          <div
            className={`${styles.face} ${styles.back}`}
            aria-hidden={!isFlipped}
          >
            {renderAnswer()}
          </div>
        </div>

        {/* I show the current position at the top inside the card. */}
        <p className={styles.progress} aria-live="polite">
          {currentIndex + 1} of {questions.length}
        </p>

        {/* I place the navigation arrows and flip action inside the card's bottom edge. */}
        <nav className={styles.controls} aria-label="Flashcard navigation">
          <button
            className={styles.arrow}
            type="button"
            aria-label="Previous question"
            disabled={currentIndex === 0}
            onClick={() => goToQuestion(currentIndex - 1)}
          >
            ‹
          </button>

          <button
            className={styles.flipControl}
            type="button"
            onClick={() => setIsFlipped((flipped) => !flipped)}
          >
            {isFlipped ? "Show question" : "Show answer"}
          </button>

          <button
            className={styles.arrow}
            type="button"
            aria-label={
              currentIndex === questions.length - 1
                ? "Complete flashcards"
                : "Next question"
            }
            onClick={goToNextQuestion}
          >
            ›
          </button>
        </nav>
      </div>
    </section>
  );
}
