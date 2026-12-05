import { marked } from 'marked'
import katex from 'katex'
export function renderMd(src) {
  const maths = []
  const put = (m, display) => { maths.push(katex.renderToString(m, { displayMode: display, throwOnError: false })); return `@@MATH${maths.length - 1}@@` }
  let s = src.replace(/\$\$([\s\S]+?)\$\$/g, (_, m) => put(m, true))
  s = s.replace(/\$([^$\n]+?)\$/g, (_, m) => put(m, false))
  return marked.parse(s).replace(/@@MATH(\d+)@@/g, (_, i) => maths[+i])
}
