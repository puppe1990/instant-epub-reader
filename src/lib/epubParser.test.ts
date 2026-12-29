import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { EpubParseError, parseEpubArrayBuffer } from './epubParser';

async function createSampleEpub3Buffer(): Promise<ArrayBuffer> {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip');
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
    <container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
      <rootfiles>
        <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
      </rootfiles>
    </container>`
  );

  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
    <package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">
      <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
        <dc:title>Viagem ao Porto Antigo</dc:title>
        <dc:creator>Beatriz Mendonça</dc:creator>
        <dc:language>pt-BR</dc:language>
        <dc:publisher>Editora Horizonte</dc:publisher>
        <dc:description>Um relato curto para testar o leitor.</dc:description>
      </metadata>
      <manifest>
        <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
        <item id="cover-img" href="images/cover.svg" media-type="image/svg+xml" properties="cover-image"/>
        <item id="fig1" href="images/barco.svg" media-type="image/svg+xml"/>
        <item id="ch1" href="text/ch1.xhtml" media-type="application/xhtml+xml"/>
        <item id="ch2" href="text/ch2.xhtml" media-type="application/xhtml+xml"/>
      </manifest>
      <spine>
        <itemref idref="ch1"/>
        <itemref idref="ch2"/>
      </spine>
    </package>`
  );

  zip.file(
    'OEBPS/nav.xhtml',
    `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
      <body>
        <nav epub:type="toc">
          <ol>
            <li><a href="text/ch1.xhtml">Capítulo 1: A Partida</a>
              <ol>
                <li><a href="text/ch1.xhtml#cais">No Cais</a></li>
              </ol>
            </li>
            <li><a href="text/ch2.xhtml">Capítulo 2: A Chegada</a></li>
          </ol>
        </nav>
      </body>
    </html>`
  );

  zip.file(
    'OEBPS/images/cover.svg',
    `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="300" height="400" fill="#1E3A5F"/></svg>`
  );
  zip.file(
    'OEBPS/images/barco.svg',
    `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><circle cx="60" cy="30" r="20" fill="#444"/></svg>`
  );

  zip.file(
    'OEBPS/text/ch1.xhtml',
    `<html><head><title>Capítulo 1</title></head><body>
      <h1>A Partida</h1>
      <p id="cais">Saímos ao amanhecer com o vento favorável.</p>
      <img src="../images/barco.svg" alt="Barco"/>
      <a href="ch2.xhtml#chegada">Ir para o capítulo seguinte</a>
      <script>window.__xss = true;</script>
      <p onclick="alert('xss')">Parágrafo limpo.</p>
    </body></html>`
  );

  zip.file(
    'OEBPS/text/ch2.xhtml',
    `<html><body>
      <h1 id="chegada">A Chegada</h1>
      <p>Ao entardecer avistamos o farol antigo na entrada do porto.</p>
    </body></html>`
  );

  return zip.generateAsync({ type: 'arraybuffer' });
}

async function createSampleEpub2Buffer(): Promise<ArrayBuffer> {
  const zip = new JSZip();
  zip.file(
    'META-INF/container.xml',
    `<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>`
  );
  zip.file(
    'book.opf',
    `<package version="2.0">
      <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
        <dc:title>Diário de Outono</dc:title>
        <dc:creator>Lucas Pereira</dc:creator>
        <meta name="cover" content="capa"/>
      </metadata>
      <manifest>
        <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
        <item id="capa" href="capa.svg" media-type="image/svg+xml"/>
        <item id="c1" href="c1.xhtml" media-type="application/xhtml+xml"/>
      </manifest>
      <spine toc="ncx">
        <itemref idref="c1"/>
      </spine>
    </package>`
  );
  zip.file(
    'toc.ncx',
    `<ncx><navMap><navPoint id="p1"><navLabel><text>Primeiro Dia</text></navLabel><content src="c1.xhtml"/></navPoint></navMap></ncx>`
  );
  zip.file('capa.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>`);
  zip.file('c1.xhtml', `<html><body><p>As folhas douradas cobriram o jardim pela manhã.</p></body></html>`);
  return zip.generateAsync({ type: 'arraybuffer' });
}

test('parses EPUB 3 metadata, cover, inline images, nested TOC, internal links, and strips scripts', async () => {
  const buf = await createSampleEpub3Buffer();
  const book = await parseEpubArrayBuffer(buf, { fileName: 'viagem.epub' });

  assert.equal(book.title, 'Viagem ao Porto Antigo');
  assert.equal(book.author, 'Beatriz Mendonça');
  assert.equal(book.publisher, 'Editora Horizonte');
  assert.equal(book.chapters.length, 2);
  assert.ok(book.coverUrl?.startsWith('data:image/svg+xml;base64,'));
  assert.equal(book.toc.length, 2);
  assert.equal(book.toc[0].label, 'Capítulo 1: A Partida');
  assert.equal(book.toc[0].children.length, 1);
  assert.equal(book.toc[0].children[0].fragment, 'cais');
  assert.equal(book.toc[1].chapterIndex, 1);

  const ch1Html = book.chapters[0].html;
  assert.ok(ch1Html.includes('data:image/svg+xml;base64,'));
  assert.ok(ch1Html.includes('data-epub-href="OEBPS/text/ch2.xhtml#chegada"'));
  assert.equal(ch1Html.includes('<script'), false);
  assert.equal(ch1Html.includes('onclick='), false);
  assert.ok(book.totalWords > 10);
});

test('parses EPUB 2 NCX table of contents and meta cover', async () => {
  const buf = await createSampleEpub2Buffer();
  const book = await parseEpubArrayBuffer(buf, { fileName: 'diario.epub' });

  assert.equal(book.title, 'Diário de Outono');
  assert.equal(book.author, 'Lucas Pereira');
  assert.ok(book.coverUrl?.startsWith('data:image/svg+xml;base64,'));
  assert.equal(book.toc.length, 1);
  assert.equal(book.toc[0].label, 'Primeiro Dia');
  assert.equal(book.chapters[0].title, 'Primeiro Dia');
});

test('throws friendly EpubParseError on corrupt or empty files', async () => {
  await assert.rejects(() => parseEpubArrayBuffer(new ArrayBuffer(0)), EpubParseError);
  const garbage = new TextEncoder().encode('not a zip file').buffer;
  await assert.rejects(() => parseEpubArrayBuffer(garbage), EpubParseError);
});
