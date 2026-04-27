const fs = require('fs');
const path = require('path');

const docsDir = 'd:/Cortex/docs';
const files = fs.readdirSync(docsDir).filter(f => f.endsWith('.html'));

for (const file of files) {
  const filePath = path.join(docsDir, file);
  let content = fs.readFileSync(filePath, 'utf8');

  // Add favicon to head
  if (!content.includes('rel="icon"')) {
    content = content.replace('</head>', '    <link rel="icon" type="image/png" href="logo.png">\n</head>');
  }

  // Update logo in navbar and footer
  content = content.replace(/<a href="index\.html" class="logo( mb-4)?">Cortex<span>OS<\/span><\/a>/g, 
    '<a href="index.html" class="logo$1"><img src="logo.png" width="28" height="28" style="border-radius:6px;"> Cortex<span>OS</span></a>');

  fs.writeFileSync(filePath, content);
}
console.log('Successfully updated all HTML files with logo and favicon!');
