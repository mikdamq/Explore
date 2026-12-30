// Wraps the slim heuristics build in a snippet for an Elementor HTML widget.
// The piece runs in an iframe, so the theme's styles cannot reach it. Base64 keeps
// WordPress filters from altering the code. The plain text is there for search engines
// and for visitors without JavaScript.
import { readFileSync, writeFileSync } from 'node:fs'

const page = readFileSync('dist/wordpress/heuristics.html', 'utf8')
const source = readFileSync('src/heuristics/heuristics.tsx', 'utf8')
const pick = (key) => [...source.matchAll(new RegExp(`^    ${key}: '(.*)',$`, 'gm'))].map((m) => m[1])
const rules = pick('rule')
const list = pick('name').map((name, i) => `<li><strong>${name}.</strong> ${rules[i]}</li>`)
if (list.length !== 10 || rules.length !== 10) throw new Error('Expected ten heuristics')

const snippet = `<!-- Heuristic evaluation dial: paste into one Elementor HTML widget. -->
<style>
#hx-dial{position:relative;left:50%;width:100vw;margin-left:-50vw;background:#dd0f1c;color:#fff;min-height:100vh;min-height:100svh}
#hx-dial iframe{display:block;width:100%;height:100vh;height:100svh;border:0}
#hx-dial .hx-text{max-width:680px;margin:0 auto;padding:48px 24px}
</style>
<div id="hx-dial"><div class="hx-text">
<h1>10 usability heuristics</h1>
<p>Jakob Nielsen's checklist as an interactive dial for rating how badly a product breaks each one.</p>
<ol>
${list.join('\n')}
</ol>
</div></div>
<script>
(function(){
var bytes=Uint8Array.from(atob("${Buffer.from(page).toString('base64')}"),function(c){return c.charCodeAt(0)});
var frame=document.createElement("iframe");
frame.title="Heuristic evaluation dial";
frame.allow="clipboard-write";
frame.srcdoc=new TextDecoder().decode(bytes);
document.getElementById("hx-dial").replaceChildren(frame);
})();
</script>
`
writeFileSync('dist/heuristics-elementor.html', snippet)
console.log(`dist/heuristics-elementor.html ${Math.round(snippet.length / 1024)} KB`)
