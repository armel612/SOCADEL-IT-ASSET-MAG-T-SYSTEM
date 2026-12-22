import { INestApplication } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { PrismaService } from '../src/prisma.service';
import { browser, createAccount, startApp } from './helpers';

// Données fictives : ne jamais mettre la vraie liste du personnel dans le code.
const HEADER = ["Nom d'utilisateur", 'Nom complet', 'Fonction', 'Direction', 'Localisation'];

async function workbook(rows: string[][]) {
  const book = new ExcelJS.Workbook();
  book.addWorksheet('Utilisateurs').addRows(rows);
  return Buffer.from(await book.xlsx.writeBuffer());
}

describe('Import et recherche des personnes', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: Awaited<ReturnType<typeof browser>>;

  const send = async (rows: string[][], apply = false) =>
    admin
      .post(`/api/people/import${apply ? '?apply=true' : ''}`)
      .attach('file', await workbook(rows), 'liste.xlsx');

  beforeAll(async () => {
    ({ app, prisma } = await startApp());
    await createAccount(prisma, 'admin.import', 'ADMIN');
    admin = await browser(app);
    await admin.login('admin.import');
  });
  afterAll(() => app.close());

  const first = [
    HEADER,
    ['JMBARGA', 'Jérôme Mbarga', 'Comptable', 'Finances', 'Douala'],
    ['ange.talla', 'Ange Talla', 'Ingénieure', 'Technique', 'Yaoundé'],
  ];

  it('montre un aperçu sans rien écrire', async () => {
    const response = await send(first);
    expect(response.body).toMatchObject({ applied: false, created: 2, updated: 0 });
    expect(await prisma.person.count()).toBe(0);
  });

  it('importe, puis met à jour sans jamais supprimer', async () => {
    expect((await send(first, true)).body).toMatchObject({ applied: true, created: 2 });

    const second = await send(
      [HEADER, ['jmbarga', 'Jérôme Mbarga', 'Chef comptable', 'Finances', 'Douala']],
      true,
    );
    expect(second.body).toMatchObject({ created: 0, updated: 1, unchanged: 0 });
    expect(await prisma.person.count()).toBe(2);
  });

  it('cherche sans tenir compte des accents ni de l’ordre des mots', async () => {
    const response = await admin.get('/api/people?q=mbarga%20jerome');
    expect(response.body.total).toBe(1);
    expect(response.body.items[0]).toMatchObject({
      domainName: 'jmbarga',
      jobTitle: 'Chef comptable',
    });
  });

  it('signale les lignes en erreur et importe les autres', async () => {
    const response = await send(
      [
        HEADER,
        ['p.un', 'Personne Un', '', '', ''],
        ['p.un', 'Doublon', '', '', ''],
        ['p.deux', '', '', '', ''],
      ],
      true,
    );
    expect(response.body).toMatchObject({ created: 1, errorCount: 2 });
    expect(response.body.errors.map((e: { row: number }) => e.row)).toEqual([3, 4]);
  });

  it('refuse un fichier sans les bonnes colonnes', async () => {
    const response = await send([['Nom', 'Prénom']]);
    expect(response.status).toBe(400);
    expect(response.body.message).toContain('Colonne(s) manquante(s)');
  });

  it('refuse un faux fichier Excel et un fichier trop gros', async () => {
    const fake = await admin
      .post('/api/people/import')
      .attach('file', Buffer.from('pas un classeur'), 'liste.xlsx');
    expect(fake.status).toBe(400);

    const big = await admin
      .post('/api/people/import')
      .attach('file', Buffer.alloc(6 * 1024 * 1024), 'liste.xlsx');
    expect(big.status).toBe(413);
  });

  it('fournit un modèle à remplir qui est accepté tel quel', async () => {
    const template = await admin
      .get('/api/people/import/template')
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      });
    expect(template.status).toBe(200);
    const response = await admin
      .post('/api/people/import')
      .attach('file', template.body as Buffer, 'modele.xlsx');
    expect(response.body).toMatchObject({ created: 0, errorCount: 0 });
  });
});
