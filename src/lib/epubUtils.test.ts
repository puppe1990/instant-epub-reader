import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHighlightedHtml,
  clampProgress,
  computeBookProgress,
  countWords,
  decodeXmlEntities,
  estimateReadingMinutes,
  extractChapterExcerpt,
  formatReadingTimePt,
  parseContainerXmlPath,
  resolveEpubPath,
  searchChapters,
  stripFragment,
} from './epubUtils';

test('resolveEpubPath handles nested relative and parent directory paths', () => {
  assert.equal(resolveEpubPath('OEBPS/text/ch1.xhtml', '../images/fig1.png'), 'OEBPS/images/fig1.png');
  assert.equal(resolveEpubPath('OEBPS/content.opf', 'Text/capitulo%201.xhtml'), 'OEBPS/Text/capitulo 1.xhtml');
  assert.equal(resolveEpubPath('content.opf', 'ch2.xhtml'), 'ch2.xhtml');
  assert.equal(resolveEpubPath('OEBPS/ch1.xhtml', '/assets/logo.svg'), 'assets/logo.svg');
  assert.equal(resolveEpubPath('OEBPS/ch1.xhtml', 'https://example.com/a.png'), 'https://example.com/a.png');
});

test('stripFragment separates path and anchor fragment cleanly', () => {
  assert.deepEqual(stripFragment('ch1.xhtml#sec-2'), { path: 'ch1.xhtml', fragment: 'sec-2' });
  assert.deepEqual(stripFragment('ch1.xhtml'), { path: 'ch1.xhtml' });
  assert.deepEqual(stripFragment('#nota-1'), { path: '', fragment: 'nota-1' });
});

test('parseContainerXmlPath locates OPF rootfile accurately', () => {
  const xml = `<?xml version="1.0"?>
  <container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
    <rootfiles>
      <rootfile full-path="OEBPS/package%20main.opf" media-type="application/oebps-package+xml"/>
    </rootfiles>
  </container>`;
  assert.equal(parseContainerXmlPath(xml), 'OEBPS/package main.opf');
  assert.equal(parseContainerXmlPath('<invalid/>'), null);
});

test('decodeXmlEntities decodes named and numeric entities', () => {
  assert.equal(decodeXmlEntities('P&atilde;o &amp; Caf&#233; &#x2014; &quot;Ol&aacute;&quot;'), 'P&atilde;o & Café — "Ol&aacute;"');
});

test('word count, reading time and progress calculations are weighted properly', () => {
  assert.equal(countWords('  Um   dois\ntrês quatro  '), 4);
  assert.equal(countWords('   '), 0);
  assert.equal(estimateReadingMinutes(440, 220), 2);
  assert.equal(formatReadingTimePt(1100), '5 min');
  assert.equal(formatReadingTimePt(22000), '1h 40min');
  assert.equal(clampProgress(1.4), 1);
  assert.equal(clampProgress(-0.2), 0);

  const chapters = [{ wordCount: 100 }, { wordCount: 300 }];
  assert.equal(computeBookProgress(chapters, 0, 0.5), 0.125);
  assert.equal(computeBookProgress(chapters, 1, 0), 0.25);
  assert.equal(computeBookProgress(chapters, 1, 1), 1);
});

test('searchChapters finds accent-insensitive and case-insensitive matches with context', () => {
  const chapters = [
    { index: 0, title: 'Cap. 1', plainText: 'A janela voltada para a baía abria-se com silêncio.' },
    { index: 1, title: 'Cap. 2', plainText: 'No silêncio da manhã, ouvimos o sino da igreja.' },
  ];
  const hits = searchChapters(chapters, 'silencio');
  assert.equal(hits.length, 2);
  assert.equal(hits[0].chapterIndex, 0);
  assert.equal(hits[0].matchText, 'silêncio');
  assert.equal(hits[1].chapterIndex, 1);
  assert.equal(searchChapters(chapters, 'a').length, 0);
});

test('buildHighlightedHtml marks text without corrupting HTML attributes', () => {
  const html = '<p class="janela">Abrindo a janela devagar.</p>';
  const highlighted = buildHighlightedHtml(html, 'janela');
  assert.equal(
    highlighted,
    '<p class="janela">Abrindo a <mark class="epub-search-mark">janela</mark> devagar.</p>'
  );
});

test('extractChapterExcerpt returns trimmed excerpt at requested progress', () => {
  const text = 'Primeira frase do capítulo com palavras simples para testar o recorte do marcador de leitura.';
  const excerpt = extractChapterExcerpt(text, 0, 32);
  assert.ok(excerpt.startsWith('Primeira frase'));
  assert.ok(excerpt.endsWith('…'));
});
