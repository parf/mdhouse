import type { LanguageRegistration } from 'shiki';

const rules = [
  'check warn calc when if else match first_fit one_of while_fit optional before between until rest',
  'at within through as and or not in is exactly mod to extends automatic outside bml big_endian',
  'scale each separator escape continued eof eol spaces keep pad max unlimited align packed',
  'stream from key raw missing json yaml csv parquet',
].join(' ').replaceAll(' ', '|');

const escape = { match: '\\\\.', name: 'constant.character.escape' };

/** BML small data ends at a lone brace at the opening line's indentation. */
function dataBlock(lang: string, scope: string) {
  return {
    begin: `^([ \\t]*)(?:([A-Z][A-Z0-9_]*)\\s*:([^#"]*))?\\b(${lang})\\{[ \\t]*$`,
    beginCaptures: {
      2: { name: 'variable.other.constant' },
      3: { patterns: [{ include: '#expression' }] },
      4: { name: 'keyword.control' },
    },
    end: '^\\1\\}\\s*$',
    // CSV also matches an empty line. Limit it to nonempty rows so it cannot close the block at its opener.
    patterns: [lang === 'csv'
      ? { match: '^.+$', captures: { 0: { patterns: [{ include: scope }] } } }
      : { include: scope }],
  };
}

/** Shared TextMate grammar for .schema files and schema fences. */
export const bmlSchema: LanguageRegistration = {
  name: 'schema',
  scopeName: 'source.bml-schema',
  embeddedLangs: ['json', 'yaml', 'csv'],
  patterns: [
    dataBlock('json', 'source.json'),
    dataBlock('yaml', 'source.yaml'),
    dataBlock('csv', 'text.csv'),
    { match: '(?<!\\S)##?.*$', name: 'comment.line.number-sign' },
    {
      match: '\\b(schema|struct|type|cast|function|calc|stream)\\s+([A-Za-z_][\\w.]*)',
      captures: { 1: { name: 'keyword.control' }, 2: { name: 'entity.name.function' } },
    },
    { match: '\\b(schema|struct|type|enum|bits|cast|function|const|import|export|about|test)\\b', name: 'keyword.control' },
    { match: '^\\s*_[a-z0-9_]*(?=\\s*[:\\[])', name: 'comment' },
    { match: '^\\s*\\+?(?!(?:else|from|through|true|false)\\b)[A-Za-z]\\w*(?=\\s*[:\\[])', name: 'entity.name.tag' },
    {
      begin: '\\b(json)\\{', end: '\\}|$',
      beginCaptures: { 1: { name: 'keyword.control' } },
      patterns: [{ include: 'source.json' }],
    },
    {
      begin: '\\bf"', end: '"|$', name: 'string.quoted.double',
      patterns: [
        escape,
        { begin: '\\{', end: '\\}|$', name: 'meta.embedded', patterns: [{ include: '#expression' }] },
      ],
    },
    { begin: '[arib]?"', end: '"|$', name: 'string.quoted.double', patterns: [escape] },
    { include: '#expression' },
  ],
  repository: {
    expression: {
      patterns: [
        { match: '\\b[A-Z]\\w*(?:\\.\\w+)*', name: 'entity.name.type' },
        { match: '(?:\\.[a-zA-Z_]\\w*)+', name: 'variable.language' },
        { match: '\\$(?:last|item|index|rest|end|main|this|total)\\b|\\b(?:true|false)\\b', name: 'constant.language' },
        { match: '-?\\b(?:0x[\\da-fA-F]+|\\d+(?:\\.\\d+)?)\\b', name: 'constant.numeric' },
        { match: '%(?:°C?|[-+\\d.]*[a-zA-Z]+)', name: 'constant.other' },
        { match: `\\b(?:${rules})\\b`, name: 'keyword.control' },
        { match: '\\b[a-z]\\w*(?=\\()', name: 'support.function' },
      ],
    },
  },
};
