# Overview

I built this application to help people prepare for the U.S. naturalization civics test with digital flashcards. Organize questions into categories, and let learners reveal answers, move between cards, and restart a completed deck.

I use Azure SQL as the relational database for the categories, questions, and accepted answers. My Next.js application retrieves that data on the server. In the development only admin panel, the user can edit, add, or delete accepted answers; those changes are saved directly to the configured database. I keep the question text read only in that panel.

[Software Demo Video](https://www.youtube.com/watch?v=CsvSGfrHbEA)

# Relational Database

I use Azure SQL Database and define my schema in `database/schema.sql`. I separate the data into three related tables:

- **Categories** stores each category's name and unique URL slug.
- **Questions** stores the question text and a foreign key to its category.
- **Answers** stores accepted answer text and a foreign key to its question. A question can have multiple accepted answers.

I use auto generated integer IDs for each table. I define foreign keys from `Questions` to `Categories` and from `Answers` to `Questions`, with cascading deletes so dependent records are removed with their parent.

My application retrieves data with SQL queries and uses LEFT JOIN to combine categories, questions, and answers. It displays the retrieved information as interactive flashcards.

My application also demonstrates all four data operations. I can insert a new answer, modify an existing answer, and delete an answer through the development admin panel. Server side code sends parameterized SQL requests to Azure SQL, receives the results, and uses them to update the interface. The LEFT JOIN between my tables also meets the additional database requirement.

# Development Environment

I developed this application with Visual Studio Code, Node.js, npm, and Azure SQL Database. Use Next.js with the App Router, React, and TypeScript for the application, and the `mssql` package to connect to SQL Server.

I need Node.js, npm, and an Azure SQL database to run the application.

1. Run `database/schema.sql` against my Azure SQL database to create the tables.

2. Create a `.env.local` file in the project root and set my database connection values and keep these credentials private and never commit them to source control. I also make sure my development machine is allowed through the Azure SQL firewall.

3. Install the dependencies and start the development server:
   npm install
   npm run dev

4. I open [http://localhost:3000](http://localhost:3000), choose **Study now**, and select a category to begin studying.

# Useful Websites

- [Next.js documentation](https://nextjs.org/docs) to build the application and its routes.
- [Microsoft Azure SQL documentation](https://learn.microsoft.com/azure/azure-sql/) to configure and work with my database.
- [`node-mssql` documentation](https://github.com/tediousjs/node-mssql) to connect my server-side code to SQL Server.

# Future Work

- Add authentication before making answer management available outside local development.
- I would like to add answer checking and practice quizzes so users can test their knowledge of the citizenship civics questions.
- Deploy my app on Vercel