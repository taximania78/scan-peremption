# Suivi des plats congelés

Date : 2027-01-02
Branche : `feat/suivi-congelation`

## Objectif

Éviter le gaspillage des plats oubliés au congélateur : les enregistrer à la congélation, puis les faire remonter au bon moment.

Un aliment sain, gardé en permanence à -18 °C ou moins, reste sûr ; c'est sa qualité qui baisse. L'application parle donc de date **« à manger de préférence avant »**, jamais de « péremption », pour ne pas pousser à jeter un plat encore bon.

### Critères de succès

- Ajouter un plat demande seulement de saisir son nom et de valider.
- Les plats à manger en priorité sont visibles dès l'accueil et en haut de la liste.
- Un outil externe peut lire ces plats par une route dédiée.
- Le frigo et `GET /api/products/expiring-soon` se comportent exactement comme avant.

## Hors périmètre

- Bouton « Congeler » sur un produit du frigo.
- Portions : un plat = une ligne, sorti en une seule fois.
- Scan de code-barres et photo pour les plats congelés.
- Envoi de notifications par l'application, historique des plats sortis.

## Approches envisagées

- **A. Table, routes et composant dédiés (retenue).** Le frigo ne bouge presque pas, un plat congelé ne peut pas apparaître dans ses listes, et aucun faux code-barres n'est nécessaire. Contrepartie : un peu de code ressemblant des deux côtés.
- **B. Date de congélation facultative sur `Product`.** Une seule table et un passage frigo → congélateur facile, mais il faudrait filtrer toutes les routes qui listent les produits. Écartée, car ce passage est hors périmètre.

## Modèle de données

```prisma
model FrozenMeal {
  id         String   @id @default(uuid())
  name       String
  frozenAt   DateTime
  bestBefore DateTime
  createdAt  DateTime @default(now())
}
```

Nouvelle migration, sans modification des tables existantes. Les dates sont stockées à minuit UTC, comme celles des produits. Les routes les reçoivent et les renvoient au format `YYYY-MM-DD`, et le client les lit comme des dates locales (`parseISO`) pour éviter tout décalage d'un jour.

## Serveur

| Route | Rôle |
|---|---|
| `GET /api/frozen-meals` | Tous les plats, triés par `bestBefore` croissant |
| `POST /api/frozen-meals` | Crée un plat `{ name, frozenAt, bestBefore }` → 201 |
| `PATCH /api/frozen-meals/[id]` | Modifie un ou plusieurs de ces champs |
| `DELETE /api/frozen-meals/[id]` | Plat sorti du congélateur |
| `GET /api/frozen-meals/eat-soon` | Plats à 7 jours ou moins, **dates dépassées comprises** : `[{ id, name, frozenAt, bestBefore }]` |
| `POST /api/ai/estimate-freezer-life` | `{ name }` → `{ months, source: "ai" \| "default" }` |

Validation, avec une réponse 400 si elle échoue : nom non vide et de 100 caractères au plus, dates valides, `bestBefore` égale ou postérieure à `frozenAt` (vérifiée aussi au PATCH avec les valeurs déjà enregistrées). Un identifiant inconnu donne 404, une erreur de base 500.

### Estimation par l'IA

- Même fournisseur (OpenRouter), même clé et même modèle que le nettoyage des noms. Seul le nom du plat est envoyé.
- Le modèle renvoie un **nombre entier de mois** ; l'application calcule la date à partir de la date de congélation.
- Réponse acceptée de 1 à 12 mois. Clé absente, erreur, délai de 5 s dépassé ou réponse invalide : 3 mois, `source: "default"`.

## Interface

Les règles visuelles sont dans `DESIGN.md`. L'écran doit répondre à une question : « que sortir ce soir ? »

```
┌─────────────────────────────────┐
│ ⚠️  À manger rapidement          │
│ 3                               │
│ ❄ 3 plats à sortir du congél. › │
└─────────────────────────────────┘
   [ Frigo ]   [ Congélateur ]

 À sortir
┌─────────────────────────────────┐
│ Soupe de courge                 │  groupe jaune
│ à manger vite           [Sorti] │
│ depuis 3 mois · avant le 20 déc.│
│ Bolognaise  J-3         [Sorti] │
│ depuis 2 mois · avant le 5 janv.│
└─────────────────────────────────┘
 Ensuite
┌─────────────────────────────────┐
│ Curry de légumes  J-58  [Sorti] │  groupe blanc
│ depuis 4 semaines               │
│ avant le 1er mars               │
└─────────────────────────────────┘
```

