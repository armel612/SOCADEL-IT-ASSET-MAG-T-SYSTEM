import {
  BadRequestException,
  Controller,
  Get,
  HttpCode,
  Module,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Roles } from '../auth/access.guard';
import { PrismaService } from '../prisma.service';
import { fold, peopleTemplate, PersonRow, readPeopleFile } from './people-file';

const RESULT_LIMIT = 20;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

const searchText = (p: PersonRow) => fold(`${p.fullName} ${p.domainName}`);

@Controller('people')
class PeopleController {
  constructor(private readonly prisma: PrismaService) {}

  /** Recherche par mots, sans tenir compte des accents ni des majuscules. */
  @Get()
  async search(@Query('q') q: unknown) {
    const words = fold(typeof q === 'string' ? q.slice(0, 100) : '')
      .split(/\s+/)
      .filter(Boolean);
    const where = { AND: words.map((word) => ({ searchText: { contains: word } })) };
    const [items, total] = await Promise.all([
      this.prisma.person.findMany({
        where,
        take: RESULT_LIMIT,
        orderBy: { fullName: 'asc' },
        select: {
          id: true,
          domainName: true,
          fullName: true,
          jobTitle: true,
          department: true,
          location: true,
        },
      }),
      this.prisma.person.count({ where }),
    ]);
    return { items, total };
  }

  @Roles('ADMIN')
  @Get('import/template')
  async template() {
    return new StreamableFile(await peopleTemplate(), {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: 'attachment; filename="modele_utilisateurs.xlsx"',
    });
  }

  /**
   * Sans ?apply=true : simple aperçu, rien n'est écrit.
   * Une personne absente du fichier n'est jamais supprimée.
   */
  @Roles('ADMIN')
  @Post('import')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES, files: 1 } }))
  async import(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Query('apply') apply: unknown,
  ) {
    if (!file) throw new BadRequestException('Choisissez un fichier.');
    if (!file.originalname.toLowerCase().endsWith('.xlsx')) {
      throw new BadRequestException('Envoyez un fichier Excel au format .xlsx.');
    }
    const { rows, errors } = await readPeopleFile(file.buffer);
    const applied = apply === 'true';

    const result = await this.prisma.$transaction(
      async (tx) => {
        const existing = new Map(
          (await tx.person.findMany()).map((person) => [person.domainName, person]),
        );
        const created = rows.filter((row) => !existing.has(row.domainName));
        const updated = rows.filter((row) => {
          const old = existing.get(row.domainName);
          return (
            old &&
            (old.fullName !== row.fullName ||
              old.jobTitle !== row.jobTitle ||
              old.department !== row.department ||
              old.location !== row.location)
          );
        });

        if (applied) {
          await tx.person.createMany({
            data: created.map((row) => ({ ...row, searchText: searchText(row) })),
          });
          for (const row of updated) {
            await tx.person.update({
              where: { domainName: row.domainName },
              data: { ...row, searchText: searchText(row) },
            });
          }
        }
        return {
          created: created.length,
          updated: updated.length,
          unchanged: rows.length - created.length - updated.length,
        };
      },
      { timeout: 120_000 },
    );

    return { applied, ...result, errorCount: errors.length, errors: errors.slice(0, 50) };
  }
}

@Module({ controllers: [PeopleController] })
export class PeopleModule {}
