import { type FormEvent, useEffect, useMemo, useState } from 'react';
import {
  DoorOpen,
  Download,
  Hammer,
  MapPin,
  MessageSquarePlus,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { NamedActorRecord } from '../sim/contentRegistry';
import {
  removeStudioActor,
  removeStudioInteractable,
  removeStudioLocation,
  removeStudioOpeningClause,
  removeStudioRumor,
  serializeStudioPackJson,
  upsertStudioActor,
  upsertStudioInteractable,
  upsertStudioLocation,
  upsertStudioOpeningClause,
  upsertStudioRumor,
  type StudioAmbientRumor,
  type StudioOpeningClause,
} from '../sim/creationStudio';
import type {
  InteractableDefinition,
  LocationDefinition,
} from '../sim/types';
import { useGameStore } from '../store/gameStore';

type StudioTab = 'actors' | 'locations' | 'portals' | 'dialogue' | 'rumors';

function slugifyId(raw: string, prefix: string): string {
  const clean = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return clean || `${prefix}_${Date.now().toString(36)}`;
}

export function CreationStudioModal() {
  const {
    creationStudioOpen,
    creationStudioPack,
    language,
    closeCreationStudio,
    saveCreationStudioPack,
    importCreationStudioJson,
    loadSampleCreationStudioPack,
    resetCreationStudioPack,
  } = useGameStore();

  const [activeTab, setActiveTab] = useState<StudioTab>('actors');
  const [jsonDrawerOpen, setJsonDrawerOpen] = useState(false);
  const [jsonBuffer, setJsonBuffer] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);

  // Character form state
  const [actorId, setActorId] = useState('');
  const [actorNameAr, setActorNameAr] = useState('');
  const [actorNameEn, setActorNameEn] = useState('');
  const [actorDescAr, setActorDescAr] = useState('');
  const [actorDescEn, setActorDescEn] = useState('');
  const [actorRoleAr, setActorRoleAr] = useState('');
  const [actorRoleEn, setActorRoleEn] = useState('');
  const [actorArchetype, setActorArchetype] =
    useState<NamedActorRecord['appearance']['archetype']>('effendi');
  const [actorVoice, setActorVoice] = useState('default_cairo');
  const [actorRomance, setActorRomance] = useState(true);
  const [actorLocation, setActorLocation] = useState('street');
  const [actorPosX, setActorPosX] = useState('2.5');
  const [actorPosZ, setActorPosZ] = useState('-0.6');
  const [actorRadius, setActorRadius] = useState('2.1');

  // Location / Venue form state
  const [locId, setLocId] = useState('');
  const [locNameAr, setLocNameAr] = useState('');
  const [locNameEn, setLocNameEn] = useState('');
  const [locKind, setLocKind] = useState<'regular' | 'barber' | 'tailor'>('tailor');
  const [locHostAr, setLocHostAr] = useState('الأسطى محمود');
  const [locHostEn, setLocHostEn] = useState('Usta Mahmoud');
  const [locAutoPortal, setLocAutoPortal] = useState(true);
  const [locPortalHost, setLocPortalHost] = useState<'street' | 'hara_alley'>('street');
  const [locPortalX, setLocPortalX] = useState('6.8');

  // Portal form state
  const [portalId, setPortalId] = useState('');
  const [portalFrom, setPortalFrom] = useState('street');
  const [portalTarget, setPortalTarget] = useState('venue_soliman_atelier');
  const [portalLabelAr, setPortalLabelAr] = useState('');
  const [portalLabelEn, setPortalLabelEn] = useState('');
  const [portalX, setPortalX] = useState('5.5');
  const [portalZ, setPortalZ] = useState('-2.5');

  // Dialogue opening clause form state
  const [clauseId, setClauseId] = useState('');
  const [clauseVoice, setClauseVoice] = useState('any');
  const [clauseExpression, setClauseExpression] =
    useState<NonNullable<StudioOpeningClause['expression']>>('smile_warm');
  const [clauseWeight, setClauseWeight] = useState('3.5');
  const [clauseAr, setClauseAr] = useState('');
  const [clauseEn, setClauseEn] = useState('');

  // Rumor form state
  const [rumorId, setRumorId] = useState('');
  const [rumorTopic, setRumorTopic] = useState('cairo_gossip');
  const [rumorHolders, setRumorHolders] = useState('layla_mansour,farid_shawky');
  const [rumorHeat, setRumorHeat] = useState('75');
  const [rumorAr, setRumorAr] = useState('');
  const [rumorEn, setRumorEn] = useState('');

  useEffect(() => {
    if (!creationStudioOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeCreationStudio();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [creationStudioOpen, closeCreationStudio]);

  const exportedJson = useMemo(
    () => serializeStudioPackJson(creationStudioPack),
    [creationStudioPack]
  );

  if (!creationStudioOpen) return null;

  const isAr = language === 'ar';

  const handleAddActor = (e: FormEvent) => {
    e.preventDefault();
    const id = slugifyId(actorId || actorNameEn || actorNameAr, 'studio_npc');
    const nameAr = actorNameAr.trim() || id;
    const nameEn = actorNameEn.trim() || id;
    const x = Number.isFinite(Number(actorPosX)) ? Number(actorPosX) : 2.5;
    const z = Number.isFinite(Number(actorPosZ)) ? Number(actorPosZ) : -0.6;
    const interactionRadius = Math.max(
      1.2,
      Number.isFinite(Number(actorRadius)) ? Number(actorRadius) : 2.1
    );

    const scheduleSlot = {
      location: actorLocation.trim() || 'street',
      position: { x, z },
      interactionRadius,
      activity: 'studio_routine',
    };

    const nextActor: NamedActorRecord = {
      id,
      tier: 'secondary',
      formalName: { ar: nameAr, en: nameEn },
      dialogueVoice: actorVoice.trim() || 'default_cairo',
      romanceEligible: actorRomance,
      serviceOfferings: [],
      weeklySchedule: [],
      introSelfFlags: [`met_${id}`],
      appearance: {
        archetype: actorArchetype,
        headVariant: actorArchetype.startsWith('lady') ? 'bob_wavy_1947' : 'classic_part',
        bodyVariant: actorArchetype === 'baladi' ? 'galabeya_cotton' : 'suit_linen_1947',
        hatVariant:
          actorArchetype === 'effendi'
            ? 'tarboush'
            : actorArchetype === 'baladi'
              ? 'galabeya_cap'
              : actorArchetype === 'lady_traditional'
                ? 'headscarf'
                : 'none',
        paletteHint: 'cairo_1947',
      },
      identity: {
        observableDescriptor: {
          ar: actorDescAr.trim() || nameAr,
          en: actorDescEn.trim() || nameEn,
        },
        knownFullLabel: { ar: nameAr, en: nameEn },
        roleLabel: {
          ar: actorRoleAr.trim() || 'من سكان القاهرة',
          en: actorRoleEn.trim() || 'Cairo Resident',
        },
      },
      knowledgeProfile: {
        homeDistrict: 'downtown',
        workDistrict: 'downtown',
        familiarDistricts: ['downtown', 'sayyeda_zeinab'],
        knownTransitPlaces: ['opera_square'],
        knownLocalPlaces: ['street'],
      },
      components: {},
      schedule: {
        morning: scheduleSlot,
        commute: scheduleSlot,
        work: scheduleSlot,
        evening: scheduleSlot,
        night: scheduleSlot,
      },
    };

    saveCreationStudioPack(upsertStudioActor(creationStudioPack, nextActor));
    setActorId('');
    setActorNameAr('');
    setActorNameEn('');
    setActorDescAr('');
    setActorDescEn('');
    setActorRoleAr('');
    setActorRoleEn('');
  };

  const handleAddLocation = (e: FormEvent) => {
    e.preventDefault();
    const id = slugifyId(
      locId || locNameEn || locNameAr,
      locKind === 'regular' ? 'studio_loc' : 'venue_studio'
    );
    const nameAr = locNameAr.trim() || id;
    const nameEn = locNameEn.trim() || id;

    const nextLocation: LocationDefinition = {
      id,
      name: { ar: nameAr, en: nameEn },
      isExterior: false,
      canFurnish: locKind === 'regular',
      spawnPosition: { x: 0, z: -2.0 },
      returnPositions: { '*': { x: 0, z: -2.0 } },
      venueProfile:
        locKind === 'regular'
          ? undefined
          : {
              kind: locKind,
              hostName: {
                ar: locHostAr.trim() || 'الأسطى',
                en: locHostEn.trim() || 'Master Host',
              },
              hostVariant: locKind === 'barber' ? 'bawab' : 'abdo',
              wallTone: locKind === 'barber' ? '#d8e3df' : '#e8dcc8',
              accentTone: locKind === 'barber' ? '#33665c' : '#7e3038',
            },
    };

    let nextPack = upsertStudioLocation(creationStudioPack, nextLocation);

    if (locAutoPortal) {
      const px = Number.isFinite(Number(locPortalX)) ? Number(locPortalX) : 6.8;
      const enterPortal: InteractableDefinition = {
        id: `door_to_${id}`,
        location: locPortalHost,
        kind: 'door',
        position: { x: px, z: -2.6 },
        interactionRadius: 1.9,
        supportedChannels: ['in_person'],
        action: { type: 'portal', targetLocation: id },
        iconKey: locKind === 'barber' ? 'scissors' : 'store',
        label: { ar: `ادخل ${nameAr}`, en: `Enter ${nameEn}` },
      };
      const exitPortal: InteractableDefinition = {
        id: `door_${id}_exit`,
        location: id,
        kind: 'door',
        position: { x: 0, z: -2.6 },
        interactionRadius: 1.8,
        supportedChannels: ['in_person'],
        action: { type: 'portal', targetLocation: locPortalHost },
        iconKey: 'footprints',
        label: { ar: 'اخرج إلى الشارع', en: 'Step back outside' },
      };
      nextPack = upsertStudioInteractable(nextPack, enterPortal);
      nextPack = upsertStudioInteractable(nextPack, exitPortal);

      if (locKind !== 'regular') {
        const counter: InteractableDefinition = {
          id: `counter_${id}`,
          location: id,
          kind: 'shop',
          position: { x: 0, z: 1.3 },
          interactionRadius: 2.2,
          supportedChannels: ['in_person'],
          action: { type: 'open_modal', modal: 'barber_salon', venueId: id },
          iconKey: locKind === 'barber' ? 'scissors' : 'shopping_bag',
          label: {
            ar: locKind === 'barber' ? 'اجلس على كرسي الحلاقة' : 'استعرض التشكيلة',
            en: locKind === 'barber' ? 'Sit in the Barber Chair' : 'Browse Tailor Collection',
          },
        };
        nextPack = upsertStudioInteractable(nextPack, counter);
      }
    }

    saveCreationStudioPack(nextPack);
    setLocId('');
    setLocNameAr('');
    setLocNameEn('');
  };

  const handleAddPortal = (e: FormEvent) => {
    e.preventDefault();
    const id = slugifyId(portalId || `door_${portalFrom}_to_${portalTarget}`, 'door');
    const x = Number.isFinite(Number(portalX)) ? Number(portalX) : 5.5;
    const z = Number.isFinite(Number(portalZ)) ? Number(portalZ) : -2.5;
    const nextPortal: InteractableDefinition = {
      id,
      location: portalFrom.trim() || 'street',
      kind: 'door',
      position: { x, z },
      interactionRadius: 1.9,
      supportedChannels: ['in_person'],
      action: { type: 'portal', targetLocation: portalTarget.trim() || 'street' },
      iconKey: 'building',
      label: {
        ar: portalLabelAr.trim() || `انتقل إلى ${portalTarget}`,
        en: portalLabelEn.trim() || `Go to ${portalTarget}`,
      },
    };
    saveCreationStudioPack(upsertStudioInteractable(creationStudioPack, nextPortal));
    setPortalId('');
    setPortalLabelAr('');
    setPortalLabelEn('');
  };

  const handleAddClause = (e: FormEvent) => {
    e.preventDefault();
    if (!clauseAr.trim() && !clauseEn.trim()) return;
    const id = slugifyId(clauseId || 'studio_open', 'studio_open');
    const weight = Math.max(
      0.5,
      Number.isFinite(Number(clauseWeight)) ? Number(clauseWeight) : 3.5
    );
    const nextClause: StudioOpeningClause = {
      id,
      voices: clauseVoice
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean),
      weight,
      expression: clauseExpression,
      text: {
        ar: clauseAr.trim() || clauseEn.trim(),
        en: clauseEn.trim() || clauseAr.trim(),
      },
    };
    if (nextClause.voices.length === 0) nextClause.voices = ['any'];
    saveCreationStudioPack(upsertStudioOpeningClause(creationStudioPack, nextClause));
    setClauseId('');
    setClauseAr('');
    setClauseEn('');
  };

  const handleAddRumor = (e: FormEvent) => {
    e.preventDefault();
    if (!rumorAr.trim() && !rumorEn.trim()) return;
    const id = slugifyId(rumorId || 'studio_rumor', 'studio_rumor');
    const heat = Math.max(
      0,
      Math.min(100, Number.isFinite(Number(rumorHeat)) ? Number(rumorHeat) : 75)
    );
    const holders = rumorHolders
      .split(',')
      .map((h) => h.trim())
      .filter(Boolean);
    const nextRumor: StudioAmbientRumor = {
      id,
      topic: rumorTopic.trim() || 'cairo_gossip',
      subjectId: holders[0] ?? 'street',
      initialHolders: holders.length > 0 ? holders : ['layla_mansour'],
      heat,
      tags: ['studio', rumorTopic.trim() || 'cairo_gossip'],
      text: {
        ar: rumorAr.trim() || rumorEn.trim(),
        en: rumorEn.trim() || rumorAr.trim(),
      },
    };
    saveCreationStudioPack(upsertStudioRumor(creationStudioPack, nextRumor));
    setRumorId('');
    setRumorAr('');
    setRumorEn('');
  };

  const handleOpenJsonDrawer = () => {
    setJsonBuffer(exportedJson);
    setJsonError(null);
    setJsonDrawerOpen((prev) => !prev);
  };

  const handleApplyJson = () => {
    const res = importCreationStudioJson(jsonBuffer);
    if (!res.ok) {
      setJsonError(res.error ?? 'Invalid JSON');
      return;
    }
    setJsonError(null);
    setJsonDrawerOpen(false);
  };

  const handleDownloadJson = () => {
    const blob = new Blob([exportedJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${creationStudioPack.modId || 'tram47_studio_pack'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isAr ? 'استوديو البناء — القاهرة ١٩٤٧' : 'Creation Studio — 1947 Cairo'}
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <div className="studio-modal">
        <header className="modal-header studio-header">
          <div className="studio-title-group">
            <Hammer size={20} />
            <div>
              <h2 className="modal-title">
                {isAr ? 'استوديو البناء (Creation Studio)' : 'Creation Studio'}
              </h2>
              <p className="studio-subtitle">
                {isAr
                  ? 'أضف شخصيات، محلات قابلة للدخول، أبواب، حوارات، وإشاعات وتُطبّق فوراً داخل العالم.'
                  : 'Author characters, walk-in venues, portals, dialogue clauses, and rumors live into 1947 Cairo.'}
              </p>
            </div>
          </div>

          <div className="studio-toolbar">
            <button
              type="button"
              className="btn-chip"
              onClick={loadSampleCreationStudioPack}
            >
              <Sparkles size={14} />
              <span>{isAr ? 'توسعة جروبي ١٩٤٧' : 'Load 1947 Sample'}</span>
            </button>
            <button
              type="button"
              className="btn-chip"
              onClick={handleOpenJsonDrawer}
            >
              <Upload size={14} />
              <span>{isAr ? 'استيراد / JSON' : 'Import / JSON'}</span>
            </button>
            <button
              type="button"
              className="btn-chip"
              onClick={handleDownloadJson}
            >
              <Download size={14} />
              <span>{isAr ? 'تصدير' : 'Export'}</span>
            </button>
            <button
              type="button"
              className="btn-chip"
              onClick={resetCreationStudioPack}
            >
              <RotateCcw size={14} />
              <span>{isAr ? 'إعادة ضبط' : 'Reset'}</span>
            </button>
            <button
              type="button"
              className="btn-chip"
              onClick={closeCreationStudio}
              aria-label={isAr ? 'إغلاق' : 'Close'}
            >
              <X size={15} />
            </button>
          </div>
        </header>

        <nav className="salon-tabs studio-tabs" aria-label="Creation Studio sections">
          <button
            type="button"
            className={`salon-tab-btn ${activeTab === 'actors' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('actors')}
          >
            <Users size={15} />
            <span>
              {isAr ? 'الشخصيات' : 'Characters'} ({creationStudioPack.namedActors.length})
            </span>
          </button>
          <button
            type="button"
            className={`salon-tab-btn ${activeTab === 'locations' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('locations')}
          >
            <MapPin size={15} />
            <span>
              {isAr ? 'الأماكن والمحلات' : 'Locations & Venues'} ({creationStudioPack.locations.length})
            </span>
          </button>
          <button
            type="button"
            className={`salon-tab-btn ${activeTab === 'portals' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('portals')}
          >
            <DoorOpen size={15} />
            <span>
              {isAr ? 'الأبواب والمداخل' : 'Portals'} ({creationStudioPack.interactables.length})
            </span>
          </button>
          <button
            type="button"
            className={`salon-tab-btn ${activeTab === 'dialogue' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('dialogue')}
          >
            <MessageSquarePlus size={15} />
            <span>
              {isAr ? 'جُمل الحوار' : 'Dialogue'} ({creationStudioPack.openings.length})
            </span>
          </button>
          <button
            type="button"
            className={`salon-tab-btn ${activeTab === 'rumors' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('rumors')}
          >
            <Sparkles size={15} />
            <span>
              {isAr ? 'الإشاعات' : 'Rumors'} ({creationStudioPack.ambientRumors.length})
            </span>
          </button>
        </nav>

        <div className="studio-body">
          {jsonDrawerOpen && (
            <section className="studio-json-panel">
              <div className="studio-json-head">
                <strong>
                  {isAr ? 'حزمة Creation Studio بصيغة JSON' : 'Creation Studio JSON Pack'}
                </strong>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={handleApplyJson}
                >
                  {isAr ? 'تطبيق واستيراد JSON' : 'Apply & Import JSON'}
                </button>
              </div>
              <textarea
                className="studio-textarea"
                rows={8}
                dir="ltr"
                value={jsonBuffer}
                onChange={(e) => setJsonBuffer(e.target.value)}
              />
              {jsonError && <p className="studio-error">{jsonError}</p>}
            </section>
          )}

          {activeTab === 'actors' && (
            <div className="studio-split">
              <form className="studio-form" onSubmit={handleAddActor}>
                <h3>{isAr ? 'إضافة شخصية جديدة' : 'Add New Character'}</h3>
                <div className="studio-grid-2">
                  <label className="studio-field">
                    <span>{isAr ? 'المعرّف (ID)' : 'Actor ID'}</span>
                    <input
                      value={actorId}
                      onChange={(e) => setActorId(e.target.value)}
                      placeholder="studio_npc_hassan"
                    />
                  </label>
                  <label className="studio-field">
                    <span>{isAr ? 'الطراز (Archetype)' : 'Archetype'}</span>
                    <select
                      value={actorArchetype}
                      onChange={(e) =>
                        setActorArchetype(
                          e.target.value as NamedActorRecord['appearance']['archetype']
                        )
                      }
                    >
                      <option value="effendi">Effendi (أفندي)</option>
                      <option value="lady_modern">Modern Lady (سيدة عصرية)</option>
                      <option value="lady_traditional">Traditional Lady (سيدة تقليدية)</option>
                      <option value="baladi">Baladi (ابن بلد)</option>
                      <option value="worker">Worker (عامل)</option>
                    </select>
                  </label>
                  <label className="studio-field">
                    <span>{isAr ? 'الاسم بالعربية' : 'Arabic Name'}</span>
                    <input
                      required
                      value={actorNameAr}
                      onChange={(e) => setActorNameAr(e.target.value)}
                      placeholder="نادية هانم"
                    />
                  </label>
                  <label className="studio-field">
                    <span>{isAr ? 'الاسم بالإنجليزية' : 'English Name'}</span>
                    <input
                      required
                      value={actorNameEn}
                      onChange={(e) => setActorNameEn(e.target.value)}
                      placeholder="Nadia Hanem"
                    />
                  </label>
                  <label className="studio-field">
                    <span>{isAr ? 'الوصف الظاهري (عربي)' : 'Observable Descriptor (AR)'}</span>
                    <input
                      value={actorDescAr}
                      onChange={(e) => setActorDescAr(e.target.value)}
                      placeholder="سيدة أنيقة بفستان زمردي"
                    />
                  </label>
                  <label className="studio-field">
                    <span>{isAr ? 'الوصف الظاهري (إنجليزي)' : 'Observable Descriptor (EN)'}</span>
                    <input
                      value={actorDescEn}
                      onChange={(e) => setActorDescEn(e.target.value)}
                      placeholder="Lady in an emerald dress"
                    />
                  </label>
                  <label className="studio-field">
                    <span>{isAr ? 'الدور (عربي)' : 'Role (AR)'}</span>
                    <input
                      value={actorRoleAr}
                      onChange={(e) => setActorRoleAr(e.target.value)}
                      placeholder="ناقدة موسيقية"
                    />
                  </label>
                  <label className="studio-field">
                    <span>{isAr ? 'الدور (إنجليزي)' : 'Role (EN)'}</span>
                    <input
                      value={actorRoleEn}
                      onChange={(e) => setActorRoleEn(e.target.value)}
                      placeholder="Music Critic"
                    />
                  </label>
                  <label className="studio-field">
                    <span>{isAr ? 'نبرة الحوار (Voice)' : 'Dialogue Voice'}</span>
                    <input
                      value={actorVoice}
                      onChange={(e) => setActorVoice(e.target.value)}
                      placeholder="literary_salon"
                    />
                  </label>
                  <label className="studio-field">
                    <span>{isAr ? 'المكان' : 'Location ID'}</span>
                    <input
                      value={actorLocation}
                      onChange={(e) => setActorLocation(e.target.value)}
                      placeholder="street"
                    />
                  </label>
                  <label className="studio-field">
                    <span>X</span>
                    <input
                      type="number"
                      step="0.1"
                      value={actorPosX}
                      onChange={(e) => setActorPosX(e.target.value)}
                    />
                  </label>
                  <label className="studio-field">
                    <span>Z</span>
                    <input
                      type="number"
                      step="0.1"
                      value={actorPosZ}
                      onChange={(e) => setActorPosZ(e.target.value)}
                    />
                  </label>
                  <label className="studio-field">
                    <span>{isAr ? 'نطاق التفاعل (متر)' : 'Interaction Radius (m)'}</span>
                    <input
                      type="number"
                      step="0.1"
                      min="1.2"
                      value={actorRadius}
                      onChange={(e) => setActorRadius(e.target.value)}
                    />
                  </label>
                  <label className="studio-checkbox">
                    <input
                      type="checkbox"
                      checked={actorRomance}
                      onChange={(e) => setActorRomance(e.target.checked)}
                    />
                    <span>{isAr ? 'متاح لقصة الإعجاب (Crush)' : 'Romance / Crush Eligible'}</span>
                  </label>
                </div>
                <button type="submit" className="btn-primary">
                  <Plus size={15} />
                  <span>{isAr ? 'حفظ الشخصية وتفعيلها' : 'Save & Spawn Character'}</span>
                </button>
              </form>

              <div className="studio-list">
                <h3>{isAr ? 'الشخصيات المضافة' : 'Custom Characters'}</h3>
                {creationStudioPack.namedActors.length === 0 ? (
                  <p className="studio-empty">
                    {isAr
                      ? 'لا توجد شخصيات مضافة بعد. أضف شخصية أو حمّل توسعة جروبي ١٩٤٧.'
                      : 'No custom characters yet. Create one or load the 1947 sample pack.'}
                  </p>
                ) : (
                  creationStudioPack.namedActors.map((actor) => (
                    <div key={actor.id} className="studio-item-card">
                      <div>
                        <strong>{actor.formalName?.[language] ?? actor.id}</strong>
                        <p>
                          <code>{actor.id}</code> · {actor.appearance.archetype} ·{' '}
                          {actor.schedule?.morning?.location ?? 'street'}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn-chip"
                        onClick={() =>
                          saveCreationStudioPack(
                            removeStudioActor(creationStudioPack, actor.id)
                          )
                        }
                        aria-label={`Remove ${actor.id}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'locations' && (
            <div className="studio-split">
              <form className="studio-form" onSubmit={handleAddLocation}>
                <h3>{isAr ? 'إضافة مكان أو محل قابل للدخول' : 'Add Location or Walk-In Venue'}</h3>
                <div className="studio-grid-2">
                  <label className="studio-field">
                    <span>{isAr ? 'المعرّف (ID)' : 'Location ID'}</span>
                    <input
                      value={locId}
                      onChange={(e) => setLocId(e.target.value)}
                      placeholder="venue_soliman_atelier"
                    />
                  </label>
                  <label className="studio-field">
                    <span>{isAr ? 'نوع المكان' : 'Venue Type'}</span>
                    <select
                      value={locKind}
                      onChange={(e) =>
                        setLocKind(e.target.value as 'regular' | 'barber' | 'tailor')
                      }
                    >
                      <option value="tailor">{isAr ? 'محل ترزي (Tailor)' : 'Walk-In Tailor Shop'}</option>
                      <option value="barber">{isAr ? 'صالون حلاقة (Barber)' : 'Walk-In Barbershop'}</option>
                      <option value="regular">{isAr ? 'مكان عادي' : 'Regular Interior'}</option>
                    </select>
                  </label>
                  <label className="studio-field">
                    <span>{isAr ? 'الاسم بالعربية' : 'Arabic Name'}</span>
                    <input
                      required
                      value={locNameAr}
                      onChange={(e) => setLocNameAr(e.target.value)}
                      placeholder="أتيليه سليمان باشا"
                    />
                  </label>
                  <label className="studio-field">
                    <span>{isAr ? 'الاسم بالإنجليزية' : 'English Name'}</span>
                    <input
                      required
                      value={locNameEn}
                      onChange={(e) => setLocNameEn(e.target.value)}
                      placeholder="Soliman Pasha Atelier"
                    />
                  </label>
                  {locKind !== 'regular' && (
                    <>
                      <label className="studio-field">
                        <span>{isAr ? 'صاحب المحل (عربي)' : 'Host Name (AR)'}</span>
                        <input
                          value={locHostAr}
                          onChange={(e) => setLocHostAr(e.target.value)}
                        />
                      </label>
                      <label className="studio-field">
                        <span>{isAr ? 'صاحب المحل (إنجليزي)' : 'Host Name (EN)'}</span>
                        <input
                          value={locHostEn}
                          onChange={(e) => setLocHostEn(e.target.value)}
                        />
                      </label>
                    </>
                  )}
                  <label className="studio-checkbox">
                    <input
                      type="checkbox"
                      checked={locAutoPortal}
                      onChange={(e) => setLocAutoPortal(e.target.checked)}
                    />
                    <span>{isAr ? 'إنشاء باب دخول وخروج تلقائياً' : 'Auto-create street portal & exit'}</span>
                  </label>
                  {locAutoPortal && (
                    <>
                      <label className="studio-field">
                        <span>{isAr ? 'موقع الباب' : 'Portal Host Scene'}</span>
                        <select
                          value={locPortalHost}
                          onChange={(e) =>
                            setLocPortalHost(e.target.value as 'street' | 'hara_alley')
                          }
                        >
                          <option value="street">street (الشارع الرئيسي)</option>
                          <option value="hara_alley">hara_alley (الحارة)</option>
                        </select>
                      </label>
                      <label className="studio-field">
                        <span>{isAr ? 'إحداثي X للباب' : 'Door Position X'}</span>
                        <input
                          type="number"
                          step="0.2"
                          value={locPortalX}
                          onChange={(e) => setLocPortalX(e.target.value)}
                        />
                      </label>
                    </>
                  )}
                </div>
                <button type="submit" className="btn-primary">
                  <Plus size={15} />
                  <span>{isAr ? 'حفظ المكان وتفعيله' : 'Save & Build Venue'}</span>
                </button>
              </form>

              <div className="studio-list">
                <h3>{isAr ? 'الأماكن المضافة' : 'Custom Locations'}</h3>
                {creationStudioPack.locations.length === 0 ? (
                  <p className="studio-empty">
                    {isAr ? 'لا توجد أماكن مضافة بعد.' : 'No custom locations yet.'}
                  </p>
                ) : (
                  creationStudioPack.locations.map((loc) => (
                    <div key={loc.id} className="studio-item-card">
                      <div>
                        <strong>{loc.name[language]}</strong>
                        <p>
                          <code>{loc.id}</code> · {loc.venueProfile?.kind ?? 'interior'}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn-chip"
                        onClick={() =>
                          saveCreationStudioPack(
                            removeStudioLocation(creationStudioPack, loc.id)
                          )
                        }
                        aria-label={`Remove ${loc.id}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'portals' && (
            <div className="studio-split">
              <form className="studio-form" onSubmit={handleAddPortal}>
                <h3>{isAr ? 'إضافة باب / بوابة انتقال' : 'Add Portal / Door'}</h3>
                <div className="studio-grid-2">
                  <label className="studio-field">
                    <span>{isAr ? 'المعرّف (ID)' : 'Portal ID'}</span>
                    <input
                      value={portalId}
                      onChange={(e) => setPortalId(e.target.value)}
                      placeholder="door_custom_cafe"
                    />
                  </label>
                  <label className="studio-field">
                    <span>{isAr ? 'من مكان (Location)' : 'From Location'}</span>
                    <input
                      value={portalFrom}
                      onChange={(e) => setPortalFrom(e.target.value)}
                      placeholder="street"
                    />
                  </label>
                  <label className="studio-field">
                    <span>{isAr ? 'إلى مكان (Target)' : 'Target Location'}</span>
                    <input
                      value={portalTarget}
                      onChange={(e) => setPortalTarget(e.target.value)}
                      placeholder="venue_soliman_atelier"
                    />
                  </label>
                  <label className="studio-field">
                    <span>X</span>
                    <input
                      type="number"
                      step="0.2"
                      value={portalX}
                      onChange={(e) => setPortalX(e.target.value)}
                    />
                  </label>
                  <label className="studio-field">
                    <span>Z</span>
                    <input
                      type="number"
                      step="0.2"
                      value={portalZ}
                      onChange={(e) => setPortalZ(e.target.value)}
                    />
                  </label>
                  <label className="studio-field">
                    <span>{isAr ? 'عنوان الزر (عربي)' : 'Prompt Label (AR)'}</span>
                    <input
                      value={portalLabelAr}
                      onChange={(e) => setPortalLabelAr(e.target.value)}
                      placeholder="ادخل المحل"
                    />
                  </label>
                  <label className="studio-field">
                    <span>{isAr ? 'عنوان الزر (إنجليزي)' : 'Prompt Label (EN)'}</span>
                    <input
                      value={portalLabelEn}
                      onChange={(e) => setPortalLabelEn(e.target.value)}
                      placeholder="Enter Shop"
                    />
                  </label>
                </div>
                <button type="submit" className="btn-primary">
                  <Plus size={15} />
                  <span>{isAr ? 'إضافة الباب' : 'Save Portal'}</span>
                </button>
              </form>

              <div className="studio-list">
                <h3>{isAr ? 'الأبواب والتفاعلات المضافة' : 'Custom Portals & Interactables'}</h3>
                {creationStudioPack.interactables.length === 0 ? (
                  <p className="studio-empty">
                    {isAr ? 'لا توجد أبواب مضافة بعد.' : 'No custom portals yet.'}
                  </p>
                ) : (
                  creationStudioPack.interactables.map((item) => (
                    <div key={item.id} className="studio-item-card">
                      <div>
                        <strong>{item.label?.[language] ?? item.id}</strong>
                        <p>
                          <code>{item.id}</code> · {item.location} ({item.position.x}, {item.position.z})
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn-chip"
                        onClick={() =>
                          saveCreationStudioPack(
                            removeStudioInteractable(creationStudioPack, item.id)
                          )
                        }
                        aria-label={`Remove ${item.id}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'dialogue' && (
            <div className="studio-split">
              <form className="studio-form" onSubmit={handleAddClause}>
                <h3>{isAr ? 'إضافة جملة افتتاحية للحوار التوليدي' : 'Add Composable Dialogue Opening'}</h3>
                <div className="studio-grid-2">
                  <label className="studio-field">
                    <span>{isAr ? 'المعرّف (ID)' : 'Clause ID'}</span>
                    <input
                      value={clauseId}
                      onChange={(e) => setClauseId(e.target.value)}
                      placeholder="studio_open_tea"
                    />
                  </label>
                  <label className="studio-field">
                    <span>{isAr ? 'النبرة (Voices)' : 'Voices (comma-separated)'}</span>
                    <input
                      value={clauseVoice}
                      onChange={(e) => setClauseVoice(e.target.value)}
                      placeholder="any,literary_salon"
                    />
                  </label>
                  <label className="studio-field">
                    <span>{isAr ? 'التعبير' : 'Expression'}</span>
                    <select
                      value={clauseExpression}
                      onChange={(e) =>
                        setClauseExpression(
                          e.target.value as NonNullable<StudioOpeningClause['expression']>
                        )
                      }
                    >
                      <option value="smile_warm">smile_warm</option>
                      <option value="curious">curious</option>
                      <option value="knowing">knowing</option>
                      <option value="encouraging">encouraging</option>
                    </select>
                  </label>
                  <label className="studio-field">
                    <span>{isAr ? 'الوزن الاحتمالي' : 'Weight'}</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      value={clauseWeight}
                      onChange={(e) => setClauseWeight(e.target.value)}
                    />
                  </label>
                </div>
                <label className="studio-field">
                  <span>{isAr ? 'النص العربي (يدعم {{address}})' : 'Arabic Text (supports {{address}})'}</span>
                  <input
                    required
                    value={clauseAr}
                    onChange={(e) => setClauseAr(e.target.value)}
                    placeholder="أهلاً {{address}}، نهارك سعيد في القاهرة."
                  />
                </label>
                <label className="studio-field">
                  <span>{isAr ? 'النص الإنجليزي' : 'English Text'}</span>
                  <input
                    required
                    value={clauseEn}
                    onChange={(e) => setClauseEn(e.target.value)}
                    placeholder="Good day {{address}}, Cairo looks lively today."
                  />
                </label>
                <button type="submit" className="btn-primary">
                  <Plus size={15} />
                  <span>{isAr ? 'إضافة الجملة' : 'Save Clause'}</span>
                </button>
              </form>

              <div className="studio-list">
                <h3>{isAr ? 'جُمل الحوار المضافة' : 'Custom Dialogue Clauses'}</h3>
                {creationStudioPack.openings.length === 0 ? (
                  <p className="studio-empty">
                    {isAr ? 'لا توجد جُمل حوار مضافة بعد.' : 'No custom dialogue clauses yet.'}
                  </p>
                ) : (
                  creationStudioPack.openings.map((clause) => (
                    <div key={clause.id} className="studio-item-card">
                      <div>
                        <strong>{clause.text[language]}</strong>
                        <p>
                          <code>{clause.id}</code> · {clause.voices.join(', ')} · w={clause.weight}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn-chip"
                        onClick={() =>
                          saveCreationStudioPack(
                            removeStudioOpeningClause(creationStudioPack, clause.id)
                          )
                        }
                        aria-label={`Remove ${clause.id}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'rumors' && (
            <div className="studio-split">
              <form className="studio-form" onSubmit={handleAddRumor}>
                <h3>{isAr ? 'إضافة إشاعة جديدة في الحي' : 'Add Ambient Rumor'}</h3>
                <div className="studio-grid-2">
                  <label className="studio-field">
                    <span>{isAr ? 'المعرّف (ID)' : 'Rumor ID'}</span>
                    <input
                      value={rumorId}
                      onChange={(e) => setRumorId(e.target.value)}
                      placeholder="studio_rumor_opera"
                    />
                  </label>
                  <label className="studio-field">
                    <span>{isAr ? 'الموضوع (Topic)' : 'Topic'}</span>
                    <input
                      value={rumorTopic}
                      onChange={(e) => setRumorTopic(e.target.value)}
                      placeholder="salon_gala"
                    />
                  </label>
                  <label className="studio-field">
                    <span>{isAr ? 'الشخصيات التي تعرفها (IDs)' : 'Initial Holders (NPC IDs)'}</span>
                    <input
                      value={rumorHolders}
                      onChange={(e) => setRumorHolders(e.target.value)}
                      placeholder="layla_mansour,farid_shawky"
                    />
                  </label>
                  <label className="studio-field">
                    <span>{isAr ? 'سخونة الإشاعة (0-100)' : 'Heat (0-100)'}</span>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={rumorHeat}
                      onChange={(e) => setRumorHeat(e.target.value)}
                    />
                  </label>
                </div>
                <label className="studio-field">
                  <span>{isAr ? 'نص الإشاعة بالعربية' : 'Arabic Rumor Text'}</span>
                  <input
                    required
                    value={rumorAr}
                    onChange={(e) => setRumorAr(e.target.value)}
                    placeholder="سمعت إن فيه حفلة موسيقية جديدة في الأوبرا..."
                  />
                </label>
                <label className="studio-field">
                  <span>{isAr ? 'نص الإشاعة بالإنجليزية' : 'English Rumor Text'}</span>
                  <input
                    required
                    value={rumorEn}
                    onChange={(e) => setRumorEn(e.target.value)}
                    placeholder="Word is there is a new musical soirée at the Opera..."
                  />
                </label>
                <button type="submit" className="btn-primary">
                  <Plus size={15} />
                  <span>{isAr ? 'إضافة الإشاعة' : 'Save Rumor'}</span>
                </button>
              </form>

              <div className="studio-list">
                <h3>{isAr ? 'الإشاعات المضافة' : 'Custom Rumors'}</h3>
                {creationStudioPack.ambientRumors.length === 0 ? (
                  <p className="studio-empty">
                    {isAr ? 'لا توجد إشاعات مضافة بعد.' : 'No custom rumors yet.'}
                  </p>
                ) : (
                  creationStudioPack.ambientRumors.map((rumor) => (
                    <div key={rumor.id} className="studio-item-card">
                      <div>
                        <strong>{rumor.text[language]}</strong>
                        <p>
                          <code>{rumor.id}</code> · {rumor.topic} · heat {rumor.heat}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn-chip"
                        onClick={() =>
                          saveCreationStudioPack(
                            removeStudioRumor(creationStudioPack, rumor.id)
                          )
                        }
                        aria-label={`Remove ${rumor.id}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
