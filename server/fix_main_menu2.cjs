const fs = require('fs');
const content = fs.readFileSync('src/bot/flows/overseas/index.ts', 'utf8');
const lines = content.split('\n');
let newLines = [];

// First pass: remove duplicate Main Menu entries and fix missing commas
let inOptions = false;
let optionCount = 0;
let lastOptionLine = -1;

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  const trimmed = line.trim();
  
  // Track when we enter/exit options array
  if (trimmed === 'options: [') {
    inOptions = true;
    optionCount = 0;
    lastOptionLine = -1;
  } else if (inOptions && trimmed === '],') {
    inOptions = false;
  }
  
  // Check for duplicate Main Menu entries
  if (trimmed.includes('nav:or_start') && trimmed.includes('Main Menu')) {
    // Check if previous non-empty line also has Main Menu
    let prevIdx = i - 1;
    while (prevIdx >= 0 && lines[prevIdx].trim() === '') prevIdx--;
    if (prevIdx >= 0 && lines[prevIdx].includes('nav:or_start') && lines[prevIdx].includes('Main Menu')) {
      console.log('Removing duplicate Main Menu at line', i + 1);
      continue; // Skip this duplicate line
    }
  }
  
  // Fix missing comma before Main Menu or before closing ]
  if (inOptions && (trimmed === ']' || trimmed === '],')) {
    // Check previous non-empty line
    let prevIdx = i - 1;
    while (prevIdx >= 0 && lines[prevIdx].trim() === '') prevIdx--;
    if (prevIdx >= 0) {
      const prevLine = lines[prevIdx];
      if (!prevLine.trim().endsWith(',') && !prevLine.trim().endsWith('[') && 
          !prevLine.trim().startsWith('//') && prevLine.trim() !== '') {
        // Add comma to previous line
        console.log('Adding comma to line', prevIdx + 1);
        newLines[newLines.length - 1] = prevLine + ',';
        continue;
      }
    }
  }
  
  newLines.push(line);
}

// Second pass: ensure each multi-line options array has exactly one Main Menu entry
let lines2 = newLines;
let finalLines = [];
let inMenu = false;
let menuOptionsStart = -1;
let menuOptionsEnd = -1;
let braceDepth = 0;
let bracketDepth = 0;

for (let i = 0; i < lines2.length; i++) {
  const line = lines2[i];
  const trimmed = line.trim();
  
  // Detect menu start
  if ((line.includes('await c.menu({') || line.includes('return c.menu({')) && !inMenu) {
    inMenu = true;
    braceDepth = 0;
    bracketDepth = 0;
    menuOptionsStart = -1;
    menuOptionsEnd = -1;
  }
  
  if (inMenu) {
    // Track brace depth
    for (const ch of line) {
      if (ch === '{') braceDepth++;
      if (ch === '}') braceDepth--;
    }
    
    // Find options array start
    if (menuOptionsStart === -1 && trimmed.includes('options:')) {
      menuOptionsStart = i;
      bracketDepth = 0;
      for (let j = menuOptionsStart; j < lines2.length; j++) {
        for (const ch of lines2[j]) {
          if (ch === '[') bracketDepth++;
          if (ch === ']') bracketDepth--;
        }
        if (bracketDepth === 0 && j > menuOptionsStart) {
          menuOptionsEnd = j;
          break;
        }
      }
    }
    
    // Detect menu end
    if (braceDepth === 0 && menuOptionsStart !== -1) {
      // Check if this is a multi-line options array
      const optionsLine = lines2[menuOptionsStart];
      const isSingleLine = optionsLine.includes('options:') && optionsLine.includes(']');
      
      // Check if Main Menu already exists in this menu's options
      let hasMainMenu = false;
      for (let j = menuOptionsStart; j <= menuOptionsEnd; j++) {
        if (lines2[j].includes('nav:or_start') && lines2[j].includes('Main Menu')) {
          hasMainMenu = true;
          break;
        }
      }
      
      if (!isSingleLine && !hasMainMenu) {
        // Need to add Main Menu - find the line before closing ]
        const insertIdx = menuOptionsEnd;
        const prevLineIdx = insertIdx - 1;
        
        // Ensure previous line has comma
        if (prevLineIdx >= 0) {
          const prevLine = finalLines[prevLineIdx];
          if (!prevLine.trim().endsWith(',') && !prevLine.trim().endsWith('[')) {
            finalLines[prevLineIdx] = prevLine + ',';
          }
        }
        
        // Insert Main Menu option
        const indent = '        ';
        finalLines.splice(insertIdx, 0, `${indent}{ id: 'nav:or_start', title: '🏠 Main Menu' }`);
        console.log('Added Main Menu to menu starting at line', menuOptionsStart + 1);
      }
      
      inMenu = false;
    }
  }
  
  finalLines.push(line);
}

fs.writeFileSync('src/bot/flows/overseas/index.ts', finalLines.join('\n'));
console.log('Done fixing file');