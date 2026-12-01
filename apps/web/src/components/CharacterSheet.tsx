import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ABILITIES,
  ABILITY_NAMES,
  MAX_LEVEL,
  SKILLS,
  SKILL_IDS,
  SPELL_SCHOOLS,
  SPELL_SCHOOL_IDS,
  accessibleSpellLevels,
  computeSheet,
  formatModifier,
  spellAccess,
  subclassesOf,
  weaponAttack,
  type CharacterDetail,
  type CharacterExtras,
  type CompendiumItem,
  type CompendiumItemSummary,
  type CompendiumSpell,
  type CompendiumSpellSummary,
  type Currency,
  type InventoryItem,
  type SpellEntry,
  type SpellSchool,
  type Rules,
} from '@vtt4all/shared';
import { api, errorMessage } from '../lib/api';
import { newId } from '../lib/id';
import { useCompendiumLabels, useCompendiumLang } from '../lib/compendium';
import { useLoc } from '../lib/loc';
import { CompendiumSearch } from './CompendiumSearch';
import { nameOf, useRules } from '../lib/rules';
import { RichText } from './RichText';

type Tab = 'sheet' | 'inventory' | 'spells';

interface Props {
  character: CharacterDetail;
  /** El dueño edita inventario y conjuros. */
  canEdit: boolean;
  /** El dueño y el GM cambian los PV. */
  canEditHp: boolean;
  /** El GM ve todo el compendio; los jugadores, solo los conjuros de su clase y nivel. */
  showAllSpells?: boolean;
  onChange: (character: CharacterDetail) => void;
}

const COINS: (keyof Currency)[] = ['cp', 'sp', 'ep', 'gp', 'pp'];

type Translate = (key: string, options?: Record<string, unknown>) => string;

/** Texto de notas para un conjuro del compendio, en el idioma de la interfaz. */
function spellNotes(spell: CompendiumSpell, t: Translate): string {
  const components = [spell.components.v && 'V', spell.components.s && 'S', spell.components.m && `M (${spell.components.material ?? '…'})`]
    .filter(Boolean)
    .join(', ');
  const header = [
    `**${t('compendium.castingTime')}:** ${spell.castingTime}${spell.ritual ? ` (${t('compendium.ritual')})` : ''}`,
    `**${t('compendium.range')}:** ${spell.range}`,
    `**${t('compendium.components')}:** ${components}`,
    `**${t('compendium.duration')}:** ${spell.concentration ? `${t('compendium.concentration')}, ` : ''}${spell.duration}`,
  ].join('\n');
  return [header, spell.desc, spell.higherLevel ? `**${t('compendium.higherLevel')}** ${spell.higherLevel}` : '']
    .filter(Boolean)
    .join('\n\n');
}

/** Texto de notas para un objeto del compendio, en el idioma de la interfaz. */
function itemNotes(item: CompendiumItem, t: Translate, rarity: (value: string | null) => string): string {
  const lines: string[] = [];
  if (item.weapon) {
    const range = item.weapon.range ? ` · ${item.weapon.range}/${item.weapon.longRange ?? item.weapon.range} ${t('compendium.feet')}` : '';
    lines.push(`**${item.weapon.damage} ${item.weapon.damageType}**${range}${item.weapon.properties.length ? ` · ${item.weapon.properties.join(', ')}` : ''}`);
  }
  if (item.armor) {
    const dex = item.armor.addDex
      ? item.armor.dexCap !== null
        ? ` + ${t('compendium.dexShort')} (${t('compendium.max')} ${item.armor.dexCap})`
        : ` + ${t('compendium.dexShort')}`
      : '';
    const extra = [
      item.armor.strength ? `${t('compendium.strShort')} ${item.armor.strength}` : '',
      item.armor.stealthDisadvantage ? t('compendium.stealthDisadvantage') : '',
    ]
      .filter(Boolean)
      .join(' · ');
    lines.push(`**${t('sheet.ac')} ${item.armor.acBase}${dex}**${extra ? ` · ${extra}` : ''}`);
  }
  if (item.rarity) lines.push(`_${rarity(item.rarity)}${item.attunement ? `, ${item.attunement}` : ''}_`);
  if (item.desc) lines.push(item.desc);
  return lines.join('\n\n');
}

