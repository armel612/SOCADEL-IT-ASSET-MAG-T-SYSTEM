// Lecture et modèle du fichier Excel des bénéficiaires.
import { BadRequestException } from '@nestjs/common';
import ExcelJS from 'exceljs';

export interface PersonRow {
  domainName: string;
  fullName: string;
  jobTitle: string;
  department: string;
  location: string;
}

export interface RowError {
  row: number;
  message: string;
}

const MAX_ROWS = 20_000;
const MAX_LENGTH = 200;

const COLUMNS: { key: keyof PersonRow; title: string; aliases: string[] }[] = [
  {
    key: 'domainName',
    title: "Nom d'utilisateur",
    aliases: [
      'nomdutilisateur',
      'nomdutilisateurdomaine',
      'nomutilisateur',
      'utilisateur',
      'identifiant',
      'login',
      'username',
      'nomdedomaine',
    ],
  },
  {
    key: 'fullName',
    title: 'Nom complet',
    aliases: ['nomcomplet', 'nometprenom', 'nomsetprenoms', 'fullname'],
  },
  { key: 'jobTitle', title: 'Fonction', aliases: ['fonction', 'poste'] },
  { key: 'department', title: 'Direction', aliases: ['direction', 'departement'] },
  { key: 'location', title: 'Localisation', aliases: ['localisation', 'site', 'lieu'] },
];

/** Minuscules sans accents, pour comparer et chercher. */
export const fold = (text: string) =>
  text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

const headerKey = (text: string) => fold(text).replace(/[^a-z0-9]/g, '');

function cellText(cell: ExcelJS.Cell): string {
  try {
    return String(cell.text ?? '').replace(/\s+/g, ' ').trim();
  } catch {
    return ''; // ExcelJS échoue sur certaines cellules fusionnées vides.
  }
}

export async function readPeopleFile(buffer: Buffer) {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  } catch {
    throw new BadRequestException('Fichier illisible. Envoyez un fichier Excel au format .xlsx.');
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new BadRequestException('Le fichier ne contient aucune feuille.');
  if (sheet.rowCount > MAX_ROWS + 1) {
    throw new BadRequestException(`Fichier trop long (${MAX_ROWS} lignes au maximum).`);
  }

  const positions = new Map<keyof PersonRow, number>();
  sheet.getRow(1).eachCell((cell, index) => {
    const column = COLUMNS.find((c) => c.aliases.includes(headerKey(cellText(cell))));
    if (column && !positions.has(column.key)) positions.set(column.key, index);
  });
  const missing = COLUMNS.filter((c) => !positions.has(c.key)).map((c) => c.title);
  if (missing.length) {
    throw new BadRequestException(
      `Colonne(s) manquante(s) sur la première ligne : ${missing.join(', ')}.`,
    );
  }

  const rows: PersonRow[] = [];
  const errors: RowError[] = [];
  const seen = new Set<string>();

  sheet.eachRow((row, number) => {
    if (number === 1) return;
    const value = (key: keyof PersonRow) => cellText(row.getCell(positions.get(key)!));
    const person: PersonRow = {
      domainName: value('domainName').toLowerCase(),
      fullName: value('fullName'),
      jobTitle: value('jobTitle'),
      department: value('department'),
      location: value('location'),
    };
    const values = Object.values(person);
    if (values.every((v) => !v)) return;

    const problem = !person.domainName
      ? "Nom d'utilisateur vide."
      : !person.fullName
        ? 'Nom complet vide.'
        : values.some((v) => v.length > MAX_LENGTH)
          ? `Valeur de plus de ${MAX_LENGTH} caractères.`
          : seen.has(person.domainName)
            ? `« ${person.domainName} » apparaît déjà plus haut dans le fichier.`
            : null;

    if (problem) errors.push({ row: number, message: problem });
    else {
      seen.add(person.domainName);
      rows.push(person);
    }
  });

  return { rows, errors };
}

export async function peopleTemplate(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Utilisateurs');
  sheet.columns = COLUMNS.map((c) => ({ header: c.title, key: c.key, width: 28 }));
  sheet.getRow(1).font = { bold: true };
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
