# QuizBlitz — Live Classroom Quiz (Kahoot Clone)

A full-stack real-time classroom quiz application built with **Express**, **Mongoose**, **Socket.IO**, **JWT + bcrypt**, **Node `crypto`**, and **React (Vite + React Router + Context API + Fetch API)**.

## Features
- **Authentication & Security**: User registration and login with `bcrypt` password hashing and `jsonwebtoken` access + refresh token rotation.
- **Role-Based Access Control (RBAC)**: `student`, `teacher`, and `admin` roles with RBAC middleware protecting teacher quiz CRUD routes and admin routes.
- **Quiz CRUD**: Teachers create, edit, and delete quizzes with questions, multiple-choice options, correct answer index, and per-question/quiz topics.
- **Crypto-PIN Live Sessions**: Starting a live session generates a unique 6-digit PIN via Node's `crypto.randomInt`.
- **Real-Time Classroom Gameplay (`socket.io`)**:
  - Teacher starts the quiz and advances questions live.
  - Students join with the PIN, receive each question simultaneously (without leaking the correct answer), and submit answers.
  - Each answer is persisted to MongoDB `Result` with **+10 points** awarded per correct answer.
- **Unique Twist — Missed Questions Report by Topic**: After the quiz, a MongoDB aggregation pipeline (`$match` → `$unwind` → `$group` → `$sort` → `$group` by topic) generates a report of the questions most students got wrong, grouped by topic.

## Collections (`backend/src/models`)
- `User`
- `Quiz`
- `Session`
- `Result`

## Setup & Running Locally

### 1. Backend
```bash
cd backend
npm install
# Configure backend/.env (MONGO_URI pointing to local MongoDB or MongoDB Atlas)
npm run seed   # Optional: creates demo teacher, students, admin, and sample quiz
npm run dev
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`. Vite proxies `/api` and `/socket.io` requests to `http://localhost:5000`.

### 3. Automated Integration Tests
```bash
cd backend
npm test
```
Runs end-to-end tests against an in-memory MongoDB instance (`mongodb-memory-server`) covering JWT auth & refresh rotation, bcrypt hashing, RBAC, Quiz CRUD, crypto PIN generation, Socket.IO live gameplay, `+10` scoring, and the topic-grouped MongoDB aggregation report.

### Demo Accounts (created by `npm run seed`)
- **Teacher**: `teacher@quizblitz.dev` / `Password123!`
- **Student 1**: `student1@quizblitz.dev` / `Password123!`
- **Student 2**: `student2@quizblitz.dev` / `Password123!`
- **Admin**: `admin@quizblitz.dev` / `Password123!`
