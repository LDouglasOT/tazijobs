const fs = require('fs');
const content = fs.readFileSync('src/routes.ts', 'utf8');
const lines = content.split('\n');
for (let i = 150; i < 165; i++) {
  console.log(i+1 + ': ' + lines[i]);
}