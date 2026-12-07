import { generateTableSQL } from './src/utils/sqlGenerator.js';

const data = [
  { id: 1, name: "Alice", age: 30, empty: "" },
  { id: 2, name: "Bob", age: 25, empty: null }
];
const columns = [
  { header: 'ID', accessor: 'id' },
  { header: 'Name', accessor: 'name' },
  { header: 'Age', accessor: 'age' },
  { header: 'Empty', accessor: 'empty' }
];

console.log(generateTableSQL("Users", data, columns));
