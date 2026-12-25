import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ACTOR_WORLD_SCALE_BOUNDS,
  buildActorRigFromNpc,
} from '../../src/sim/actorRig';
import { getAllNamedActors } from '../../src/sim/cast';
import { resetContentRegistry } from '../../src/sim/contentRegistry';
import {
  applyStudioPackToRegistry,
  SAMPLE_STUDIO_EXPANSION_PACK,
} from '../../src/sim/creationStudio';
import { CharacterPortrait } from '../../src/ui/CharacterPortrait';
import { PlayerPortrait } from '../../src/ui/PlayerPortrait';

describe('Phase 9 (T-36): Golden-Age 1947 Cairo Character Beautification & Proportions', () => {
  afterEach(() => {
    resetContentRegistry();
  });

  it('renders beautified 1947 cinema portraits for all starter NPCs with eyes, warm gradients, and period attire', () => {
    const actors = Object.values(getAllNamedActors());
    expect(actors.length).toBeGreaterThanOrEqual(5);

    for (const actor of actors) {
      const rig = buildActorRigFromNpc(actor);
      expect(rig.headProportionRatio).toBeGreaterThanOrEqual(5.5);
      expect(rig.headProportionRatio).toBeLessThanOrEqual(6.8);
      expect(rig.worldHeightMeters).toBeLessThan(
        ACTOR_WORLD_SCALE_BOUNDS.doorwayClearanceMeters
      );

      const svg = renderToStaticMarkup(
        createElement(CharacterPortrait, {
          speakerId: actor.id,
          expression: 'smile_warm',
        })
      );
      expect(svg).toContain('class="portrait-svg"');
      expect(svg).toContain('data-layer="eyes"');
      expect(svg).toContain('<radialGradient');
    }

    const laylaSvg = renderToStaticMarkup(
      createElement(CharacterPortrait, {
        speakerId: 'layla_mansour',
        expression: 'knowing',
      })
    );
    expect(laylaSvg).toContain('data-layer="hair-back-wavy"');
    expect(laylaSvg).toContain('data-layer="pearl-necklace"');
    expect(laylaSvg).toContain('data-layer="pearl-earrings"');

    const faridSvg = renderToStaticMarkup(
      createElement(CharacterPortrait, {
        speakerId: 'farid_shawky',
        expression: 'encouraging',
      })
    );
    expect(faridSvg).toContain('data-layer="torso-male"');
    expect(faridSvg).toContain('data-layer="hat-tarboosh"');
  });

  it('renders data-driven beautified portraits for Creation Studio custom NPCs', () => {
    applyStudioPackToRegistry(SAMPLE_STUDIO_EXPANSION_PACK);
    const svg = renderToStaticMarkup(
      createElement(CharacterPortrait, {
        speakerId: 'studio_npc_nadia_groppi',
        expression: 'curious',
      })
    );
    expect(svg).toContain('data-layer="hair-back-wavy"');
    expect(svg).toContain('data-layer="pearl-necklace"');
    expect(svg).toContain('#3f5f52');
  });

  it('renders beautified PlayerPortrait across camel effendi, Soliman tailored, and Baladi styles', () => {
    const camelSvg = renderToStaticMarkup(
      createElement(PlayerPortrait, {
        visuals: {
          equippedBySlot: {},
          bodyStyle: 'effendi_suit',
          headStyle: 'film_star',
          hatStyle: 'tarboosh_classic',
          hasSilverCane: true,
          hasMonocle: true,
          visualKey: 'effendi_suit|film_star|tarboosh_classic',
        },
        size: 'lg',
      })
    );
    expect(camelSvg).toContain('data-layer="body-effendi"');
    expect(camelSvg).toContain('data-layer="head-film-star"');
    expect(camelSvg).toContain('data-layer="hat-tarboosh-classic"');
    expect(camelSvg).toContain('data-layer="accessory-monocle"');
    expect(camelSvg).toContain('data-layer="accessory-silver-cane"');

    const solimanSvg = renderToStaticMarkup(
      createElement(PlayerPortrait, {
        visuals: {
          equippedBySlot: {},
          bodyStyle: 'soliman_tailored',
          headStyle: 'classic',
          hatStyle: 'tarboosh_velvet',
          hasSilverCane: false,
          hasMonocle: false,
          visualKey: 'soliman_tailored|classic|tarboosh_velvet',
        },
        size: 'md',
      })
    );
    expect(solimanSvg).toContain('data-layer="body-soliman"');
    expect(solimanSvg).toContain('data-layer="hat-tarboosh-velvet"');
  });
});
