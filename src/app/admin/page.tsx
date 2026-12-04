import { notFound } from "next/navigation";
import PageHero from "@/components/PageHero/PageHero";
import { isLocalAdminEnabled } from "@/lib/admin/answer-validation";
import { getAdminAnswerData } from "@/lib/data/admin-answers";
import AdminAnswerManager from "./AdminAnswerManager";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

// I keep this un-authenticated admin page available only on the local dev server.
export default async function AdminPage() {
  if (!isLocalAdminEnabled()) {
    notFound();
  }

  let categories;

  try {
    categories = await getAdminAnswerData();
  } catch (error) {
    console.error("Couldn't load local admin data:", error);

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