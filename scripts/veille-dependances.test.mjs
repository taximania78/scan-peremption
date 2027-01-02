import { describe, expect, it } from "vitest";
import {
  constatFinDeSupport,
  constatOverride,
  constatPrisma7,
  constatPrisma8,
  constatTypeScript7,
  lireFailles,
  overridesDeSecurite,
  redigerRapport,
  sansOverride,
} from "./veille-dependances.mjs";

const audit = (...failles) => ({
  vulnerabilities: Object.fromEntries(
    failles.map(([nom, url]) => [nom, { via: [{ name: nom, url }] }])
  ),
});

describe("overridesDeSecurite", () => {
  it("écarte les overrides d'alignement @types/*", () => {
    const pkg = { overrides: { "@types/react": "19.3.4", effect: "^3.22.1", hono: ">=4.11.7" } };
    expect(overridesDeSecurite(pkg)).toEqual(["effect", "hono"]);
  });

  it("accepte un package.json sans overrides", () => {
    expect(overridesDeSecurite({})).toEqual([]);
  });
});

describe("sansOverride", () => {
  it("retire uniquement l'override demandé, sans modifier l'original", () => {
    const pkg = { name: "x", overrides: { effect: "^3.22.1", hono: ">=4.11.7" } };
    expect(sansOverride(pkg, "hono")).toEqual({ name: "x", overrides: { effect: "^3.22.1" } });
    expect(pkg.overrides.hono).toBe(">=4.11.7");
  });
});

describe("lireFailles", () => {
  it("retient les avis et ignore les paquets touchés par ricochet", () => {
    const resultat = lireFailles({
      vulnerabilities: {
        effect: { via: [{ name: "effect", url: "https://avis/1" }] },
        "@prisma/config": { via: ["effect"] },
      },
    });
    expect([...resultat]).toEqual(["effect https://avis/1"]);
  });

  it("échoue si npm audit n'a pas pu répondre", () => {
    expect(() => lireFailles({ message: "ENOTFOUND", error: {} })).toThrow(/npm audit/);
  });
});

describe("constatOverride", () => {
  const sain = lireFailles(audit());
  const lock = { packages: { "node_modules/effect": {}, "node_modules/a/node_modules/hono": {} } };

  it("ne signale rien si une faille réapparaît sans l'override", () => {
    const apres = lireFailles(audit(["effect", "https://avis/1"]));
    expect(constatOverride("effect", sain, apres, lock)).toBeNull();
  });

  it("signale un override devenu inutile", () => {
    expect(constatOverride("effect", sain, sain, lock)).toMatch(/`effect`.*aucune faille/);
  });

  it("reconnaît un paquet installé en dépendance imbriquée", () => {
    expect(constatOverride("hono", sain, sain, lock)).toMatch(/aucune faille/);
  });

  it("précise quand le paquet n'est plus installé du tout", () => {
    expect(constatOverride("lodash", sain, sain, lock)).toMatch(/`lodash`.*plus installé/);
  });

  it("n'est pas masqué par une faille déjà présente avant le retrait", () => {
    const avant = lireFailles(audit(["js-yaml", "https://avis/2"]));
    expect(constatOverride("effect", avant, avant, lock)).toMatch(/aucune faille/);
  });
});

describe("constatFinDeSupport", () => {
  const releases = [
    { name: "24", eolFrom: "2028-04-30", isEoas: true },
    { name: "19", eolFrom: null, isEoas: false },
    { name: "18", eolFrom: null, isEoas: true },
  ];
  const constat = (version, aujourdhui) =>
    constatFinDeSupport("Outil", version, releases, new Date(aujourdhui));

  it("se tait à plus de six mois de l'échéance", () => {
    expect(constat("24.24.0", "2027-10-29")).toBeNull();
  });

  it("prévient six mois avant l'échéance", () => {
    expect(constat("24", "2027-10-30")).toBe("**Outil 24** : fin de support le 30 avril 2028.");
  });

  it("le dit quand l'échéance est passée", () => {
    expect(constat("24", "2028-05-01")).toBe("**Outil 24** : plus maintenu depuis le 30 avril 2028.");
  });

  it("se tait si aucune date n'est annoncée et que le support est actif", () => {
    expect(constat("19.3.1", "2027-01-02")).toBeNull();
  });

  it("signale la fin du support actif quand aucune date de fin n'existe", () => {
    expect(constat("18.3.1", "2027-01-02")).toMatch(/Outil 18.*support actif terminé/);
  });

  it("échoue si la version est inconnue, plutôt que de se taire", () => {
    expect(() => constat("99", "2027-01-02")).toThrow(/Outil 99/);
  });
});

describe("constatPrisma7", () => {
  it("prévient à partir de décembre 2027", () => {
    expect(constatPrisma7("7.10.1", new Date("2027-12-21"))).toBeNull();
    expect(constatPrisma7("7.10.1", new Date("2027-12-22"))).toMatch(/Prisma 7.*22 juin 2028/);
  });

  it("ne concerne plus une autre version majeure", () => {
    expect(constatPrisma7("8.1.0", new Date("2028-01-01"))).toBeNull();
  });
});

describe("constatPrisma8", () => {
  it("se tait tant que le support SQLite est une préversion", () => {
    expect(constatPrisma8("7.10.1", "8.0.1-ea.0")).toBeNull();
  });

  it("signale une version stable", () => {
    expect(constatPrisma8("7.10.1", "8.2.0")).toMatch(/@prisma\/orm-sqlite.*8\.2\.0/);
  });

  it("se tait une fois la migration faite", () => {
    expect(constatPrisma8("8.2.0", "8.2.0")).toBeNull();
  });
});

describe("constatTypeScript7", () => {
  const constat = (eslint, next = eslint, version = "6.0.3") =>
    constatTypeScript7(version, { "typescript-eslint": eslint, "eslint-config-next": next });

  it("se tait tant que TypeScript 7 est exclu", () => {
    expect(constat(">=4.8.4 <6.1.0")).toBeNull();
    expect(constat(">=4.8.4 <7.0.0")).toBeNull();
    expect(constat("^5.0.0 || ^6.0.0")).toBeNull();
  });

  it("se tait si un seul des deux paquets l'accepte", () => {
    expect(constat(">=4.8.4 <7.2.0", ">=4.8.4 <6.1.0")).toBeNull();
  });

  it.each([">=4.8.4 <7.2.0", ">=4.8.4 <6.1.0 || >=7.1.0 <7.2.0", "^6.0.0 || ^7.1.0", ">=4.8.4", "<8"])(
    "signale que les deux l'acceptent (%s)",
    (plage) => {
      expect(constat(plage)).toMatch(/TypeScript 7.*typescript-eslint.*eslint-config-next/);
    }
  );

  it("se tait une fois la migration faite", () => {
    expect(constat(">=4.8.4 <7.2.0", ">=4.8.4 <7.2.0", "7.1.2")).toBeNull();
  });

  it("échoue si une plage manque, plutôt que de se taire", () => {
    expect(() => constat(undefined)).toThrow(/typescript-eslint/);
  });
});

describe("redigerRapport", () => {
  it("est vide quand il n'y a rien à signaler", () => {
    expect(redigerRapport([])).toBe("");
  });

  it("liste chaque constat", () => {
    expect(redigerRapport(["un", "deux"])).toContain("- un\n- deux\n");
  });
});
