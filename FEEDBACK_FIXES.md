# Dark Marine CMS — Feedback Fixes

Retours de Marwane (29/03/2026). Priorisés par impact.

---

## 1. Duck Formation (remplace line-abreast)

**Quoi :** La formation de base n'est pas "line-abreast" (côte à côte) mais "duck" — un V/chevron comme un vol de canards. Le mothership est en pointe, les 4 DM derrière en V.

**Disposition :**
```
         MS
        / \
     DM1   DM2
      /     \
   DM3     DM4
```

**Contraintes :**
- 150m minimum entre chaque vessel
- Les vessels ne sont jamais les uns derrière les autres en ligne droite
- Remplace `line-abreast` partout (JSON, wizard, formations disponibles)

**Fichiers impactés :**
- `public/data/vessel-physics.json` — remplacer offsets `line-abreast` par `duck`
- `public/data/mission-plan.json` — remplacer `"formation": "line-abreast"` par `"formation": "duck"`
- `src/core/types/index.ts` — `FormationType` : remplacer `"line-abreast"` par `"duck"`
- `src/modules/mission/MissionWizard.tsx` — FORMATIONS array : remplacer label
- `src/modules/mission/MissionPanel.tsx` — FORMATION_BADGES

**Offsets duck (150m min, V shape) :**
```json
"duck": {
  "offsets": [
    { "x": -120, "y": -150 },
    { "x": 120, "y": -150 },
    { "x": -240, "y": -300 },
    { "x": 240, "y": -300 }
  ],
  "transitionSpeed": 0.02
}
```

---

## 2. Terrain 3D (Cesium World Terrain)

**Quoi :** Activer le terrain 3D de Cesium pour voir le relief côtier et les îles autour du détroit d'Ormuz. Token Cesium Ion déjà dans `.env`.

**Fichiers impactés :**
- `src/cesium/CesiumGlobe.tsx` — dans `setupDarkScene`, activer le terrain :
  ```typescript
  viewer.terrainProvider = await Cesium.CesiumTerrainProvider.fromIonAssetId(1);
  // ou
  viewer.scene.setTerrain(Cesium.Terrain.fromWorldTerrain());
  ```

**Note :** Le terrain peut rendre le globe plus lent. Tester les performances.

---

## 3. Bathymétrie (profondeur marine)

**Quoi :** Overlay coloré montrant la profondeur du fond marin. Le détroit d'Ormuz a des profondeurs de 30-100m intéressantes visuellement.

**Options :**
- Cesium Ion a un asset de bathymétrie (si disponible)
- Sinon : overlay d'image custom (GEBCO data → image → ImageryLayer)
- Solution simple : un overlay WMS de type NOAA ou EMODnet

**Fichiers impactés :**
- `src/cesium/CesiumGlobe.tsx` — ajouter un `ImageryLayer` bathymétrique

**Priorité :** Basse — cosmétique, à faire après les fixes fonctionnels.

---

## Résumé des priorités

| # | Fix | Effort | Impact |
|---|-----|--------|--------|
| 1 | Duck formation | 30min | Élevé — formation de base incorrecte |
| 2 | Terrain 3D | 15min | Élevé — visuellement impressionnant |
| 3 | Bathymétrie | 1-2h | Moyen — cosmétique |
