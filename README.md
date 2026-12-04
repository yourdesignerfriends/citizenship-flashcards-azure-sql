# Overview

I built this application to help people prepare for the U.S. naturalization civics test with digital flashcards. I organize questions into categories, and I let learners reveal answers, move between cards, and restart a completed deck.

I use Azure SQL as the relational database for the categories, questions, and accepted answers. My Next.js application retrieves that data on the server. In the development-only admin panel, I can edit, add, or delete accepted answers; those changes are saved directly to the configured database. I keep the question text read-only in that panel.

I created this project to practice building a full-stack application, connecting a web interface to a relational database, and maintaining related data.

**Software demo video:** I will add my 4–5 minute YouTube demonstration here after I record the application, code, and database walkthrough.

## Running the application

I need Node.js, npm, and an Azure SQL database to run the application.

1. I run `database/schema.sql` against my Azure SQL database to create the tables.

2. I create a `.env.local` file in the project root and set my database connection values and I keep these credentials private and never commit them to source control. I also make sure my development machine is allowed through the Azure SQL firewall.

3. I install the dependencies and start the development server:
   npm install
   npm run dev

4. I open [http://localhost:3000](http://localhost:3000), choose **Study now**, and select a category to begin studying.

# Relational Database

I use Azure SQL Database and define my schema in `database/schema.sql`. I separate the data into three related tables:

- **Categories** stores each category's name and unique URL slug.
- **Questions** stores the question text and a foreign key to its category.
- **Answers** stores accepted answer text and a foreign key to its question. A question can have multiple accepted answers.

I use auto-generated integer IDs for each table. I define foreign keys from `Questions` to `Categories` and from `Answers` to `Questions`, with cascading deletes so dependent records are removed with their parent.

# Development Environment

I developed this application with Visual Studio Code, Node.js, npm, and Azure SQL Database. I use Next.js with the App Router, React, and TypeScript for the application, and the `mssql` package to connect to SQL Server.

# Useful Websites

- I use the [Next.js documentation](https://nextjs.org/docs) to build the application and its routes.
- I use the [Microsoft Azure SQL documentation](https://learn.microsoft.com/azure/azure-sql/) to configure and work with my database.
- I use the [`node-mssql` documentation](https://github.com/tediousjs/node-mssql) to connect my server-side code to SQL Server.

# Future Work

- I plan to add authentication before making answer management available outside local development.
- I plan to add automated tests for the database-backed pages and answer-management actions.
- I plan to deploy my app on Vercel