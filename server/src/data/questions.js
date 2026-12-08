// Seed data. correctIndex is 0-based (0 = first option).
export const questions = [
  {
    text: 'Which keyword declares a block-scoped variable that cannot be reassigned?',
    options: ['var', 'let', 'const', 'static'],
    correctIndex: 2,
  },
  {
    text: 'What does `typeof null` return in JavaScript?',
    options: ['"null"', '"object"', '"undefined"', '"number"'],
    correctIndex: 1,
  },
  {
    text: 'Which HTTP status code means "Not Found"?',
    options: ['200', '301', '404', '500'],
    correctIndex: 2,
  },
  {
    text: 'Which array method returns a new array containing only the elements that pass a test?',
    options: ['map()', 'filter()', 'reduce()', 'forEach()'],
    correctIndex: 1,
  },
  {
    text: 'What does CSS stand for?',
    options: ['Computer Style Sheets', 'Cascading Style Sheets', 'Creative Style System', 'Colorful Style Sheets'],
    correctIndex: 1,
  },
  {
    text: 'Which React hook is used to run side effects such as data fetching?',
    options: ['useState', 'useMemo', 'useEffect', 'useRef'],
    correctIndex: 2,
  },
  {
    text: 'Which HTTP method is conventionally used to replace an existing resource?',
    options: ['GET', 'POST', 'PUT', 'HEAD'],
    correctIndex: 2,
  },
  {
    text: 'In MongoDB, what is the name of the default primary key field?',
    options: ['id', '_id', 'key', 'pk'],
    correctIndex: 1,
  },
  {
    text: "What is the result of `2 + '2'` in JavaScript?",
    options: ['4', '"22"', 'NaN', 'TypeError'],
    correctIndex: 1,
  },
  {
    text: 'Which HTML tag is used for the most important (largest) heading?',
    options: ['<head>', '<h6>', '<h1>', '<header>'],
    correctIndex: 2,
  },
  {
    text: 'Which command creates a package.json for a new Node.js project?',
    options: ['npm start', 'npm init', 'node init', 'npm build'],
    correctIndex: 1,
  },
  {
    text: 'What does JWT stand for?',
    options: ['Java Web Token', 'JSON Web Token', 'JavaScript Web Tool', 'JSON Wide Transfer'],
    correctIndex: 1,
  },
];
