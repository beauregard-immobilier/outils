# Outils web statiques — consignes

Utilitaires web légers, traitement 100 % local dans le navigateur, aucune donnée métier. Les fichiers publiés sont des sorties de construction (Vite) : une correction durable se fait dans les sources, puis le dossier de l'outil est reconstruit et republié.

## Règles

- **Binaire WebAssembly servi une seule fois.** Un `.wasm` est servi comme fichier à part (`plans/wasm/`) et chargé par son adresse ; il n'est jamais recopié en base64 dans un bundle JavaScript (`data:application/wasm;base64,`). Contrôle avant publication : `grep -l "data:application/wasm" */assets/*.js` ne renvoie rien.
- Aucune police ni image en `data:` dans un HTML ou un CSS au-delà de quelques Ko ; servir les fichiers depuis `assets/`.
- Rien d'identifiant ni d'interne dans les fichiers publiés (dépôt public) : ni chemin local, ni nom de fichier de travail, ni donnée de programme.

## Écart connu (18/12/2026)

`plans/assets/libredwg-web-*.js` (5,8 Mo) embarque encore le `.wasm` en base64 alors que `plans/wasm/libredwg-web.wasm` (4,2 Mo) est aussi servi : la prochaine construction de la visionneuse de plans doit le retirer.
