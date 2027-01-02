---
# gstack: design-md-format=spec
name: Anti-Gaspi
description: Néo-brutalisme pastel, net et chaleureux, qui montre d'abord ce qu'il faut manger.
colors:
  ink: "#000000"
  on-ink: "#FFFFFF"
  surface: "#FFFFFF"
  ground: "#FAFAF9"
  text-muted: "#57534E"
  urgent: "#FFF5AA"
  freezer: "#C4E4FF"
  tip: "#E0D9FA"
  product: "#FFE4E4"
  expired: "#FFC9C9"
typography:
  display:
    fontFamily: Geist
    fontWeight: 900
    fontSize: 1.875rem
    letterSpacing: -0.05em
  heading:
    fontFamily: Geist
    fontWeight: 900
    fontSize: 1.25rem
    letterSpacing: -0.02em
  item:
    fontFamily: Geist
    fontWeight: 700
    fontSize: 1.0625rem
    lineHeight: 1.2
  body:
    fontFamily: Geist
    fontSize: 1rem
    lineHeight: 1.4
  meta:
    fontFamily: Geist
    fontSize: 0.8125rem
  mono:
    fontFamily: Geist Mono
    fontSize: 0.75rem
    fontWeight: 700
    fontFeature: tnum
rounded:
  sm: 6px
  md: 12px
  lg: 24px
  full: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
components:
  button-primary:
    backgroundColor: "{colors.urgent}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
  list-urgent:
    backgroundColor: "{colors.urgent}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
  list-calm:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
  tab-freezer:
    backgroundColor: "{colors.freezer}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
  badge:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
---

# Anti-Gaspi

## Overview

**Creative North Star:** on sait en un coup d'œil quoi manger ce soir, comme une étiquette bien lisible collée sur une boîte.
**Product context:** application web pour téléphone, auto-hébergée, pour un usage personnel. Elle suit les dates des produits du frigo et des plats congelés afin de moins gaspiller.
**Mode per surface:** Operate partout.
**Key characteristics:** traits noirs épais, ombres dures, aplats pastel, titres très gras, aucun ornement.

## Colors

**Strategy:** palette complète, mais chaque couleur a un rôle.
**Light or dark:** clair uniquement. L'application s'utilise en cuisine, dans une pièce éclairée.

- `urgent` : à manger bientôt, et action principale. Jamais en décoration.
- `freezer` : fond de l'onglet Congélateur. Il indique un lieu, jamais une urgence.
- `tip` et `product` : astuce du scanner et carte du produit scanné.
- `expired` : produit du frigo dont la date est dépassée. Jamais utilisé pour un plat congelé.
- `text-muted` : textes secondaires, lisible sur tous les fonds de la palette.

Exception connue : au frigo, le bleu signale aussi les produits entre J-4 et J-7.

## Typography

Geist pour tout le texte, Geist Mono pour les étiquettes J-X et les champs de date. Les deux sont chargées par `next/font/google`. Geist est très répandue ; elle est gardée parce que l'application l'utilise déjà.

Le nom de l'application est en capitales et en italique. Cette italique doit être la vraie (`style: ["normal", "italic"]`), pas une version penchée par le navigateur.

## Layout

Une seule colonne, 28rem au maximum, avec 24px de marge. L'ordre est toujours le même : ce qui est urgent, puis le reste. Les titres de groupe sont à 10px de leur liste, et les groupes à 28px l'un de l'autre.

## Elevation & Depth

Ombre dure décalée de 4px, sans flou. Elle est réservée aux boutons principaux, à l'encart d'accueil, aux fenêtres et au groupe urgent. Une liste qui n'appelle aucune action n'en a pas.

## Shapes

Bordure noire de 2px partout. Petits rayons pour les étiquettes, moyens pour les boutons, champs et listes, grands pour l'encart et les fenêtres. Le cercle est réservé aux boutons d'icône.

## Components

- **Onglets :** l'onglet actif prend la couleur de son panneau et se fond dedans. L'onglet inactif est gris, avec un texte discret.
- **Liste du congélateur :** deux groupes, « À sortir » (jaune, avec ombre) et « Ensuite » (blanc). Sans urgence, un seul groupe blanc, « Rien ne presse ». Les lignes sont séparées par un trait noir de 2px.
- **Ligne de plat :** nom et étiquette J-X, puis « depuis 3 mois · avant le 5 janv. ». Toucher la ligne ouvre la modification.
- **Bouton « Sorti » :** sur chaque ligne, blanc, 44px de haut au minimum. Jamais d'icône de poubelle : on sort un plat pour le manger.
- **Champs :** libellé toujours visible au-dessus, 48px de haut, texte de 16px au minimum.
- **États :** survol d'un bouton avec ombre, il s'enfonce de 2px et l'ombre disparaît. Focus clavier, contour noir de 3px décalé de 3px. Désactivé, opacité de 50 %.
- **Vide, chargement, erreur :** un titre, une phrase qui dit quoi faire, un bouton si une action est possible.

## Do's and Don'ts

- Do: dire « à manger de préférence avant » et « à manger vite » pour un plat congelé.
- Do: garder toute zone tactile à 44px au minimum.
- Do: vouvoyer, avec des phrases courtes.
- Do: utiliser des icônes au trait de 2px, comme celles de l'application.
- Don't: écrire « périmé » ou utiliser du rouge pour un plat congelé.
- Don't: mettre un seul plat en avant quand plusieurs sont à sortir.
- Don't: ajouter des dégradés, des flous ou des ombres douces.
- Don't: ajouter de nouveaux emojis comme icônes.

## Motion

- **Approach:** minimal-functional
- **Easing:** `cubic-bezier(0.16, 1, 0.3, 1)`
- **Duration:** 120ms pour un appui, 200ms pour une ligne, 300ms au maximum
- **The one authored moment:** quand un plat est sorti, sa ligne glisse et disparaît.
- Aucune animation si le système demande de les réduire (`prefers-reduced-motion`).

## Decisions Log
| Date | Decision | Rationale |
|------|----------|-----------|
| 2027-01-02 | Style existant documenté et étendu au congélateur | Rester cohérent sans refaire l'application |
| 2027-01-02 | Fond bleu glacier pour tout l'onglet Congélateur | On sait tout de suite où l'on est, et le jaune ressort mieux |
| 2027-01-02 | Liste en deux groupes plutôt qu'une grande carte | Plusieurs plats peuvent être à sortir : le choix reste libre |
| 2027-01-02 | « Sorti » plutôt qu'une poubelle | Le but est de manger le plat, pas de le jeter |
