import { readFileSync } from 'fs'
const content = readFileSync('src/routes.ts', 'utf8')
const lines = content.split('\n')
for (let i = 145; i < 165; i++) {
  const line = lines[i]
  const bytes = []
  for (let j = 0; j < line.length; j++) {
    bytes.push(line.charCodeAt(j).toString(16).padStart(4, '0'))
  }
  console.log((i+1).toString().padStart(3) + ': ' + line + ' | bytes: ' + bytes.join(' '))
}