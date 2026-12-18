# Outils web statiques — instructions pour les assistants

Ce fichier vaut pour tous les harnais (Codex, Claude Code, Hermes, Antigravity) : `CLAUDE.md` se limite à l'importer, aucune règle ne s'écrit ailleurs qu'ici.

Utilitaires web légers, traitement 100 % local dans le navigateur, aucune donnée métier. Les fichiers publiés sont des sorties de construction (Vite) : une correction durable se fait dans les sources, puis le dossier de l'outil est reconstruit et republié.

## Règles

- **Binaire WebAssembly servi une seule fois.** Un `.wasm` est servi comme fichier à part (`plans/wasm/`) et chargé par son adresse ; il n'est jamais recopié en base64 dans un bundle JavaScript (`data:application/wasm;base64,`). Contrôle bloquant : le job `verifier` de `.github/workflows/publier.yml` échoue si un `*/assets/*.js` contient `data:application/wasm`, sur chaque proposition de modification et avant chaque publication.
- Aucune police ni image en `data:` dans un HTML ou un CSS au-delà de quelques Ko ; servir les fichiers depuis `assets/`.
- Rien d'identifiant ni d'interne dans les fichiers publiés (dépôt public) : ni chemin local, ni nom de fichier de travail, ni donnée de programme.

## Construction de la visionneuse de plans (`plans/`)

Le paquet du moteur DWG (`@mlightcad/libredwg-web`) a pour point d'entrée une version déjà empaquetée qui embarque le `.wasm` en base64 : c'est elle qui gonflait `plans/assets/libredwg-web-*.js` (5,8 Mo). La configuration de construction doit donc :

- pointer le paquet sur ses sources non empaquetées (`lib/`), dont le moteur charge `libredwg-web.wasm` par adresse (`locateFile`, vers `plans/wasm/`) ;
- retirer, dans le worker, la référence `new URL("libredwg-web.wasm", import.meta.url)` du moteur, que Vite transformerait en un second exemplaire du `.wasm` dans `assets/` ;
- copier le `.wasm` une seule fois vers `plans/wasm/`.

Résultat attendu après construction : aucun fichier `.wasm` dans `plans/assets/`, un seul dans `plans/wasm/`, aucun `data:application/wasm` dans les `.js`. Ouvrir un `.dwg` d'essai depuis un serveur local : le `.wasm` n'est demandé qu'une fois.

## Publication

`AGENTS.md` et `CLAUDE.md` ne sont pas publiés : `.github/workflows/publier.yml` les retire avant l'envoi du site (ils ne doivent pas être servis à `/CLAUDE.md` ni `/AGENTS.md`).
