// I use Card to turn each database category into a link to its flashcards.
import Card from "@/components/Card/Card";
// I use PageHero to give this page the same introductory banner as the rest of the app.
import PageHero from "@/components/PageHero/PageHero";
// I load category data from Azure SQL and use CategorySummary to type each result.
import { getCategories, type CategorySummary } from "@/lib/data/categories";
// I apply the styles scoped to the categories page.
import styles from "./page.module.css";

// I export page metadata so browsers and search engines have a clear title and description.
export const metadata = {
  title: "Categories | US Citizenship Flashcards",
  description: "Explore U.S. citizenship civics test question categories.",
};

// I force dynamic rendering so each request queries Azure SQL instead of serving prerendered data.
export const dynamic = "force-dynamic";

// I render the categories overview page using live data joined from Azure SQL.
export default async function CategoriesPage() {
  // I keep null as the initial value so a failed query can be distinguished from an empty list.
  let categories: CategorySummary[] | null = null;

  // I catch database errors so the page can render a friendly error message instead of crashing.
  try {
    categories = await getCategories();
  } catch (error) {
    console.error("Couldn't load categories:", error);
  }

  return (
    <>
      {/* I display the shared header banner for the categories page. */}
      <PageHero
        kicker="U.S. Citizenship Flashcards"
        title="Categories"
        description="Study questions for the U.S. naturalization civics test."
      />

      <div className={styles.cardList}>
        {/* I check null first to surface database errors before checking for an empty result set. */}
        {categories === null ? (
          <p className={styles.emptyState} role="alert">
            We couldn&apos;t load categories right now. Please try again later.
          </p>
        ) : categories.length === 0 ? (
          /* I show an empty state when the SQL query succeeds but returns no category rows. */
          <p className={styles.emptyState}>There are no categories yet.</p>
        ) : (
          /* I map each SQL row to a Card using its database id as key and slug for the flashcards route. */
          categories.map((category) => (
            <Card
              key={category.id}
              href={`/flashcards/${category.slug}`}
              title={category.name}
              description={`${category.questionCount} questions`}
            />
          ))
        )}
      </div>
    </>
  );
}