// I use Next.js navigation and the shared hero to build the admin page.
import { notFound } from "next/navigation";
import PageHero from "@/components/PageHero/PageHero";
// I check whether admin access is enabled and load the answer data from SQL.
import { isLocalAdminEnabled } from "@/lib/admin/answer-validation";
import { getAdminAnswerData } from "@/lib/data/admin-answers";
import AdminAnswerManager from "./AdminAnswerManager";
// I use local styles to display a database loading error.
import styles from "./page.module.css";

// I force this page to render per request so it can use current database data.
export const dynamic = "force-dynamic";

// I render the admin page on the server and provide its data to the client component.
export default async function AdminPage() {
  // I hide the route with a 404 response unless the app is running in development.
  if (!isLocalAdminEnabled()) {
    notFound();
  }

  let categories;

  try {
    // I fetch the categories, questions, and answers that the admin panel needs.
    categories = await getAdminAnswerData();
  } catch (error) {
    // I log the technical error for debugging while showing a friendly message to the user.
    console.error("Couldn't load local admin data:", error);

    // I keep the page heading visible and explain that the database data could not be loaded.
    return (
      <>
        <PageHero
          kicker="Administrator"
          title="Manage answers"
          description="Choose a question to review and maintain its accepted answers."
        />
        <p className={styles.notice} role="alert">
          We couldn&apos;t load the database data. Check your local connection
          and try again.
        </p>
      </>
    );
  }

  // I render the page heading and pass the loaded categories into the answer manager.
  return (
    <>
      <PageHero
        kicker="Administrator"
        title="Manage answers"
        description="Choose a question to review and maintain its accepted answers."
      />
      <AdminAnswerManager initialCategories={categories} />
    </>
  );
}