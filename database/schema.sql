-- I create the Categories table with an auto incrementing ID, name, and unique slug so I can group civics questions cleanly.
CREATE TABLE Categories (
    CategoryId INT IDENTITY PRIMARY KEY,
    Name NVARCHAR(120) NOT NULL,
    Slug NVARCHAR(120) NOT NULL UNIQUE
);

-- I create the Questions table linked to Categories so each civics question belongs to a category and cascades on delete.
CREATE TABLE Questions (
    QuestionId INT IDENTITY PRIMARY KEY,
    QuestionText NVARCHAR(500) NOT NULL,
    CategoryId INT NOT NULL REFERENCES Categories(CategoryId) ON DELETE CASCADE
);

-- I create the Answers table linked to Questions so each civics question can store multiple valid answers and cascade on delete.
CREATE TABLE Answers (
    AnswerId INT IDENTITY PRIMARY KEY,
    AnswerText NVARCHAR(500) NOT NULL,
    QuestionId INT NOT NULL REFERENCES Questions(QuestionId) ON DELETE CASCADE
);