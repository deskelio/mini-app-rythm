import { readFile, writeFile } from 'node:fs/promises'

const output = new URL('../dist-marketplace/', import.meta.url);
let html = await readFile(new URL('marketplace/index.html', output), 'utf8');
if (!/<script\b[^>]*\bsrc="\/assets\//.test(html) || !/<link\b[^>]*\bhref="\/assets\//.test(html)) {
    throw new Error('Expected the marketplace build to contain its JavaScript and CSS assets');
}

for (const match of [...html.matchAll(/<script\b[^>]*\bsrc="\/(assets\/[^"]+)"[^>]*><\/script>/g)]) {
    const script = await readFile(new URL(match[1], output), 'utf8');
    html = html.replace(match[0], () => '<script type="module">' + script.replace(/<\/script/gi, '<\\/script') + '</script>');
}
for (const match of [...html.matchAll(/<link\b[^>]*\bhref="\/(assets\/[^"]+\.css)"[^>]*>/g)]) {
    const css = await readFile(new URL(match[1], output), 'utf8');
    html = html.replace(match[0], () => '<style>' + css + '</style>');
}

await writeFile(new URL('../marketplace.html', import.meta.url), html);
