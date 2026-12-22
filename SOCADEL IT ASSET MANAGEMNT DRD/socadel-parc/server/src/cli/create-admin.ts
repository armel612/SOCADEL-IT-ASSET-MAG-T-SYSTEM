// Crée le premier administrateur (ou redonne l'accès à un compte).
// Usage : node dist/cli/create-admin.js <identifiant>
import { hashPassword, normalizeUsername, temporaryPassword } from '../auth/password';
import { PrismaService } from '../prisma.service';

async function main() {
  const username = normalizeUsername(process.argv[2] ?? '');
  if (!/^[a-z0-9._-]{3,50}$/.test(username)) {
    throw new Error('Usage : create-admin <identifiant> (3 à 50 caractères, sans espace)');
  }
  const password = temporaryPassword();
  const passwordHash = await hashPassword(password);
  const prisma = new PrismaService();
  try {
    await prisma.account.upsert({
      where: { username },
      create: { username, passwordHash, role: 'ADMIN' },
      update: {
        passwordHash,
        role: 'ADMIN',
        active: true,
        mustChangePassword: true,
        credentialsVersion: { increment: 1 },
      },
    });
  } finally {
    await prisma.$disconnect();
  }
  console.log(`Compte administrateur : ${username}`);
  console.log(`Mot de passe provisoire : ${password}`);
  console.log('Il devra être changé à la première connexion.');
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exit(1);
});
