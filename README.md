# Suivi PECS

Appli web de suivi de collecte. Chacun l'ouvre avec son code d'accès, qui ne montre que ses données.

**Adresse :** https://labembapatrick1992.github.io/pecs-suivi/

`donnees.enc` est un fichier chiffré. Il contient pour l'instant des données fictives.

## Chaque soir

1. Ouvrir [la page d'envoi](https://github.com/labembapatrick1992/pecs-suivi/upload/main).
2. Y glisser **seulement** `donnees.enc`, pris dans le dossier « sortie ». Le nom doit être exactement `donnees.enc`, sans « (1) ».
3. Cliquer sur **Commit changes**.
4. Attendre quelques minutes, ouvrir l'appli, toucher « Actualiser » et vérifier la date affichée en haut.

## Ce dépôt est public

- Ne jamais y mettre autre chose que `donnees.enc` : ni Excel, ni rapport Word, ni KML, ni carte, ni `pecs-reglages.json`, ni code d'accès.
- Un fichier remplacé ou supprimé reste dans l'historique. Les anciens `donnees.enc` restent donc téléchargeables et lisibles avec les codes de leur époque.
- En cas d'envoi par erreur, remettre tout de suite le dépôt en privé. Supprimer le fichier ne suffit pas.
