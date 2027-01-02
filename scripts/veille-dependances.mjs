// Veille mensuelle des dépendances, lancée par .github/workflows/veille-dependances.yml.
// Écrit un rapport Markdown dans le fichier passé en argument (vide s'il n'y a rien à signaler).
// Aucune dépendance : le workflow l'exécute sans `npm ci`.
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const MOIS_DE_PREAVIS = 6;

// Prisma n'est pas suivi par endoflife.date.
// Source : https://www.prisma.io/docs/versioning-and-support
const FIN_DE_SUPPORT_PRISMA_7 = "2028-06-22";

const versionMajeure = (version) => version.split(".")[0];

const enFrancais = (date) =>
  new Date(date).toLocaleDateString("fr-FR", { dateStyle: "long", timeZone: "UTC" });

// Les overrides @types/* alignent des versions entre elles, ils ne corrigent pas de faille.
export function overridesDeSecurite(pkg) {
  return Object.keys(pkg.overrides ?? {}).filter((nom) => !nom.startsWith("@types/"));
}

export function sansOverride(pkg, nom) {
  const overrides = { ...pkg.overrides };
  delete overrides[nom];
  return { ...pkg, overrides };
}

// Dans `via`, un objet est un avis de sécurité ; une chaîne désigne un paquet touché par ricochet.
export function lireFailles(audit) {
  if (!audit.vulnerabilities) {
    throw new Error(`npm audit n'a pas abouti : ${audit.message ?? "réponse inattendue"}`);
  }
  return new Set(
    Object.values(audit.vulnerabilities)
      .flatMap(({ via }) => via)
      .filter((avis) => typeof avis === "object")
      .map((avis) => `${avis.name} ${avis.url}`)
  );
}

export function constatOverride(nom, faillesAvant, faillesApres, lock) {
  if ([...faillesApres].some((faille) => !faillesAvant.has(faille))) return null;

  const installe = Object.keys(lock.packages).some((chemin) =>
    chemin.endsWith(`node_modules/${nom}`)
  );
  return installe
    ? `**Override \`${nom}\`** : peut être retiré de \`package.json\`, aucune faille ne réapparaît sans lui.`
    : `**Override \`${nom}\`** : peut être retiré de \`package.json\`, ce paquet n'est plus installé.`;
}

function constatEcheance(nom, fin, aujourdhui) {
  const alerte = new Date(fin);
  alerte.setUTCMonth(alerte.getUTCMonth() - MOIS_DE_PREAVIS);
  if (aujourdhui < alerte) return null;
  return aujourdhui > new Date(fin)
    ? `**${nom}** : plus maintenu depuis le ${enFrancais(fin)}.`
    : `**${nom}** : fin de support le ${enFrancais(fin)}.`;
}

export function constatFinDeSupport(outil, version, releases, aujourdhui) {
  const nom = `${outil} ${versionMajeure(version)}`;
  const release = releases.find(({ name }) => name === versionMajeure(version));
  if (!release) throw new Error(`${nom} est introuvable sur endoflife.date`);

  if (release.eolFrom) return constatEcheance(nom, release.eolFrom, aujourdhui);
  // React n'annonce pas de date de fin : la fin du support actif est le seul signal disponible.
  return release.isEoas ? `**${nom}** : support actif terminé, aucune date de fin annoncée.` : null;
}

export function constatPrisma7(version, aujourdhui) {
  if (versionMajeure(version) !== "7") return null;
  return constatEcheance("Prisma 7", FIN_DE_SUPPORT_PRISMA_7, aujourdhui);
}

export function constatPrisma8(version, versionOrmSqlite) {
  if (versionMajeure(version) !== "7" || versionOrmSqlite.includes("-")) return null;
  return `**Prisma 8** : \`@prisma/orm-sqlite\` est stable (${versionOrmSqlite}), la migration peut être étudiée. Retirer alors \`prisma\` des \`ignore\` de \`.github/dependabot.yml\`.`;
}

// Une plage semver accepte TypeScript 7 si l'une de ses alternatives (`||`) monte au-delà de 7.0.
function accepteTypeScript7(plage) {
  return plage.split("||").some((alternative) => {
    const plafond = alternative.match(/<\s*(\d+)(?:\.(\d+))?/);
    if (plafond) {
      const [majeure, mineure] = [Number(plafond[1]), Number(plafond[2] ?? 0)];
      return majeure > 7 || (majeure === 7 && mineure > 0);
    }
    return /^\s*(?:>|\*|[\^~]?7)/.test(alternative);
  });
}

