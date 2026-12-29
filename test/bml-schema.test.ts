import { expect, test } from 'bun:test';
import { kindOf, langOf } from '../src/lib/filetypes';
import { highlightFile, render } from '../src/lib/render';

/** Compare the tokens in both palettes without pinning any particular theme colour. */
function colours(html: string) {
  const tokens = new Map<string, string>();
  for (const [, style, text] of html.matchAll(/<span style="(--shiki-light:[^"]+;--shiki-dark:[^"]+)">([^<]+)<\/span>/g)) {
    tokens.set(text!.trim(), style!);
  }
  return (token: string) => {
    expect(tokens.has(token), token).toBe(true);
    return tokens.get(token)!;
  };
}

test('BML files and schema fences share a grammar and preserve passive source', async () => {
  const file = 'FMT/example.SCHEMA';
  expect(kindOf(file)).toBe('code');
  expect(langOf(file)).toBe('schema');
  const source = 'schema FMT.Example\n  text: "<script> # text" ## private\n';
  const fence = await render('```schema\n' + source + '```\n', { rootId: 'r', docPath: 'a.md', docUrl: p => p });
  const page = await highlightFile(source, langOf(file));
  expect(page).toContain('id="L2" data-line="2"');
  for (const html of [page, fence.html]) {
    expect(html).not.toContain('<script>');
    const colour = colours(html);
    expect(new Set(['schema', 'FMT.Example', 'text', '"&lt;script&gt; # text"', '## private'].map(colour)).size).toBe(5);
  }
});

test('BML comments, references, formulas, units and literals', async () => {
  const colour = colours(await highlightFile(String.raw`# comment
  _skip: b"abc"
  name[rest]: S.Point
  check .a.b and $last is true
  warn false r" # pattern" i"word"
  calc label = f"value {.field + -8}" ## note
  size: 0x1F 8.0 1.5 %km
  value#suffix: 12 # after`, 'schema'));
  for (const word of ['warn', 'calc', 'rest', 'and', 'is']) expect(colour(word)).toBe(colour('check'));
  for (const value of ['-8', '8.0', '1.5', '%km', '12', 'true', 'false', '$last', '.field', '.a.b']) {
    expect(colour(value)).toBe(colour('0x1F'));
  }
  expect(colour('name')).not.toBe(colour('S.Point'));
  expect(colour('_skip')).not.toBe(colour('name'));
  expect(colour('# after')).toBe(colour('## note'));
  expect(colour('# comment')).not.toBe(colour('r" # pattern"'));
  expect(colour('b"abc"')).toBe(colour('i"word"'));
});

test('embedded JSON, YAML and CSV return to BML at the closing brace', async () => {
  const colour = colours(await highlightFile(`const{
  DATA: json{ {"key": {"nested": "}"}} } # after
  META: yaml{
    title: "ok"
  }
  ROWS: Table(S.Row) csv{
    first,second
  }
}
struct Tail: U`, 'schema'));
  expect(colour('"nested"')).toBe(colour('"key"'));
  expect(colour('# after')).not.toBe(colour('"key"'));
  expect(colour('title')).not.toBe(colour('"ok"'));
  expect(colour('first,')).not.toBe(colour('second'));
  expect(colour('struct')).toBe(colour('const'));
  expect(colour('Tail')).toBe(colour('U'));
});
