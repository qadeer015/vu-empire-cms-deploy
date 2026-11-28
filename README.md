VU EMPIRE
A comprehensive web application designed for Virtual University of Pakistan (VULMS) students to enhance their learning experience with easy access to course materials, interactive quizzes, and AI-powered assistance.

🌟 Features
📚 Course Management
256+ Courses: Access all Virtual University courses with complete handouts

Lecture-wise Materials: Download individual lecture PDFs and MCQs

Custom Range Selection: Generate handouts and MCQs for specific lecture ranges (e.g., Lecture 1-10)

Session-based Enrollment: Join courses according to your semester session

Automatic Session Management: Seamless transition between academic sessions

📄 Resource Library
Complete Course Handouts: Download full course PDFs

Past Papers: Access previous years' examination papers

Assignments: Get assignment materials and solutions

GDB Solutions: Guided Discussion Board solutions

MCQ Collections: Topic-wise multiple choice questions

🎯 Interactive Learning
Full Course Assessments: Comprehensive quizzes for entire courses

Progress Tracking: Monitor quiz attempt history and performance

Performance Analytics: Visual insights using Chart.js

🤖 AI Assistant
Gemini AI Integration: Smart chatbot for academic assistance

Contextual Responses: Answers all types of academic queries
Apllication Live at: [https://vuempire.online/]

## Extension release API

The public release endpoints are available without authentication:

- `GET /api/releases` returns the complete changelog, newest release first.
- `GET /api/releases/latest` returns the latest release (or `null` if there are no releases).

Both endpoints return `{ "success": true, "data": ... }`. Each release has a
`version`, an ISO `releasedAt` date (`YYYY-MM-DD`), and an ordered `changes`
array. Each change contains a `type` (`feature`, `improve`, or `fix`) and a
`description`.

Apply database changes with `npm run db:migrate`.

Administrators can create, edit, and delete releases and their changelog entries
from **Release Changelog** in the CMS sidebar at `/releases`.

## Extension installation users

After a user signs in, associate their account with the browser's extension
installation by sending an authenticated request to
`POST /api/ext-installations/users` with `{ "installationId": "..." }`.
The authenticated user's ID is added once to the installation's `users` JSON
array; multiple accounts can be associated with the same installation.
Run `npm run db:migrate` to add the column to an existing database.
