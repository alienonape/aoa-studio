# Voids · NUKE ship folder (2026-10-30). Not deployed to production.
Base: live prod gp202610271020 = dpl_6JQ7uuEJjfbh9LSPpTBbQLeqE7sG (per-file sha1 match against `vercel api /v6/deployments/<id>/files`).
Build stamp: tc202611131930. Linked: alien-on-ape-studio (prj_Afb1ZnDHdss2b9SMoUBRo1Fbx8Qm).
# AoA Studio + ARMORY ship folder (2026-11-05). PREVIEW ONLY — not on production.

Base: current prod Studio = Mudwater SFX build, stamp mw202611051745 (prod dpl_7w2EXo31Xjrwx39jBoMjX3s4ViG9, commit ba11ea6,
branch preview/mudwater-sfx-2026-11-05). Merged on top: branch armory-v1 (3050418: Armory v1 bunker, living arm cannon,
walk/crouch foot-slide fixes, emote wheel). Branch here: preview/armory-2026-11-05. Build stamp: ar202611052230.
Linked project: alien-on-ape-studio (prj_Afb1ZnDHdss2b9SMoUBRo1Fbx8Qm).

Merge notes
- All conflicts were ?v= cache stamps, except: js/main.js tickBody (kept mudSfxTick + armory raf/ARM.api.frame),
  layouts/a.js root (fsBtn + armBtn + emoBtn) and placement (ARMORY/EMOTE start after the FULL button; rowRight()),
  layouts/a.css (both blocks kept). js/wallet.js = prod version (Glyph + WalletConnect phone fixes), stamp only.
- assets/frens/mudwater/mudwater_packs.glb is gitignored: copied from studio_mudwater_sfx_2026-11-05 (must be present before deploy).
- preview/ (screenshots) is in .vercelignore.

Preview:  cd /workspace/alienonape/armory_ship_2026-11-05 && vercel deploy        (never --prod without the owner's yes)
Prod (ONLY after the owner says yes):  vercel --prod   from this folder. Rollback = dpl_7w2EXo31Xjrwx39jBoMjX3s4ViG9.
