import type { BookChapter, ParsedBook } from '../types/book';
import { countWords, stripHtmlTags } from './epubUtils';

function buildChapters(raw: Array<{ id: string; title: string; html: string }>): {
  chapters: BookChapter[];
  totalWords: number;
} {
  let totalWords = 0;
  const chapters: BookChapter[] = raw.map((item, index) => {
    const plainText = stripHtmlTags(item.html);
    const wordCount = countWords(plainText);
    totalWords += wordCount;
    return {
      index,
      id: item.id,
      href: `chapters/${item.id}.xhtml`,
      title: item.title,
      html: item.html,
      plainText,
      wordCount,
    };
  });
  return { chapters, totalWords };
}

const JANELA_CHAPTERS = [
  {
    id: 'cap-1',
    title: 'I. A chave de latão',
    html: `
      <h1>I. A chave de latão</h1>
      <p class="epub-dropcap">A casa da ladeira esperava havia onze invernos sem que ninguém lhe abrisse as venezianas do segundo andar. Quando girei a chave de latão na fechadura, o som metálico reverberou pelo corredor estreito com a precisão de um pêndulo antigo, devolvendo-me o cheiro de cedro úmido, cal descascada e papel guardado.</p>
      <p>Meu avô dizia que o mar não invade as casas pela porta da frente, mas pela paciência do sal. Nos rodapés de peroba, uma névoa fina desenhava mapas irregulares. Subi os degraus devagar, evitando a quarta tábua do patamar — a mesma que, na infância, anunciava qualquer tentativa silenciosa de fuga durante as tardes de tempestade.</p>
      <blockquote>“Toda janela voltada para a baía guarda duas paisagens: aquela que os barcos desenham no horizonte e aquela que fica presa no vidro quando a luz cai.”</blockquote>
      <p>No quarto do fundo, o arco de pedra ainda enquadrava o crepúsculo em três tons serenos: azul-ardósia na água, areia pálida sobre a encosta e um filete âmbar atrás da montanha. Empurrei as folhas de madeira. O vento da tarde entrou de uma só vez, levantando a poeira dourada sobre a escrivaninha onde um caderno de capa escura repousava fechado.</p>
      <p>Antes de abrir o caderno, fiquei alguns minutos em silêncio observando as pequenas embarcações ancoradas ao longe. O tempo, percebi ali, não apaga os contornos dos lugares; ele apenas retira o excesso de pressa de quem os olha.</p>
    `,
  },
  {
    id: 'cap-2',
    title: 'II. Notas sobre a maré',
    html: `
      <h1>II. Notas sobre a maré</h1>
      <p class="epub-dropcap">As páginas iniciais do caderno tinham sido escritas com tinta azul-ferro, inclinada e firme, registrando não acontecimentos extraordinários, mas pequenas variações da luz ao longo do ano. Em dezesseis de abril, o avô anotara: <em>“Manhã sem névoa. Três velas brancas perto da ilha e um sabiá na figueira do quintal.”</em></p>
      <p>Entre as folhas soltas havia um croqui a lápis da própria janela em arco, com medidas rigorosas anotadas nas margens: largura interna, espessura da alvenaria, altura do peitoril. Abaixo do desenho, uma observação curta revelava o motivo da reforma que ele planejara em 1974 e nunca chegara a executar: ampliar a abertura em doze centímetros para captar o reflexo da lua cheia no mês de julho.</p>
      <p>Desci à cozinha e preparei café num bule de ágata encontrado no último armário. Enquanto a água aquecia, organizei os papéis espalhados na mesa da sala. Cada recibo de livraria, cada bilhete de barca e cada carta inacabada formava uma espécie de biblioteca involuntária, muito mais sincera do que os volumes encadernados da estante principal.</p>
      <h2>O silêncio da tarde</h2>
      <p>Às cinco e meia, a sombra do morro cobriu a calçada de paralelepípedos. Os vizinhos começaram a acender as luzes das varandas, uma após a outra, como se respondessem a um combinado antigo. Voltei para a janela com a xícara ainda quente nas mãos e reli o último parágrafo daquele caderno antes de decidir o que levaria comigo para a cidade.</p>
      <p>Na verdade, eu não precisava levar quase nada. O essencial não cabia numa mala: era apenas o ritmo lento das horas que parecia voltar a funcionar assim que as venezianas ficavam abertas.</p>
    `,
  },
  {
    id: 'cap-3',
    title: 'III. O barco sem pressa',
    html: `
      <h1>III. O barco sem pressa</h1>
      <p class="epub-dropcap">No domingo pela manhã, a chuva fina lavou as telhas e deixou o ar com perfume de terra molhada e hortelã. Caminhei até o pequeno cais onde um pescador consertava a rede sob a sombra de uma amendoeira. Ele não ergueu os olhos de imediato; terminou o nó com destreza paciente e só então sorriu.</p>
      <p>Perguntei se ainda fazia travessias até a enseada do norte. Respondeu que sim, desde que o vento não mudasse antes do meio-dia. Embarcamos com duas tábuas molhadas e uma lata de tinta azul no fundo do casco. Ao nos afastarmos da margem, a casa da ladeira surgiu inteira pela primeira vez na minha memória adulta: modesta, branca e serena entre as copas verdes.</p>
      <p>A vista de fora sempre nos devolve uma medida mais justa das coisas. Da água, os telhados pareciam próximos uns dos outros, como capítulos de um mesmo livro dispostos sobre uma mesa comprida.</p>
      <hr />
      <p>No retorno, já quase ao anoitecer, a brisa trouxe o som distante de um sino. Quando subi novamente a ladeira, deixei a janela entreaberta para o mar e fechei o caderno sobre a escrivaninha — desta vez com uma folha nova escrita no final, datada daquele domingo.</p>
    `,
  },
  {
    id: 'cap-4',
    title: 'IV. Inventário de luzes',
    html: `
      <h1>IV. Inventário de luzes</h1>
      <p class="epub-dropcap">Antes de partir, fiz meu próprio inventário da casa. Não contei móveis nem louças, mas os instantes de clareza que cada cômodo preservava ao longo do dia. O corredor recebia o primeiro sol pelas oito horas; a sala de leitura ficava luminosa até o meio da tarde; o arco do segundo andar pertencia inteiramente ao crepúsculo.</p>
      <p>Coloquei três livros numa sacola de lona, devolvi os demais à prateleira e travei a porta com suavidade. Do alto da rua, olhei para trás uma última vez. As janelas já não pareciam abandonadas: apenas repousavam até a próxima estação.</p>
      <p>No caminho de volta para casa, percebi que a leitura de um livro bom e a visita a um lugar querido compartilham o mesmo milagre discreto: abrem uma fresta no cotidiano por onde entra ar fresco e silêncio suficiente para pensarmos melhor.</p>
    `,
  },
];

