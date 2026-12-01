require('dotenv').config();
const { connectDB } = require('./config/db');
const { User } = require('./models/User');
const { Quiz } = require('./models/Quiz');

async function seed() {
  await connectDB();

  const demoAccounts = [
    {
      name: 'Prof. Ada Lovelace',
      email: 'teacher@quizblitz.dev',
      password: 'Password123!',
      role: 'teacher',
    },
    {
      name: 'Alex Student',
      email: 'student1@quizblitz.dev',
      password: 'Password123!',
      role: 'student',
    },
    {
      name: 'Maya Student',
      email: 'student2@quizblitz.dev',
      password: 'Password123!',
      role: 'student',
    },
    {
      name: 'Admin User',
      email: 'admin@quizblitz.dev',
      password: 'Password123!',
      role: 'admin',
    },
  ];

  const usersByEmail = {};
  for (const acct of demoAccounts) {
    let user = await User.findOne({ email: acct.email });
    if (!user) {
      const passwordHash = await User.hashPassword(acct.password);
      user = await User.create({
        name: acct.name,
        email: acct.email,
        passwordHash,
        role: acct.role,
      });
      console.log(`Created ${acct.role}: ${acct.email}`);
    }
    usersByEmail[acct.email] = user;
  }

  const teacher = usersByEmail['teacher@quizblitz.dev'];
  const existingQuiz = await Quiz.findOne({ createdBy: teacher._id });
  if (!existingQuiz) {
    await Quiz.create({
      title: 'Full-Stack Web Fundamentals',
      description: 'Test your knowledge of JavaScript, HTTP, React, and MongoDB.',
      topic: 'Web Development',
      createdBy: teacher._id,
      questions: [
        {
          text: 'Which HTTP status code indicates a resource was successfully created?',
          topic: 'HTTP & REST',
          options: ['200 OK', '201 Created', '204 No Content', '400 Bad Request'],
          correctOptionIndex: 1,
        },
        {
          text: 'Which MongoDB aggregation stage flattens an array field into separate documents?',
          topic: 'MongoDB',
          options: ['$group', '$project', '$unwind', '$lookup'],
          correctOptionIndex: 2,
        },
        {
          text: 'In React, which hook lets you subscribe to a Context value?',
          topic: 'React',
          options: ['useState', 'useContext', 'useRef', 'useMemo'],
          correctOptionIndex: 1,
        },
        {
          text: 'Which Node.js core module provides cryptographically strong random values for PINs?',
          topic: 'Node.js Security',
          options: ['fs', 'path', 'crypto', 'events'],
          correctOptionIndex: 2,
        },
      ],
    });
    console.log('Created sample quiz: Full-Stack Web Fundamentals');
  }

  console.log('Seed complete.');
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
