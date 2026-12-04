// I use Next.js Link for client-side navigation back to the categories page.
import Link from "next/link";
// I use notFound to trigger Next.js's 404 page when the URL slug does not match a category.
import { notFound } from "next/navigation";
// I reuse my PageHero component so the category header matches the rest of my app.
import PageHero from "@/components/PageHero/PageHero";
// I use this client component for flipping cards and navigating through the category.
import FlashcardDeck from "@/components/FlashcardDeck/FlashcardDeck";
// I import the server-side query that loads a category, its questions, and its answers by slug.
import { getCategoryFlashcardsBySlug } from "@/lib/data/flashcards";
// I import local styles for this dynamic flashcards page.
import styles from "./page.module.css";

// I define the route props expecting params as a promise containing the dynamic URL slug.
type CategoryFlashcardsPageProps = {
  params: Promise<{ slug: string }>;
};

// I force dynamic rendering so the page always fetches fresh data on each request.
export const dynamic = "force-dynamic";

// I make this page async so I can await route params and load the category flashcards before rendering.
export default async function CategoryFlashcardsPage({
  params,
}: CategoryFlashcardsPageProps) {
  // I await the params promise and read the slug from the URL.
  const { slug } = await params;
  // I fetch the matching category along with its questions and answers for this slug.
  const category = await getCategoryFlashcardsBySlug(slug);

  // I render the 404 not-found view when no category matches the slug.
  if (!category) {
    notFound();
  }

  return (
    <>
      {/* I provide a link back to the categories overview. */}
      <Link className={styles.backLink} href="/categories">
        Back to categories
      </Link>

      {/* I pass the category name and total question count into my shared PageHero. */}
      <PageHero
        kicker="U.S. Citizenship Flashcards"
        title={category.name}
        description={`${category.questions.length} questions in this category`}
      />

      {/* I show the interactive deck when questions exist, or an empty message otherwise. */}
      {category.questions.length > 0 ? (
        <FlashcardDeck questions={category.questions} />
      ) : (
        // I show a fallback message when the category exists but currently has no questions.
        <p className={styles.emptyState}>
          There are no questions in this category yet.
        </p>
      )}
    </>
  );
}