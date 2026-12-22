// Règles de gestion garanties par la base elle-même.
import { PrismaService } from '../src/prisma.service';

describe('Règles garanties par la base', () => {
  const prisma = new PrismaService();
  let assetId: number;
  let personId: number;
  let accountId: number;

  beforeAll(async () => {
    const model = await prisma.productModel.create({
      data: { brand: 'Marque', reference: 'REF-1', type: 'Portable' },
    });
    assetId = (
      await prisma.asset.create({ data: { productModelId: model.id, serialNumber: 'ABC123' } })
    ).id;
    personId = (
      await prisma.person.create({
        data: { domainName: 'regles', fullName: 'Règles', searchText: 'regles' },
      })
    ).id;
    accountId = (
      await prisma.account.create({
        data: { username: 'regles', passwordHash: 'x', role: 'TECHNICIAN' },
      })
    ).id;
  });
  afterAll(() => prisma.$disconnect());

  const asset = (serialNumber: string) =>
    prisma.asset.create({
      data: { serialNumber, productModel: { connect: { brand_reference: { brand: 'Marque', reference: 'REF-1' } } } },
    });

  it('refuse un numéro de série en double ou non normalisé', async () => {
    await expect(asset('ABC123')).rejects.toThrow();
    await expect(asset('abc123')).rejects.toThrow();
    await expect(asset('ABC 123')).rejects.toThrow();
  });

  it('deux attributions simultanées du même article : une seule réussit', async () => {
    const assign = () =>
      prisma.assignment.create({ data: { assetId, personId, mode: 'INDIVIDUAL' } });
    const results = await Promise.allSettled([assign(), assign()]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
  });

  it('accepte une nouvelle attribution après restitution', async () => {
    await prisma.assignment.updateMany({ where: { assetId }, data: { endedAt: new Date() } });
    await expect(
      prisma.assignment.create({ data: { assetId, personId, mode: 'UNIT' } }),
    ).resolves.toBeDefined();
  });

  it('refuse une quantité disponible négative', async () => {
    const item = await prisma.stockItem.create({
      data: { designation: 'Souris', quantityReceived: 2, quantityAvailable: 2 },
    });
    await expect(
      prisma.stockItem.update({
        where: { id: item.id },
        data: { quantityAvailable: { decrement: 3 } },
      }),
    ).rejects.toThrow();
  });

  it('n’accepte que des ajouts dans l’historique', async () => {
    const movement = await prisma.movement.create({
      data: { type: 'ENTRY', assetId, accountId },
    });
    await expect(
      prisma.movement.update({ where: { id: movement.id }, data: { quantity: 5 } }),
    ).rejects.toThrow();
    await expect(prisma.movement.delete({ where: { id: movement.id } })).rejects.toThrow();
    await expect(prisma.$executeRawUnsafe('TRUNCATE movement')).rejects.toThrow();
  });
});
