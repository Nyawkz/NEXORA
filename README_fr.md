# NEXORA Games — Guide du développeur

## Qu’est-ce que NEXORA ?

NEXORA est une plateforme permettant de découvrir, présenter et distribuer des jeux. Les jeux sont publiés dans des dépôts GitHub ; le client NEXORA utilise leurs métadonnées pour afficher les informations du jeu, télécharger le paquet complet et le lancer. Le dépôt constitue donc la source de la version distribuable du jeu, et non une simple page de présentation ou un lien vers un exécutable isolé.


## Bienvenue

NEXORA accueille les jeux créés individuellement, par des équipes, avec l'aide de l'IA ou entièrement générés par l'IA. **NEXORA reste neutre à l'égard des jeux créés par l'IA.** Un jeu n'est pas refusé simplement parce qu'un assistant IA a été utilisé. Les mêmes exigences s'appliquent à tous les projets : le jeu doit fonctionner, être complet, décrire honnêtement ses fonctionnalités, respecter la législation applicable ainsi que les règles de contenu et de sécurité de NEXORA.

## Principe essentiel

Le dépôt doit contenir le jeu complet, et non uniquement un fichier exécutable. Un jeu Windows peut nécessiter des DLL, des dossiers de données, des bibliothèques du moteur, des textures, des sons, des fichiers de configuration et d'autres ressources à côté de l'EXE. Un jeu web peut nécessiter du HTML, du JavaScript, des feuilles de style, des ressources, un Service Worker et des fichiers de verrouillage des dépendances. NEXORA doit télécharger le paquet complet, conserver l'arborescence et lancer le point d'entrée déclaré.

## Contenu requis du dépôt

À la racine du dépôt :

- `nexora_metadata.json` — manifeste machine obligatoire.
- `README.md` — présentation du projet, commandes, exigences et crédits (recommandé).
- Le paquet complet du jeu, avec toutes les dépendances et ressources nécessaires.

Pour un jeu web/PWA, ajoutez des fichiers non vides `index.html`, `sw.js`, `manifest.json` et `package-lock.json` si le projet utilise npm. Conservez `package-lock.json` dans Git et synchronisez-le avec `package.json`. Ne créez pas de simples fichiers factices pour satisfaire une liste. Ces fichiers web ne sont pas requis pour un jeu natif qui n'utilise pas d'interface web.

## Métadonnées

Créez `nexora_metadata.json` à la racine du dépôt. Les champs obligatoires et un exemple complet figurent dans [vibecode.md](vibecode.md). Les chemins doivent être relatifs à la racine, utiliser des barres obliques et désigner des fichiers existants. Le manifeste décrit le jeu, sa version, son développeur, la structure du paquet, l'exécutable, le répertoire de travail, la plateforme et les images.

## Visuels

Fournissez :
- Une couverture portrait au format 3:4.
- Une couverture paysage au format 16:9.
- Au moins une capture d'écran du jeu au format 16:9 ; trois ou plus sont recommandées.

Les images doivent être lisibles et représenter fidèlement le jeu. Stockez-les dans le dépôt et indiquez leurs chemins relatifs dans les métadonnées.

## IA et « vibe coding »

Si une IA écrit ou modifie le jeu, elle doit connaître les règles de packaging de NEXORA. Donnez-lui le document complet [vibecode.md](vibecode.md), et non un simple résumé. Demandez-lui d'examiner le dépôt, de préserver son architecture, de réaliser le jeu, de mettre à jour les métadonnées et d'exécuter la liste de vérification. L'IA ne doit pas inventer des chemins, prétendre qu'une compilation a réussi sans l'avoir exécutée, oublier des dépendances ni remplacer une véritable implémentation par des espaces réservés.

## Téléchargement et lancement

NEXORA télécharge le paquet complet ou l'archive de version, jamais uniquement l'EXE. L'application conserve les chemins relatifs et lance le fichier défini par `launch.executable` depuis `launch.working_directory`. Tous les chemins doivent rester dans le dossier d'installation du jeu. Le jeu ne doit pas dépendre des chemins personnels ou des identifiants du développeur.

## Sécurité

- Ne publiez aucun secret, jeton, clé privée, mot de passe, identifiant de signature ou donnée personnelle.
- N'utilisez pas de chemins de traversée tels que `../` dans les métadonnées.
- Ne téléchargez ni n'exécutez de scripts tiers cachés sans explication claire et consentement de l'utilisateur.
- Ajoutez les mentions et licences des composants tiers lorsque cela est nécessaire.
- N'intégrez aucun logiciel malveillant, voleur d'identifiants, mineur caché ou mécanisme de persistance dissimulé.
- Déclarez honnêtement les accès réseau, lanceurs externes et prérequis d'exécution.

## Avant la publication

1. Clonez le dépôt dans un dossier propre.
2. Vérifiez que chaque chemin des métadonnées existe.
3. Effectuez une compilation propre si nécessaire.
4. Lancez le jeu depuis le répertoire de travail déclaré.
5. Vérifiez le chargement de toutes les ressources et dépendances.
6. Testez le paquet complet, pas seulement le dossier local du développeur.
7. Mettez à jour la version et les métadonnées à chaque nouvelle publication.

Consultez [vibecode.md](vibecode.md) pour les instructions détaillées et le modèle complet.
