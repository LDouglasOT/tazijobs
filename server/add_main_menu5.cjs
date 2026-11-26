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
      // Reset bracket depth and scan from this line forward
      bracketDepth = 0;
      for (let j = optionsStartLine; j < lines.length; j++) {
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
      // Skip single-line options arrays (those ending with '],' on the same line as 'options:')
      const optionsLine = lines[optionsStartLine];
      const isSingleLine = optionsLine.includes('options:') && optionsLine.includes(']');
      
      if (!hasMainMenu && !isSingleLine) {
        menusToFix.push({ start: menuStartLine, optionsStart: optionsStartLine, optionsEnd: optionsEndLine, end: i });
      }
      inMenu = false;
      menuStartLine = -1;
      optionsStartLine = -1;
      optionsEndLine = -1;
    }
  }
}

console.log('Menus missing Main Menu (multi-line):', menusToFix.length);

// Now apply fixes in reverse order to preserve line numbers
let newLines = [...lines];
for (const menu of menusToFix.reverse()) {
  const { optionsEnd } = menu;
  if (optionsEnd !== -1 && optionsEnd < newLines.length) {
    // Check if the last option already has Main Menu (duplicate check)
    const prevLine = newLines[optionsEnd - 1];
    if (prevLine.includes('nav:or_start')) {
      console.log('Skipping duplicate at menu line', menu.start + 1);
      continue;
    }
    
    // Add comma to previous line if needed
    const prevLineTrimmed = prevLine.trim();
    if (!prevLineTrimmed.endsWith(',') && !prevLineTrimmed.endsWith('[')) {
      newLines[optionsEnd - 1] = prevLine + ',';
    }
    
    // Add the Main Menu option before the closing ]
    const indent = '        '; // 8 spaces typical for options
    const mainMenuOption = `${indent}{ id: 'nav:or_start', title: '🏠 Main Menu' }`;
    
    newLines.splice(optionsEnd, 0, mainMenuOption);
  } else {
    console.log('Could not find optionsEnd for menu at line', menu.start + 1);
  }
}

// Write the modified file
fs.writeFileSync('src/bot/flows/overseas/index.ts', newLines.join('\n'));
console.log('Done! Added Main Menu to', menusToFix.length, 'menus');