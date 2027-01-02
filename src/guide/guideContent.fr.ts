// Guide content: fr. Translated from guideContent.zh.ts (authoritative mirror: 使用说明.md).
//
// Structure mirrors guideContent.zh.ts exactly: 46 sections, stable ids,
// identical block-type sequences and list item counts. Inline markup supports **bold** and `code`.
import type { GuideContent } from './guideTypes';

export const guideContent: GuideContent = {
  metaTitle: "Guide d'utilisation de Nianyu",
  searchPlaceholder: "Rechercher dans le guide…",
  closeLabel: "Fermer",
  sections: [
    {
      id: 'guide-start',
      title: "Démarrage rapide",
      kw: ["démarrage", "lancement", "installation", "écran de bienvenue", "instance unique", "première fois", "start", "install"],
      body: [
        { type: 'p', text: "Nianyu est un client de discussion local avec un humain numérique par IA ; toutes vos données restent sur votre ordinateur." },
        {
          type: 'ul',
          items: [
            "Le premier lancement joue une animation d'écran de bienvenue (une seule fois, elle ne se répète pas) ; l'application fonctionne par défaut en instance unique : un nouveau clic sur l'icône ramène la fenêtre existante au premier plan.",
            "Lors de la première utilisation, un assistant de configuration vous guide : ajoutez au moins un modèle pour commencer à discuter.",
            "Une fois la configuration initiale terminée, si **vous n'avez encore aucune fiche de personnage**, un **tutoriel interactif que vous pouvez ignorer** s'affiche ensuite (voir « Tutoriel (ignorable) » ci-dessous). Les utilisateurs existants disposant déjà de fiches ne le verront pas après une mise à jour.",
            "Dans la fenêtre principale, la navigation et la liste des discussions sont à gauche, la zone de conversation à droite.",
          ],
        },
      ],
    },
    {
      id: 'guide-tutorial',
      title: "Tutoriel (ignorable)",
      kw: ["tutoriel", "guidage", "initiation", "pas à pas", "ignorer", "relancer", "projecteur", "première fiche", "première discussion", "mise en évidence"],
      body: [
        { type: 'p', text: "Une fois la configuration initiale terminée, si **vous n'avez encore aucune fiche de personnage**, Nianyu affiche en plus un **tutoriel interactif** qui met en lumière les éléments réels de l'interface à l'aide d'un masque projecteur pour vous faire découvrir les deux premières étapes essentielles." },
        {
          type: 'ul',
          items: [
            "**Étape 1 · Ajouter votre première fiche de personnage** : cliquez sur le « + » mis en évidence pour créer une fiche (saisissez vous-même la personnalité ou importez une fiche PNG existante). L'étape suivante ne s'ouvre **qu'après la création effective de la fiche**.",
            "**Étape 2 · Démarrer votre première discussion** : cliquez sur le bouton « Discuter » de la fiche pour ouvrir la conversation et envoyez votre premier message. Le tutoriel se termine automatiquement **après l'envoi réel de ce premier message**.",
            "**Progression selon l'achèvement réel** : le tutoriel n'avance pas simplement en cliquant sur « Suivant » ; chaque étape ne progresse qu'une fois l'action correspondante réellement effectuée. Si vous passez sur une autre page en cours de route, le masque se rétracte automatiquement et reprend à votre retour. Les boutons « Précédent / Suivant » en bas permettent de naviguer manuellement à tout moment.",
            "**Ignorable à tout moment** : « Ignorer le tutoriel » et « Fermer le tutoriel » en haut à droite enregistrent tous deux l'état « vu » ; il ne réapparaîtra pas pendant cette session.",
            "**Exclusif avec l'assistant de configuration initiale** : il ne s'affiche que lorsque les trois conditions « configuration initiale terminée **et** assistant de configuration non affiché **et** aucune fiche de personnage » sont réunies simultanément ; **les utilisateurs existants ne sont donc pas importunés après une mise à jour** (dès qu'une fiche existe, il ne se déclenche pas).",
            "**Relancer** : Paramètres → section « À propos » → cliquez sur « Revoir le tutoriel ». Ce bouton efface uniquement le marqueur « vu » et **ouvre directement la conversation avec l'assistant pédagogique intégré « Xiaonian »** (le tutoriel a pour objectif d'apprendre à interagir avec Xiaonian ; ignoré silencieusement si la fiche de Xiaonian n'existe pas). Si vous n'avez toujours aucune fiche de personnage, le tutoriel réapparaîtra au prochain lancement.",
          ],
        },
        { type: 'p', text: "Différence avec le bouton « Relancer l'assistant de configuration initiale » : ce dernier rejoue entièrement les trois étapes modèle / personnage / thème, tandis que le premier ne concerne que ces deux étapes légères." },
      ],
    },
    {
      id: 'guide-model',
      title: "Gestion des modèles (page secondaire)",
      kw: ["modèle", "api", "baseurl", "clé", "configuration", "modèle par défaut", "paramètres globaux", "température", "topp", "topk", "sonde", "détection", "capacités", "suivre global", "recherche", "limite de débit", "qps", "changement de modèle de chat"],
      body: [
        { type: 'p', text: "« Paramètres → Modèles » est une page secondaire autonome qui centralise toutes les configurations de modèles :" },
        {
          type: 'ul',
          items: [
            "Ajouter / modifier un modèle : URL de base, clé API, nom du modèle, longueur du contexte, étiquettes de groupe, limite QPS, etc. **Le nom du modèle et l'URL de base ne sont pas préremplis** ; une aide en gris sous les champs indique le format (pour l'URL de base, saisissez-la jusqu'au numéro de version : le logiciel ajoute automatiquement le chemin de l'interface ; le nom du modèle peut être saisi manuellement ou choisi via « Actualiser la liste des modèles »).",
            "Fournisseurs : OpenAI / DeepSeek / Anthropic / **Compatible Anthropic** / **Gemini (interface native)** / Modèle local / Compatible OpenAI. Le mode Compatible Anthropic accepte une passerelle tierce personnalisée (protocole /v1/messages) ; Gemini utilise l'interface native generateContent (le streaming est implémenté nativement). L'ancien fournisseur « Personnalisé » a été supprimé ; les anciennes configurations sont migrées automatiquement vers « Compatible OpenAI ».",
            "Paramètres globaux des modèles (valeurs par défaut) : sortie en flux, température (1,00), Top-P (0,95), Top-K (50) ; l'éditeur de modèle permet de les remplacer individuellement, la case « Suivre les paramètres globaux » est cochée par défaut et se décoche automatiquement dès que vous modifiez un réglage.",
            "Détection des capacités : une sonde réelle teste la prise en charge de la vision, des outils, du JSON, du NSFW et du streaming ainsi que la fenêtre de contexte ; les résultats s'affichent sous forme de badges. La **portée du test** (sous le bouton de détection) détermine les éléments réellement sondés, indépendamment des « Marques de capacités » ci-dessus ; la portée est verrouillée pendant la détection.",
            "La limite QPS s'applique à « Détecter les capacités / Tester la connexion / Détecter tous les modèles » : elle suit la valeur actuellement affichée dans l'interface, **y compris les brouillons non enregistrés** (une attente de plus d'une seconde est signalée dans le résultat).",
            "La recherche de modèles permet une recherche floue par **nom de configuration API ou nom du modèle** (plusieurs mots, insensible à la casse) ; un clic sur un résultat fait défiler jusqu'à la carte correspondante et la met en évidence par un clignotement.",
            "**Modèle de vision** : sélectionnez-le dans « Gestion des modèles » parmi les modèles déjà ajoutés (recherche floue, liste défilante). Une fois défini, toutes les images envoyées dans les discussions sont confiées à ce modèle pour identification et réponse (les appels sont également soumis à la limite QPS et les réponses suivent le pipeline normal des messages) ; sinon, les images sont traitées par le modèle de chaque personnage selon sa capacité « Prend en charge l'entrée d'image ». La carte définie comme modèle de vision porte le badge « Vision ».",
            "Le bouton « ↺ Réinitialiser aux paramètres globaux » efface en un clic les paramètres propres au modèle. Six types de fournisseurs sont pris en charge : DeepSeek / OpenAI / Anthropic / Local / Personnalisé / Compatible OpenAI.",
          ],
        },
      ],
    },
    {
      id: 'guide-model-presets',
      title: "Préréglages de paramètres de modèle (application en un clic)",
      kw: ["préréglage", "préréglage de paramètres", "préréglage de modèle", "un clic", "température", "topp", "topk", "temperature", "preset", "immersion", "douceur", "création", "rigueur"],
      body: [
        { type: 'p', text: "Dans la fenêtre « **Modifier** » de chaque modèle, au-dessus de la section repliable « **▸ Paramètres avancés** », se trouve une rangée de boutons de **préréglages de paramètres** qui appliquent en un clic un trio réglé des paramètres d'échantillonnage Température / Top-P / Top-K :" },
        {
          type: 'ul',
          items: [
            "**Immersion** : température 0,90 / Top-P 0,95 / Top-K 50 (jeu narratif immersif)",
            "**Douceur** : température 0,75 / Top-P 0,90 / Top-K 40 (conversation douce et complice)",
            "**Création** : température 1,00 / Top-P 0,95 / Top-K 60 (écriture libre, idées débordantes)",
            "**Rigueur** : température 0,50 / Top-P 0,85 / Top-K 30 (questions techniques, réponses factuelles)",
          ],
        },
        {
          type: 'ul',
          items: [
            "**Règle personnalisée** : un clic sur un préréglage l'applique (les trois valeurs sont enregistrées comme valeurs propres au modèle et « Suivre les paramètres globaux » est décoché automatiquement) ; toute **modification manuelle** ultérieure de l'un des trois paramètres Température / Top-P / Top-K (y compris les curseurs des paramètres avancés, « None », « Réinitialiser aux paramètres globaux » ou « Réinitialiser ») fait automatiquement retomber l'état du préréglage sur « **Personnalisé** » et affiche un résumé des paramètres actuels.",
            "**Retour arrière** : en mode Personnalisé, les boutons de préréglage restent cliquables ; choisissez n'importe lequel pour revenir en un clic.",
            "**Accès direct par recherche** : saisissez « préréglage / préréglages de paramètres » dans la barre de recherche des paramètres pour atteindre l'explication de l'entrée des préréglages dans la page de gestion des modèles.",
            "Les préréglages n'agissent que sur « Température / Top-P / Top-K » et n'affectent ni le streaming, ni la pénalité de fréquence, ni la pénalité de présence, ni la requête personnalisée.",
          ],
        },
      ],
    },
    {
      id: 'guide-error-diagnosis',
      title: "Diagnostic des erreurs et guide de dépannage",
      kw: ["erreur", "message d’erreur", "diagnostic", "dépannage", "400", "401", "403", "429", "500", "503", "réseau", "detail", "code d’état", "error", "diagnosis"],
      body: [
        { type: 'p', text: "Lorsqu'un modèle renvoie une erreur, Nianyu effectue un diagnostic structuré à partir du champ **detail** renvoyé par le fournisseur et du code HTTP, et tente de répondre à quatre questions : ce qui s'est passé, pourquoi cela s'est produit, quoi faire et quand le service pourra récupérer." },
        {
          type: 'ul',
          items: [
            "**detail prime sur le code d'état** : par exemple, si un 403 s'accompagne du message « solde insuffisant », l'erreur est classée comme problème de quota et non de permission.",
            "Une fois la bulle d'erreur développée, les réponses aux quatre questions s'affichent directement ; « Paramètres → Journal des erreurs » permet aussi de consulter les statistiques par type de diagnostic et le guide complet.",
          ],
        },
        { type: 'diagnosis' },
      ],
    },
    {
      id: 'guide-roles',
      title: "Gestion des personnages",
      kw: ["personnage", "rôle", "humain numérique", "avatar", "contacts"],
      body: [
        { type: 'p', text: "Créez et gérez vos humains numériques dans « Contacts »." },
        {
          type: 'ul',
          items: [
            "Chaque personnage peut être lié à un modèle, un avatar, une personnalité et une voix TTS propres.",
            "Lancez une conversation privée depuis les Contacts ; les personnages peuvent aussi rejoindre des discussions de groupe.",
          ],
        },
      ],
    },
    {
      id: 'guide-tutor',
      title: "Xiaonian (assistant pédagogique intégré)",
      kw: ["xiaonian", "intégré", "pédagogie", "assistant", "fiche intégrée", "non supprimable", "tuteur"],
      body: [
        { type: 'p', text: "Au premier lancement, trois **fiches de personnage intégrées** sont injectées automatiquement ; « **Xiaonian** » est l'**assistant pédagogique** intégré :" },
        {
          type: 'ul',
          items: [
            "**Prêt à l'emploi** : aucune carte de personnage à importer, aucune personnalité à configurer ; cliquez simplement sur « Discuter » dans les Contacts. La base de connaissances pédagogique intégrée de Xiaonian est actualisée automatiquement à chaque mise à jour (les textes officiels sont remplacés, vos données de discussion et l'état d'exécution sont conservés).",
            "**Non supprimable** : les fiches intégrées sont protégées ; le bouton de suppression est grisé dans les Contacts et le serveur local rejette également toute demande de suppression. Les réinitialisations telles que « Supprimer toutes les données » ne réaniment pas à tort une fiche intégrée supprimée.",
            "**Paramètres verrouillés, livre de monde lié**: les paramètres de la fiche de Xiaonian ne peuvent pas être modifiés (le bouton Modifier est grisé et le backend refuse l'enregistrement). Elle est définitivement liée au livre de monde « Guide d'utilisation de Nianyu » : ce lien ne peut pas être changé et le livre de monde intégré ne peut être ni modifié ni supprimé ; il se met à jour automatiquement avec l'application.",
            "**Limites fonctionnelles (désactivations)** : dans une conversation avec Xiaonian, les fonctions suivantes sont indisponibles — messages proactifs, événements aléatoires, génération d'image de scène, valeur de lien / jugement de relation, recherche web, génération d'images / vidéos, nœuds d'histoire (activation / nœuds / embranchements), injection et extraction automatique de mémoire longue, résumé de mémoire par IA ; les entrées d'outils correspondantes sont masquées automatiquement dans l'interface et le serveur local les bloque également par sécurité.",
            "**Capacités conservées** : la **conversation normale** comme pour un personnage ordinaire, le contexte de base (livre de monde / règles), la mémoire rapide, la lecture vocale (TTS), le système d'humeur et la génération manuelle de moments fonctionnent normalement.",
            "Les deux autres fiches intégrées (personnages d'exemple féminin et masculin) se comportent comme des personnages ordinaires et sont elles aussi non supprimables.",
          ],
        },
      ],
    },
    {
      id: 'guide-chat',
      title: "Discussions et groupes",
      kw: ["discussion", "groupe", "mention", "prise de parole", "chat", "images", "recherche web", "citation", "retour en bas", "changement de modèle", "suivre personnage", "modèle de chat", "retour arrière"],
      body: [
        { type: 'p', text: "Une conversation privée vous oppose à un humain numérique ; une discussion de groupe réunit plusieurs personnages, et le modèle directeur, le tour de rôle ou les mentions @ déterminent qui prend la parole." },
        {
          type: 'ul',
          items: [
            "Prise en charge de l'envoi groupé de plusieurs images (bulle d'album), de la génération d'image / vidéo à partir d'une image et de la recherche web (les bulles de résultats et les numéros de citation [n] restent cliquables après redémarrage).",
            "**Les images s'affichent dans la bulle** (v3.0.1-beta.4) : même en n'envoyant **que des images sans texte**, elles s'affichent normalement et ne restent pas bloquées sur l'animation « En cours de réponse ».",
            "**Le modèle peut-il voir les images ?** (v3.0.1-beta.4) : les images sont transmises directement au modèle en multimodal `image_url`, mais cela suppose qu'il **prend en charge l'entrée visuelle**. Si aucun **modèle de vision** n'est configuré et que le modèle actuel ne prend pas en charge les images, le logiciel indique clairement « le modèle actuel ne voit pas les images » et invite le modèle à interroger l'utilisateur sur le contenu de l'image **sans deviner ni inventer**. Pour que le modèle lise réellement l'image, désignez un modèle de vision dans « Gestion des modèles ».",
            "**Glisser-déposer d'images** : faites glisser un fichier image depuis l'Explorateur directement sur la zone de saisie et relâchez pour l'ajouter à la liste d'envoi (équivalent au bouton 📷, pris en charge dans la fenêtre principale comme dans la mini-fenêtre) ; les types de fichiers non pris en charge sont signalés puis ignorés. Un dépôt sur une autre zone vide de la fenêtre déclenche l'« Import rapide ».",
            "**Étiquette de modèle** : le nom du personnage dans la barre de titre est suivi du modèle effectivement actif ; **cliquez pour basculer entre « nom de la configuration API / nom réel du modèle »** (préférence globale). L'étiquette se met immédiatement à jour après un changement de modèle de discussion. Les étiquettes de modèle au-dessus des bulles ont été supprimées : l'information est désormais centralisée dans la barre de titre.",
            "**Changement de modèle de discussion (conversations privées uniquement)** : le menu « Autres actions » permet de cocher « Suivre le modèle du personnage (ou par défaut) » — si cette case est cochée, la discussion utilise le modèle lié dans l'éditeur du personnage (ou le modèle par défaut) et ne peut pas être modifiée ; une fois décochée, vous pouvez choisir un autre modèle **uniquement pour cette discussion** (les autres discussions de ce personnage restent inchangées). La liste du sélecteur est défilante et admet une recherche floue par nom de configuration API / nom du modèle ; un clic sur un résultat y conduit et le met en évidence.",
            "Une longue conversation fait apparaître le bouton « ⬇ Revenir en bas » ; le retrait / retour arrière / transfert / enregistrement rapide en mémoire sont pris en charge. **Vous pouvez librement faire défiler vers le haut pour consulter l'historique pendant la génération de la réponse du modèle** — le suivi automatique ne s'active que si la vue est déjà en bas ; dès que vous remontez, il s'arrête (remontez en bas ou cliquez sur « ⬇ Revenir en bas » pour le rétablir).",
            "Le **retour arrière** supprime tous les messages postérieurs à celui choisi, **toutes les mémoires postérieures à ce moment** (manuelles / automatiques, modifiées à la main ou entièrement rédigées à la main) et **les publications de moments de ce personnage postérieures à ce moment** (quel que soit le nombre de mentions « J'aime » ou de favoris). « Modifier et renvoyer » applique la même logique.",
            "**Nettoyage associé des nœuds d'histoire (corrigé en v2.3.90)** : le retour arrière supprime comme avant les nœuds de récit (**y compris celui du message sur lequel on revient**) ; **« Effacer les messages de la conversation »** supprime désormais aussi tous les nœuds d'histoire de cette discussion, et la suppression de la conversation entière idem — auparavant seuls les messages étaient supprimés, laissant des nœuds « orphelins » (message marqué inexistant, inaccessible depuis la barre latérale et jamais récupérable par retour arrière). **Les nœuds orphelins existants sont récupérés en une seule fois au prochain lancement** (le nombre récupéré est affiché dans la console ; les nœuds non associés à un message sont conservés, l'opération est idempotente et n'écrit pas deux fois sur le disque). Correction parallèle de la **suppression erronée d'un « nœud de remplissage »** : l'horodatage d'un nœud correspond au **moment de son marquage** et non à celui du message ; marquer plus tard un ancien message n'est plus supprimé à tort par le nettoyage chronologique — les nœuds associés sont toujours supprimés par correspondance exacte avec le message.",
            "Système de sortie en flux à trois niveaux : interrupteur global dans les paramètres, interrupteur propre à l'éditeur de modèle et bouton 🌊 dans l'interface de discussion qui affiche la valeur effective de la conversation.",
            "Pseudo-streaming (facultatif) : une fois « Pseudo-streaming » activé dans les paramètres, le texte ne s'affiche plus en temps réel caractère par caractère (la chaîne de raisonnement continue de s'afficher en direct) ; une fois la réponse entièrement générée, elle se révèle progressivement à intervalle fixe. L'intervalle est réglable de 0,05 à 1 seconde par caractère, par défaut 0,2 seconde. Cette fonction est purement une présentation côté interface et ne modifie pas la méthode réelle de requête ; elle s'applique simultanément à la fenêtre principale et à la mini-fenêtre.",
          ],
        },
        { type: 'h', text: "Actions du clic droit sur une bulle de message" },
        {
          type: 'ul',
          items: [
            "**Démarrer une nouvelle conversation à partir d'ici** : clic droit sur une bulle → « Démarrer une nouvelle conversation à partir d'ici » crée une conversation à partir de ce message (la conversation d'origine n'est pas affectée) ; par défaut, les mémoires de ce message et des précédents sont copiées et l'isolation des mémoires est activée ; un message en cours de génération ne peut pas servir de point de bifurcation.",
            "**Sélectionner du texte à copier** : clic droit sur la bulle → « Sélectionner du texte à copier » ouvre une zone de texte ; faites glisser pour sélectionner puis cliquez sur « Copier la sélection », ou laissez vide pour tout copier.",
            "**Renvoyer / Régénérer** : si aucune réponse de l'IA n'arrive longtemps après l'envoi, ou si vous interrompez l'IA avant la fin de sa réponse, un bouton « Renvoyer » apparaît sous la bulle ; un clic renvoie ce message (anti-rebond pendant la génération, aucun déclenchement accidentel).",
          ],
        },
      ],
    },
    {
      id: 'guide-worldbook',
      title: "Livre de monde",
      kw: ["livre de monde", "worldbook", "personnalisation", "contexte", "lorebook"],
      body: [
        { type: 'p', text: "« Bibliothèque → Livre de monde » gère les paramètres de l'univers, injectés dans la conversation par mots-clés ou en permanence." },
        {
          type: 'ul',
          items: [
            "Possibilité de l'appliquer à une discussion précise (remplacement par discussion, priorité : discussion > personnage > défaut global).",
            "Prise en charge du réordonnancement par glisser-déposer (ordre d'affichage uniquement) et de l'import des lorebooks SillyTavern / NAI.",
          ],
        },
      ],
    },
    {
      id: 'guide-quickimport',
      title: "Import rapide",
      kw: ["glisser-déposer", "déposer", "import rapide", "importer", "import de fiche", "import de plugin", "import de règles", "import de livre de monde"],
      body: [
        { type: 'p', text: "Faites glisser des fichiers depuis l'Explorateur directement sur une zone vide de la fenêtre de Nianyu : le type est reconnu automatiquement à la libération et le contenu est importé, sans avoir à parcourir les dossiers via un sélecteur de fichiers." },
        {
          type: 'ul',
          items: [
            "Formats pris en charge : fiches PNG SillyTavern (l'image sert automatiquement d'avatar à la création de la fiche), JSON de fiche de personnage, livres de monde / règles / listes de plugins (reconnaissance automatique, compatible avec les formats SillyTavern / NovelAI / OpenAI ai-plugin).",
            "Distinction des zones : dépôt sur la **zone de saisie du chat** = ajout d'images à envoyer (n déclenche pas l'import) ; dépôt sur **toute autre zone de la fenêtre** = import rapide. Jusqu'à 20 fichiers sont traités par opération, chacun importé indépendamment sans incidence sur les autres.",
            "Le résultat s'affiche sous forme de notification : en cas de succès, le type et le nombre sont indiqués ; en cas d'échec, le motif est donné pour chaque fichier (par ex. « ce n'est pas une fiche PNG », « type de fichier non pris en charge », « échec de lecture du fichier »).",
          ],
        },
      ],
    },
    {
      id: 'guide-memory',
      title: "Système de mémoire",
      kw: ["mémoire", "memory", "extraction", "isolation", "oubli"],
      body: [
        { type: 'p', text: "L'IA peut extraire automatiquement des souvenirs à long terme de la conversation, ou vous pouvez en ajouter manuellement." },
        {
          type: 'ul',
          items: [
            "Isolation des mémoires (activée par défaut) : les mémoires d'un même personnage sont indépendantes d'une discussion à l'autre.",
            "Recherche rapide dans les mémoires (v2.3.89) : la barre de recherche en haut du panneau permet de chercher par contenu / discussion / source / date, avec navigation précédent / suivant, mise en évidence et ouverture directe pour modification.",
            "**Surlignage « ce que vous voyez est ce que vous cherchez » (v2.3.90)** : la recherche porte déjà sur la source / le nom de la discussion / la date ; les correspondances mettent désormais aussi en évidence le **badge de source, le badge du nom de discussion et l'étiquette de date** (auparavant seul le texte était surligné), avec le même rendu visuel — chaque champ recherchable rend visible sa correspondance.",
            "Le choix fait lors d'un événement aléatoire est enregistré dans la mémoire avec l'événement ; le retrait ou la suppression du message associé nettoie aussi la mémoire correspondante.",
            "Attribution des mémoires : chaque mémoire est rattachée à un **personnage** et porte la mention de la discussion où elle a été créée — l'extraction automatique / le résumé manuel / les événements aléatoires écrivent une mémoire « de cette discussion » (dans le respect de l'isolation) ; l'enregistrement rapide par appui long sur un message, les mémoires d'images et l'ajout manuel dans le panneau créent une **mémoire partagée au niveau du personnage** (lisible par toutes les discussions de ce personnage ayant la mémoire longue activée).",
            "**Le retour arrière nettoie également les mémoires** : lorsque vous revenez à un message, toutes les mémoires du personnage pour cette discussion postérieures à ce moment (manuelles / automatiques, modifiées à la main ou entièrement rédigées à la main) et les publications de moments (quel que soit le nombre de mentions « J'aime » ou de favoris) sont supprimées ; le nombre d'éléments supprimés figure dans la notification.",
          ],
        },
      ],
    },
    {
      id: 'guide-asr',
      title: "Saisie vocale (ASR)",
      kw: ["voix", "enregistrement", "reconnaissance", "asr", "saisie", "wav"],
      body: [
        { type: 'p', text: 'Cliquez sur le bouton vocal de la zone de saisie pour démarrer l\'enregistrement ; relâchez pour transcrire. Par défaut, la reconnaissance hors ligne fournie avec l\'installateur est utilisée (tinyasr · chinois) : sans clé API ni réseau ; les enregistrements sont transcrits localement et jamais envoyés.' },
        {
          type: 'ul',
          items: [
            '« Réglages → Gestion des modèles → Moteur de reconnaissance vocale » bascule à tout moment entre le modèle hors ligne intégré et une API ASR personnalisée ; choisir « Utiliser comme actif » sur une configuration d’API bascule automatiquement. Les utilisateurs ayant déjà une API ASR conservent le moteur API après mise à jour.',
            'Le modèle intégré produit du chinois simplifié / traditionnel (« Langue du modèle intégré ») ; le moteur API personnalisé envoie du wav (16 kHz mono) par défaut, le plus compatible.',
            'Le modèle intégré est préchargé au début de l’enregistrement ; la transcription prend généralement moins d’une seconde après le relâchement. Le modèle est fourni avec l’installateur (Apache-2.0, attribution dans le README).',
          ],
        },
      ],
    },
    {
      id: 'guide-tts',
      title: "Lecture vocale (TTS)",
      kw: ["voix", "lecture", "synthèse vocale", "tts", "timbre", "personnage", "pause", "reprise", "relecture", "interrupteur global"],
      body: [
        { type: 'p', text: "Après avoir saisi une API TTS dédiée dans les paramètres vocaux, vous pouvez lire les messages à voix haute : clic droit sur une bulle contenant du texte → « Lire à voix haute », ou activez « Lecture automatique globale » pour que les réponses de l'IA soient lues automatiquement." },
        {
          type: 'ul',
          items: [
            "**Interrupteur global** : les boutons 🔊/🔇 de la barre de titre du chat activent ou coupent en un clic le TTS global (dans le menu tiroir pour la mini-fenêtre) ; une fois coupé, les bulles n'affichent plus le bouton de lecture et la lecture automatique s'arrête.",
            "**Lecture / Pause / Reprise** : pendant la lecture, le bouton devient ⏸ ; un clic met en pause, un nouveau clic affiche ▶ et reprend depuis le point d'arrêt (sans resynthétiser). Le bouton ⟳ à côté relance la lecture en réutilisant l'audio déjà synthétisé, sans régénération.",
            "**Régénérer la voix** : clic droit sur le message → « Régénérer la voix » ignore le cache et effectue une nouvelle synthèse (la lecture normale et la relecture utilisent toujours le cache et ne consomment aucun quota).",
            "Reconnaissance automatique de multiples protocoles (routée selon l'URL de base) : OpenAI natif / passerelles compatibles OpenAI, MiniMax, Doubao Speech 1.0, Doubao Speech 2.0 et BytePlus, Google Gemini, ElevenLabs, Fish Audio, Azure Speech, AWS Polly, Tencent Cloud, Baidu, Alibaba Tongyi qwen-tts, Cartesia.",
            "La liste « Fournisseurs TTS compatibles » de la page Paramètres répertorie tous les protocoles pris en charge et indique si chacun gère nativement la vitesse / la hauteur de voix, s'il propose un point de terminaison de liste des voix et s'il distingue le site national du site international ; cette liste s'allongera automatiquement avec les futurs fournisseurs.",
            "Sites nationaux / internationaux : MiniMax (api.minimaxi.* ↔ api.minimax.io), ByteDance Doubao et BytePlus, Azure (global ↔ Chine 21Vianet), Tencent Cloud (national ↔ tts.intl), Alibaba Bailian (national ↔ Singapour ↔ États-Unis), AWS Polly (global ↔ Chine) sont tous adaptés ; le domaine de l'URL de base détermine automatiquement le site correspondant, et les deux sites demandent généralement chacun leur propre clé API.",
            "La liste des voix est récupérée automatiquement depuis l'API du fournisseur ; pour ceux qui n'offrent pas de liste, saisissez-la manuellement — le logiciel n'intègre aucun catalogue de voix ou de modèles et vous invite explicitement à le compléter si le champ est laissé vide.",
            "Vitesse / hauteur de voix : transmises via les paramètres natifs du protocole du fournisseur (sans modification de vitesse côté interface ni altération du timbre). Vitesse de 0,5 à 2,0×, hauteur de -12 à +12 (demi-tons approximatifs). L'efficacité dépend de la prise en charge native : MiniMax, Doubao, Azure et Baidu gèrent la hauteur ; OpenAI, Tencent Cloud, Alibaba, ElevenLabs, Fish Audio, Cartesia, etc. gèrent uniquement la vitesse ; Gemini et AWS Polly ne gèrent ni l'un ni l'autre. Chaque personnage peut définir une valeur propre, sinon la valeur globale s'applique.",
            "La vitesse et la hauteur font partie de la clé du cache de lecture : après un réglage, la synthèse est relancée et un ancien cache n'est jamais réutilisé par erreur.",
            "ByteDance / AWS Polly / Tencent Cloud / Baidu nécessitent une paire d'identifiants `ID:Secret` dans le champ de clé API (par exemple AppID:AccessToken pour ByteDance).",
            "Le périmètre de lecture peut être choisi entre dialogues / narration / pensées du personnage (les « … » marquent les pensées) ; par défaut seuls les dialogues sont lus. L'audio synthétisé est mis en cache et réutilisé automatiquement : une relecture ne consomme pas de tokens (désactivable dans les paramètres).",
            "« Configurer la voix par personnage » : vous pouvez définir individuellement pour chaque personnage l'URL de base / la clé / le modèle / la voix / la vitesse / la hauteur ; les champs laissés vides retombent sur les paramètres globaux.",
          ],
        },
      ],
    },
    {
      id: 'guide-minichat',
      title: "Mini-fenêtre de discussion rapide",
      kw: ["mini-fenêtre", "mini", "rapide", "miniwindow", "tiroir", "changement de modèle", "modèle de chat"],
      body: [
        { type: 'p', text: "La mini-fenêtre est une fenêtre de discussion compacte et autonome, appelée depuis la barre système ou par raccourci clavier ; la fermer la masque simplement sans quitter l'application." },
        {
          type: 'ul',
          items: [
            "Fonctions identiques à la fenêtre principale : images multiples, voix, TTS, recherche web, interrupteur de streaming, etc.",
            "La mini-fenêtre et l'interface principale partagent les mêmes paramètres et données, synchronisés en temps réel.",
            "**Changement de modèle** : dans le « menu tiroir » de la mini-fenêtre, les options sont identiques à celles de la fenêtre principale (conversations privées uniquement) — cochez « Suivre le modèle du personnage (ou par défaut) » ou décochez-la pour changer de modèle uniquement pour cette discussion ; les deux fenêtres utilisent la même implémentation et leur état est synchronisé en temps réel (un changement dans l'une est immédiatement suivi par l'autre).",
            "**Interrupteur TTS global** : le menu tiroir propose également les boutons 🔈/🔇 pour activer ou couper en un clic la lecture vocale globale, synchronisés avec la fenêtre principale.",
          ],
        },
      ],
    },
    {
      id: 'guide-image',
      title: "Génération d’images et images de scène",
      kw: ["génération d’image", "dessin", "image", "texte vers image", "image de scène", "notification d’état", "génération en cours", "échec de génération", "image générée", "illustration de moment", "vidéo de moment", "lancer la génération"],
      body: [
        { type: 'p', text: "En renseignant une API de génération d'images indépendante dans les paramètres « Génération d'images », vous pouvez appeler la génération texte-vers-image dans la conversation." },
        {
          type: 'ul',
          items: [
            "La génération d'images est totalement découplée des configurations de modèles, avec sa propre URL de base et sa propre clé API.",
            "L'avatar du personnage peut servir d'image de référence ; les illustrations de scène asynchrones sont prises en charge.",
          ],
        },
        { type: 'p', text: "**Notifications d'état de la génération de scène asynchrone (trois états, actives dans l'interface principale comme dans la mini-fenêtre)** :" },
        {
          type: 'ul',
          items: [
            "**Génération en cours** : lorsque vous regardez cette conversation, une barre d'état légère « Génération d'image en cours… » apparaît dans la conversation, avec un point lumineux pulsant et le nombre de secondes écoulées ; elle disparaît automatiquement à la fin ou en cas d'échec. **Depuis v2.3.88** : si vous n'êtes **pas** dans cette conversation à ce moment, une carte « Lancement de la génération » s'affiche également pour vous prévenir immédiatement (si vous la regardez, seule la barre d'état s'affiche, sans notification supplémentaire : jamais deux indications à l'écran).",
            "**Image générée** : une notification discrète apparaît dans la conversation si vous la regardez ; si l'application est en arrière-plan (les deux fenêtres masquées / minimisées) ou si vous consultez une autre conversation, une carte de notification s'affiche en haut à droite avec le libellé « Image générée ».",
            "**Échec de la génération** : **une seule notification**, selon ce que vous êtes en train de faire — si vous regardez cette conversation, une notification rouge explicite s'affiche avec le motif ; si vous êtes dans une autre discussion ou si l'application est en arrière-plan, une carte « Échec de la génération » s'affiche. Hormis le « Mode silencieux » de la barre système, il n'existe aucun cas de silence complet.",
            "La notification n'a lieu **qu'au démarrage réel de la génération** : si le système estime qu'aucune image ne doit être créée, si la génération est limitée par l'intervalle minimal, si la conversation n'est pas concernée, si aucune API d'image n'est configurée ou si vous avez refusé la confirmation avant génération, aucun message n'apparaît.",
            "**Changer de discussion ne laisse aucun résidu** : si vous attendez une image dans la discussion A puis passez à la discussion B, B n'affiche pas « Génération en cours » — la barre d'état n'appartient qu'à la conversation réellement en cours de génération.",
            "**Solution de secours après 120 secondes** : si l'API ne répond pas, la barre d'état disparaît automatiquement au bout de 120 secondes maximum et ne reste jamais bloquée indéfiniment.",
            "**Délai de refroidissement de 60 secondes après un échec** : aucune nouvelle tentative ni double notification d'erreur dans la même conversation pendant 60 secondes, afin d'éviter les sollicitations répétées et de ne pas submerger l'API en cas de panne.",
            "Un même résultat ne donne lieu qu'à une seule notification : la notification dans la conversation et la carte en arrière-plan ne se cumulent pas (que ce soit en cas de succès ou d'échec).",
            "**Même intensité pour le succès et l'échec** : les trois paliers (démarrage / succès / échec) suivent les mêmes règles — si toutes les fenêtres sont masquées, une **carte de notification** s'affiche ; si une fenêtre est visible et que vous regardez cette conversation, une **notification discrète dans la conversation** s'affiche (barre d'état pour le démarrage) ; si une fenêtre est visible mais que vous regardez **une autre** conversation, une **carte de notification** s'affiche également. Hormis le « Mode silencieux » de la barre système, aucun cas n'est totalement silencieux.",
          ],
        },
        { type: 'p', text: "**Notifications d'état pour les illustrations / vidéos automatiques des Moments (nouveauté v2.3.88)** :" },
        {
          type: 'ul',
          items: [
            "Dans les versions précédentes, les images ou vidéos générées automatiquement par l'IA pour les Moments étaient **entièrement silencieuses** : aucun retour pendant la génération, aucune notification en cas de succès, échec avalé en interne — vous voyiez simplement une publication sans illustration. Depuis v2.3.88, les deux cas disposent d'une **notification à trois états** (en cours de génération / générée / échec).",
            "**Exactement une notification par palier**, selon les mêmes règles que la génération de scène asynchrone : si vous êtes sur la **page Moments**, une notification discrète s'affiche dans l'interface ; sur une autre page ou si l'application est en arrière-plan, une carte de notification s'affiche (libellés « Illustration en cours / générée / échec », etc., sans cumul avec la notification discrète).",
            "**Notification uniquement si la génération démarre réellement** : si cette publication ne nécessite pas d'illustration, si vous avez refusé la « confirmation avant génération automatique », si aucune API n'est configurée ou si l'interrupteur correspondant est désactivé, aucune notification n'apparaît.",
            "**Un échec vous est toujours signalé** : en cas d'échec de l'illustration, la publication retombe comme auparavant en texte seul (comportement inchangé, publication non bloquée), mais vous recevez en plus une notification « Échec de l'illustration : motif ». Idem pour la vidéo.",
            "Deux catégories de motifs d'échec : si l'API lève une exception, le message d'exception est affiché (tronqué automatiquement s'il est trop long) ; si l'API répond normalement sans image / vidéo exploitable, le message « L'API n'a renvoyé aucune image / vidéo exploitable » s'affiche.",
            "Le mode silencieux reste inchangé : les cartes de notification en arrière-plan ne s'affichent toujours pas ; les notifications discrètes dans la page Moments sont un retour d'interface et ne sont pas affectées.",
          ],
        },
      ],
    },
    {
      id: 'guide-video',
      title: "Génération de vidéo",
      kw: ["vidéo", "génération vidéo", "video", "progression", "bulle"],
      body: [
        { type: 'p', text: "Après l'appel à une API de génération vidéo, une bulle de progression déplaçable apparaît dans le coin inférieur droit de l'interface." },
        {
          type: 'ul',
          items: [
            "Le serveur local détecte automatiquement les interfaces « par tâche » (interrogation toutes les 3 secondes) et « à retour immédiat » ; la bulle se rétracte automatiquement une fois la génération terminée.",
            "(v3.0.27) Avant la génération, vous pouvez définir un nom, le format d'image (largeur x hauteur, chaque dimension de 64 à 4096, par défaut 1280x720) et la durée (5 / 10 / 15 secondes). Le nom n'affecte que le nom du fichier local et ne modifie pas le titre du message de chat.",
            "(v3.0.27) Cliquer sur ✕ dans la bulle de progression la fait disparaître immédiatement sans réapparaître aux progressions suivantes ; elle reste fermable après déplacement et la boule flottante s'arrête en synchronisation. La fermeture ne concerne que l'interface : la vidéo est tout de même enregistrée sur le disque et insérée dans le message.",
            "Les messages vidéo s'affichent avec un lecteur intégré et peuvent être lus directement ; une API dédiée doit être configurée dans les paramètres « Génération vidéo ».",
          ],
        },
      ],
    },
    {
      id: 'guide-moments',
      title: "Moments",
      kw: ["moments", "publication", "j’aime", "favori", "flux social", "vidéo"],
      body: [
        { type: 'p', text: "Les Moments sont une fonction sociale : vos humains numériques peuvent publier automatiquement des messages (avec images / vidéos) et vous pouvez interagir avec eux." },
        {
          type: 'ul',
          items: [
            "Prise en charge de la génération de publications par l'IA, des mentions « J'aime », des favoris et de l'évaluation de la valeur de la relation entre personnages.",
            "Chaque personnage peut avoir une limite quotidienne de publications automatiques.",
          ],
        },
      ],
    },
    {
      id: 'guide-random',
      title: "Événements aléatoires",
      kw: ["événement aléatoire", "événement", "choix", "affinité", "random", "event"],
      body: [
        { type: 'p', text: "Des fenêtres d'événements se déclenchent aléatoirement pendant la discussion ; c'est vous qui choisissez l'issue." },
        {
          type: 'ul',
          items: [
            "Vos choix influencent l'affinité et l'humeur du personnage ; les changements d'humeur s'effectuent avec une transition progressive.",
            "Votre choix est enregistré dans la mémoire du personnage avec l'événement (les options non choisies ne le sont pas), dans le respect de l'isolation des mémoires.",
          ],
        },
      ],
    },
    {
      id: 'guide-observer',
      title: "Mode observateur (partie)",
      kw: ["observateur", "partie", "canal public", "privé", "observer"],
      body: [
        { type: 'p', text: "Les discussions de groupe peuvent activer le mode observateur : deux flux d'informations isolés, le canal public et une mini-fenêtre privée pour l'observateur." },
        {
          type: 'ul',
          items: [
            "Vous pouvez configurer le gel de la mémoire, l'écriture des mémoires publiques / privées et le calcul des émotions.",
            "L'écran de statistiques affiche la trajectoire émotionnelle de la partie.",
          ],
        },
      ],
    },
    {
      id: 'guide-proactive',
      title: "Messages proactifs (minuterie classique / ordonnancement intelligent NHPP)",
      kw: ["proactif", "message", "inactivité", "idle", "nhpp", "bayésien", "ne pas déranger", "revisite", "minuterie", "en attente de réponse", "attente de réponse", "refroidissement", "adaptation de fréquence", "adaptatif", "ema", "augmenter la fréquence", "réduire la fréquence", "intervalle"],
      body: [
        { type: 'p', text: "Dans les paramètres, choisissez l'un des deux modes : minuterie classique (mécanisme d'origine) ou ordonnancement intelligent NHPP ; ils sont indépendants l'un de l'autre." },
        {
          type: 'ul',
          items: [
            "Minuterie classique : intervalle fixe ou aléatoire, avec interrupteur et délai de refroidissement propres à chaque discussion.",
            "NHPP : modélisation de l'intensité par tranche horaire + apprentissage de la fréquence idéale à partir de vos réponses (réponse rapide → hausse, absence prolongée de réponse → baisse) + protection contre la fatigue + fenêtres « Ne pas déranger » + revisites ciblées (mention d'une « réunion / d'un repas » → suivi à l'heure dite) + limite quotidienne.",
            "Les données NHPP sont enregistrées dans un fichier indépendant proactive-nhpp.json et n'affectent pas les données de discussion.",
          ],
        },
        { type: 'p', text: "**Comportements de vie proactive (v3.0.31, renforcés en v3.0.32)** : en plus de venir vous parler, les personnages peuvent agir comme s'ils avaient leur propre rythme de vie — générer spontanément une image de scène lorsque le décor change nettement, publier des Moments selon leur état de vie et vivre de petits événements aléatoires. Ces trois types de comportement disposent chacun d'un interrupteur et d'un curseur « Degré de proactivité » dans « Paramètres → Messages proactifs » (plus il est élevé, plus c'est fréquent ; désactivé, le comportement s'arrête totalement)." },
        {
          type: 'ul',
          items: [
            "**Configuration par personnage (v3.0.32)** : dans « Modifier le personnage → Comportements proactifs (ce personnage) », vous pouvez définir individuellement pour chaque personnage les interrupteurs des trois comportements, le degré de proactivité, la fréquence, le délai de refroidissement en minutes, la limite quotidienne et le modèle ; sans réglage, les valeurs globales sont héritées, et « Rétablir l'héritage » revient aux paramètres globaux. Les modifications prennent effet immédiatement, sans redémarrage. La suppression / duplication / import-export des personnages traite également ces configurations.",
            "**Routage de modèle indépendant (v3.0.32)** : au niveau global, un modèle par défaut peut être attribué à chaque comportement (suivre le modèle système par défaut / modèle précis) ; le personnage peut ensuite le remplacer. Si le modèle désigné devient indisponible, le système retombe automatiquement sur le modèle par défaut et consigne le motif ; si aucun modèle n'est disponible, le comportement est ignoré sans risque. Tous les appels passent par la file de requêtes et les configurations de modèles existantes, sans requête parallèle supplémentaire.",
            "**Sonde de capacités associée (v3.0.32)** : les capacités des modèles distinguent « pris en charge / non pris en charge / inconnu / non détectable pour l'instant », avec la source du jugement (mesure réelle / métadonnées / déclaration) et un indice de fiabilité ; le nom du modèle sert uniquement d'indice et jamais de preuve de prise en charge. Les capacités avancées ou payantes doivent être activées explicitement, et une capacité inconnue n'est jamais traitée comme prise en charge.",
          ],
        },
        {
          type: 'ul',
          items: [
            "**Génération d'image de scène** : déclenchée en priorité par un changement de décor (par exemple passer de la chambre à la plage, du jour à la nuit, ou un rebondissement narratif) ; elle ne génère pas d'image à chaque tour et ne répète pas une scène inchangée ; une fois désactivée, l'ancien mécanisme s'applique intégralement.",
            "**Moments** : même si vous n'avez pas envoyé de message récemment, un personnage peut partager un moment de son quotidien selon son état de vie ; il ne recopie pas vos échanges privés et ne divulgue pas vos informations personnelles.",
            "**Événements aléatoires** : déclenchés par une chance indépendante, en tenant compte de la cohérence contextuelle et du délai de déduplication ; ils sont retardés si vous êtes en pleine conversation afin de ne pas vous interrompre. L'usage manuel du bouton « Événement aléatoire » n'est pas affecté.",
            "Les trois comportements partagent une coordination globale afin de ne pas se succéder en rafale sur une courte période ; le journal de décision est consultable en mode débogage. Tout est traité localement : aucun contenu n'est téléversé et aucune API de modèle supplémentaire n'est appelée.",
          ],
        },
        { type: 'p', text: "**Attendre votre réponse avant d'envoyer le message suivant (v2.3.92, activé par défaut, commun aux deux mécanismes)** : après l'envoi d'un message proactif, si vous ne répondez pas, **le message proactif suivant n'est pas envoyé** ; l'attente dure jusqu'à votre réponse." },
        {
          type: 'ul',
          items: [
            "**Minuterie classique : gel réel** — pendant l'attente, la base de calcul du minuteur est **réellement gelée** (et non simplement ignorée, ce qui ferait s'accumuler les décomptes) ; après votre réponse, le compte à rebours **repart de zéro**, sans envoi immédiat d'un message rattrapé.",
            "**NHPP : candidat conservé sur place** — pendant l'attente, aucun nouveau tirage n'est effectué et l'heure du candidat n'est pas repoussée ; la replanification se fait naturellement après votre réponse.",
            "**Les revisites ciblées sont soumises à la même barrière** : sinon l'attente de réponse pourrait être contournée par une revisite. L'état d'attente est indépendant pour chaque discussion.",
            "**Nombre de messages déclenchant l'attente** : le champ numérique à côté de l'interrupteur contient N = envoyer N messages proactifs avant de commencer à attendre ; saisissez 9999 (valeur maximale) pour désactiver l'attente.",
            "Depuis v2.3.92, cet interrupteur a été **déplacé du bloc réservé au mode classique vers la zone commune à côté de l'interrupteur principal** : auparavant il disparaissait entièrement en mode NHPP, désormais il est visible et utilisable dans les deux mécanismes. Une fois désactivé, les messages se déclenchent librement selon l'intervalle ou un temps aléatoire.",
            "**Limitation connue** : après un redémarrage, l'état d'attente est restauré côté NHPP à partir des journaux de réponses existants (avec 4 vérifications de cohérence pour éviter tout blocage définitif) ; en revanche, les utilisateurs restant en minuterie classique perdent l'état d'attente au redémarrage et **peuvent recevoir un message de rattrapage**.",
          ],
        },
        { type: 'p', text: "**Adaptation de la fréquence (v2.3.92, activée par défaut, effective uniquement en mode NHPP)** : Paramètres → Messages proactifs → « Adaptation de la fréquence »." },
        {
          type: 'ul',
          items: [
            "Modélisation à partir de votre **délai de réponse** par EMA (moyenne mobile exponentielle, coefficient 0,3) : **plus vous répondez vite, plus la fréquence augmente ; plus vous répondez lentement ou jamais, plus elle diminue**, avec un facteur borné entre **0,5 et 1,5×**.",
            "L'apprentissage bayésien d'origine sur « réponse / ignorance / ton négatif » est **conservé à l'identique** ; cette version ajoute la dimension « délai de réponse » qui n'était jusque-là qu'enregistrée sans être utilisée dans le calcul, ainsi qu'une zone aveugle de 30 minutes (une réponse instantanée n'augmente pas immédiatement la fréquence).",
            "Une fois désactivée, la fréquence reste fixe.",
          ],
        },
        { type: 'p', text: "**Correction associée (v2.3.92)** : lorsqu'une revisite ciblée échouait, elle était **perdue définitivement** ; désormais l'échec la renvoie dans le pool de candidats avec un report de 15 minutes avant nouvelle tentative." },
      ],
    },
    {
      id: 'guide-mcp',
      title: "Extension d’outils MCP",
      kw: ["mcp", "outil", "serveur", "tool", "protocole", "extension"],
      body: [
        { type: 'p', text: "« Paramètres → Modèles → Serveurs MCP » permet de connecter des serveurs MCP (Model Context Protocol)." },
        {
          type: 'ul',
          items: [
            "Saisissez un nom, la commande de lancement et ses arguments (par ex. npx -y @modelcontextprotocol/server-filesystem chemin), puis consultez en temps réel l'état de connexion et la liste des outils.",
            "Les outils ne sont injectés que dans les modèles dont la détection des capacités a confirmé la prise en charge de l'appel d'outils ; les requêtes non streamées exécutent automatiquement plusieurs tours.",
          ],
        },
      ],
    },
    {
      id: 'guide-skill',
      title: "Compétences (Skill)",
      kw: ["compétence", "skill", "pack de compétence", "skill.md", "frontmatter", "injection", "notice", "portée", "scope", "global", "liaison à un personnage", "liaison à une discussion", "script", "non exécuté", "intégrée", "compétence par défaut", "goutoujunshi", "badge intégré", "restaurer la version intégrée"],
      body: [
        { type: 'p', text: "**Paramètres → Plugins → « Compétences (Skill) » en bas de page** (vous pouvez aussi rechercher « compétence » dans la barre de recherche des paramètres pour y accéder directement). Une compétence est un **guide d'instructions supplémentaire** pour l'IA : importez un fichier `.md` au format `SKILL.md`, et il est injecté dans le prompt système comme un paragraphe « Compétences disponibles » ; l'IA suit son contenu lorsque la situation correspond." },
        { type: 'p', text: "**Compétence intégrée par défaut : Goutoujunshi (`goutoujunshi`, depuis v2.3.93, aucun import manuel requis).** Nianyu est livrée avec cette unique compétence par défaut — **elle figure déjà dans la liste des compétences dès l'installation**, sans aucune action de votre part. Elle porte un badge violet « **Intégrée** » et la colonne Source indique « **Fournie avec Nianyu** », ce qui permet de voir immédiatement qu'elle ne provient pas d'un import. Elle est **activée par défaut** (`scope: global`, active dans toute discussion), **peut être désactivée à tout moment** (chaque compétence possède son propre interrupteur activateur / désactivateur ; une fois désactivée, le paragraphe n'est plus injecté, ce qui économise des tokens) et **peut être supprimée** — après suppression, un redémarrage **ne la réinstalle pas sans votre accord** : la page Paramètres liste « les compétences intégrées que vous avez supprimées » et un clic permet de la restaurer (en conservant son état d'activation antérieur). Son contenu porte sur le conseil amoureux et le soutien émotionnel : analyses et suggestions de formulation pour les situations de coup de cœur, d'ambiguïté, de conquête, d'analyse de conversations / captures d'écran, de rendez-vous, de clarification de la relation, de choix entre plusieurs personnes, de conflits, de froideur, de déséquilibre d'engagement, de rupture, de réconciliation, d'infidélité, de mariage ou de problèmes familiaux. Source : dépôt public `shengjidaguai-china/goutoujunshi` (**licence MIT**)." },
        { type: 'p', text: "**Déclaration relative à l'open source :** « Goutoujunshi » provient du dépôt public `shengjidaguai-china/goutoujunshi` ; l'auteur / titulaire des droits d'origine est `powerycy`, sous **licence MIT** (`Copyright (c) 2026 powerycy`). Nianyu **n'utilise que le texte de son SKILL.md** pour l'injection dans le prompt (sans `scripts/`, sans empaquetage de `references/`), et peut avoir opéré des choix et adaptations ; Nianyu **ne revendique pas la copyright original de ce contenu**. Conformément à la licence MIT, sa mention de copyright et le texte intégral de la licence sont conservés avec le logiciel (voir la section « Déclarations open source et attribution des droits » du Guide d'utilisation)." },
        { type: 'p', text: "**Seul le SKILL.md principal a été importé ; deux points doivent être précisés :**" },
        {
          type: 'ul',
          items: [
            "Racine `SKILL.md` → ✅ **Importé** : c'est la compétence intégrée mentionnée ci-dessus (texte vérifié à 3600 caractères, sans troncature).",
            "Dossier `scripts/` (14 scripts) → ❌ **Non importé et jamais exécuté**. Les compétences de Nianyu sont une pure injection de prompt : elles ne peuvent ni lire / écrire des fichiers, ni exécuter des commandes (voir la frontière de sécurité ci-dessous).",
            "Dossier de connaissances `references/` → ❌ **Non empaqueté** (volume trop important). Les chemins `references/...` du tableau « chargement à la demande » du texte ne sont que des **suggestions de consultation issues du document amont** : ces fichiers n'existent pas sur votre machine — la compétence fonctionne toujours normalement, simplement sans ces fascicules de connaissances.",
          ],
        },
        { type: 'p', text: "**Stratégie de mise à jour des compétences intégrées (vos modifications ne sont pas perdues)** : lorsqu'une mise à jour du code apporte un nouveau texte intégré, le traitement dépend de savoir si vous y avez touché — **si vous n'avez pas modifié le texte** (seulement activé / désactivé ou filtré), il est **actualisé silencieusement** vers la nouvelle version sans vous interrompre ; **si vous avez modifié le texte** (ou changé sa source), **votre version est conservée** et jamais écrasée, et la liste affiche « Une nouvelle version de cette compétence intégrée est disponible ; vos modifications ont été conservées » ; seuls un clic sur « Restaurer la version intégrée » la remplace (l'état d'activation est conservé)." },
        { type: 'p', text: "**⚠️ Frontière de sécurité : une compétence est une pure injection de prompt et n'exécute aucun script (y compris les compétences intégrées).** Une compétence **ne peut ni lire / écrire des fichiers, ni exécuter des commandes, ni accéder au réseau**. Si un pack déclare l'un des 14 champs liés aux scripts (`scripts` / `exec` / `command` / `run` / `hook` / `bin`, insensible à la casse), il est **bloqué au niveau des données**, l'interface affiche « Champs de script ignorés », et **le contenu du script n'est jamais enregistré ni injecté dans le prompt**. La couche Compétences **ne dispose d'aucun** interrupteur « Autoriser l'exécution de scripts » et n'en prévoit pas : pour donner à l'IA de véritables capacités d'exécution, utilisez l'extension d'outils MCP." },
        { type: 'p', text: "**Barre d'état dans la conversation supprimée (v3.0.40)** : les compétences de Nianyu sont une **injection pure de prompt** (le texte entre dans le prompt système), **sans événement d'« appel de fonction » à l'exécution**, et aucun script n'est exécuté. La v3.0.1 affichait une barre d'état d'injection Skill sous les bulles de l'IA ; depuis la v3.0.40, cette barre et ses libellés ont été entièrement supprimés et n'apparaissent plus dans l'interface de conversation. L'injection elle-même n'est pas affectée : les compétences activées et correspondant à la portée continuent d'être injectées dans le prompt système et peuvent être consultées et activées / désactivées dans la liste des compétences des paramètres." },
        { type: 'p', text: "**Format d'un pack de compétence** : un fichier `.md`, ou un dossier contenant `SKILL.md` (**vous devez sélectionner ce fichier manuellement**, il n'est pas localisé automatiquement). L'en-tête est un frontmatter YAML (délimité par `---`), suivi du corps des instructions injectées à l'IA :" },
        {
          type: 'ul',
          items: [
            "`name` (obligatoire), `description` (obligatoire, **seul critère permettant à l'IA de décider quand déclencher la compétence** : précisez clairement « dans quelle situation l'utiliser »), `scope` (`global` / `role` / `chat`, par défaut global), `roleId` (obligatoire si scope=role), `chatKey` (obligatoire si scope=chat, format `type:ID`), `version` (facultatif).",
          ],
        },
        {
          type: 'ul',
          items: [
            "**Portée et priorité des conflits** : global s'applique partout ; role est lié à un personnage précis ; chat est lié à une conversation précise. En cas de conflit : **chat > role > global**.",
            "**Position d'injection (protection de la personnalité)** : le bloc de compétences est inséré **après la personnalité du personnage et avant les règles de groupe** (injecté dans les deux chaînes, conversation privée et groupe) — afin que le texte de la compétence ne vienne pas écraser la personnalité du personnage en tant qu'« instruction plus tardive » ; les contraintes de groupe (ne parler qu'en tant que tel, ne pas répondre à la place d'autrui) restent la dernière barrière. Si la liste est vide, aucun bloc n'est injecté (économie de tokens).",
            "**Import et gestion** : « Importer un fichier de compétence » passe par le **sélecteur de fichiers système** (aucun chemin arbitraire en paramètre) ; chaque compétence possède un interrupteur **Activation / Désactivation** pour la mettre temporairement en sourdine ; **un nouvel import portant le même nom et la même portée est traité comme une mise à jour par écrasement** (la version peut être actualisée). Les entrées portant le badge « Intégrée » sont présentes dès l'installation et peuvent elles aussi être activées / désactivées, supprimées et restaurées en un clic ; si vous avez vous-même importé une compétence portant le même nom que la compétence intégrée, **cette dernière s'efface devant votre version** et n'est pas injectée en double.",
            "**Validation** : frontmatter manquant / name manquant / description manquant / scope invalide / roleId manquant / chatKey manquant / corps vide / fichier trop volumineux (> 60000 caractères) sont refusés avec un message d'erreur ; un corps dépassant **20000 caractères est tronqué** avec un avertissement.",
            "**Stockage** : fichier indépendant `skills.json` (dans le répertoire userData du processus principal), **non écrit dans store.json**, afin de ne pas polluer les données principales des discussions ; **supprimer ce fichier désinstalle entièrement la couche Compétences**.",
            "**Non pris en charge pour l'instant** : aperçu du corps de la compétence, localisation automatique de SKILL.md dans un dossier, détection des contradictions entre compétences, écrasement de skills.json par une sauvegarde, modification du scope après import (supprimer puis réimporter), fascicules de connaissances `references/` des compétences intégrées (**volontairement non empaquetés** : volume important, et Nianyu n'exécute pas les scripts des compétences).",
          ],
        },
      ],
    },
    {
      id: 'guide-appearance',
      title: "Thèmes et apparence",
      kw: ["thème", "apparence", "verre dépoli", "coins arrondis", "transparence", "curseur", "police", "theme", "animations", "effets", "contrôle avancé des animations", "trois paliers", "tout activé", "tout désactivé", "personnalisé", "groupes", "sous-groupes", "palier", "mise en évidence du tutoriel", "machine à écrire", "streaming", "préréglage", "teinte", "contraste", "effets sonores"],
      body: [
        { type: 'p', text: "Plusieurs thèmes (y compris un fond personnalisable en verre dépoli), police et taille de police globales, rayon des coins et opacité des bulles, palette de la zone de saisie." },
        { type: 'p', text: "**Changement de thème plus fluide (v3.0.71)** : un audit complet par paires de tous les tokens variant selon le thème a comblé les deux derniers tokens sans chemin d'interpolation — les tokens de rayon des coins `--radius` / `--radius-sm` (Vibrant utilise 18px/12px contre 10px/6px dans les autres thèmes ; auparavant, tous les coins des panneaux sautaient d'un coup lors d'un changement de thème). Couleurs, fonds en dégradé, flou et rayon des coins s'interpolent désormais image par image ; les changements rapides et successifs de thème reprennent sans rupture depuis l'état intermédiaire actuel, et tout converge instantanément lorsque les animations sont désactivées." },
        { type: 'p', text: "**Glissement des fenêtes parfaitement fluide (v3.0.71)** : le déplacement des fenêtres est désormais piloté directement par le processus principal — dès que vous saisissez la barre de titre, le processus principal interroge la position réelle du curseur toutes les 8 ms et déplace lui-même la fenêtre (en réutilisant le canal existant de fusion d’images et de limitation) ; plus aucune dépendance au transfert image par image des événements souris par le moteur de rendu : la fenêtre ne se fige ni ne saute, même quand l’interface est très occupée (rendu des réponses IA, animations, effets de curseur). Le déplacement s’arrête au relâchement / à la perte de focus / à l’annulation du pointeur, avec un garde-fou de pulsation de 300 ms contre les sessions dérivantes ; le chemin 1:1 du moteur de rendu reste en secours. La fenêtre principale et la mini-fenêtre partagent la même correction, sans double écriture pendant la restauration après maximisation." },
        {
          type: 'ul',
          items: [
            "Curseur dynamique (refondu en v2.3.126) : actif de façon identique dans l'interface principale, la mini-fenêtre et la boule flottante. Le glyphe est rendu en DOM et **suit exactement le pointeur** (la position du glyphe vue est celle du clic réel, sans délai) ; la traînée et les **particules projetées** peuvent être activées séparément ; vous pouvez **importer votre propre image** (PNG transparent ≤ 128 px) pour remplacer le curseur par défaut ; le **point de clic (point chaud)** est enregistré en proportion (0~1) et se règle en temps réel en déplaçant le point rouge dans l'aperçu ; dès que la souris quitte l'application, le curseur natif réapparaît immédiatement, et inversement à l'entrée. Lorsque la souris passe sur la boule flottante, la fenêtre principale / mini-fenêtre sous-jacente masque uniquement son propre glyphe et **le curseur natif reste prioritaire** : pas de double curseur « dynamique sur la boule + natif en dessous » (corrigé en v3.0.21).",
          ],
        },
        { type: 'p', text: "**Contrôle des animations (trois paliers à choix exclusif : Tout activé / Tout désactivé / Personnalisé, refonte v2.3.92)** : les paliers d'effets de la page « Thèmes et apparence » des paramètres. **L'ancien « interrupteur maître à cocher + exclusion mutuelle contrôle global / contrôle individuel » a été entièrement supprimé** au profit de ces trois paliers exclusifs." },
        {
          type: 'ul',
          items: [
            "**Tout activé** (par défaut) : toutes les animations et transitions de l'interface sont jouées, sans aucune limitation par groupe.",
            "**Tout désactivé** : toutes les animations sont coupées, ce qui améliore la fluidité sur les machines modestes.",
            "**Personnalisé** : seuls les groupes cochés ci-dessous jouent leurs animations ; les groupes non cochés restent totalement immobiles.",
            "**Les paramètres avancés d'animation ne s'affichent que dans le palier « Personnalisé »** (15 interrupteurs de groupes, chacun avec une case « Activer » + vitesse indépendante) ; les paliers « Tout activé » et « Tout désactivé » n'affichent pas les groupes, car les cases y seraient sans effet et donc trompeuses.",
            "Chaque groupe peut être activé/désactivé et réglé seul — par exemple ralentir ou couper « Ouvrir/fermer le panneau de recherche » sans affecter les autres groupes.",
            "Les trois paliers sont **exclusifs** : un seul est actif à la fois, sans bascule cachée « modifier un interrupteur change le mode » comme dans l'ancienne version, ni état « interrupteurs individuels grisés ».",
          ],
        },
        { type: 'p', text: "**⚠️ L'animation de machine à écrire en streaming reste toujours active dans tous les paliers (non désactivable)** : l'apparition progressive caractère par caractère des réponses de l'IA (streaming ou pseudo-streaming) **n'est volontairement pas un groupe** et **n'est jamais coupée dans les trois paliers** — une fois coupée, le texte apparaîtrait par blocs et l'on ne verrait plus que la génération est en cours." },
        { type: 'p', text: "**15 groupes d'animation activables individuellement (visibles uniquement en mode Personnalisé)** :" },
        {
          type: 'ul',
          items: [
            "① Dépliage / repli des panneaux (barre latérale des nœuds d'histoire, barre d'actions des messages, retour en bas) ② Menus contextuels et listes déroulantes (y compris mentions @, menu « Plus », tiroir de la mini-fenêtre et fondu du masque, sélecteur de modèle de chat)",
            "③ Notifications discrètes et bannière de mise à jour (y compris les cartes de notification de bureau et leur bouton de fermeture) ④ Éléments des bulles de message (trois icônes IA, badge de citation, bulle d'erreur, barre de repli, flèche de chaîne de raisonnement)",
            "⑤ Indicateurs de chargement et de respiration (points de frappe, point lumineux de génération d'image, enregistrement en cours, **états normal et urgent du compte à rebours d'événement**) ⑥ Barres de progression ⑦ Panneau de la file de requêtes ⑧ Fenêtre de la boule flottante (**y compris le glisser-redimensionnement de la boule et la transition de progression circulaire de la génération vidéo**)",
            "⑨ Message de bienvenue à l'écran d'ouverture ⑩ Curseur personnalisé (y compris **fondu à la perte / au regain de focus**) ⑪ Bannière des nœuds de récit ⑫ Thème et interactions générales (y compris **le curseur de l'interrupteur lui-même**, infobulles, mise en évidence lors d'un saut depuis les paramètres, masques de glisser-déposer et d'import rapide, **fenêtre et masque d'événement aléatoire**) ⑬ Barre de défilement personnalisée ⑭ **Ouvrir/fermer le panneau de recherche** (le panneau de candidats « recherches récentes » des paramètres et la barre de recherche de messages ; ouverture et repli sont des animations linéaires) ⑮ **Mise en évidence du tutoriel** (groupe ajouté en v2.3.92) : anneau projecteur et carte du tutoriel. **L'anneau est une animation en boucle infinie** affichée par défaut au premier lancement des nouveaux utilisateurs, donc la plus perceptible : il constitue un groupe autonome que l'on peut désactiver séparément.",
          ],
        },
        { type: 'p', text: "**Compléments v2.3.92** : auparavant 18 animations avaient été omises hors des groupes (impossibles à couper) ; elles ont toutes été intégrées au groupe correspondant, et le sélecteur du groupe « Bannière des nœuds de récit » a été corrigé (il visait à tort le conteneur parent non animé)." },
        { type: 'p', text: "**Mappage automatique après mise à jour (aucune action manuelle)** : ancien « mode contrôle individuel » → **Personnalisé** ; ancien interrupteur maître désactivé → **Tout désactivé**  ; tous les autres cas → **Tout activé**." },
        {
          type: 'ul',
          items: [
            "**Périmètre** : les règles sont rigoureusement identiques dans les **quatre fenêtres** que sont l'interface principale, la mini-fenêtre de discussion rapide, la boule flottante et la fenêtre de notification de bureau ; chacune évalue son état indépendamment sans interférence.",
          ],
        },
        { type: 'h', text: "Thème verre et effets sonores" },
        {
          type: 'ul',
          items: [
            "**Préréglages de teinte du verre** : dans Paramètres → Thèmes et apparence → Fond en verre (Verre dépoli / Mirage de verre), un bouton « Réinitialiser » à droite de « Teinte » ramène au blanc d'usine ; une rangée de pastilles préconfigurées en dessous (Blanc nuage / Corail chaud / Vert menthe / Lavande / Rose pêche / Bleu céleste) change la couleur en un clic.",
            "**Ajustement automatique du contraste du texte** : dans les thèmes verre, si le fond s'éclaircit et que le texte devient difficile à lire, la teinte du verre est automatiquement assombrie ; si cela ne suffit pas, le texte passe automatiquement en couleur sombre. L'interrupteur se trouve dans « Paramètres → Apparence → Ajustement automatique du contraste » (activé par défaut) ; le calcul est relancé à chaque changement de thème / de fond, redimensionnement de fenêtre ou ouverture de menu, et fonctionne même avec les animations désactivées.",
            "**Thème sonore** : en haut de la section Sons des paramètres, vous pouvez choisir un « Thème sonore » (theme classique par défaut + cinq ensembles : Aurore / Cristal / Gros poisson / Bulles / Carillon, chacun couvrant les 6 catégories de sons de notification) ainsi que « Lingyin » (anciennement « Personnalisé (sons locaux) », thème d'usine activé par défaut depuis v3.0.34 ; depuis v3.0.35, 8 fichiers fournis par l'utilisateur couvrent les 6 catégories sans repli vers le thème classique) ; les réglages enregistrés des anciens utilisateurs ne sont pas écrasés. Cliquez sur un nom de thème pour l'appliquer et l'écouter ; chaque catégorie reste importable depuis un fichier externe (priorité : personnalisation du personnage > fichier externe > pack de thème > classique par défaut).",
          ],
        },
      ],
    },
    {
      id: 'guide-floatingball',
      title: "Boule flottante de bureau",
      kw: ["boule flottante", "boule", "non lus", "glisser-déposer"],
      body: [
        { type: 'p', text: "La boule flottante est une fenêtre transparente autonome toujours au premier plan, pour revenir rapidement à Nianyu." },
        {
          type: 'ul',
          items: [
            "Clic gauche : affiche l'interface principale et remet à zéro les messages non lus ; clic droit : quitter / fermer pour cette session / interrupteur « toujours au premier plan ».",
            "Le survol déploie le panneau de discussion rapide (épinglage et réordonnancement par glisser-déposer synchronisés avec l'interface principale).",
            "**Sens de déploiement adaptatif** : si la boule est sur le côté gauche de l'écran, le panneau s'ouvre vers la droite ; à droite, vers la gauche (idem à la verticale) ; une vérification des limites est effectuée avant le déploiement et pendant le déplacement afin que le panneau reste entièrement visible sans être rogné par les bords de l'écran ; la rétractation et le redéploiement sont des animations linéaires.",
            "**Rétractation = réduction de la fenêtre** : une fois le panneau replié, la fenêtre se réduit à la taille de la boule seule ; la zone libérée n'interfère plus avec le redimensionnement des autres fenêtres.",
            "Badge de non-lus : nombre affiché jusqu'à 99, puis « 99+ » ; le curseur dynamique est identique à celui de la mini-fenêtre / de l'interface principale.",
            "**Le menu contextuel suit le déplacement** : si vous faites glisser la boule alors que son menu contextuel est ouvert, le menu la suit au même rythme sans saut, et reste à sa nouvelle position une fois le glisser terminé.",
            "**Menu contextuel collé au bord sans masquer la boule (corrigé en v3.0.35)** : le placement évite simultanément la fenêtre de la boule et celle du panneau ; lorsque la boule est contre un bord de l'écran, le menu s'ouvre préférentiellement du côté opposé ; si aucune position ne permet d'éviter tout chevauchement, celle présentant le chevauchement minimal avec la boule est retenue, tout en restant dans la zone visible.",
          ],
        },
      ],
    },
    {
      id: 'guide-characters',
      title: "Personnages de bureau (compagnons de bureau)",
      kw: ["personnage de bureau", "compagnon", "fenêtre de personnage", "illustration", "live2d", "vrm", "glb", "3d", "pack de personnage", "importer un personnage", "verrouillage de traversée", "personnage épinglé", "bulle", "comportement autonome", "scène du personnage", "cubism", "pet", "lier une discussion", "phrases d’interaction", "génération de modèle", "non lié", "boule flottante", "niveau de superposition"],
      body: [
        { type: 'p', text: "« Personnages de bureau » place un personnage sur votre bureau pour vous tenir compagnie : fenêtre transparente au premier plan, déplaçable, qui respire / cligne des yeux / s'anime au repos et se déplace légèrement ; **une fois lié à une discussion**, il utilise le modèle d'IA selon la personnalité du personnage de cette discussion pour faire apparaître diverses bulles de répliques amusantes, toutes visibles également dans la discussion liée ; un clic permet aussi de sauter directement dans cette discussion." },
        {
          type: 'ul',
          items: [
            "**Présent sur le bureau par défaut (depuis v3.0.1)** : les personnages de bureau sont **activés d'usine** et Nianyu inclut un personnage de remplissage original dessiné géométriquement, « Xiaonian » (aucun personnage commercial, aucun élément tiers). Il apparaît sur le bureau après le lancement et peut être déplacé, cliqué ou cliqué du droit. Si vous n'avez jamais ajouté de personnage, le chargement des données ajoute automatiquement ce « Xiaonian » et active la fenêtre de personnage — **aucune manipulation manuelle requise**.",
            "**Activation / désactivation (deux niveaux)** : « Affichage sur le bureau » en haut du panneau « 🐾 Compagnons de bureau » est l'**interrupteur principal** des personnages de bureau : le désactiver masque la fenêtre entière (tous les personnages à la fois) ; vous pouvez aussi passer par Paramètres → « Fenêtre et système » → « Personnages de bureau ». Dans le panneau, **chaque personnage possède en outre sa propre case « Afficher »**, qui contrôle uniquement sa présence à l'écran, indépendamment de l'interrupteur principal. Vous pouvez donc **afficher plusieurs personnages en même temps** : laissez l'interrupteur principal activé et cochez « Afficher » pour ceux que vous souhaitez voir. Si vous avez déjà ajouté / supprimé des personnages ou explicitement désactivé l'interrupteur principal, Nianyu ne écrase pas vos réglages existants.",
            "**Ajouter un personnage** : « Ajouter un personnage de remplissage » dans le panneau crée une silhouette géométrique originale (personnage par défaut, sans aucun personnage commercial) ; « Importer un pack de personnage / Importer un dossier » permet d'importer vos propres ressources.",
            "**Formats pris en charge** : illustrations statiques (png / jpg / webp / gif), modèles 3D (`.vrm` / `.glb` / `.gltf`), Live2D (`.model3.json` pour Cubism 4 et `.model.json` pour Cubism 2). Vous pouvez aussi **glisser directement dans la fenêtre** un pack zip, un fichier de modèle ou un dossier de personnage entier : le fichier d'entrée est reconnu et décompressé automatiquement.",
            "**Posture naturelle VRM / suivi du regard / amplitude des animations (v3.0.8)** : lors du chargement d'un VRM importé, l'angle réel des bras dans la ossature est détecté pour passer automatiquement de la pose T à une posture naturelle bras abaissés d'environ **15°** (compatible A-pose et VRM0), puis des animations au repos (respiration, hochement de tête, balancement des bras) sont superposées ; les yeux et la tête suivent la souris (la fenêtre de personnage utilise le curseur global, la scène du personnage utilise la souris de la fenêtre principale). **Le suivi des yeux est une fonction indépendante** : même avec une amplitude d'animation réglée à **0 %** et le corps immobile en posture naturelle, le regard continue de suivre. Chaque fiche de personnage comporte un **curseur « Amplitude des animations »** (0~100 %, pas de 5 %, valeur par défaut 100 %) qui n'affecte que les animations au repos des modèles 3D, sans incidence sur le clignement / la synchronisation labiale / les expressions ; dans « Paramètres → Thèmes et apparence → Paramètres avancés → Groupes d'animation → Réglage fin des animations du compagnon » se trouvent également **deux sous-interrupteurs « Animation au repos » et « Suivi du regard à la souris »**, tous deux soumis au groupe « Animations des personnages sur le bureau » et aux trois paliers d'animation.",
            "**Bibliothèque d'exécution Live2D** : Cubism Core (`live2dcubismcore.min.js`) et le runtime Cubism 2 (`live2d.min.js`) sont la propriété de Live2D Inc. et ne sont pas distribués avec Nianyu. Procurez-les auprès de l'éditeur officiel puis placez-les dans le « Dossier des runtimes » (bouton « Ouvrir le dossier » dans le panneau ou les paramètres). En cas d'absence, une mention « Cubism Core manquant » s'affiche sous les pieds du personnage, sans écran blanc.",
            "**Liaison d'une discussion et répliques d'interaction (depuis v3.0.1-beta.9)** : choisissez une conversation dans la fiche pour la lier. **Sans discussion liée, le compagnon ne génère aucune réplique** : aucune bulle de texte proactif / au repos / au clic / au glisser, seules les expressions, animations, clignements et déplacements « silencieux » sont conservés. **Une fois une discussion liée**, le compagnon se connecte au modèle d'IA et **selon la personnalité du personnage de cette discussion** (fiche, livre de monde, mémoires et atmosphère actuelle), il produit toutes sortes de courtes répliques variées, et non quelques phrases figées ; la génération réutilise le pipeline existant des « Messages proactifs », avec un intervalle minimal et une limite de concurrence, sans appels fréquents au modèle. **Ces répliques sont toutes visibles dans la discussion** : la phrase brute du modèle est également enregistrée comme un message « prise de parole proactive du personnage » dans la discussion liée, visible en toutes lettres dans la liste des messages de la fenêtre principale comme de la mini-fenêtre (la bulle du compagnon ne fait que tronquer l'affichage, sans modifier le texte original). En cas de modèle non configuré, d'échec d'appel ou de mode hors ligne, **repli silencieux** : aucune bulle, aucune notification d'erreur, et aucun texte figé n'est jamais utilisé pour se faire passer pour une sortie du modèle. Les répliques du compagnon sont une **fonction autonome explicitement autorisée par la liaison à une discussion** : elles **ne sont pas soumises** à l'interrupteur global « Messages proactifs » ni à ceux des conversations privées : même avec les messages proactifs désactivés, dès qu'une discussion est liée le compagnon continue de générer des répliques à son rythme régulé ; pour le rendre totalement silencieux, déliez la discussion ou désactivez « Comportement autonome / Bulles ». Les clics / glissers sont des retours instantanés à haute fréquence, **ne déclenchent aucune requête au modèle** et ne produisent que des retours d'expression / d'animation / de son. Une fois lié, un **clic gauche sur le personnage** ouvre toujours cette discussion ; **sans liaison**, le clic gauche ne donne qu'un retour et ne navigue pas, et le menu contextuel reste disponible.",
            "**Menu contextuel** : verrouillage de traversée des clics, personnage toujours au premier plan, lier / rejoindre la discussion, ouvrir la scène du personnage, gérer les personnages, masquer le personnage. Toutes les couleurs du menu suivent les variables du thème ; la lisibilité a été vérifiée selon WCAG AA sur les 14 thèmes et en mode verre dépoli. « Lier / rejoindre la discussion », « Ouvrir la scène du personnage » et « Gérer les personnages » prennent effet immédiatement : la scène du personnage ouvre **directement l'aperçu de la scène propre à ce personnage** (rotation, zoom, lecture vocale), et non la simple liste des personnages.",
            "**Menu toujours utilisable après fermeture de l'interface principale (corrigé en v3.0.2)** : même si vous avez fermé l'interface principale de Nianyu (réduite dans la barre système ou fenêtre fermée), les commandes « Lier / rejoindre la discussion », « Ouvrir la scène du personnage » et « Gérer les personnages » du menu contextuel **réaffichent quand même l'interface principale** et se rendent à l'emplacement correspondant — plus jamais de « clic sans effet ». Auparavant les commandes de navigation étaient ignorées après destruction de l'interface ; désormais l'interface est reconstruite automatiquement et la commande est réémise, **dès le premier clic** (plus besoin de cliquer deux fois).",
            "**« Gérer les personnages » et « Ouvrir la scène du personnage » chacun à leur place (corrigé en v3.0.2)** : « Gérer les personnages » ouvre le **panneau des compagnons de bureau** (page de liste), tandis que « Ouvrir la scène du personnage » ouvre l'aperçu de la scène propre à ce personnage. Auparavant, si vous étiez dans l'aperçu d'un personnage, cliquer sur « Gérer les personnages » **semblait rester sur la scène** faute de la fermer ; désormais la scène se ferme correctement et l'on revient à la liste.",
            "**Animations d'ouverture et de rétractation du menu contextuel (ajoutées en v3.0.2)** : l'ouverture et la fermeture du menu sont des animations **linéaires** (0,20 s linear par défaut, réglables dans le réglage fin des effets depuis v3.0.3) ; à la fermeture, l'animation se termine complètement avant disparition, sans clignotement instantané. L'animation est régie par l'interrupteur « Thèmes et apparence → Effets d'animation » (une fois coupé, le menu s'ouvre et se ferme instantanément sans résidu).",
            "**Animation d'apparition des bulles du compagnon (ajustée en v3.0.2)** : la bulle de message au-dessus de la tête du compagnon utilise une animation d'apparition **linéaire** (0,18 s linear), soumise à l'interrupteur d'effets.",
            "**Les nouveaux messages de la discussion liée s'affichent en temps réel au-dessus du compagnon (ajouté en v3.0.2)** : une fois la discussion liée, dès qu'**un nouveau message arrive** dans cette conversation (réponse de l'IA ou message que vous envoyez), son contenu **s'affiche en temps réel dans la bulle au-dessus du compagnon** (tronqué si très long), sans attendre que le compagnon parle de lui-même. Les répliques proactives du compagnon continuent d'apparaître séparément selon leur rythme habituel, sans doublon. Les messages système, les messages d'échec et les messages purement image ne déclenchent pas de bulle.",
            "**Déplacement jusqu'aux quatre bords de l'écran (corrigé en v3.0.1)** : lorsque vous glissez le personnage tout en haut ou tout à gauche / à droite de l'écran, **le personnage lui-même vient coller au bord**, sans plus être arrêté à mi-chemin par un « mur invisible » (auparavant la fenêtre transparente entière était limitée à la zone de travail alors que le personnage se trouvait au centre bas de la fenêtre, empêchant d'atteindre la moitié supérieure et laissant un vide à gauche). Désormais les limites sont calculées sur le personnage lui-même : la partie transparente peut dépasser de l'écran et le personnage occupe tout le bureau. Il s'arrête dès le relâchement, sans « continuation du glisser après relâchement de la souris » (un chien de garde assure également la fin dans les cas extrêmes).",
            "**Masquer le personnage (menu contextuel)** : retire **ce personnage précis** du bureau et décoche automatiquement sa case « Afficher » dans le panneau (case et état à l'écran synchronisés en temps réel). Le personnage n'est pas supprimé : recochez « Afficher » pour ce personnage dans le panneau et il revient immédiatement sur le bureau. « Masquer le personnage » n'agit que sur le personnage courant et **ne touche pas** à l'interrupteur principal « Affichage sur le bureau » : les autres personnages cochés restent affichés, et plusieurs personnages peuvent coexister sur le bureau.",
            "**Verrouillage de traversée des clics** : une fois verrouillé, le personnage laisse passer totalement les clics de souris (ne masque pas les fenêtres situées dessous) ; le déverrouillage se fait uniquement depuis le panneau ou le menu contextuel — idéal pour laisser un personnage durablement dans un coin de l'écran.",
            "**Personnage toujours au premier plan (depuis v3.0.1-beta.9)** : lorsque le compagnon est épinglé, il reste constamment **sous la boule flottante et au-dessus de la mini-fenêtre / des fenêtres ordinaires**. Sur macOS, Electron utilise les niveaux « boule flottante `screen-saver` > compagnon `pop-up-menu` > mini-fenêtre `floating` » ; **sur Windows, le niveau Electron n'intervient pas dans le calcul de l'ordre Z** (toutes les fenêtres épinglées appartiennent à la même bande topmost, l'ordre dépendant de la création / du focus), c'est pourquoi Nianyu utilise en plus `moveTop()` pour placer explicitement les trois fenêtres de la boule flottante au sommet de cette couche, et réaffirme cet ordre à chaque étape clé (création / bascule d'épinglage / rappel) ainsi qu'en rattrapage basse fréquence environ toutes les 1 seconde (y compris pour le cas dynamique « clic sur le compagnon qui remonte le focus »), sans voler le focus ni gêner le déplacement de la boule ou le curseur unique. Auparavant, les deux éléments au même niveau pouvaient faire « passer le compagnon devant la boule » ; désormais l'ordre reste correct après bascule, réactivation du compagnon / rappel depuis la barre système et reconstruction de la boule. **Corrigé en v3.0.1** : l'ordre est réaffirmé dès l'instant du déploiement / de la relecture de l'animation du panneau de la boule flottante, qui reste au-dessus du compagnon pendant toute l'animation, sans « saut brutal vers le haut une fois déplié ». Une fois l'épinglage désactivé, le compagnon revient au niveau des fenêtres ordinaires. **Ce rattrapage d'ordre Z n'a pas fait l'objet d'une vérification GUI sur machine réelle : une vérification sur Windows est recommandée.**",
            "**Scène du personnage** : « Scène du personnage » sur la fiche ouvre une fenêtre d'aperçu, avec rotation par glisser-déposer et zoom à la molette ; « Dire quelque chose » lit le texte avec la configuration TTS actuelle et anime la synchronisation labiale (`aa` pour la 3D, `ParamMouthOpenY` pour Live2D).",
            "**Curseur de taille du modèle dans la scène (ajouté en v3.0.2, corrigé en v3.0.4)** : l'interface de la scène comporte un **curseur « Taille du modèle »** permettant d'ajuster en continu la taille du modèle à la souris (plage 0,6~5,0 — étendue de 2,0 à 500 % en v3.0.10 —, pas de 0,05, identique à la molette depuis v3.0.3), avec affichage du pourcentage actuel à droite ; il partage la même plage et le même pas que le zoom à la molette, et les deux méthodes peuvent être mixées à tout moment. **Corrigé en v3.0.4** : auparavant déplacer ce curseur faisait disparaître brutalement la fenêtre de scène (la diffusion du zoom déclenchait un rafraîchissement d'instantané qui entrait à tort dans la branche de fermeture) ; désormais vous pouvez ajuster librement sans que la fenêtre ne se ferme.",
            "**Zoom à la molette (ajouté en v3.0.1-beta.2, corrigé en v3.0.2)** : lorsque le pointeur survole **le corps du compagnon**, la molette vers le haut agrandit et vers le bas réduit (plage 0,6~5,0 — étendue de 2,0 à 500 % en v3.0.10 —, pas de 0,05) ; la taille est mémorisée et conservée après redémarrage. Attention : le survol doit porter sur le personnage lui-même, et non sur la bulle ou une zone vide. **Corrigé en v3.0.2** : auparavant la valeur était bien enregistrée mais **l'image ne changeait pas visuellement** — la variable de zoom était écrite sur le conteneur interne alors que la transformation s'appliquait au conteneur externe, qui lisait toujours la valeur par défaut. La variable a été déplacée au niveau réellement actif : **le zoom à la molette est désormais visible à l'œil nu**.",
            "**Fenêtre ajustée au corps du personnage, plus de saut à l'agrandissement (refonte architecturale v3.0.12, tremblement éradiqué en v3.0.14)** : le personnage est désormais **rendu à l'échelle réelle 1:1**, **le menu contextuel apparaît à droite du curseur du clic droit et centré verticalement sur celui-ci** (inversion automatique près des bords, sans suivre le zoom), et la bulle se déplace vers le haut avec la hauteur du personnage (sans plus chevaucher un personnage agrandi). **Depuis v3.0.14, la fenêtre prend une seule fois sa taille maximale à la création (environ 1100×1332) et ne change plus ni de taille ni de position** : le zoom ne modifie que la taille de rendu du personnage, le point de pieds reste ancré par `bottom:10px`, et le défilement sans **aucun saut de fenêtre, aucun scintillement, aucune secousse** ; l'ancien « changement de fenêtre à chaque palier » et le « double grand saut en v3.0.13 » ont été totalement supprimés. La position du menu contextuel est déterminée à l'instant du clic droit, **fixée à droite du curseur avec inversion automatique près des bords**, sans dériver avec le zoom ni partir de l'autre côté de l'écran. **L'enregistrement n'a lieu que 180 ms après l'arrêt du geste.** Les réglages existants de position et de taille ne nécessitent aucune migration.",
            {
              text: "**Fréquence de prise de parole proactive réglable (ajouté en v3.0.3, renforcé en v3.0.5)** : la rubrique « Parole proactive » de la fiche du personnage propose trois modes de saisie : **curseur + champ numérique + unité de temps**, libre à vous d'utiliser celui que vous préférez.",
              sub: [
                "**Unité** : minutes / heures / jours (pas de palier secondes). De 0 à 60 messages/min en minutes, 0 à 3600 messages/heure en heures, 0 à 86400 messages/jour en jours. **Depuis v3.0.5, l'unité est mémorisée par personnage** : si vous choisissez « jours », fermez puis rouvrez le panneau, ou même redémarrez l'application, elle reste sur « jours » et ne revient pas à « minutes ».",
                "**Champ numérique (ajouté en v3.0.5)** : pour saisir une valeur précise, tapez-la directement dans le champ ; elle prend effet à la perte de focus ou à la validation par Entrée. **Vider le champ ne met pas la fréquence à 0** (ce qui reviendrait à couper la parole proactive en cachette), mais rétablit la valeur précédente ; une valeur hors plage est automatiquement ramenée au maximum de l'unité actuelle.",
                "**Synchronisation bidirectionnelle** : déplacer le curseur met à jour le champ, taper un nombre déplace le curseur ; changer d'unité convertit automatiquement la valeur (par ex. 2 messages/min = 120 messages/heure).",
                "0 = aucune prise de parole proactive (aucun minuteur n'est même créé). La valeur du curseur **est le débit cible réel**, jamais réduit en sourdine par un intervalle fixe. Au-delà de 20 messages/min, la valeur passe en couleur d'avertissement avec une indication sur le coût des appels au modèle.",
                "Si l'unité choisie donne moins d'un message (par ex. 1 message/jour avec l'unité « minutes »), l'affichage indique explicitement « **Moins d'un message par minute** », au lieu de l'illusion « 0 message/minute ».",
              ],
            },
            "**Animation du menu contextuel visible et réglable finement (v3.0.3, correction v3.0.5 d'une animation devenue inactive)** : durée par défaut portée de 0,14 s à **0,20 s**, amplitude accrue (`scale 0,96→1` + déplacement). **Correction v3.0.5 (troisième signalement utilisateur, confirmé au niveau du rendu)** : la cause racine était `prefers-reduced-motion` déclenché lorsque « Paramètres système → Accessibilité → Effets visuels → Animations » était désactivé — la v3.0.4 l'avait réduite à 0,01 ms, toujours équivalent à aucune animation à l'œil nu. Le menu / la bulle ont désormais été **totalement retirés de cette requête média** (seules les animations en boucle infinie de respiration / déplacement restent désactivées) : l'apparition et la rétractation linéaires sont visibles même avec « Réduire les animations » activé dans le système. Un clic sur une entrée du menu **joue d'abord l'animation de rétractation avant d'exécuter l'action**. Dans « Paramètres → Thèmes et apparence → Paramètres avancés → Groupes d'animation → Réglage fin des animations du compagnon » se règlent séparément la durée du menu, celle de la bulle, la durée de base de maintien de la bulle (3 s par défaut) / l'ajout par 20 caractères (1 s par défaut) / le plafond (10 s par défaut), soit 5 curseurs, affichés uniquement dans le palier « Personnalisé » ; si le groupe « Animations des personnages sur le bureau » est désactivé, ce bloc est grisé avec une explication.",
            "**Bulles avec animation de rétractation et durée selon la longueur du texte (v3.0.3, visibilité confirmée en v3.0.5)** : les bulles du compagnon disposent désormais d'animations **linéaires** d'apparition + de maintien + de rétractation. La durée de maintien dépend du nombre de caractères affichés : jusqu'à 20 caractères 3 secondes, +1 seconde par tranche de 20 caractères supplémentaires, plafond de 10 secondes (les trois paramètres sont réglables). Un nouveau message interrompt l'ancienne bulle et relance l'animation ; le texte long est tronqué par point de code, sans couper un emoji en caractères invalides.",
            "**Synchronisation bidirectionnelle du zoom de la scène, plus de flou à l'agrandissement (v3.0.3 ; réécriture à canal unique v3.0.12)** : slider « Taille du modèle » ou molette dans la scène du personnage ajuste **le personnage sur le bureau en même temps** (depuis v3.0.12, **synchronisation unique au relâchement / à la validation** : pendant le glissement, le compagnon ne suit plus en temps réel, prix nécessaire pour éliminer les scintillements à double canal) ; à l'inverse, un zoom à la molette sur le bureau met aussi à jour le curseur de la scène. L'agrandissement dans la scène n'est plus flou : le rendu est rééchantillonné à la taille finale (résolution 3D / Live2D augmente avec le zoom), sur la même chaîne nette que le compagnon de bureau. Plage de zoom unifiée à **0,6~5,0** (étendue de 2,0 à 500 % en v3.0.10). **Autres corrections v3.0.12** : le haut / le côté gauche étaient rognés après agrandissement et inaccessibles au défilement — le conteneur est désormais centré en sécurité et l'on peut atteindre les bords même à 5×, sans scintillement pendant le glissement. **Autre correction v3.0.13** : après agrandissement puis rotation, le haut de la tête et la plante des pieds restent entièrement accessibles au défilement, le modèle ne déborde plus de la scène.",
            "**Origine des ressources** : n'importez que des modèles dont vous détenez les droits ou qui sont autorisés à un usage commercial. Nianyu n'intègre aucun personnage, texture ou audio tiers ; les ressources importées ne sont rendues que localement et ne sont jamais téléversées.",
          ],
        },
      ],
    },
    {
      id: 'guide-sidebar',
      title: "Réduction de la barre latérale des discussions",
      kw: ["barre latérale", "réduction", "repli", "restauration", "chat plein écran"],
      body: [
        { type: 'p', text: "Le bouton « « » en tête de la liste des discussions la replie afin que la zone de conversation occupe toute la page." },
        {
          type: 'ul',
          items: [
            "Une fois repliée, un bouton « › » de restauration apparaît en bas de la colonne d'icônes de navigation à gauche (sous l'icône Paramètres).",
          ],
        },
      ],
    },
    {
      id: 'guide-launch',
      title: "Démarrage automatique à l’ouverture de session",
      kw: ["démarrage", "autostart", "lancement", "launch", "boot"],
      body: [
        { type: 'p', text: "Interrupteur « Démarrer automatiquement à l'ouverture de session » dans « Paramètres → Général » (activé par défaut)." },
        {
          type: 'ul',
          items: [
            "Nianyu se lance automatiquement après la connexion à la session ; une fois désactivé, vous devez la démarrer manuellement.",
          ],
        },
      ],
    },
    {
      id: 'guide-stats',
      title: "Écran de statistiques",
      kw: ["statistiques", "token", "consommation", "stats", "valeur de relation", "camembert", "personnage préféré", "affinité", "compagnonnage", "estimation", "données manquantes", "archivage", "source", "étape de relation", "journal de groupe"],
      body: [
        { type: 'p', text: "« 📊 Statistiques » dans la barre latérale récapitule la consommation de tokens et les statistiques par personnage. Les quatre vues Global / Personnage / Modèle / Par message dérivent du même registre de tokens, avec une méthodologie cohérente." },
        {
          type: 'ul',
          items: [
            "Rubrique Personnage : valeur de relation + étiquette de catégorie de relation. La valeur de relation (0~1000, un niveau tous les 100 points) entre dans le prompt de discussion en tant que « étape de relation à long terme », distincte de l'affinité actuelle et de l'humeur, ces trois valeurs étant indépendantes et sans écrasement mutuel ; à 100 points, la barre de progression de la fenêtre se remplit puis passe au Nv. 2.",
            "**Contexte du journal de groupe borné (v3.0.40)** : pour les groupes, au maximum 8 messages / 1600 caractères de notes et résumés de journal sont injectés selon le périmètre visible de chaque personnage, avec au plus 2 par entrée, triés de manière stable par date décroissante ; les conversations privées conservent la recherche à la demande par mention, sans modification.",
            "Classement du volume d'appels par modèle de discussion : trié par cumul de tokens par modèle, **tous modèles et historiques archivés confondus** (l'attribution historique reste conservée après désactivation ou suppression d'un modèle, et les appels internes sont comptés dans le volume réellement appelé).",
            "**Ventilation par source (v3.0.38)** : la page Statistiques affiche les proportions en cinq catégories — réel (api) / total passerelle (gateway_total) / estimé (estimated) / manquant (missing) / historique (legacy) — et isole deux lots : « Non attribué (appels internes, inclus dans le total cumulé de tokens) » et « Archivé (non inclus dans les statistiques actuelles) ».",
            "**Indicateur de source par message** : chaque message porte l'origine après son nombre de tokens — valeur réelle affichée directement, estimation `~N (estimé)`, absence `—`, historique `(historique)` ; identique dans la fenêtre principale et la mini-fenêtre.",
            "**Règle de suppression** : lors de la suppression d'une discussion, les écritures sont transférées aux archives, l'historique des appels de modèle est conservé (archives comprises), et le total cumulé de tokens ainsi que les statistiques par personne / personnage diminuent ; la sauvegarde exportée inclut les enregistrements de tokens et les statistiques sont restaurées après import.",
          ],
        },
        { type: 'h', text: "Camembert des tokens et votre personnage préféré" },
        {
          type: 'ul',
          items: [
            "**Camembert des tokens** : part de consommation de tokens par personnage, les parts inférieures à 10 % étant regroupées sous « Autres » ; cliquez sur le graphique pour voir la liste complète ; la palette suit le thème. Il ne se joue qu'une seule fois à l'entrée dans l'écran de statistiques et ne rejoue que si les tokens changent réellement (après une conversation).",
            "**Votre personnage préféré** : la carte la plus mise en avant, en haut de l'écran de statistiques ; affiche le nom, l'avatar, la durée de compagnonnage, le sexe, les tokens et la signature. Cliquez sur ✎ en haut à droite pour ouvrir l'édition : profession / personnalité / loisirs / nationalité / niveau d'études / plat préféré (≤ 60 caractères chacun), sexe (Homme / Femme / Non précisé) et signature (multiligne, ≤ 120 caractères) ; seul « Enregistrer » applique les modifications, et changer de personnage vide ces champs. Si aucun n'est défini, un grand « + » apparaît et un clic permet de choisir directement un personnage. La fenêtre de sélection affiche 5 personnages par écran, avec molette ou barre de défilement à droite pour en voir davantage.",
            "**Classement d'affinité / de durée de compagnonnage** : en cas d'égalité d'affinité, la durée de compagnonnage la plus longue prévaut, puis l'ordre alphabétique ; l'interface principale n'affiche que les cinq premiers, cliquez pour tout voir.",
          ],
        },
      ],
    },
    {
      id: 'guide-search',
      title: "Recherche dans les paramètres et navigation secondaire",
      kw: ["recherche", "trouver", "paramètres", "search", "page secondaire", "retour"],
      body: [
        { type: 'p', text: "La barre de recherche en haut de la page Paramètres couvre tous les réglages (y compris les entrées de la page secondaire de gestion des modèles)." },
        {
          type: 'ul',
          items: [
            "Les candidats sont triés par pertinence avec surlignage des correspondances ; un clic ou Entrée bascule automatiquement sur la page secondaire correspondante, y fait défiler et met l'élément en évidence.",
            "**Recherches récentes (corrigé en v3.0.35)** : lorsque le champ a le focus et est vide, les 5 dernières recherches s'affichent ; après un clic sur une entrée, le mot-clé est placé dans le champ et le panneau de candidats reste stable, avec validation par Entrée, sans plus « apparaître puis se rétracter ». La cause racine était la propagation de mousedown sur une entrée d'historique, qui déclenchait la fermeture par clic extérieur du panneau tout juste monté : la propagation est désormais bloquée ; la défense existante de délai de 150 ms avant fermeture sur perte de focus, annulable, est conservée.",
            "Le bouton de retour des pages secondaires Police / Fiches de personnage / Gestion des modèles est fixé à droite du nom de la page ; un nouveau clic sur l'icône « Paramètres » à gauche ramène directement à la page principale des paramètres.",
          ],
        },
      ],
    },
    {
      id: 'guide-model-compat',
      title: "Compatibilité des modèles de personnage de bureau (VRM / GLB / Live2D)",
      kw: ["vrm", "glb", "gltf", "modèle", "3d", "live2d", "cubism", "illustration", "svg", "archive", "zip", "nom de fichier chinois", "japonais", "flou", "immobile", "clignement", "respiration"],
      body: [
        { type: 'p', text: "Depuis v3.0.6, la compatibilité des personnages de bureau avec les packs de modèles courants a été renforcée de façon systématique." },
        {
          type: 'ul',
          items: [
            "**Les VRM s'animent** : les VRM importés présentent sur le bureau une **respiration visible (inspiration et poitrine qui se soulève), des rotations et hochements de tête, un balancement naturel des bras, un léger déplacement du centre de gravité et un clignement naturel des yeux** (renforcé en v3.0.7 : l'amplitude en v3.0.6 était trop faible et ne laissait que le clignement) (aucune animation intégrée au modèle requise, et ce n'est pas une image fixe). Les expressions et la synchronisation labiale sont associées aux noms d'expressions réellement pris en charge par le modèle, y compris les appellations non standard « Blink / Joy / Angry » des anciens VRM0.",
            "**Plus de flou sur le bureau (v3.0.6 ; rendu 1:1 depuis v3.0.12)** : les anciennes versions suréchantillonnaient à ≥ 1,5× ; depuis v3.0.12, le personnage est dessiné dans une boîte de mise en page 1:1 et la fenêtre devient physiquement plus grande, avec un facteur constant de résolution de rendu de 1 (pr=dpr, soit 1:1 avec l'écran) : plus de réallocation du tampon d'image à chaque palier de zoom, donc à la fois netteté et absence de scintillement.",
            "**Formats et encodages** : VRM 0.x/1.0, GLB/GLTF, Live2D Cubism 4/2, illustrations PNG/JPG/WebP/GIF/APNG/AVIF/SVG ; les noms de fichiers chinois (GBK) et japonais (Shift_JIS/CP932) dans les zip sont correctement reconnus, sans perte de textures. Le dépôt d'un fichier unique `.model3.json`, `.model.json` ou d'une image fonctionne également. Les GLB comportant plusieurs animations sélectionnent automatiquement la séquence au repos / en boucle ; **depuis v3.0.34, un champ facultatif `idleClip` permet de désigner précisément la séquence au repos** ; en cas d'absence de correspondance, le repli habituel s'applique.",
            "**Annotation des capacités et compatibilité renforcée (v3.0.34 / v3.0.36)** : le panneau des personnages indique l'extension du fichier d'entrée — GIF / APNG « lecture en boucle, sans pause ni contrôle des images », SVG « scripts désactivés, généralement statique ». Depuis v3.0.36 : séquences d'images, FBX / OBJ / DAE / USDZ, machine à états multi-animations GLB, motion actif Live2D, clips intégrés VRM et bac à sable de scripts autorisés désactivé par défaut (voir section 65).",
            "**Toujours non pris en charge** : FBX / OBJ / DAE / BLEND / USDZ (un message explicite s'affiche, sans plantage ni écran blanc) ; Live2D nécessite Cubism Core / runtime fournis par vous ; taille maximale de 800 Mo par pack et analyse limitée à 8 niveaux de dossiers.",
          ],
        },
      ],
    },
    {
      id: 'guide-about',
      title: "À propos de Nianyu (slogan / version / GitHub)",
      kw: ["à propos", "nianyu", "version", "auteur", "qianfang", "github", "slogan", "tout peut se dire", "les sentiments trouvent leur écho"],
      body: [
        { type: 'p', text: "Ouvrez « Aide → À propos de Nianyu » ou le bas de la page Paramètres. Après la refonte v3.0.4, seul le slogan **« Tout peut se dire ; les sentiments trouvent leur écho »** est conservé — l'ancienne longue présentation a été supprimée ; **v3.0.5** a retiré la bordure et le fond autour du slogan, ainsi que le point final." },
        {
          type: 'ul',
          items: [
            "La page met en avant le logo de la marque + une ligne d'accent pulsante + la carte du slogan, suivis du nom de l'auteur **Qianfang** et du **badge de version actuelle**.",
            "Un **bouton GitHub** ouvre directement la page du projet https://github.com/qufang888/Nianyu-Chat (en cas d'échec du lien externe, repli silencieux sans incidence sur la fenêtre).",
            "Toutes les couleurs suivent les variables du thème et restent lisibles sur les 14 thèmes ; l'animation de la ligne d'accent est régie par l'interrupteur d'effets des paramètres et retombe automatiquement en statique avec l'option système « Réduire les animations ».",
            "**Corrigé en v3.0.5** : la fenêtre À propos est un masque plein écran ; auparavant, lorsqu'elle était ouverte, les commandes « Lier / rejoindre la discussion / Ouvrir la scène du personnage / Gérer les personnages » du menu contextuel du compagnon « ne répondaient pas » (l'interface était bloquée par le masque) ; désormais ces trois actions ferment automatiquement la fenêtre À propos et naviguent normalement.",
          ],
        },
      ],
    },
    {
      id: 'guide-update',
      title: "Mises à jour du logiciel (vérification automatique / téléchargement de l’installateur)",
      kw: ["mise à jour", "mise à niveau", "version", "vérifier les mises à jour", "mise à jour automatique", "télécharger la mise à jour", "github", "update", "upgrade", "version", "release"],
      body: [
        { type: 'p', text: "Nianyu vérifie automatiquement l'existence de nouvelles versions et peut télécharger directement l'installateur depuis GitHub." },
        {
          type: 'ul',
          items: [
            "Vérification automatique : une fois environ 8 secondes après le lancement (désactivable dans les paramètres), puis toutes les 6 heures ; seul le numéro de version sur GitHub est lu, aucune donnée locale n'est téléversée.",
            "Notification : lorsqu'une nouvelle version est détectée, une barre apparaît en haut de l'interface de discussion (numéro de version + Télécharger / Ouvrir la page de publication / × Ignorer cette version) ; × n'ignore que cette version précise, une version ultérieure déclenchera de nouveau l'alerte. Depuis v2.3.48, une fenêtre de mise à jour s'affiche aussi dans l'interface principale (une seule fois par version ; pas d'affichage lors d'une vérification manuelle), et les notifications peuvent être désactivées définitivement dans les paramètres (plus aucune fenêtre ni barre, la vérification manuelle restant fonctionnelle).",
            "Téléchargement : l'installateur est téléchargé en flux vers le dossier « Téléchargements » du système (écriture d'abord dans un fichier temporaire .part puis renommage), avec affichage du pourcentage et de la taille reçue ; l'option « Télécharger automatiquement lorsqu'une nouvelle version est détectée » lance le téléchargement sans intervention.",
            "Installation : une fois le téléchargement terminé, « Ouvrir le dossier » ou « Installer maintenant et quitter » est disponible (le programme d'installation système est appelé puis Nianyu se quitte automatiquement pour libérer les fichiers).",
            "Chemin dans les paramètres : Paramètres → Général → « Mises à jour du logiciel » ; inclut la version actuelle, la vérification manuelle, les entrées de téléchargement / installation, ainsi que trois interrupteurs : « Vérifier automatiquement au démarrage » (activé par défaut), « Télécharger automatiquement dès qu'une nouvelle version est détectée » (désactivé par défaut) et « Désactiver les notifications de mise à jour » (désactivé par défaut).",
          ],
        },
      ],
    },
    {
      id: 'guide-backup',
      title: "Sauvegarde et restauration des données",
      kw: ["sauvegarde", "restauration", "données", "backup", "réinitialisation", "chemin", "journal"],
      body: [
        { type: 'p', text: "Les données de Nianyu sont enregistrées sur votre machine ; vous pouvez les sauvegarder et les restaurer manuellement." },
        {
          type: 'ul',
          items: [
            '**Nouveau système de sauvegarde en v3.0.67** : en haut de Paramètres → Sauvegarde et restauration, « Format de la nouvelle sauvegarde » propose deux choix — (1) **Sauvegarde portable (par défaut, recommandée)** : chiffrée avec la clé intégrée (clé unique dérivée d\'un sel aléatoire par archive) ; créez-la sur le PC A, copiez-la sur le PC B et déposez-la dans la fenêtre de Nianyu (ou « Importer une sauvegarde » dans l\'assistant initial / les paramètres), confirmez une fois pour restaurer — **aucune phrase secrète ni fichier de clé requis** ; (2) **Sauvegarde sécurisée (phrase secrète)** : génère une phrase secrète à usage unique de 24 caractères, affichée une seule fois ; la restauration sur un autre PC l\'exige. Les deux sont des chiffrements AES-256-GCM complets qu\'aucun outil ordinaire ne peut ouvrir. La limite de la sauvegarde portable : toute personne disposant de Nianyu et du fichier peut la restaurer ; choisissez la sauvegarde sécurisée pour vous en protéger. Les paramètres et l\'assistant initial offrent « Convertir en portable » et « Convertir en sécurisée » : ZIP ancien en clair, v2 sécurisée et v3 portable **se convertissent mutuellement** (nouveau fichier, source intacte ; le ZIP ancien se restaure aussi directement ; v2→v3 demande la phrase secrète d\'origine, v3→v2 affiche une nouvelle phrase secrète).',
            "Dans les paramètres « Sauvegarde », créez / restaurez une sauvegarde ou exportez une archive ; vous pouvez personnaliser le dossier de données et le dossier de sauvegarde par défaut.",
            "Depuis v3.0.19, les sauvegardes créées sont des sauvegardes v2 portables : le logiciel génère une phrase secrète à usage unique de 24 caractères, affichée une seule fois dans une fenêtre dessinée par l'application et copiable, puis plus jamais consultable après fermeture ; oubliée, elle est irrécupérable. La clé dérivée de la phrase secrète ne scelle que la clé maîtresse : nianyu-master.key n'est jamais placé en clair dans le paquet, et un changement de machine ne nécessite que la phrase secrète.",
            "Une sauvegarde v2 est un état complet : la totalité du dossier de données (personnages, conversations et historiques, images / vidéos de messages, mémoires, Moments, journal et résumés de notes, nœuds d'histoire, tous paramètres et clés de modèles) + userData/skills.json et le dossier des compétences + proactive-nhpp.json + custom-sounds/ + character-runtime/ ; le conteneur est partitionné en data/ et userdata/.",
            "Les configurations locales de la machine path-config.json, custom-data-path.txt, nianyu-master.key, tts-cache et .nyenc.tmp ne sont pas incluses dans le paquet et ne sont pas écrasées : la nouvelle machine les conserve par elle-même.",
            "Entrée de restauration : choisissez un fichier depuis la page Paramètres, ou glissez directement un fichier .NY dans la fenêtre principale / la mini-fenêtre Compagnon (les autres types de fichiers suivent toujours l'Import rapide). Le format v2 lit d'abord la version sans phrase secrète ; si elle est trop récente, une confirmation dessinée par l'application s'affiche, puis la phrase secrète permet une restauration complète suivie d'un redémarrage ; une phrase erronée ou un paquet altéré produit une erreur sur place, sans aucune modification des données ni redémarrage.",
            "Les sauvegardes v1 .NY (v3.0.18 et antérieures) se restaurent sur la même machine avec l'ancienne méthode par clé locale ; entre appareils, nianyu-master.key doit toujours être copié ; les anciens zip en clair se restaurent directement, et le produit du convertisseur reste en v1, nécessitant lui aussi la clé entre machines. Seul le format v2 garantit une identité totale.",
            "Le nom du fichier de sauvegarde comporte la version du logiciel au moment de la création : NianyuBackup_v3.0.19_20261125_163045_123ab9c.ny ; les anciens zip en clair peuvent aussi être convertis via « Convertir l'ancien ZIP » pour produire _converted.ny dans le même dossier, sans modifier le ZIP d'origine.",
            "La restauration d'une sauvegarde créée par une version plus récente affiche d'abord un avertissement « risque d'incompatibilité » et recommande de mettre à jour le logiciel ; la restauration ne se poursuit qu'après confirmation (les anciennes sauvegardes sans manifeste de version n'affichent pas cet avertissement).",
            "« Réinitialiser les paramètres » efface uniquement la configuration ; « Supprimer toutes les données » efface toutes les données locales : agissez avec prudence.",
            "Le journal des erreurs est consultable et exportable depuis les paramètres ; la fenêtre flottante d'erreur de modèle indique le motif et la solution selon la langue de l'interface.",
            "**Export d'une catégorie de données isolée (ajouté en v3.0.1-beta.2)** : fiches de personnage / livres de monde / règles / mémoires / historiques de chat peuvent être exportés séparément depuis leur interface respective au format JSON compatible SillyTavern — éditeur de personnage, éditeur de livre de monde, éditeur de règles (entrée unique) et page « Règles » de la Bibliothèque (toutes), panneau des mémoires, menu « ⋯ » de la fenêtre de discussion : de quoi emporter vos données vers un logiciel tiers ou les archiver localement.",
          ],
        },
      ],
    },
    {
      id: 'guide-stories',
      title: "Barre latérale des nœuds d’histoire (position première image / apparition ancrée à l’icône)",
      kw: ["nœuds d’histoire", "scénario", "barre latérale", "ligne de séparation", "première image", "saut", "apparition", "ancre d’icône", "mémorisation de position", "stories", "glisser", "animations"],
      body: [
        { type: 'p', text: "Après activation de « Scénario » dans « Autres actions » du chat, une icône « Nœuds d'histoire » apparaît à **gauche** de la conversation ; un clic droit sur un message permet de « Marquer comme nœud d'histoire », et le survol de l'icône déploie la barre latérale listant tous les nœuds (un clic saute jusqu'au message correspondant)." },
        {
          type: 'ul',
          items: [
            "**Dès la première image, sous la ligne de séparation (v3.0.1-beta.11)** : au démarrage à froid, à l'ouverture de l'application, au changement de discussion ou à l'ouverture de la mini-fenêtre, l'icône se trouve **dès la première image constamment sous la ligne de séparation** (entre la liste des discussions et le petit panneau Messages proactifs / Valeur de relation + barre vocale TTS au-dessus) ; elle n'apparaît pas au milieu de la ligne et ne saute pas vers le bas au survol ou au clic. Auparavant, le rendu conditionnel de la barre selon un résultat asynchrone sans bornage de la position dès la première image faisait dessiner l'icône sur la ligne avant son saut après interaction.",
            "**Apparition à partir de l'icône (v3.0.1-beta.11)** : le panneau, du même style que celui de la file de requêtes, **prend l'icône des nœuds d'histoire comme ancre** avec un léger agrandissement + fondu (`transform-origin` fixé du côté de l'icône, `scale(0,92) → 1` + `opacity 0 → 1`), au lieu d'un grand glissement depuis l'arrière. L'axe de mise à l'échelle est du côté de l'icône, et la rétractation se fait vers l'icône avec fondu, **sans jamais rester bloquée au milieu de l'icône** ; l'amplitude du scale est légère, pas « tout petit puis agrandi ».",
            "**Mémorisation de la position** : la position verticale ajustée en saisissant l'interrupteur et en le faisant glisser reste mémorisée (`storiesDockTop`) ; changer de discussion / ouvrir une nouvelle discussion ne la réinitialise pas ; **la position mémorisée intervient dès la première image** (la fenêtre principale et la mini-fenêtre la lisent toutes deux de façon synchrone depuis les paramètres), et la réinjection asynchrone après suppression a été retirée : sur les chemins de démarrage habituels, il n'y a plus de second saut ; uniquement dans le cas extrême où la lecture des paramètres arrive après que la barre est prête, une correction unique a lieu avant le rendu entre deux positions valides (toutes deux sous la ligne de séparation), la position finale restant toujours correcte sans revenir au milieu de la ligne ; les limites haute et basse sont calculées dynamiquement à partir des repères de l'interface : le haut s'arrête sous la ligne basse de la rangée « Messages proactifs / Valeur de relation », le bas au-dessus de la ligne haute des icônes situées au-dessus du champ de saisie.",
            "**Intention au survol** : si, après l'apparition au survol de l'icône, le pointeur n'entre jamais dans le panneau, celui-ci se rétracte automatiquement après 1,5 seconde ; dès qu'il y entre, il reste déployé et se rétracte immédiatement à la sortie de la barre ; aucune rétractation automatique pendant le glissement ni pendant l'édition d'un renommage.",
            "**Interrupteur d'animations** : les animations d'apparition / rétractation sont régies par les trois paliers de « Thèmes et apparence → Animations » et rangées dans le **groupe « ① Dépliage / repli des panneaux »** des paramètres avancés, activables séparément ; le multiplicateur « Vitesse des animations » s'applique également (durée multipliée). Le comportement est rigoureusement identique dans la fenêtre principale et la mini-fenêtre.",
          ],
        },
      ],
    },
    {
      id: 'guide-queue',
      title: "File de requêtes (visualisation de la mise en file QPS)",
      kw: ["file", "mise en file", "qps", "limitation", "queue", "bord de fenêtre", "réordonnancement", "compte à rebours"],
      body: [
        { type: 'p', text: "Une icône de file accolée au bord droit de l'interface principale affiche en temps réel les files de requêtes QPS de chaque modèle (v2.3.46)." },
        {
          type: 'ul',
          items: [
            "Icône collée au bord : par défaut contre le bord droit de l'interface principale, **déplaçable uniquement verticalement le long de ce bord** (position mémorisée) ; affiche 🕒 et un badge avec le nombre total de requêtes en attente, et devient semi-transparente quand la file est vide.",
            "Un clic sur l'icône déploie le panneau complet de la file (**animation linéaire**) ; un nouveau clic sur l'icône ou sur × le rétracte ; **le panneau se rétracte automatiquement 1,5 seconde après que la souris l'a quitté** (le retour sur le panneau annule immédiatement) ; le déploiement et la rétractation sont tous deux animés.",
            "Les files de modèles différents sont **affichées par onglets**, indépendantes les unes des autres, avec des comptes à rebours séparés.",
            "Réordonnancement manuel : **faites glisser une entrée** ou utilisez ↑↓ pour modifier l'ordre d'envoi ; le processus principal libère les requêtes selon ce nouvel ordre ; lorsque la tête de file est en compte à rebours, « Compte à rebours en cours » s'affiche et l'entrée est verrouillée contre tout déplacement.",
            "La mini-fenêtre et la boule flottante ne proposent pas ce panneau, mais leurs requêtes participent tout de même à la file.",
          ],
        },
      ],
    },
    {
      id: 'guide-diary',
      title: "Journal (identité actuelle et périmètre visible par l’IA)",
      kw: ["journal", "identité actuelle", "visible", "commentaire", "résumé", "recherche", "étiquette", "historique", "diary", "journal", "privacy", "search"],
      body: [
        {
          type: 'ul',
          items: [
            "Entrez dans 📔 Journal depuis la barre latérale. Le haut affiche « Identité actuelle (nom de l'identité) », calée par défaut sur l'identité en cours dans « Paramètres → Ma fiche d'identité » ; le menu déroulant « Identité du journal » à côté permet aussi de basculer temporairement vers n'importe quelle identité personnelle sur cette page (v3.0.23). Le changement ne vaut que pour la session en cours sur la page Journal : au redémarrage ou en quittant puis revenant, l'« Identité actuelle » reprend sans modifier les paramètres ; le changement vide les brouillons non enregistrés afin d'éviter d'écrire dans la mauvaise identité. Les anciens journaux (y compris ceux laissés par une identité supprimée) sont automatiquement rattachés à l'identité actuelle, leur texte, les commentaires de l'IA et les résumés étant conservés.",
            "Sans identité personnelle, un message invite à « Créez d'abord une identité avant d'écrire un journal » ; « Aller créer une identité » conduit à la section Identités des paramètres avec mise en évidence. Le fond de la page Journal utilise une couleur de thème opaque ; en plein écran, l'éditeur et la zone de texte remplissent la zone principale avec la fenêtre (v3.0.23) ; la palette est partagée avec le réglage « Apparence de la zone de saisie » des discussions.",
            "Par défaut, une nouvelle entrée a « Autoriser les commentaires de l'IA » désactivé et aucune personne visible : le texte reste uniquement sur votre machine, sans réseau, sans entrer dans le contexte de l'IA, les résumés ni la mémoire — c'est un journal ordinaire.",
            "« Autoriser les commentaires de l'IA » et « Personnes visibles » sont liés par un ET : lorsque l'interrupteur principal est désactivé, toute la zone de sélection est grisée avec la mention « 🔒 Local uniquement · Invisible pour l'IA » ; une case cochée n'a aucun effet.",
            "Une fois l'interrupteur principal activé, vous pouvez cocher personne par personne les personnages IA autorisés à voir l'entrée (tout sélectionner / tout effacer). Lors de l'enregistrement avec une liste non vide, un commentaire est généré automatiquement pour chaque personnage de la liste ; vous pouvez aussi cliquer sur « Demander à l'IA de commenter à nouveau » pour régénérer manuellement. Les commentaires collent à la personnalité, à l'humeur actuelle et à l'affinité du personnage : affinité élevée et humeur positive donnent un commentaire chaleureux et empathique ; affinité faible ou humeur négative peut donner un commentaire absent ou piquant, tous deux étant des résultats légitimes.",
            "« Résumé automatique du journal par l'IA » est désactivé par défaut dans les paramètres ; vous pouvez cliquer manuellement sur « Demander à l'IA de résumer cette entrée » dans la page Journal. Les résumés sont conservés par personnage dans une collection indépendante des mémoires de discussion.",
            "Les conversations ultérieures n'injectent que les commentaires / résumés déjà produits et encore visibles à ce moment ; le texte du journal n'entre jamais dans le prompt ; les personnages hors liste répondent « je ne sais pas » à propos de cette entrée. Retirer un personnage, désactiver l'interrupteur ou modifier le texte invalide immédiatement les productions correspondantes ; recocher ne restaure pas automatiquement, une régénération manuelle est nécessaire. Les messages historiques ne sont pas réécrits, mais les tours suivants ne s'y réfèrent plus.",
            "(v3.0.24) La liste des personnes visibles est devenue une zone de défilement autonome de 240 px de haut, avec « Tout sélectionner / Tout effacer » fixés en haut et le nom complet visible au survol pour les noms longs : aussi nombreux soient les personnages, l'éditeur ne se déforme pas.",
            "(v3.0.24) L'heure des commentaires est configurée par personnage dans « Paramètres → Journal et confidentialité → Réglage de l'heure des commentaires » : en mode normal, choix entre une heure aléatoire dans une plage, quelques minutes après l'enregistrement ou une heure quotidienne fixe ; en mode NHPP, un fichier d'état du journal indépendant est utilisé, sans incidence sur les messages proactifs du chat. Les personnages non configurés commentent toujours immédiatement après l'enregistrement.",
            "(v3.0.24) Vous pouvez répondre directement sous un commentaire et poursuivre sur plusieurs tours : l'IA ne complète qu'un tour pour votre nouvelle réponse, sans enchaîner automatiquement ; en cas d'échec de génération, cliquez sur la notification pour réessayer. « Demander à l'IA de commenter à nouveau » demande d'abord une confirmation : les anciens commentaires et toute la suite de réponses sont annulés.",
            "(v3.0.24) En mode silencieux, les commentaires et les réponses sont toujours générés et enregistrés, simplement sans notification ni son ; activer « Ne pas déranger » pour les messages proactifs ne touche que le rythme NHPP, ce qui est distinct du mode silencieux.",
            "(v3.0.25) Résumés et commentaires ne s'écrasent pas mutuellement : une nouvelle synthèse ne remplace que l'ancien résumé de ce personnage, en conservant intact commentaires et réponses ; une régénération des commentaires ne remplace que la suite de commentaires correspondante, en conservant le résumé.",
            "(v3.0.25) Après l'envoi d'une réponse, la zone de saisie est vidée immédiatement, sans attendre la fin de la réponse de l'IA ; en cas d'échec, le texte d'origine est remis dans la zone avec une invitation à réessayer. Le panneau d'édition défile en interne dans les petites fenêtres, et « Enregistrer / Annuler » restent toujours accessibles.",
            "(v3.0.25) Lorsque vous mentionnez une entrée du journal dans une conversation ordinaire (en citant son titre, en disant « ce journal / ce journal-là » ou « dans le journal… »), l'IA s'appuie principalement sur le résumé de cette entrée, avec les commentaires et réponses en repli si le résumé manque ; le texte du journal n'entre jamais dans la conversation.",
            "(v3.0.26) En thème sombre, la barre de recherche, les résultats, le surlignage des correspondances et le texte des bulles clignotantes atteignent tous une lisibilité claire ; un seul clignotement à la fois, et le saut vers un message ne fait clignoter que la bulle elle-même et non la ligne entière.",
            "(v3.0.26) Après un changement d'identité dans le chat, le personnage utilise immédiatement la nouvelle identité pour vous interpeller dans ses réponses, sans réécrire les messages historiques ; l'effet « Clignotement de la bulle » nouvellement ajouté peut être désactivé séparément dans les paramètres avancés.",
            "(v3.0.26) Lorsque vous mentionnez un journal dans le chat (titre, « ce journal / celui de tout à l'heure », « le journal dit que… », etc.), l'IA lit à la demande le résumé ou les commentaires visibles ; sans mention, aucun contenu de journal n'est chargé, sans consommation supplémentaire de tokens.",
            "(v3.0.27) Le résumé ne contient que les points essentiels du journal, sans personnalité du personnage ni formules du type « afin de pouvoir répondre » ; la zone de texte et « Autoriser les commentaires de l'IA » ne se chevauchent à aucun ratio, avec un espacement d'au moins 8 px.",
            "(v3.0.27) La mémoire à la demande est prise en charge en conversation privée comme en groupe : lorsqu'un journal est explicitement mentionné, seuls les résumés sont injectés selon les membres actuellement visibles ; modifier le titre / la date / les personnes visibles n'invalide pas, seule une modification du texte invalide ; une autre identité reste invisible.",
            "(v3.0.25) « Résumé automatique du journal par l'IA » est activé par défaut : enregistrer un journal génère aussitôt son résumé, et les journaux inchangés ne sont pas résumés à nouveau ; désactivable dans les paramètres. Décocher un personnage n'affecte que les réponses futures : ses commentaires / réponses / résumés existants sont figés dans leur dernier état et restent citables dans le chat.",
            "(v3.0.25) Régénérer les commentaires / réponses remplace l'ancienne suite au lieu de l'empiler. Sous chaque carte de journal s'affichent le mode de commentaire de chaque personnage, l'heure prévue suivante et un compte à rebours en temps réel, avec des états explicites pour « Envoyé / En attente de réponse / Évaluation dynamique NHPP ».",
            "(v3.0.30) Refonte complète de la recherche dans le journal : la barre permet de filtrer « Tout / Titre uniquement / Texte uniquement / Étiquettes uniquement » ; le panneau « Recherche avancée » est replié par défaut et, une fois déplié, permet de combiner plusieurs mots en ET / OU, d'exclure des mots, de définir une plage de dates et des raccourcis temporels, de filtrer par étiquette et de trier. La saisie est débouncée à 280 ms, et les critères s'affichent sous forme de puces supprimables individuellement ou toutes d'un coup. La barre comprend aussi la segmentation par espaces, les phrases exactes entre guillemets doubles et les mots exclus précédés de -, sans avoir à mémoriser la syntaxe puisque les contrôles font la même chose.",
            "(v3.0.30) Les résultats s'affichent en cartes avec la date, le titre, des badges de localisation des correspondances, la pertinence, l'extrait surligné et son contexte ; une correspondance dans le corps est extraite autour de la zone trouvée plutôt qu'au début ; un clic sur la carte ouvre l'édition et tente de se placer au passage correspondant, et le retour à la liste conserve les critères et la position de défilement. 20 résultats par page, avec chargement de la suite.",
            "(v3.0.30) L'éditeur ajoute la saisie d'étiquettes : Entrée ou virgule pour ajouter, 10 maximum et 24 caractères par étiquette ; les anciens journaux sans étiquette ne sont pas affectés. L'historique de recherche n'enregistre localement que les 20 derniers mots-clés (supprimables un à un ou vidés), jamais le texte ni les résultats, et rien n'est téléversé. Raccourcis : Ctrl/Cmd+Shift+F pour focaliser la recherche, Ctrl/Cmd+Shift+X pour effacer tous les critères, Échap pour fermer d'abord l'historique puis le panneau avancé.",
          ],
        },
      ],
    },
    {
      id: 'guide-v3029',
      title: "Corrections et finitions visuelles v3.0.29",
      kw: ["test de connexion", "sonde", "détection des capacités", "faux succès", "message d’erreur", "aide", "barre d’outils", "survol", "interrupteur", "carte de notification", "ombre", "thème", "v3.0.29", "probe", "tooltip", "notify"],
      body: [
        {
          type: 'ul',
          items: [
            "**Le test de connexion et la sonde de capacités ne produisent plus de faux succès** : le test de connexion examine d'abord les erreurs structurées renvoyées par le fournisseur (401 / 403 / 429 / 5xx / anomalie réseau) et affiche en cas d'échec le code d'erreur, le code d'état et le détail ; une réponse vide ou un texte générique « Désolé / Erreur » n'est plus compté comme un succès. La sonde marque « Non déterminé » sur une réponse 2xx vide et juge une capacité non prise en charge lorsque le corps contient error : une fonction inutilisable n'est plus affichée comme disponible.",
            "**Aide ajoutée pour les erreurs inconnues** : dans le diagnostic « Autres erreurs » et les conseils de repli, une phrase est ajoutée sous les étapes de traitement : copiez le détail de l'erreur et demandez une solution à un assistant IA (par ex. ChatGPT, DeepSeek) (une indication équivalente existe aussi en interface anglaise).",
            "**État de l'interrupteur visible au survol de la barre d'outils** : dans l'interface principale et la mini-fenêtre, l'infobulle des boutons « Image de scène » et « Recherche web » affiche « Image de scène : activé / désactivé » et « Recherche web : activé / désactivé » ; pendant une recherche ou en cas d'échec, l'état de recherche reste prioritaire.",
            "**Cartes de notification sans ombre, adaptées à tous les thèmes** : suppression de toutes les ombres externes et internes sur les cartes de notification en arrière-plan, remplacées par un contour et des niveaux de fond ; chaque thème dispose de sa propre palette (y compris le dégradé aura), avec un contraste texte / fond atteignant WCAG AA ≥ 4,5:1.",
          ],
        },
      ],
    },
    {
      id: 'guide-encryption',
      title: "Chiffrement local et frontière de sécurité des sauvegardes",
      kw: ["chiffrement", "sauvegarde", "clé", "sécurité", "encrypt", "backup", "key"],
      body: [
        {
          type: 'ul',
          items: [
            "Les données textuelles structurées locales (store.json, settings.json, diary.json, errors.json, matches/*.json, skills.json, proactive-nhpp.json) et les médias binaires (images de chat, avatars de personnages / d'identités, illustrations des Moments, images / vidéos générées, ressources de personnages) utilisent tous un chiffrement transparent AES-256-GCM ; la clé est générée automatiquement par la machine et conservée dans userData/nianyu-master.key. Ouverts avec un bloc-notes ou une visionneuse d'images, ces fichiers ne révèlent ni texte en clair ni image affichable.",
            "Lors de la mise à niveau vers 3.0.18, le premier lancement chiffre atomiquement les anciennes données en clair ; en cas d'échec, le texte d'origine est conservé sans bloquer le démarrage ; les lancements suivants ne rechiffrent pas les données déjà chiffrées.",
            "La sauvegarde est un conteneur binaire propriétaire de Nianyu (nombre magique NYENC001 + IV + AuthTag + texte chiffré), avec l'extension .ny sur le disque (affichée .NY dans l'interface) : son premier octet est N et non PK, de sorte qu'un outil de décompression générique ne peut pas l'ouvrir ; la sauvegarde / restauration en un clic dans l'application et la restauration directe des anciens zip en clair fonctionnent normalement, et l'aperçu de version lit les formats anciens comme nouveaux.",
            "Paramètres → Sauvegarde et restauration propose un « Convertisseur d'anciennes sauvegardes » : choisissez un ancien .zip en clair pour produire _converted.ny dans le même dossier, sans modifier le ZIP d'origine ; le .ny converti est directement restaurable et son aperçu de version est lisible.",
            "Frontière de sécurité : les données locales et les sauvegardes utilisent un chiffrement transparent AES-256-GCM, avec une clé générée automatiquement par la machine et conservée dans le répertoire des données utilisateur, sans aucune action de votre part. Ce chiffrement empêche la lecture directe en clair, mais ne protège pas contre un attaquant ayant accès à l'ensemble de la machine. Depuis v3.0.19, les sauvegardes v2 scellent la clé maîtresse avec une phrase secrète à usage unique : la restauration sur un autre appareil ne nécessite que la phrase secrète, sans copie de clé ; les sauvegardes v1 et les produits du convertisseur nécessitent toujours de copier userData/nianyu-master.key entre appareils ; conservez soigneusement vos phrases secrètes / clés et sauvegardes.",
            "Exceptions explicitement non chiffrées (toutes recomposables à tout moment ou sans donnée privée) : dataDir/tts-cache/*.mp3|*.wav (cache audio dérivé du TTS), userData/custom-sounds/* (sons fournis par l'utilisateur), userData/character-runtime/* (scripts d'exécution Live2D/VRM) ; path-config.json / custom-data-path.txt ne contiennent que des chemins. Hormis ces cas, toutes les données locales sont chiffrées.",
          ],
        },
      ],
    },
    {
      id: 'guide-feature-v3030',
      title: "Ressources de compétences, outils de plugins et horodatage du chat",
      kw: ["compétence", "ressource", "plugin", "outil", "heure", "goutoujunshi", "base de connaissances", "flux de travail", "skill", "plugin", "tool", "chat time", "goutou"],
      body: [
        { type: 'p', text: "Les compétences restent une pure injection de prompt, sans exécution de scripts ; les ressources textuelles importées sont sélectionnées en quelques fragments selon la conversation actuelle et injectées avec elle, avec un motif de chargement visible en cas d'échec. Les états d'appel se répartissent en découverte, sélection, exécution / injection, résultat et erreur." },
        {
          type: 'ul',
          items: [
            "Les modèles prenant en charge l'appel d'outils peuvent utiliser simultanément les outils MCP et les outils HTTP contrôlés des plugins activés : les outils de plugin doivent correspondre à la liste blanche d'URL et passer la validation des paramètres, et le point d'entrée JS du plugin n'est jamais exécuté.",
            "« Paramètres → Affichage de l'heure du chat » permet de choisir un seuil de regroupement de 1, 5, 10, 30 ou 60 minutes : l'heure n'est affichée que si l'écart avec le message précédent atteint le seuil, indépendamment de l'expéditeur. Elle reste juste sous l'avatar, au format 24 heures ; un séparateur de date marque le passage à un autre jour. Toute modification s'applique immédiatement aux messages historiques.",
            "Paramètres → Plugins → le plugin complet « Goutoujunshi » offre une base de connaissances dédiée (import txt / md / json, découpage, étiquettes, recherche à la demande, suivi des sources, isolation de portée), quatre outils réels, des flux de travail multi-étapes, un choix de modèle et un journal d'exécution. La compétence intégrée d'origine est conservée ; l'écriture de profils nécessite un consentement explicite, et les situations de crise privilégient une orientation sécurisée.",
            "La base de connaissances et les profils sont enregistrés dans des fichiers chiffrés indépendants goutou-knowledge.json et goutou-profiles.json ; vous pouvez à tout moment les importer, les supprimer ou reconstruire l'index depuis la page Paramètres.",
          ],
        },
      ],
    },
    {
      id: 'guide-v3031',
      title: "v3.0.31 : programme de mise à jour, thèmes, polices, sauvegardes et déplacement de fenêtre",
      kw: ["programme de mise à jour", "vérification", "sha256", "thème", "brume violette", "police", "import", "sauvegarde", "conversion", "zip", "glisser", "maximisation", "historique de recherche", "paramètres", "qianfang"],
      body: [
        {
          type: 'ul',
          items: [
            "Correction du programme de mise à jour sur les faux échecs de récupération .sha256 : distinction entre délai de connexion, lecture inactive, état HTTP, fichier de vérification absent et non-concordance de hachage ; seules les erreurs réseau récupérables font l'objet d'un nombre limité de tentatives avec repli progressif. En cas de fichier de vérification absent ou non concordant, l'installation n'est jamais lancée : la vérification SHA-256 n'a jamais été désactivée.",
            "Le changement de thème passe à un fondu synchrone monocouche de 0,3 seconde, toujours régi par les trois paliers d'animation ; le thème par défaut à la première initialisation est « Brume violette et galaxie », sans écraser une préférence déjà enregistrée.",
            "« Paramètres → Style de police » permet de changer de police ; après l'import de fichiers TTF / OTF / WOFF / WOFF2 / TTC, un message confirme : « Police ajoutée avec succès ; allez dans les paramètres pour mettre à jour le réglage de police afin de finaliser la modification. » L'import en lui-même ne change pas immédiatement la police actuelle : vous devez la sélectionner manuellement dans les paramètres pour qu'elle prenne effet ; 20 Mo maximum par police, 30 polices au maximum.",
            "La recherche dans les paramètres mémorise les 5 dernières recherches (20 au maximum) ; 5 candidats sont affichés par défaut et, au-delà, un clic sur « Afficher tous les candidats (N de plus) » les révèle tous, dans une zone haute de 70vh maximum.",
            "Sauvegarde et restauration : les nouveaux fichiers .ny s'importent directement ; les anciens ZIP sont compatibles (analyse réelle, conversion puis restauration), ou vous pouvez d'abord « Convertir en nouveau format de sauvegarde » pour obtenir un fichier indépendant avec une phrase secrète à usage unique. Le ZIP d'origine n'est pas modifié ; le rapport liste explicitement les données jamais collectées par l'ancien format et donc non migrables (compétences, planification des messages proactifs, sons personnalisés, runtimes de personnages, configuration locale des chemins), et non perdues par l'analyse. La phrase secrète n'est affichée qu'une seule fois : conservez-la précieusement.",
            "Le glissement de la barre de titre d'une fenêtre maximisée la restaure automatiquement en fenêtre normale tout en suivant le pointeur sans interruption ; un seuil de 3 px évite les conflits avec le simple et le double clic, et le double clic est suppressé pendant 300 ms après la restauration. Le glissement normal, les boutons de fenêtre et le double clic maximiser / restaurer restent inchangés ; sur plusieurs écrans et à DPI différents, le positionnement est borné à la zone de travail du moniteur sans multiplication manuelle de l'échelle.",
            "Signature de cette version : Qianfang.",
          ],
        },
      ],
    },
    {
      id: 'guide-v3032',
      title: "v3.0.32 : correctifs du curseur unique et du dégradé de texte des thèmes",
      kw: ["curseur dynamique", "double curseur", "boule flottante", "curseur natif", "curseur unique", "texte de thème", "dégradé", "0.3s", "configuration initiale", "qianfang"],
      body: [
        {
          type: 'ul',
          items: [
            "Correction de l'apparition de deux curseurs lors du déplacement avec le curseur dynamique activé : la phase de fondu ne lève plus à tort la suppression du curseur natif ; une fois le pointeur entré dans la fenêtre, un seul curseur reste stable, sans transition « deux puis un » à l'arrêt.",
            "Correction du clignotement du curseur natif sur la boule flottante alors que le curseur dynamique persistait : la branche de restauration du niveau de propriété de la fenêtre de la boule rétablit désormais le contrôle d'accès et la suppression du curseur natif ; au survol comme à la sortie, un seul curseur est présent à la fois sur toute la machine.",
            "Changer de thème ou basculer le curseur dynamique ne demande aucune manipulation supplémentaire : il n'est plus nécessaire de déplacer un compagnon pour « réinitialiser » le curseur. Sa position suit strictement les coordonnées de l'événement, sans lerp ni rattrapage amorti.",
            "Le texte de changement de thème de la page de configuration initiale et de la page Paramètres applique désormais le même fondu monocouche de 0,3 seconde que les cartes de thème, sans simplification du contenu animé ; il reste régi par les trois paliers d'animation, et le texte suit immédiatement lorsque les animations sont coupées.",
            "Signature de cette version : Qianfang.",
          ],
        },
      ],
    },
    {
      id: 'guide-v3033',
      title: "v3.0.33 : correctifs du texte de thème, retour en bas, configuration initiale et Mirage de verre",
      kw: ["texte de thème", "dégradé", "retour en bas", "configuration initiale", "modèle", "mirage de verre", "opacité", "contraste", "qianfang"],
      body: [
        {
          type: 'ul',
          items: [
            "Tous les textes des thèmes passent désormais par un fondu de 0,3 seconde depuis le nœud racine : les textes et contrôles de la page Paramètres, de l'assistant de configuration initiale, de l'interface principale, des fenêtres modales, de la mini-fenêtre et de la boule flottante changent au même rythme, sans « retard d'une demi-seconde » ni mélange avec des changements instantanés ; le contenu animé n'est pas simplifié et reste régi par les trois paliers d'animation.",
            "Le bouton « Revenir en bas » se masque immédiatement lors d'un clic pendant sa phase d'apparition floue, sans laisser de résidu semi-transparent collé au bord supérieur de la zone de saisie ; une fois entièrement affiché, il n'est plus flou.",
            "Page de configuration initiale : si une configuration de modèle utilisable existe déjà, vous pouvez la fermer directement ; sinon un message vous le signale et vous ramène à l'étape Modèle. La touche Échap suit la même règle que le bouton Fermer, tandis qu'un clic sur le masque ne ferme toujours pas par erreur.",
            "Le thème « Mirage de verre » utilise désormais une surface sombre opaque : le texte de la liste des discussions, de la page Paramètres, de la mini-fenêtre, des modales et du panneau de la boule flottante est lisible ; « (bug à corriger) » est indiqué à côté du nom du thème.",
            "Signature de cette version : Qianfang.",
          ],
        },
      ],
    },
    {
      id: 'guide-v3034',
      title: "v3.0.34 : sons par défaut, correctifs de recherche, adaptation des thèmes et compatibilité du compagnon",
      kw: ["lingyin", "sons de notification", "thème par défaut", "beta", "curseur dynamique", "recherches récentes", "rétractation des candidats", "menu contextuel", "verre dépoli", "wcag", "son d’erreur", "gif", "apng", "svg", "idleclip", "qianfang"],
      body: [
        {
          type: 'ul',
          items: [
            "**Son par défaut « Lingyin »** : le thème de sons locaux distribué avec l'application est renommé « Lingyin », défini comme thème d'usine et activé par défaut ; les réglages enregistrés des anciens utilisateurs ne sont pas écrasés. « Lingyin » couvre uniquement les trois catégories erreur / clic / notification de message ; les sons de fenêtre modale / de mini-fenêtre / d'envoi de message conservent le thème classique par défaut.",
            "**Mention (Beta) sur le titre du curseur dynamique** : le réglage « Curseur Canvas dynamique » reçoit le suffixe « (Beta) » dans les dix langues, sans traduction du suffixe ; la fonction elle-même est inchangée.",
            "**Correctif de la recherche dans les paramètres** : après un clic sur une « recherche récente », le panneau de candidats reste stable, sans « apparaître puis se rétracter » — le délai de fermeture de 150 ms après perte de focus peut désormais être annulé par la reprise de focus ou un clic sur une entrée d'historique.",
            "**Adaptation du compagnon aux thèmes** : dans les 14 thèmes, le menu contextuel, les bulles et le nom suivent les couleurs du thème ; en mode verre dépoli, le fond utilise un mélange à 92 % de la couleur de panneau du thème pour garantir l'opacité, avec un contraste texte WCAG AA et la chaîne d'accentuation aura conservée.",
            "**Son d'erreur complété** : la fenêtre flottante d'erreur de modèle joue désormais aussi le son d'erreur, en cohérence avec les fenêtres d'erreur globales et les limites d'erreur ; la fenêtre de confirmation ne joue plus le son de modale (supprimé en v3.0.40).",
            "**Compatibilité du compagnon renforcée** : GIF / APNG annotés « lecture en boucle, sans pause ni contrôle des images », SVG annoté « scripts désactivés, généralement statique » ; pour les GLB, un champ facultatif `idleClip` permet de désigner précisément la séquence au repos. Depuis v3.0.36 : séquences d'images, FBX / OBJ / DAE / USDZ, machine à états multi-animations avec fondu croisé, motion actif Live2D, clips intégrés VRM et bac à sable de scripts tiers désactivé par défaut avec autorisation confirmée par personnage ; `.blend` et similaires restent non pris en charge avec un message explicite.",
            "**Infrastructure de glisser-déposer inchangée dans cette itération** : les trois systèmes de glissement, les facilities sous-jacentes partagées, les niveaux de fenêtres et l'arbitrage du curseur restent identiques.",
            "Signature de cette version : Qianfang.",
          ],
        },
      ],
    },
    {
      id: 'guide-v3035',
      title: "v3.0.35 : correctifs de recherche et du menu de la boule flottante, durcissement du curseur unique, complément Lingyin",
      kw: ["recherches récentes", "entrée", "rétractation des candidats", "boule flottante", "menu contextuel", "bord de fenêtre", "double curseur", "ancienne sauvegarde", "lingyin", "sons de notification", "qianfang"],
      body: [
        {
          type: 'ul',
          items: [
            "**Stabilité des recherches récentes** : après un clic sur un mot-clé d'historique, le panneau de candidats ne se rétracte plus instantanément et la validation par Entrée fonctionne ; la cause racine était la propagation de mousedown sur l'entrée d'historique, qui déclenchait la fermeture par clic extérieur du panneau tout juste monté.",
            "**Menu contextuel de la boule flottante sans masquer la boule** : le menu évite simultanément la fenêtre de la boule et celle du panneau ; près d'un bord, il s'ouvre préférentiellement du côté opposé à la boule ; si toutes les positions candidates se chevauchent, celle avec le chevauchement minimal est retenue.",
            "**Double curseur possible après import d'une ancienne sauvegarde** : durcissement de l'initialisation du contrôle d'accès côté rendu, en incluant le glyphe dessinable de cette fenêtre dans la condition de suppression du curseur natif ; les facilities partagées d'arbitrage du curseur unique n'ont pas été modifiées. Ce point reste à valider par test GUI sur machine réelle.",
            "**Lingyin couvre désormais tous les sons** : ajout de trois fichiers fournis par l'utilisateur pour l'envoi de message / la notification de modale / l'apparition de la mini-fenêtre ; les 6 catégories sont maintenant couvertes (8 fichiers mp3).",
            "Signature de cette version : Qianfang.",
          ],
        },
      ],
    },
    {
      id: 'guide-v3036',
      title: "v3.0.36 : glissement réactif, correctif du double curseur sur la boule flottante et compatibilité du compagnon",
      kw: ["latence de glissement", "ressort", "amortissement critique", "boule flottante", "double curseur", "couleur de danger", "contraste", "compagnon", "séquence d’images", "feuille de sprites", "fbx", "obj", "dae", "usdz", "glb", "machine à états", "fondu croisé", "live2d", "motion", "vrm", "clip", "bac à sable de scripts", "pet.js", "qianfang"],
      body: [
        {
          type: 'ul',
          items: [
            "**Correction du double curseur au survol de la boule flottante** : seule la fenêtre de la boule associe désormais la levée du contrôle d'accès GATE à l'état interactif ; la fenêtre principale / la mini-fenêtre / le compagnon et l'arbitrage partagé du curseur restent inchangés.",
            "**Réactivité du glissement et précautions** : ressort du compagnon passé en amortissement critique (K=1800 / C=80) ; solution de secours contre la perte de mouseup ajoutée sur la barre de titre ; l'aimantation de la mini-fenêtre aux bords est intégrée à l'écriture du glissement.",
            "**Couleur de danger conforme AA** : ajout d'une couleur dédiée au texte `--color-danger-ink`, garantissant un contraste ≥ 4,5:1 pour les textes de danger sur les 14 thèmes.",
            "**Compatibilité du compagnon renforcée** : séquences d'images / feuilles de sprites ; FBX / OBJ / DAE / USDZ ; machine à états multi-animations GLB + fondu croisé ; motion actif Live2D ; clips intégrés VRM ; `pet.js` n'est pas exécuté par défaut et ne s'exécute dans un bac à sable isolé qu'après autorisation confirmée par personnage, avec des messages en liste blanche pilotant expressions / bulles, et sans accès réseau externe ni aux API de l'application.",
            "Signature de cette version : Qianfang.",
          ],
        },
      ],
    },
    {
      id: 'guide-v3037',
      title: "v3.0.37 : derniers ajustements de la barrière de validation",
      kw: ["barrière de validation", "boule flottante", "double curseur", "faux échec", "espace de travail propre", "qianfang"],
      body: [
        {
          type: 'ul',
          items: [
            "**Correction de la barrière de validation** : le script de vérification du double curseur sur la boule flottante contrôle désormais la présence du correctif et la cohérence des zones hors boule ; l'espace de travail propre après publication ne produit plus de faux échec ; aucun changement dans le code produit.",
            "Signature de cette version : Qianfang.",
          ],
        },
      ],
    },
    {
      id: 'guide-v3070',
      title: 'v3.0.70 Glissement plus stable, animations de fermeture des surcouches et nouvelle tentative automatique en cas de coupure réseau',
      kw: ['glisser', 'déplacement', 'saccade', 'capture du pointeur', 'rechercher des messages', 'événement aléatoire', 'tutoriel', 'import rapide', 'animation de fermeture', 'réseau', 'nouvelle tentative', 'ECONNRESET'],
      body: [
        {
          type: 'ul',
          items: [
            '**Glissement plus stable (plus de saut lors des glissements rapides)** : le glissement de la barre de titre des fenêtres principale/mini utilise désormais la capture système du pointeur. Pendant un glissement rapide, le flux d’événements ne s’interrompt plus lorsque le curseur sort brièvement des limites de la fenêtre : la fenêtre suit le curseur du début à la fin, sans gel ni saut. La sensation de glissement (suivi 1:1, latence nulle) et le double-clic maximiser/restaurer restent inchangés.',
            '**Animations de fermeture ajoutées aux surcouches (recherche de messages, événements aléatoires, etc.)** : le panneau « Rechercher des messages » de la fenêtre principale, la boîte de dialogue d’événement aléatoire, le tutoriel, la surcouche d’import rapide des fichiers déposés et l’indication de dépôt de sauvegarde/restauration jouent désormais une animation de fermeture linéaire d’environ 160 ms avant de disparaître, en symétrie avec leur apparition ; toutes sont régies par le contrôle global des animations (trois modes) et le multiplicateur de vitesse.',
            '**Nouvelle tentative automatique en cas de coupure réseau** : lorsqu’une requête au modèle échoue avant d’obtenir une réponse à cause d’une erreur réseau transitoire (ex. ECONNRESET, connexion coupée), elle est retentée automatiquement jusqu’à 2 fois (à environ 0,6 s / 1,2 s d’intervalle) ; les événements aléatoires et les messages proactifs ne échouent donc plus à la première secousse. Une fois la réponse obtenue, la requête n’est jamais répétée, et l’interruption utilisateur / le délai d’attente dépassé ne déclenchent pas de nouvelle tentative.',
          ],
        },
      ],
    },
  ],
};
