import Card from "@/components/Card/Card";
import PageHero from "@/components/PageHero/PageHero";
import styles from "./page.module.css";

// I define this page's title and description so browsers and search engines can identify and summarize it.
// I export them as metadata so Next.js can add them to the page's document head.
export const metadata = {
  title: "Categories | US Citizenship Flashcards",
  description: "Explore U.S. citizenship civics test question categories.",
};

// I make this page asynchronous so I can wait for the category data before rendering.
export default async function CategoriesPage() {
  return (
    <>
      {/* I use the shared PageHero to introduce my categories page. */}
      <PageHero
        kicker="U.S. Citizenship Flashcards"
        title="Categories"
        description="Study questions for the U.S. naturalization civics test."
      />
    </>
  );
}