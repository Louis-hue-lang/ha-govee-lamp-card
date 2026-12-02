# Lampadaire Govee

Carte Lovelace pour piloter un lampadaire Govee Uplighter (H60B0 « Wave Lamp ») depuis Home Assistant, avec le même découpage que l'app Govee Home :

- allumage et luminosité générale ;
- **ambiances** en un appui : Lecture, Chaleureux, Soirée, Cinéma, Océan, Aurore, Plein jour (remplaçables) ;
- les trois zones Ondulante, Latérale et Inférieure, deux au plus à la fois comme sur la lampe ;
- **Ondulante** : couleurs de base, couleur libre, blanc, luminosité, débit des ondulations ;
- **Latérale** : anneau de 8 segments, sélection segment par segment (« Tout sélectionner », « Inverser la sélection ») puis couleur ou blanc, luminosité ;
- **Inférieure** : blanc et luminosité, indépendants du plafond ;
- **Scènes** : les scènes Govee avec recherche, et vos instantanés ;
- **Musique** : réaction au son, 8 effets, sensibilité.

Écrite pour l'Echo Show 8 1re génération : pas de dépendance, pas d'animation permanente, redessin seulement quand une entité du lampadaire change.

## Prérequis

- [ha-govee-uplighter](https://github.com/Louis-hue-lang/ha-govee-uplighter) : commande locale zone par zone (blancs et couleurs séparés, anneau, débit). Obligatoire.
- [lasswellt/govee-homeassistant](https://github.com/lasswellt/govee-homeassistant) : scènes et musique, par le cloud Govee. Facultatif : sans lui, pas d'onglets Scènes et Musique.

## Installation

Marketplace / HACS → dépôts personnalisés → ce dépôt, catégorie « Dashboard », puis Télécharger.

## Configuration

```yaml
type: custom:govee-lamp-card
local: light.lampadaire          # lumière principale de Govee Uplighter (local)
entity: light.salon_wave_lamp    # facultatif : lumière de l'intégration Govee cloud (scènes, musique)
title: Lampadaire                # facultatif
back: /echo-show/lampes          # facultatif : bouton retour (utile en mode kiosque, sans flèche de sous-vue)
presets:                         # facultatif : remplace les ambiances par défaut ([] pour aucune)
  - name: Lecture
    icon: mdi:book-open-variant
    ripple: false                # false = zone éteinte
    side: false
    lower: { kelvin: 4000, brightness: 100 }
  - name: Soirée
    icon: mdi:glass-wine
    ripple: { kelvin: 2700, brightness: 40 }
    side: { rgb: [255, 110, 20], brightness: 40 }
    lower: false
    flow: 1                      # débit des ondulations, 0 à 100
```

Deux zones allumées au plus par ambiance ; la lampe du bas n'accepte que `kelvin`.

## Ce que la lampe fait vraiment (constaté sur le H60B0)

- Par le cloud Govee, un blanc s'applique au plafond **et** au bas, et une couleur recolore aussi l'anneau : d'où la commande locale, zone par zone.
- Deux zones au plus ; la lampe du bas n'a que du blanc.
- Une teinte mélangée (orangé pâle…) se décompose en arc-en-ciel au plafond : pour un plafond chaud, utiliser le blanc.

## Limite

La lampe ne renvoie pas l'état de ses zones : la carte affiche le dernier réglage envoyé depuis Home Assistant. Après un réglage fait dans l'app Govee ou une scène, refaire le réglage voulu depuis la carte pour la recaler.

## Synchro des lampes

Avec ha-govee-uplighter 1.3 ou plus (liste « Synchro des lampes », une lampe meneuse ou aucune) :

- carte `custom:govee-sync-card` : interrupteur à 3 positions, synchro sur la lampe de gauche / non synchro / synchro sur celle de droite ;
- bouton **Synchro** dans l'en-tête des cartes de lampe : allumé, cette lampe mène et les autres la suivent.

```yaml
type: custom:govee-sync-card
entity: select.lampadaire_synchro_des_lampes
left: Lampadaire              # options de la liste (noms des lampes)
right: Lampe colonne
left_label: Sur lampadaire    # facultatif
right_label: Sur colonne
```

## Lampe colonne H6076 (Floor Lamp Basic)

Carte `custom:govee-column-card`, calquée sur l'app Govee : **Pleine** (couleur ou blanc 2200–6500 K pour toute la lampe), **Sous-section** (les 7 segments, 1 en bas : sélection, couleur, luminosité, dégradé), **Vibrant** (jusqu'à 7 couleurs étalées en dégradé du bas vers le haut), **Scènes** et **Musique** (cloud, facultatif), et des ambiances (Blanc chaud, Lecture, Coucher de soleil, Océan, Aurore, Noël, Cinéma).

```yaml
type: custom:govee-column-card
local: light.lampe_colonne        # entrée Govee Uplighter (local) de modèle H6076
entity: light.floor_lamp_basic    # facultatif : intégration Govee cloud (scènes, musique)
presets:                          # facultatif : kelvin, rgb, ou colors (du bas vers le haut) + gradient
  - name: Noël
    icon: mdi:pine-tree
    colors: [[255, 0, 0], [0, 200, 0]]
    gradient: false
    brightness: 80
```

## Lampes du salon (les deux lampes sur un écran)

Carte `custom:govee-salon-card`, pensée pour une tablette murale (Echo Show 8, 960 × 600) : en haut une colonne par lampe (marche, luminosité, blanc ; zones Wave / Couronne / Bas pour le H60B0 ; boutons « Couleur » qui ouvrent la fenêtre de Home Assistant avec la roue chromatique, une par zone colorable du lampadaire), en bas la Synchro à 3 positions et les ambiances (scripts).

```yaml
type: custom:govee-salon-card
lampadaire: light.lampadaire              # H60B0 (Govee Uplighter local)
colonne: light.lampe_colonne              # H6076
sync: select.lampadaire_synchro_des_lampes
lampadaire_advanced: /echo-show/lampe     # facultatif : bouton vers les réglages complets
colonne_advanced: /echo-show/colonne
scenes:                                   # facultatif : boutons d'ambiance
  - { name: Soirée, icon: mdi:glass-wine, script: script.salon_soiree }
```