/** Hoja de personaje con pestañas. Se usa en su página y dentro de la partida. */
export function CharacterSheet({ character, canEdit, canEditHp, showAllSpells = false, onChange }: Props) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('sheet');
  const [error, setError] = useState<string | null>(null);
  const { rules } = useRules(character.data.rules);

  /** Aplica el cambio al instante y lo confirma con el servidor. */
  async function saveExtras(extras: CharacterExtras) {
    const data = { ...character.data, ...extras };
    onChange({ ...character, data, sheet: rules ? computeSheet(data, rules) : character.sheet });
    setError(null);
    try {
      onChange(await api<CharacterDetail>(`/api/characters/${character.id}/extras`, { method: 'PATCH', body: extras }));
    } catch (err) {
      setError(errorMessage(err));
      onChange(character);
    }
  }

  async function setHp(value: number) {
    const currentHp = Math.max(0, Math.min(value, character.sheet.maxHp));
    onChange({ ...character, sheet: { ...character.sheet, currentHp } });
    setError(null);
    try {
      onChange(await api<CharacterDetail>(`/api/characters/${character.id}/hp`, { method: 'PATCH', body: { currentHp } }));
    } catch (err) {
      setError(errorMessage(err));
      onChange(character);
    }
  }

  async function setLevel(level: number) {
    if (level < 1 || level > MAX_LEVEL) return;
    setError(null);
    try {
      onChange(await api<CharacterDetail>(`/api/characters/${character.id}/level`, { method: 'PATCH', body: { level } }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function setSubclass(subclassId: string | null) {
    setError(null);
    try {
      onChange(await api<CharacterDetail>(`/api/characters/${character.id}/subclass`, { method: 'PATCH', body: { subclassId } }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="sheet">
      <div className="tabs" role="tablist">
        {(['sheet', 'inventory', 'spells'] as const).map((name) => (
          <button key={name} type="button" role="tab" aria-selected={tab === name} onClick={() => setTab(name)}>
            {t(`sheet.tabs.${name}`)}
          </button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}

      {tab === 'sheet' && <SheetTab
          character={character}
          rules={rules}
          canEdit={canEdit}
          canEditHp={canEditHp}
          onHp={setHp}
          onLevel={setLevel}
          onSubclass={setSubclass}
        />}
      {tab === 'inventory' && (
        <InventoryTab
          character={character}
          canEdit={canEdit}
          onItems={(inventory) => void saveExtras({ inventory })}
          onCurrency={(currency) => void saveExtras({ currency })}
        />
      )}
      {tab === 'spells' && (
        <SpellsTab
          character={character}
          rules={rules}
          canEdit={canEdit}
          restricted={!showAllSpells}
          onSpells={(spells) => void saveExtras({ spells })}
        />
      )}
    </div>
  );
}

// ---------- Hoja ----------

function SheetTab({
  character,
  rules,
  canEdit,
  canEditHp,
  onHp,
  onLevel,
  onSubclass,
}: {
  character: CharacterDetail;
  rules: Rules | null;
  canEdit: boolean;
  canEditHp: boolean;
  onHp: (hp: number) => Promise<void>;
  onLevel: (level: number) => Promise<void>;
  onSubclass: (subclassId: string | null) => Promise<void>;
}) {
  const { t } = useTranslation();
  const loc = useLoc();
  const { sheet, data } = character;
  const background = rules?.backgrounds[data.backgroundId];
  const cls = rules?.classes[data.classId];
  const subclass = data.subclassId ? rules?.subclasses[data.subclassId] : undefined;
  const subclassLevel = cls?.subclassLevel ?? 3;
  // Rasgos de clase y subclase alcanzados, en orden de nivel.
  const features = [...(cls?.features ?? []), ...(subclass?.features ?? [])]
    .filter((feature) => feature.level <= sheet.level)
    .sort((a, b) => a.level - b.level);

  return (
    <>
      <div className="stat-row">
        <div className="stat">
          <span>{t('sheet.level')}</span>
          <div className="stepper">
            {canEdit && (
              <button type="button" disabled={sheet.level <= 1} onClick={() => void onLevel(sheet.level - 1)} aria-label={t('sheet.levelDown')}>
                −
              </button>
            )}
            <strong>{sheet.level}</strong>
            {canEdit && (
              <button
                type="button"
                disabled={sheet.level >= MAX_LEVEL}
                onClick={() => void onLevel(sheet.level + 1)}
                aria-label={t('sheet.levelUp')}
              >
                +
              </button>
            )}
          </div>
        </div>
        <div className="stat stat--hp">
          <span>{t('sheet.hp')}</span>
          <div className="stepper">
            {canEditHp && (
              <button type="button" onClick={() => void onHp(sheet.currentHp - 1)} aria-label={t('sheet.damage')}>
                −
              </button>
            )}
            <strong>
              {sheet.currentHp}/{sheet.maxHp}
            </strong>
            {canEditHp && (
              <button type="button" onClick={() => void onHp(sheet.currentHp + 1)} aria-label={t('sheet.heal')}>
                +
              </button>
            )}
          </div>
        </div>
        <div className="stat">
          <span>{t('sheet.ac')}</span>
          <strong>{sheet.armorClass}</strong>
        </div>
        <div className="stat">
          <span>{t('sheet.initiative')}</span>
          <strong>{formatModifier(sheet.initiative)}</strong>
        </div>
        <div className="stat">
          <span>{t('sheet.speed')}</span>
          <strong>{sheet.speed}</strong>
        </div>
        <div className="stat">
          <span>{t('sheet.proficiency')}</span>
          <strong>{formatModifier(sheet.proficiencyBonus)}</strong>
        </div>
        <div className="stat">
          <span>{t('sheet.passivePerception')}</span>
          <strong>{sheet.passivePerception}</strong>
        </div>
      </div>

      {sheet.missingContent.length > 0 && <p className="error">{t('sheet.missingContent', { refs: sheet.missingContent.join(', ') })}</p>}

      {sheet.level >= subclassLevel ? (
        <label className="field">
          <span>{t('sheet.subclass')}</span>
          {canEdit ? (
            <select value={data.subclassId ?? ''} onChange={(e) => void onSubclass(e.target.value || null)}>
              <option value="">{t('sheet.chooseSubclass')}</option>
              {rules &&
                subclassesOf(rules, data.classId).map((option) => (
                  <option key={option.ref} value={option.ref}>
                    {option.name}
                  </option>
                ))}
            </select>
          ) : (
            <strong>{data.subclassId ? nameOf(rules?.subclasses, data.subclassId) : '—'}</strong>
          )}
        </label>
      ) : (
        canEdit && <p className="muted">{t('sheet.subclassAt', { level: subclassLevel })}</p>
      )}

      <div className="sheet__body">
        <section>
          <h3>{t('sheet.abilities')}</h3>
          <div className="ability-grid">
            {ABILITIES.map((key) => (
              <div key={key} className="ability">
                <span>{loc(ABILITY_NAMES[key])}</span>
                <strong>{formatModifier(sheet.modifiers[key])}</strong>
                <small>{sheet.scores[key]}</small>
                <small className={sheet.saves[key].proficient ? 'proficient' : 'muted'}>
                  {t('sheet.save')} {formatModifier(sheet.saves[key].bonus)}
                </small>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h3>{t('sheet.skills')}</h3>
          <ul className="skills">
            {SKILL_IDS.map((skill) => (
              <li key={skill} className={sheet.skills[skill].proficient ? 'proficient' : undefined}>
                <span>{sheet.skills[skill].proficient ? '●' : '○'}</span>
                <span>{loc(SKILLS[skill].name)}</span>
                <small className="muted">{loc(ABILITY_NAMES[SKILLS[skill].ability]).slice(0, 3)}</small>
                <strong>{formatModifier(sheet.skills[skill].bonus)}</strong>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h3>{t('sheet.features')}</h3>
          <p>
            <strong>{t('sheet.originFeat')}:</strong> {background?.feat ? nameOf(rules?.feats, background.feat) : '—'}
          </p>
          {features.map((feature) => (
            <details key={`${feature.level}-${feature.name}`}>
              <summary>
                <strong>{feature.name}</strong> <small className="muted">{t('sheet.levelShortFeature', { level: feature.level })}</small>
              </summary>
              {feature.desc ? <RichText text={feature.desc} /> : null}
            </details>
          ))}
          <p>
            <strong>{t('sheet.hitDie')}:</strong> d{sheet.hitDie}
          </p>
          {data.notes && (
            <>
              <h3>{t('wizard.notes')}</h3>
              <p className="pre">{data.notes}</p>
            </>
          )}
        </section>
      </div>
    </>
  );
}

// ---------- Inventario ----------

function InventoryTab({
  character,
  canEdit,
  onItems,
  onCurrency,
}: {
  character: CharacterDetail;
  canEdit: boolean;
  onItems: (items: InventoryItem[]) => void;
  onCurrency: (currency: Currency) => void;
}) {
  const { t } = useTranslation();
  const lang = useCompendiumLang();
  const labels = useCompendiumLabels();
  const { inventory, currency } = character.data;
  const { carriedWeight, carryingCapacity } = character.sheet;
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [weight, setWeight] = useState(0);
  const [showCompendium, setShowCompendium] = useState(false);
  const [kind, setKind] = useState<CompendiumItem['kind'] | ''>('');
  const [expanded, setExpanded] = useState<string | null>(null);

  async function addFromCompendium(summary: CompendiumItemSummary) {
    const item = await api<CompendiumItem>(`/api/compendium/items/${summary.key}?lang=${lang}&character=${character.id}`);
    onItems([
      ...inventory,
      { id: newId(), name: item.name, quantity: 1, weight: item.weight, equipped: false, notes: itemNotes(item, t, labels.rarity), ref: item.key },
    ]);
  }

  /** Resumen de juego: ataque y daño de armas, CA de armaduras. */
  const itemSummary = (item: InventoryItem): string | null => {
    const attack = weaponAttack(character.data, character.sheet, item);
    if (attack) return `⚔ ${formatModifier(attack.attackBonus)} · ${attack.damage}${attack.proficient ? '' : ` · ${t('sheet.notProficient')}`}`;
    const armor = item.stats?.armor;
    if (armor) {
      const bonus = item.stats?.magicBonus ?? 0;
      return armor.shield ? `🛡 +${armor.acBase + bonus} ${t('sheet.ac')}` : `🛡 ${t('sheet.ac')} ${armor.acBase + bonus}${armor.addDex ? (armor.dexCap !== null ? ` + ${t('compendium.dexShort')} (${t('compendium.max')} ${armor.dexCap})` : ` + ${t('compendium.dexShort')}`) : ''}`;
    }
    return null;
  };

  const updateItem = (id: string, changes: Partial<InventoryItem>) =>
    onItems(inventory.map((item) => (item.id === id ? { ...item, ...changes } : item)));

  function addItem(event: FormEvent) {
    event.preventDefault();
    onItems([...inventory, { id: newId(), name: name.trim(), quantity, weight, equipped: false, notes: '' }]);
    setName('');
    setQuantity(1);
    setWeight(0);
  }

  return (
    <div className="stack">
      <section className="stack">
        <h3>{t('sheet.currency')}</h3>
        <div className="coins">
          {COINS.map((coin) => (
            <label key={coin} className="coin">
              <span>{t(`sheet.coins.${coin}`)}</span>
              <input
                type="number"
                min={0}
                inputMode="numeric"
                key={`${coin}-${currency[coin]}`}
                defaultValue={currency[coin]}
                disabled={!canEdit}
                onBlur={(e) => {
                  const value = Math.max(0, Math.floor(Number(e.target.value) || 0));
                  if (value !== currency[coin]) onCurrency({ ...currency, [coin]: value });
                }}
              />
            </label>
          ))}
        </div>
      </section>

      <section className="stack">
        <div className="section__head">
          <h3>{t('sheet.items')}</h3>
          <span className={carriedWeight > carryingCapacity ? 'error' : 'muted'}>
            {t('sheet.load', { weight: carriedWeight, capacity: carryingCapacity })}
          </span>
        </div>
        <small className="muted">{t('sheet.equipHint')}</small>
        <ul className="entries">
          {inventory.map((item) => (
            <li key={item.id} className="entry">
              <label className="entry__check" title={t('sheet.equipped')}>
                <input
                  type="checkbox"
                  checked={item.equipped}
                  disabled={!canEdit}
                  onChange={(e) => updateItem(item.id, { equipped: e.target.checked })}
                  aria-label={t('sheet.equipped')}
                />
              </label>
              <input
                className="entry__name"
                key={`n-${item.name}`}
                defaultValue={item.name}
                disabled={!canEdit}
                maxLength={80}
                aria-label={t('sheet.itemName')}
                onBlur={(e) => {
                  const value = e.target.value.trim();
                  if (value && value !== item.name) updateItem(item.id, { name: value });
                }}
              />
              <label className="entry__num">
                <span>{t('sheet.qty')}</span>
                <input
                  type="number"
                  min={0}
                  key={`q-${item.quantity}`}
                  defaultValue={item.quantity}
                  disabled={!canEdit}
                  onBlur={(e) => {
                    const value = Math.max(0, Math.floor(Number(e.target.value) || 0));
                    if (value !== item.quantity) updateItem(item.id, { quantity: value });
                  }}
                />
              </label>
              <label className="entry__num">
                <span>{t('sheet.lb')}</span>
                <input
                  type="number"
                  min={0}
                  step="0.1"
                  key={`w-${item.weight}`}
                  defaultValue={item.weight}
                  disabled={!canEdit}
                  onBlur={(e) => {
                    const value = Math.max(0, Number(e.target.value) || 0);
                    if (value !== item.weight) updateItem(item.id, { weight: value });
                  }}
                />
              </label>
              {itemSummary(item) && <small className="muted entry__stats">{itemSummary(item)}</small>}
              {item.notes && (
                <button
                  type="button"
                  className="button--small button--ghost"
                  aria-expanded={expanded === item.id}
                  onClick={() => setExpanded(expanded === item.id ? null : item.id)}
                  aria-label={t('sheet.details')}
                >
                  ⓘ
                </button>
              )}
              {canEdit && (
                <button
                  type="button"
                  className="button--small button--danger"
                  onClick={() => onItems(inventory.filter((other) => other.id !== item.id))}
                  aria-label={t('common.delete')}
                >
                  ✕
                </button>
              )}
              {expanded === item.id && (
                <div className="entry__notes">
                  <RichText text={item.notes} />
                </div>
              )}
            </li>
          ))}
          {inventory.length === 0 && <li className="muted">{t('sheet.noItems')}</li>}
        </ul>

        {canEdit && (
          <form className="entry entry--new" onSubmit={addItem}>
            <input
              className="entry__name"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('sheet.newItem')}
              aria-label={t('sheet.newItem')}
            />
            <label className="entry__num">
              <span>{t('sheet.qty')}</span>
              <input type="number" min={0} value={quantity} onChange={(e) => setQuantity(Math.max(0, Math.floor(Number(e.target.value) || 0)))} />
            </label>
            <label className="entry__num">
              <span>{t('sheet.lb')}</span>
              <input type="number" min={0} step="0.1" value={weight} onChange={(e) => setWeight(Math.max(0, Number(e.target.value) || 0))} />
            </label>
            <button type="submit" className="button--small">
              {t('sheet.add')}
            </button>
          </form>
        )}

        {canEdit && (
          <button type="button" className="button--ghost" onClick={() => setShowCompendium(!showCompendium)}>
            {showCompendium ? t('compendium.hide') : t('compendium.searchItems')}
          </button>
        )}
        {canEdit && showCompendium && (
          <CompendiumSearch<CompendiumItemSummary>
            kind="items"
            params={{ kind: kind || undefined, character: character.id }}
            filters={
              <select value={kind} onChange={(e) => setKind(e.target.value as CompendiumItem['kind'] | '')} aria-label={t('compendium.kind')}>
                <option value="">{t('compendium.allKinds')}</option>
                {(['gear', 'weapon', 'armor', 'magic'] as const).map((value) => (
                  <option key={value} value={value}>
                    {t(`compendium.kinds.${value}`)}
                  </option>
                ))}
              </select>
            }
            describe={(entry) =>
              [entry.rarity ? labels.rarity(entry.rarity) : labels.category(entry.category), entry.weight ? `${entry.weight} lb` : '']
                .filter(Boolean)
                .join(' · ')
            }
            onPick={addFromCompendium}
            pickLabel={t('sheet.add')}
          />
        )}
      </section>
    </div>
  );
}

// ---------- Conjuros ----------

function SpellsTab({
  character,
  rules,
  canEdit,
  restricted,
  onSpells,
}: {
  character: CharacterDetail;
  rules: Rules | null;
  canEdit: boolean;
  /** Solo conjuros de la clase (y de Iniciado en la magia) hasta el nivel que puede lanzar. */
  restricted: boolean;
  onSpells: (spells: SpellEntry[]) => void;
}) {
  const { t } = useTranslation();
  const loc = useLoc();
  const lang = useCompendiumLang();
  const { spells } = character.data;
  const casting = character.sheet.spellcasting;
  const [name, setName] = useState('');
  const [level, setLevel] = useState(0);
  const [school, setSchool] = useState<SpellSchool | ''>('');
  const [notes, setNotes] = useState('');
  const [showCompendium, setShowCompendium] = useState(false);
  const [filterLevel, setFilterLevel] = useState<number | ''>('');
  const [onlyMyClass, setOnlyMyClass] = useState(true);
  const allLevels = Array.from({ length: 10 }, (_, value) => value);
  const allowedLevels = restricted ? (rules ? accessibleSpellLevels(spellAccess(character.data, rules)) : []) : allLevels;
  const canLearn = allowedLevels.length > 0;

  async function addFromCompendium(summary: CompendiumSpellSummary) {
    const spell = await api<CompendiumSpell>(`/api/compendium/spells/${summary.key}?lang=${lang}&character=${character.id}`);
    const knownSchool = (SPELL_SCHOOL_IDS as string[]).includes(spell.school) ? (spell.school as SpellSchool) : null;
    onSpells([
      ...spells,
      { id: newId(), name: spell.name, level: spell.level, school: knownSchool, prepared: spell.level === 0, notes: spellNotes(spell, t), ref: spell.key },
    ]);
  }

  const levels = [...new Set(spells.map((spell) => spell.level))].sort((a, b) => a - b);
  const levelName = (value: number) => (value === 0 ? t('sheet.cantrips') : t('sheet.spellLevel', { level: value }));

  function addSpell(event: FormEvent) {
    event.preventDefault();
    onSpells([...spells, { id: newId(), name: name.trim(), level, school: school || null, prepared: level === 0, notes: notes.trim() }]);
    setName('');
    setNotes('');
  }

  return (
    <div className="stack">
      {casting ? (
        <div className="stat-row">
          <div className="stat">
            <span>{t('sheet.castingAbility')}</span>
            <strong>{loc(ABILITY_NAMES[casting.ability]).slice(0, 3)}</strong>
          </div>
          <div className="stat">
            <span>{t('sheet.spellSaveDc')}</span>
            <strong>{casting.saveDc}</strong>
          </div>
          <div className="stat">
            <span>{t('sheet.spellAttack')}</span>
            <strong>{formatModifier(casting.attackBonus)}</strong>
          </div>
        </div>
      ) : (
        <p className="muted">{t('sheet.noSpellcasting')}</p>
      )}

      {levels.map((value) => (
        <section key={value} className="stack">
          <h3>{levelName(value)}</h3>
          <ul className="entries">
            {spells
              .filter((spell) => spell.level === value)
              .map((spell) => (
                <li key={spell.id} className="entry entry--spell">
                  {value > 0 && (
                    <label className="entry__check" title={t('sheet.prepared')}>
                      <input
                        type="checkbox"
                        checked={spell.prepared}
                        disabled={!canEdit}
                        onChange={(e) =>
                          onSpells(spells.map((other) => (other.id === spell.id ? { ...other, prepared: e.target.checked } : other)))
                        }
                        aria-label={t('sheet.prepared')}
                      />
                    </label>
                  )}
                  <details className="entry__details">
                    <summary>
                      <strong>{spell.name}</strong>
                      {spell.school && <span className="muted"> · {loc(SPELL_SCHOOLS[spell.school])}</span>}
                    </summary>
                    {spell.notes ? <RichText text={spell.notes} /> : <p className="muted">{t('sheet.noNotes')}</p>}
                  </details>
                  {canEdit && (
                    <button
                      type="button"
                      className="button--small button--danger"
                      onClick={() => onSpells(spells.filter((other) => other.id !== spell.id))}
                      aria-label={t('common.delete')}
                    >
                      ✕
                    </button>
                  )}
                </li>
              ))}
          </ul>
        </section>
      ))}
      {spells.length === 0 && <p className="muted">{t('sheet.noSpells')}</p>}

      {canEdit && restricted && rules && (
        <p className="muted">
          {canLearn
            ? t('sheet.spellsForLevel', { level: character.sheet.level, levels: allowedLevels.map(levelName).join(', ') })
            : t('sheet.noSpellAccess')}
        </p>
      )}

      {canEdit && canLearn && (
        <button type="button" className="button--ghost" onClick={() => setShowCompendium(!showCompendium)}>
          {showCompendium ? t('compendium.hide') : t('compendium.searchSpells')}
        </button>
      )}
      {canEdit && canLearn && showCompendium && (
        <CompendiumSearch<CompendiumSpellSummary>
          kind="spells"
          params={{
            level: filterLevel === '' || !allowedLevels.includes(filterLevel) ? undefined : filterLevel,
            class: !restricted && onlyMyClass ? character.data.classId : undefined,
            // Siempre con los libros del personaje; con `learnable`, solo lo que puede aprender.
            character: character.id,
            learnable: restricted ? 'true' : undefined,
          }}
          filters={
            <>
              <select
                value={filterLevel}
                onChange={(e) => setFilterLevel(e.target.value === '' ? '' : Number(e.target.value))}
                aria-label={t('sheet.level')}
              >
                <option value="">{t('compendium.allLevels')}</option>
                {allowedLevels.map((value) => (
                  <option key={value} value={value}>
                    {levelName(value)}
                  </option>
                ))}
              </select>
              {!restricted && (
                <label className="chip">
                  <input type="checkbox" checked={onlyMyClass} onChange={(e) => setOnlyMyClass(e.target.checked)} />
                  {t('compendium.onlyMyClass')}
                </label>
              )}
            </>
          }
          describe={(entry) =>
            `${levelName(entry.level)} · ${SPELL_SCHOOLS[entry.school as SpellSchool] ? loc(SPELL_SCHOOLS[entry.school as SpellSchool]) : entry.school}${entry.concentration ? ' · C' : ''}${entry.ritual ? ' · R' : ''}`
          }
          onPick={addFromCompendium}
          pickLabel={t('sheet.add')}
        />
      )}

      {/* Anotar a mano queda libre: conjuros de dotes, objetos o lo que permita el GM. */}
      {canEdit && (
        <form className="card stack" onSubmit={addSpell}>
          <h4>{t('sheet.addSpell')}</h4>
          <input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('sheet.spellName')} aria-label={t('sheet.spellName')} />
          <div className="grid-2">
            <label className="field">
              <span>{t('sheet.level')}</span>
              <select value={level} onChange={(e) => setLevel(Number(e.target.value))}>
                {allLevels.map((value) => (
                  <option key={value} value={value}>
                    {levelName(value)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t('sheet.school')}</span>
              <select value={school} onChange={(e) => setSchool(e.target.value as SpellSchool | '')}>
                <option value="">—</option>
                {SPELL_SCHOOL_IDS.map((id) => (
                  <option key={id} value={id}>
                    {loc(SPELL_SCHOOLS[id])}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <textarea rows={3} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('sheet.spellNotes')} aria-label={t('sheet.spellNotes')} />
          <button type="submit">{t('sheet.add')}</button>
        </form>
      )}
    </div>
  );
}