- **Encart d'accueil :** ligne discrète, affichée seulement si au moins un plat est à 7 jours ou moins (dépassés compris). Toute la ligne est cliquable et ouvre l'onglet Congélateur. Le grand chiffre reste celui du frigo.
- **Onglets :** Frigo par défaut. Le bouton « + » ajoute dans l'onglet actif ; le bouton de scan n'apparaît que dans l'onglet Frigo. L'onglet Congélateur a un fond bleu glacier.
- **Liste en deux groupes :** « À sortir » (7 jours ou moins, dépassés compris, en jaune) puis « Ensuite » (en blanc), chacun trié par date. Un groupe vide n'est pas affiché. S'il n'y a rien à sortir, le groupe blanc s'intitule « Rien ne presse ».
- **Ligne :** nom, étiquette (`J-X`, ou « à manger vite » si la date est dépassée), temps passé au congélateur et date. Ni rouge, ni « périmé ». Toucher la ligne ouvre la modification.
- **Temps passé au congélateur :** en jours jusqu'à 13, en semaines avant 2 mois, puis en mois. Le jour même : « congelé aujourd'hui ».
- **« Sorti » :** bouton sur chaque ligne, sans icône de poubelle. Après confirmation, le plat est supprimé et sa ligne glisse en 200 ms, sauf si le système demande de réduire les animations. En cas d'échec, le plat reste affiché avec un message d'erreur.
- **Congélateur vide :** « Le congélateur est vide. Ajoutez un plat au moment où vous le congelez. L'application vous dira quand le sortir. », avec un bouton « Ajouter un plat ».
- **Chargement :** « Chargement… ». **Erreur :** « Impossible de charger le congélateur », avec un bouton « Réessayer » ; jamais l'écran vide, qui laisserait croire que les plats ont disparu.

### Formulaire d'ajout

- Date de congélation : aujourd'hui par défaut, passée autorisée (pour enregistrer un plat déjà congelé), future refusée.
- « À manger de préférence avant » : 3 mois par défaut. L'IA est appelée quand on quitte le champ du nom, si le nom a changé.
- Un libellé indique l'origine de la date : « Estimation… », « Estimé par IA », « 3 mois par défaut » ou « Date choisie par vous ».
- Changer la date de congélation recalcule la date estimée.
- Dès que la date est modifiée à la main, ni l'IA ni ce recalcul ne l'écrasent, et l'ajout n'attend plus l'IA.
- « Ajouter » (ou Entrée) pendant l'estimation est retenu : le plat est enregistré dès que la date est connue, et le message de confirmation affiche cette date. « Annuler » reste possible pendant l'attente.
- L'IA n'est pas appelée lors d'une modification.

## Organisation du code

- `src/lib/frozen-meals.ts` : règles pures (jours restants, libellé, seuil de 7 jours, calcul de la date, état du formulaire).
- `src/components/FreezerPanel.tsx` : liste, ajout et modification. `src/app/page.tsx` ne reçoit que les onglets et la ligne de l'encart.
- `src/app/layout.tsx` : chargement de la vraie italique de Geist, et `lang="fr"` au lieu de `lang="en"`.
- README (fonctionnalités, routes) et SECURITY.md (nouvelles routes sans authentification) mis à jour.

## Tests

Vitest avec Prisma et `fetch` simulés, comme dans les tests existants :

- **Règles :** seuils J-8, J-7, J-0 et dépassé ; répartition dans les groupes ; temps passé au congélateur ; calcul en fin de mois (30 novembre + 3 mois) ; date manuelle jamais écrasée ; réponse de l'IA tardive ou pour un ancien nom ignorée.
- **Routes :** cas normaux, 400, 404 et 500 ; `eat-soon` inclut les dépassés et exclut J-8.
- **IA :** clé absente, erreur, délai dépassé, réponse non numérique, 0 et 13 mois.
- **Navigateur :** ajout avec et sans clé, modification, sortie, encart, écrans vide, chargement et erreur, largeur de 375 px, et non-régression du frigo.
