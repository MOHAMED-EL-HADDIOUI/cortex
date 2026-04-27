import fs from 'fs'

const content = fs.readFileSync('d:\\Cortex\\src\\components\\canvas\\canvas-view.tsx', 'utf8')
const lines = content.split('\n')

let openDivs = []
let openButtons = []

lines.forEach((line, i) => {
  const lineNum = i + 1
  if (lineNum < 1245) return

  // Find tags that are NOT self-closing
  // Regex: <tag ... > (not ending in />)
  const divOpens = (line.match(/<div(\s|>)(?![^>]*\/>)/g) || [])
  const divCloses = line.match(/<\/div>/g) || []
  const btnOpens = (line.match(/<button(\s|>)(?![^>]*\/>)/g) || [])
  const btnCloses = line.match(/<\/button>/g) || []

  divOpens.forEach(() => openDivs.push(lineNum))
  divCloses.forEach(() => {
    if (openDivs.length > 0) openDivs.pop()
    else console.log('Extra </div> at line', lineNum)
  })

  btnOpens.forEach(() => openButtons.push(lineNum))
  btnCloses.forEach(() => {
    if (openButtons.length > 0) openButtons.pop()
    else console.log('Extra </button> at line', lineNum)
  })
})

console.log('Unclosed divs started at lines:', openDivs)
console.log('Unclosed buttons started at lines:', openButtons)