export function constatTypeScript7(version, plages) {
  if (Number(versionMajeure(version)) >= 7) return null;
  for (const [nom, plage] of Object.entries(plages)) {
    if (!plage) throw new Error(`${nom} ne déclare plus de plage pour typescript`);
    if (!accepteTypeScript7(plage)) return null;
  }
  const paquets = Object.keys(plages).map((nom) => `\`${nom}\``).join(" et ");
  return `**TypeScript 7** : accepté par ${paquets}, la mise à jour peut être faite. Retirer alors \`typescript\` des \`ignore\` de \`.github/dependabot.yml\`.`;
}

export function redigerRapport(constats) {
  if (constats.length === 0) return "";
  const liste = constats.map((constat) => `- ${constat}\n`).join("");
  return `Points à examiner, relevés par la veille mensuelle :\n\n${liste}\nCe texte est remplacé à chaque passage. Fermer l'issue une fois les points traités.\n`;
}

function npm(args, cwd) {
  return new Promise((resolve, reject) => {
    execFile("npm", args, { cwd, maxBuffer: 64 * 1024 * 1024 }, (erreur, stdout, stderr) => {
      // `npm audit` sort en code 1 dès qu'il trouve une faille : son JSON reste exploitable.
      if (erreur && !(args[0] === "audit" && stdout)) {
        reject(new Error(`npm ${args[0]} a échoué : ${stderr || erreur.message}`));
      } else {
        resolve(stdout);
      }
    });
  });
}

async function lireJson(url) {
  const reponse = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!reponse.ok) throw new Error(`${url} a répondu ${reponse.status}`);
  return reponse.json();
}

async function auditer(pkg, lock) {
  const dossier = await mkdtemp(join(tmpdir(), "veille-"));
  try {
    await writeFile(join(dossier, "package.json"), JSON.stringify(pkg));
    await writeFile(join(dossier, "package-lock.json"), JSON.stringify(lock));
    await npm(["install", "--package-lock-only", "--ignore-scripts", "--no-audit"], dossier);
    return {
      failles: lireFailles(JSON.parse(await npm(["audit", "--json"], dossier))),
      lock: JSON.parse(await readFile(join(dossier, "package-lock.json"), "utf8")),
    };
  } finally {
    await rm(dossier, { recursive: true, force: true });
  }
}

async function verifierOverrides(pkg, lock) {
  const reference = await auditer(pkg, lock);
  const constats = [];
  for (const nom of overridesDeSecurite(pkg)) {
    const essai = await auditer(sansOverride(pkg, nom), lock);
    constats.push(constatOverride(nom, reference.failles, essai.failles, essai.lock));
  }
  return constats;
}

async function main(fichierRapport) {
  const pkg = JSON.parse(await readFile("package.json", "utf8"));
  const lock = JSON.parse(await readFile("package-lock.json", "utf8"));
  const node = (await readFile(".nvmrc", "utf8")).trim();
  const installee = (nom) => lock.packages[`node_modules/${nom}`].version;
  const aujourdhui = new Date();

  const finDeSupport = async (outil, produit, version) => {
    const { result } = await lireJson(`https://endoflife.date/api/v1/products/${produit}`);
    return constatFinDeSupport(outil, version, result.releases, aujourdhui);
  };

  const controles = [
    () => verifierOverrides(pkg, lock),
    () => finDeSupport("Node.js", "nodejs", node),
    () => finDeSupport("Next.js", "nextjs", installee("next")),
    () => finDeSupport("React", "react", installee("react")),
    () => constatPrisma7(installee("prisma"), aujourdhui),
    async () => {
      const { version } = await lireJson("https://registry.npmjs.org/@prisma/orm-sqlite/latest");
      return constatPrisma8(installee("prisma"), version);
    },
    async () => {
      const plages = {};
      for (const nom of ["typescript-eslint", "eslint-config-next"]) {
        const { peerDependencies } = await lireJson(`https://registry.npmjs.org/${nom}/latest`);
        plages[nom] = peerDependencies?.typescript;
      }
      return constatTypeScript7(installee("typescript"), plages);
    },
  ];

  // Un contrôle en panne ne doit ni masquer les autres, ni passer pour « rien à signaler ».
  const constats = [];
  for (const controle of controles) {
    try {
      constats.push(await controle());
    } catch (erreur) {
      console.error(`::error::${erreur.message}`);
      process.exitCode = 1;
    }
  }

  const rapport = redigerRapport(constats.flat().filter(Boolean));
  await writeFile(fichierRapport, rapport);
  console.log(rapport || "Rien à signaler.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.argv[2] ?? "rapport.md");
}
