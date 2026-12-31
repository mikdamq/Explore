// Wraps the slim builds in snippets for an Elementor HTML widget.
// Each piece runs in an iframe, so the theme's styles cannot reach it. Base64 keeps
// WordPress filters from altering the code. The plain text is there for search engines
// and for visitors without JavaScript.
import { readFileSync, writeFileSync } from 'node:fs'

const pick = (source, key, indent) =>
  [...source.matchAll(new RegExp(`^ {${indent}}${key}: '(.*)',$`, 'gm'))].map((m) => m[1])
const list = (names, texts, expected) => {
  if (names.length !== expected || texts.length !== expected) throw new Error('Text not found')
  return `<ol>\n${names.map((n, i) => `<li><strong>${n}</strong>: ${texts[i]}</li>`).join('\n')}\n</ol>`
}

const heuristics = readFileSync('src/heuristics/heuristics.tsx', 'utf8')
const keepers = readFileSync('src/mirror/keepers.tsx', 'utf8')
const names = pick(keepers, 'name', 6)
const whys = pick(keepers, 'why', 6)
const every = (all, offset) => all.filter((_, i) => i % 2 === offset)

const phases = readFileSync('src/diamond/phases.ts', 'utf8')
const methods = [...phases.matchAll(/^      m\('(.*)', '(.*)'\),$/gm)].map((m) => m[1])
const aims = pick(phases, 'aim', 4).map((aim, i) => `${aim} ${methods.slice(i * 5, i * 5 + 5).join(', ')}.`)

const laws = readFileSync('src/laws/laws.ts', 'utf8')

const journey = readFileSync('src/journey/steps.ts', 'utf8')

const game = readFileSync('src/puck/game.ts', 'utf8')
const notes = pick(game, 'note', 4)

const knob = readFileSync('src/knob/game.ts', 'utf8')

const pieces = [
  {
    file: 'heuristics',
    title: 'Heuristic evaluation dial',
    background: '#dd0f1c',
    text: `<h1>10 usability heuristics</h1>
<p>Jakob Nielsen's checklist as an interactive dial for rating how badly a product breaks each one.</p>
${list(pick(heuristics, 'name', 4), pick(heuristics, 'rule', 4), 10)}`,
  },
  {
    file: 'mirror',
    title: 'RTL mirror',
    background: '#0a0a0b',
    text: `<h1>What should not flip in RTL design</h1>
<p>Drag a seam across a banking app to turn it from English to Arabic. Most of it mirrors. Five things refuse.</p>
${list(every(names, 0), every(whys, 0), 5)}
<div lang="ar" dir="rtl">
${list(every(names, 1), every(whys, 1), 5)}
</div>`,
  },
  {
    file: 'diamond',
    title: 'Double Diamond',
    background: '#ff2d33',
    text: `<h1>The Double Diamond design process</h1>
<p>The Design Council's four phases as one interactive component. Pick a method for each phase.</p>
${list(pick(phases, 'name', 4), aims, 4)}`,
  },
  {
    file: 'laws',
    title: 'Laws of UX button',
    background: '#ff2d33',
    text: `<h1>Eight laws of UX in one button</h1>
<p>One button that changes how it behaves to prove each law, and times you while it does.</p>
${list(pick(laws, 'name', 4), pick(laws, 'statement', 4), 8)}`,
  },
  {
    file: 'journey',
    title: 'Journey String',
    background: '#ff2d33',
    text: `<h1>A user journey map you can pull</h1>
<p>Six steps of buying something online, tied to one string. A weight slides to the worst moment. How to fix each one:</p>
${list(pick(journey, 'name', 4), pick(journey, 'fix', 4), 6)}`,
  },
  {
    file: 'puck',
    title: 'Priority Puck',
    background: '#ff2d33',
    text: `<h1>Learn to prioritise with one puck</h1>
<p>A short game about impact and effort. Flick each idea to where it belongs.</p>
${list(pick(game, 'verdict', 4).slice(2), pick(game, 'lesson', 4).slice(2).map((l, i) => `${notes[i + 2]}. ${l}`), 4)}`,
  },
  {
    file: 'knob',
    title: 'Contrast Knob',
    background: '#ff2d33',
    text: `<h1>How good is your eye for contrast?</h1>
<p>A short game about colour contrast and accessibility. Turn the knob until the text looks readable, then see the real ratio.</p>
${list(pick(knob, 'title', 4).map((t) => t.replace(/\.$/, '')), pick(knob, 'lesson', 4), 6)}`,
  },
]

for (const { file, title, background, text } of pieces) {
  const page = readFileSync(`dist/wordpress/${file}.html`)
  const id = `mq-${file}`
  const snippet = `<!-- ${title}: paste into one Elementor HTML widget. -->
<style>
#${id}{position:relative;left:50%;width:100vw;margin-left:-50vw;background:${background};color:#fff;min-height:100vh;min-height:100svh}
#${id} iframe{display:block;width:100%;height:100vh;height:100svh;border:0}
#${id} .mq-text{max-width:680px;margin:0 auto;padding:48px 24px}
</style>
<div id="${id}"><div class="mq-text">
${text}
</div></div>
<script>
(function(){
var bytes=Uint8Array.from(atob("${page.toString('base64')}"),function(c){return c.charCodeAt(0)});
var frame=document.createElement("iframe");
frame.title="${title}";
frame.allow="clipboard-write";
frame.srcdoc=new TextDecoder().decode(bytes);
document.getElementById("${id}").replaceChildren(frame);
})();
</script>
`
  writeFileSync(`dist/${file}-elementor.html`, snippet)
  console.log(`dist/${file}-elementor.html ${Math.round(snippet.length / 1024)} KB`)
}
