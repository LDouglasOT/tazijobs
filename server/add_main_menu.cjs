const fs = require('fs');
const content = fs.readFileSync('src/bot/flows/overseas/index.ts', 'utf8');
const lines = content.split('\n');
let inMenu = false;
let menuStartLine = -1;
let optionsStartLine = -1;
let optionsEndLine = -1;
let braceDepth = 0;
const menusToFix = [];

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  
  // Detect menu start
  if ((line.includes('await c.menu({') || line.includes('return c.menu({')) && !inMenu) {
    inMenu = true;
    menuStartLine = i;
    braceDepth = 0;
    optionsStartLine = -1;
    optionsEndLine = -1;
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
    
    // Find options array end (the closing ] of options array)
    if (optionsStartLine !== -1 && optionsEndLine === -1) {
      // Look for the closing bracket of options array
      // We need to track bracket depth within the options array
      let bracketDepth = 0;
      for (let j = optionsStartLine; j <= i; j++) {
        for (const ch of lines[j]) {
          if (ch === '[') bracketDepth++;
          if (ch === ']') bracketDepth--;
        }
        if (bracketDepth === 0 && j > optionsStartLine) {
          optionsEndLine = j;
          break;
        }
      }
    }
    
    // Check if menu already has Main Menu
    const hasMainMenu = line.includes('nav:or_start');
    
    // Detect menu end (when braceDepth returns to 0)
    if (braceDepth === 0 && optionsStartLine !== -1) {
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

// Now apply fixes in reverse order to preserve line numbers
let newLines = [...lines];
for (const menu of menusToFix.reverse()) {
  const { optionsEnd } = menu;
  if (optionsEnd !== -1 && optionsEnd < newLines.length) {
    // Check if the line before optionsEnd already ends with comma
    const prevLine = newLines[optionsEnd - 1];
    const needsComma = !prevLine.trim().endsWith(',');
    
    // Add the Main Menu option before the closing ]
    const indent = '        '; // 8 spaces typical for options
    const mainMenuOption = `${indent}{ id: 'nav:or_start', title: '🏠 Main Menu' }${needsComma ? ',' : ''}`;
    
    newLines.splice(optionsEnd, 0, mainMenuOption);
  }
}

// Write the modified file
fs.writeFileSync('src/bot/flows/overseas/index.ts', newLines.join('\n'));
console.log('Done! Added Main Menu to', menusToFix.length, 'menus');