const CADERNO_CHAPTERS = [
  {
    id: 'ensaio-1',
    title: '1. Sobre ler sem pressa',
    html: `
      <h1>1. Sobre ler sem pressa</h1>
      <p class="epub-dropcap">Entre todas as invenções cotidianas que nos ajudam a habitar o tempo com mais dignidade, poucas são tão discretas quanto o hábito de ler devagar. Quando percorremos uma página sem a ansiedade de acumular títulos ou cumprir metas, cada parágrafo recupera seu peso natural.</p>
      <p>Um livro não é um corredor que precisamos atravessar o mais rápido possível. Ele se parece mais com uma sala bem iluminada onde escolhemos uma cadeira junto à janela e deixamos que a conversa siga seu próprio compasso. Algumas frases pedem releitura; outras pedem um intervalo de silêncio antes do próximo capítulo.</p>
      <blockquote>“A memória não retém a velocidade com que viramos as páginas, mas a nitidez das ideias que nos fizeram parar.”</blockquote>
      <p>Quando ajustamos o tamanho da letra, o tom do papel e o espaçamento entre as linhas, não estamos apenas cuidando de estética. Estamos criando um espaço respirável para que a atenção se mantenha inteira por vinte minutos, uma hora ou uma tarde chuvosa.</p>
    `,
  },
  {
    id: 'ensaio-2',
    title: '2. A ampulheta e o marcador',
    html: `
      <h1>2. A ampulheta e o marcador</h1>
      <p class="epub-dropcap">Um marcador de página é um pequeno pacto entre o leitor de hoje e o leitor de amanhã. Ele não mede apenas quantas palavras ficaram para trás; ele preserva o exato ponto onde uma ideia ficou suspensa no ar, pronta para ser retomada.</p>
      <p>Ao contrário do relógio de ponteiros, que divide o dia em parcelas idênticas, o tempo da leitura é elástico. Há capítulos curtos de duas páginas que nos acompanham por meses, e há longas passagens que passam como um único sopro de vento fresco.</p>
      <h2>O ritmo das pausas</h2>
      <p>Fechar o livro no meio de uma boa conversa é uma arte. Deixar o pensamento amadurecer durante o trajeto, no café da manhã ou antes de dormir transforma cada leitura em companhia verdadeira — menos ruído, mais permanência.</p>
    `,
  },
  {
    id: 'ensaio-3',
    title: '3. Pequena geografia da margem',
    html: `
      <h1>3. Pequena geografia da margem</h1>
      <p class="epub-dropcap">As margens brancas ao redor de um texto nunca são espaço desperdiçado. Na tradição tipográfica clássica, elas existem para acolher os polegares do leitor, descansar o olhar e dar moldura ao silêncio entre os blocos de tinta.</p>
      <p>Numa tela moderna, o mesmo princípio continua verdadeiro. Colunas largas demais cansam a visão ao final de cada linha; contrastes agressivos endurecem a leitura noturna. Um bom leitor digital não tenta imitar a rigidez do papel, mas herda sua generosidade: proporção equilibrada, cor suave e ausência total de distrações.</p>
      <hr />
      <p>Da próxima vez que abrir um arquivo EPUB, experimente alternar entre o modo contínuo e o modo em páginas, ou escolher um tom sépia ao entardecer. Pequenos ajustes devolvem ao texto a hospitalidade de uma biblioteca silenciosa.</p>
    `,
  },
];

