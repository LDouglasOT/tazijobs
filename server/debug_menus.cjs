const fs = require('fs');
const content = fs.readFileSync('src/bot/flows/overseas/index.ts', 'utf8');
const lines = content.split('\n');
let inMenu = false;
let menuStartLine = -1;
let optionsStartLine = -1;
let optionsEndLine = -1;
let braceDepth = 0;
let bracketDepth = 0;
const menusToFix = [];

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  
  // Detect menu start
  if ((line.includes('await c.menu({') || line.includes('return c.menu({')) && !inMenu) {
    inMenu = true;
    menuStartLine = i;
    braceDepth = 0;
    bracketDepth = 0;
    optionsStartLine = -1;
    optionsEndLine = -1;
    continue;
  }
  
  if (inMenu) {
    // Track brace depth for the overall menu object
    for (const ch of line) {
      if (ch === '{') braceDepth++;
      if (ch === '}') braceDepth--;
    }
    
    // Find options array start
    if (optionsStartLine === -1 && line.includes('options:')) {
      optionsStartLine = i;
      // Start tracking bracket depth from this line
      bracketDepth = 0;
      for (let j = optionsStartLine; j <= i; j++) {
        for (const ch of lines[j]) {
          if (ch === '[') bracketDepth++;
          if (ch === ']') bracketDepth--;
        }
      }
      // If we're already at 0, the array is on the same line
      if (bracketDepth === 0) {
        optionsEndLine = i;
      }
    }
    
    // Track bracket depth for options array
    if (optionsStartLine !== -1 && optionsEndLine === -1) {
      for (const ch of line) {
        if (ch === '[') bracketDepth++;
        if (ch === ']') bracketDepth--;
      }
      if (bracketDepth === 0) {
        optionsEndLine = i;
      }
    }
    
    // Check if menu already has Main Menu
    const hasMainMenu = line.includes('nav:or_start');
    
    // Detect menu end (when braceDepth returns to 0)
    if (braceDepth === 0 && optionsStartLine !== -1) {
      console.log(`Menu at line ${menuStartLine + 1}: braceDepth=0, optionsStart=${optionsStartLine + 1}, optionsEnd=${optionsEndLine + 1}, hasMainMenu=${hasMainMenu}`);
      console.log(`  Line ${i + 1}: ${line.trim()}`);
      if (!hasMainMenu) {
        menusToFix.push({ start: menuStartLine, optionsStart: optionsStartLine, optionsEnd: optionsEndLine, end: i });
      }
      inMenu = false;
      menuStartLine = -1;
      optionsStartLine = -1;
      optionsEndLine = -1;
    }
  }
}

console.log('Menus missing Main Menu:', menusToFix.length);