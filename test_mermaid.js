import { generateMermaidER } from './src/utils/mermaidGenerator.js';

const parsedData = {
  Users: [
    { id: 1, name: "Alice", email: "alice@example.com" },
    { id: 2, name: "Bob", email: "bob@example.com" }
  ],
  Posts: [
    { post_id: 10, title: "Hello", content: "World" }
  ]
};

console.log(generateMermaidER(parsedData));