const janelaBuilt = buildChapters(JANELA_CHAPTERS);
const cadernoBuilt = buildChapters(CADERNO_CHAPTERS);

export const SAMPLE_BOOKS: ParsedBook[] = [
  {
    id: 'sample-janela-da-baia',
    title: 'A Janela da Baía',
    author: 'Clarice Nogueira',
    language: 'pt-BR',
    publisher: 'Edição Fólio',
    description: 'Uma novela breve sobre memória, arquitetura e o silêncio das tardes voltadas para o mar.',
    coverUrl: '/src/assets/images/cover_dom_casmurro_1798553167144.jpg',
    totalWords: janelaBuilt.totalWords,
    chapters: janelaBuilt.chapters,
    toc: janelaBuilt.chapters.map((ch) => ({
      id: `sample-j-${ch.index}`,
      label: ch.title,
      href: ch.href,
      chapterIndex: ch.index,
      children: [],
    })),
    source: 'sample',
    fileSizeBytes: 0,
    addedAt: Date.now() - 1000 * 60 * 60 * 48,
  },
  {
    id: 'sample-caderno-de-areia',
    title: 'Caderno de Areia e Tempo',
    author: 'Henrique Vasconcelos',
    language: 'pt-BR',
    publisher: 'Edição Fólio',
    description: 'Três ensaios curtos sobre atenção, leitura lenta, margens generosas e a calma dos livros.',
    coverUrl: '/src/assets/images/cover_memorias_postumas_1798553165463.jpg',
    totalWords: cadernoBuilt.totalWords,
    chapters: cadernoBuilt.chapters,
    toc: cadernoBuilt.chapters.map((ch) => ({
      id: `sample-c-${ch.index}`,
      label: ch.title,
      href: ch.href,
      chapterIndex: ch.index,
      children: [],
    })),
    source: 'sample',
    fileSizeBytes: 0,
    addedAt: Date.now() - 1000 * 60 * 60 * 72,
  },
];

export function getSampleBookById(id: string): ParsedBook | undefined {
  return SAMPLE_BOOKS.find((b) => b.id === id);
}
