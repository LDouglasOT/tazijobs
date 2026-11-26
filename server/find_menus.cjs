const fs = require('fs');
const content = fs.readFileSync('src/bot/flows/overseas/index.ts', 'utf8');
const lines = content.split('\n');
let inMenu = false;
let menuStartLine = -1;
let optionsStartLine = -1;
let braceDepth = 0;
const menusToFix = [];

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  const trimmed = line.trim();
  
  // Detect menu start
  if ((line.includes('await c.menu({') || line.includes('return c.menu({')) && !inMenu) {
    inMenu = true;
    menuStartLine = i;
    braceDepth = 0;
    optionsStartLine = -1;
    continue;
  }
  
  if (inMenu) {
    // Track brace depth
    for (const ch of line) {
      if (ch === '{') braceDepth++;
      if (ch === '}') braceDepth--;
    }
    
    // Find options array start
    if (optionsStartLine === -1 && line.includes('options:')) {
      optionsStartLine = i;
    }
    
    // Check if menu already has Main Menu
    const hasMainMenu = line.includes('nav:or_start');
    
    // Detect menu end (when braceDepth returns to 0)
    if (braceDepth === 0 && optionsStartLine !== -1) {
      if (!hasMainMenu) {
        menusToFix.push({ start: menuStartLine, optionsStart: optionsStartLine, end: i });
      }
      inMenu = false;
      menuStartLine = -1;
      optionsStartLine = -1;
    }
  }
}

console.log('Menus missing Main Menu:', menusToFix.length);
menusToFix.forEach((m, idx) => {
  console.log(`${idx + 1}: Lines ${m.start + 1}-${m.end + 1}, options at ${m.optionsStart + 1}`);
  // Show context
  for (let j = m.start; j <= Math.min(m.start + 5, m.end); j++) {
    console.log('  ' + lines[j]);
  }
  console.log('  ...');
  for (let j = Math.max(m.optionsStart, m.end - 5); j <= m.end; j++) {
    console.log('  ' + lines[j]);
  }
  console.log('');
});