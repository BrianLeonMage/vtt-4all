import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  ABILITIES,
  ABILITY_NAMES,
  BACKGROUNDS,
  BACKGROUND_IDS,
  CLASSES,
  CLASS_IDS,
  POINT_BUY_BUDGET,
  POINT_BUY_COST,
  SKILLS,
  SKILL_IDS,
  SPECIES,
  SPECIES_IDS,
  STANDARD_ARRAY,
  characterRuleIssues,
  computeSheet,
  formatModifier,
  suggestClasses,
  type AbilityKey,
  type AbilityScores,
  type BackgroundId,
  type CharacterDetail,
  type CharacterInput,
  type ClassId,
  type PlayStyle,
  type SkillId,
} from '@vtt4all/shared';
import { ErrorText, Layout } from '../components/Layout';
import { api, errorMessage } from '../lib/api';
import { useLoc } from '../lib/loc';

const STEPS = ['style', 'species', 'class', 'background', 'abilities', 'bonus', 'skills', 'review'] as const;
type Step = (typeof STEPS)[number];

const PLAY_STYLES: PlayStyle[] = ['melee', 'ranged', 'magic', 'support', 'stealth'];

/** Reparte el conjunto estándar priorizando las características principales de la clase. */
function suggestedScores(classId: ClassId): AbilityScores {
  const primary = CLASSES[classId].primary as readonly AbilityKey[];
  const order: AbilityKey[] = [...primary];
  for (const key of ['con', 'dex', 'wis', 'str', 'cha', 'int'] as AbilityKey[]) if (!order.includes(key)) order.push(key);
  const scores = {} as AbilityScores;
  order.forEach((key, index) => (scores[key] = STANDARD_ARRAY[index]!));
  return scores;
}

function defaultBonus(backgroundId: BackgroundId): CharacterInput['backgroundBonus'] {
  const [first, second] = BACKGROUNDS[backgroundId].abilities;
  return { mode: '2-1', plus2: first, plus1: second };
}

const initialInput: CharacterInput = {
  name: '',
  speciesId: 'human',
  size: 'medium',
  classId: 'fighter',
  backgroundId: 'soldier',
  scoreMethod: 'standard',
  baseScores: suggestedScores('fighter'),
  backgroundBonus: defaultBonus('soldier'),
  classSkills: [],
  notes: '',
  level: 1,
  subclassId: null,
  inventory: [],
  currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
  spells: [],
};

export function CharacterWizard() {
  const { t } = useTranslation();
  const loc = useLoc();
  const navigate = useNavigate();
  const { id: editId } = useParams();
  const [step, setStep] = useState<Step>(editId ? 'species' : 'style');
  const [styles, setStyles] = useState<PlayStyle[]>([]);
  const [input, setInput] = useState<CharacterInput>(initialInput);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editId) return;
    api<CharacterDetail>(`/api/characters/${editId}`)
      .then((character) => setInput(character.data))
      .catch((err: unknown) => setError(errorMessage(err)));
  }, [editId]);

  const suggestions = useMemo(() => suggestClasses(styles), [styles]);
  const issues = characterRuleIssues(input);
  const issuesFor = (field: string) => issues.filter((issue) => issue.path[0] === field);
  const sheet = issues.length === 0 ? computeSheet(input) : null;

  const update = (changes: Partial<CharacterInput>) => setInput((current) => ({ ...current, ...changes }));

  const stepBlocked: Record<Step, boolean> = {
    style: false,
    species: input.name.trim().length === 0 || issuesFor('size').length > 0,
    class: false,
    background: false,
    abilities: issuesFor('baseScores').length > 0,
    bonus: issuesFor('backgroundBonus').length > 0,
    skills: issuesFor('classSkills').length > 0,
    review: issues.length > 0,
  };

  const index = STEPS.indexOf(step);
  const next = () => setStep(STEPS[Math.min(index + 1, STEPS.length - 1)]!);
  const back = () => setStep(STEPS[Math.max(index - 1, 0)]!);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const saved = await api<CharacterDetail>(editId ? `/api/characters/${editId}` : '/api/characters', {
        method: editId ? 'PUT' : 'POST',
        body: input,
      });
      navigate(`/characters/${saved.id}`);
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  }

  // ---------- Pasos ----------

  function renderStyle() {
    return (
      <div className="stack">
        <p>{t('wizard.styleQuestion')}</p>
        <div className="chips">
          {PLAY_STYLES.map((style) => (
            <label key={style} className="chip">
              <input
                type="checkbox"
                checked={styles.includes(style)}
                onChange={(e) =>
                  setStyles((current) => (e.target.checked ? [...current, style] : current.filter((s) => s !== style)))
                }
              />
              {t(`wizard.styles.${style}`)}
            </label>
          ))}
        </div>
        <p className="muted">{t('wizard.styleHint')}</p>
      </div>
    );
  }

  function renderSpecies() {
    const species = SPECIES[input.speciesId];
    return (
      <div className="stack">
        <label className="field">
          <span>{t('wizard.name')}</span>
          <input autoFocus maxLength={60} value={input.name} onChange={(e) => update({ name: e.target.value })} />
        </label>
        <fieldset className="options">
          <legend>{t('wizard.species')}</legend>
          {SPECIES_IDS.map((id) => (
            <label key={id} className="option">
              <input
                type="radio"
                name="species"
                checked={input.speciesId === id}
                onChange={() => update({ speciesId: id, size: SPECIES[id].sizes[0]! })}
              />
              <strong>{loc(SPECIES[id].name)}</strong>
              <small className="muted">{t('wizard.speed', { speed: SPECIES[id].speed })}</small>
            </label>
          ))}
        </fieldset>
        {species.sizes.length > 1 && (
          <label className="field">
            <span>{t('wizard.size')}</span>
            <select value={input.size} onChange={(e) => update({ size: e.target.value as CharacterInput['size'] })}>
              {species.sizes.map((size) => (
                <option key={size} value={size}>
                  {t(`wizard.sizes.${size}`)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    );
  }

  function renderClass() {
    return (
      <fieldset className="options">
        <legend>{t('wizard.class')}</legend>
        {CLASS_IDS.map((id) => {
          const cls = CLASSES[id];
          const suggested = suggestions.slice(0, 4).includes(id);
          return (
            <label key={id} className={suggested ? 'option option--suggested' : 'option'}>
              <input
                type="radio"
                name="class"
                checked={input.classId === id}
                onChange={() => update({ classId: id, classSkills: [], baseScores: suggestedScores(id), scoreMethod: 'standard' })}
              />
              <strong>{loc(cls.name)}</strong>
              <small className="muted">
                {t('wizard.hitDie', { die: cls.hitDie })} · {cls.primary.map((key) => loc(ABILITY_NAMES[key])).join(' / ')}
              </small>
              {suggested && <span className="badge">{t('wizard.suggested')}</span>}
            </label>
          );
        })}
      </fieldset>
    );
  }

  function renderBackground() {
    return (
      <fieldset className="options">
        <legend>{t('wizard.background')}</legend>
        {BACKGROUND_IDS.map((id) => {
          const background = BACKGROUNDS[id];
          return (
            <label key={id} className="option">
              <input
                type="radio"
                name="background"
                checked={input.backgroundId === id}
                onChange={() =>
                  update({
                    backgroundId: id,
                    backgroundBonus: defaultBonus(id),
                    classSkills: input.classSkills.filter((skill) => !(background.skills as readonly SkillId[]).includes(skill)),
                  })
                }
              />
              <strong>{loc(background.name)}</strong>
              <small className="muted">
                {background.abilities.map((key) => loc(ABILITY_NAMES[key])).join(', ')} ·{' '}
                {background.skills.map((skill) => loc(SKILLS[skill].name)).join(', ')} · {loc(background.originFeat)}
              </small>
            </label>
          );
        })}
      </fieldset>
    );
  }

  function renderAbilities() {
    const spent = ABILITIES.reduce((sum, key) => sum + (POINT_BUY_COST[input.baseScores[key]] ?? 0), 0);
    const setScore = (key: AbilityKey, value: number) => update({ baseScores: { ...input.baseScores, [key]: value } });

    return (
      <div className="stack">
        <div className="tabs">
          <button
            type="button"
            aria-selected={input.scoreMethod === 'standard'}
            onClick={() => update({ scoreMethod: 'standard', baseScores: suggestedScores(input.classId) })}
          >
            {t('wizard.standardArray')}
          </button>
          <button
            type="button"
            aria-selected={input.scoreMethod === 'pointBuy'}
            onClick={() => update({ scoreMethod: 'pointBuy', baseScores: { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 } })}
          >
            {t('wizard.pointBuy')}
          </button>
        </div>

        {input.scoreMethod === 'pointBuy' && (
          <p className={spent > POINT_BUY_BUDGET ? 'error' : 'muted'}>
            {t('wizard.pointsSpent', { spent, budget: POINT_BUY_BUDGET })}
          </p>
        )}

        <div className="ability-grid">
          {ABILITIES.map((key) => (
            <div key={key} className="ability-edit">
              <span>{loc(ABILITY_NAMES[key])}</span>
              {input.scoreMethod === 'standard' ? (
                <select value={input.baseScores[key]} onChange={(e) => setScore(key, Number(e.target.value))}>
                  {STANDARD_ARRAY.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="stepper">
                  <button type="button" onClick={() => setScore(key, input.baseScores[key] - 1)} disabled={input.baseScores[key] <= 8}>
                    −
                  </button>
                  <strong>{input.baseScores[key]}</strong>
                  <button type="button" onClick={() => setScore(key, input.baseScores[key] + 1)} disabled={input.baseScores[key] >= 15}>
                    +
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
        {input.scoreMethod === 'standard' && (
          <button type="button" className="button--ghost" onClick={() => update({ baseScores: suggestedScores(input.classId) })}>
            {t('wizard.suggestScores')}
          </button>
        )}
        {issuesFor('baseScores').map((issue) => (
          <p key={issue.message} className="error">
            {issue.message}
          </p>
        ))}
      </div>
    );
  }

  function renderBonus() {
    const background = BACKGROUNDS[input.backgroundId];
    const options = background.abilities as readonly AbilityKey[];
    const bonus = input.backgroundBonus;
    return (
      <div className="stack">
        <p>{t('wizard.bonusExplain', { background: loc(background.name) })}</p>
        <div className="tabs">
          <button type="button" aria-selected={bonus.mode === '2-1'} onClick={() => update({ backgroundBonus: defaultBonus(input.backgroundId) })}>
            +2 / +1
          </button>
          <button type="button" aria-selected={bonus.mode === '1-1-1'} onClick={() => update({ backgroundBonus: { mode: '1-1-1' } })}>
            +1 / +1 / +1
          </button>
        </div>
        {bonus.mode === '2-1' ? (
          <div className="grid-2">
            {(['plus2', 'plus1'] as const).map((slot) => (
              <label key={slot} className="field">
                <span>{slot === 'plus2' ? '+2' : '+1'}</span>
                <select value={bonus[slot]} onChange={(e) => update({ backgroundBonus: { ...bonus, [slot]: e.target.value as AbilityKey } })}>
                  {options.map((key) => (
                    <option key={key} value={key}>
                      {loc(ABILITY_NAMES[key])}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        ) : (
          <p className="muted">{options.map((key) => `${loc(ABILITY_NAMES[key])} +1`).join(' · ')}</p>
        )}
        {issuesFor('backgroundBonus').map((issue) => (
          <p key={issue.message} className="error">
            {issue.message}
          </p>
        ))}
      </div>
    );
  }

  function renderSkills() {
    const cls = CLASSES[input.classId];
    const fromBackground = BACKGROUNDS[input.backgroundId].skills as readonly SkillId[];
    const options = (cls.skillOptions as readonly SkillId[] | null) ?? SKILL_IDS;
    const full = input.classSkills.length >= cls.skillChoices;
    return (
      <div className="stack">
        <p>{t('wizard.chooseSkills', { count: cls.skillChoices, class: loc(cls.name) })}</p>
        <div className="chips">
          {options.map((skill) => {
            const granted = fromBackground.includes(skill);
            const checked = input.classSkills.includes(skill);
            return (
              <label key={skill} className={granted ? 'chip chip--disabled' : 'chip'}>
                <input
                  type="checkbox"
                  checked={checked || granted}
                  disabled={granted || (!checked && full)}
                  onChange={(e) =>
                    update({
                      classSkills: e.target.checked
                        ? [...input.classSkills, skill]
                        : input.classSkills.filter((s) => s !== skill),
                    })
                  }
                />
                {loc(SKILLS[skill].name)}
                {granted && <small className="muted"> ({t('wizard.fromBackground')})</small>}
              </label>
            );
          })}
        </div>
        <p className="muted">
          {input.classSkills.length}/{cls.skillChoices}
        </p>
      </div>
    );
  }

  function renderReview() {
    if (!sheet) {
      return (
        <div className="stack">
          {issues.map((issue) => (
            <p key={issue.path.join('.') + issue.message} className="error">
              {issue.message}
            </p>
          ))}
        </div>
      );
    }
    return (
      <div className="stack">
        <h3>{input.name}</h3>
        <p className="muted">
          {loc(SPECIES[input.speciesId].name)} · {loc(CLASSES[input.classId].name)} · {loc(BACKGROUNDS[input.backgroundId].name)}
        </p>
        <div className="stat-row">
          <div className="stat">
            <span>{t('sheet.hp')}</span>
            <strong>{sheet.maxHp}</strong>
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
        </div>
        <div className="ability-grid">
          {ABILITIES.map((key) => (
            <div key={key} className="ability">
              <span>{loc(ABILITY_NAMES[key])}</span>
              <strong>{formatModifier(sheet.modifiers[key])}</strong>
              <small>{sheet.scores[key]}</small>
            </div>
          ))}
        </div>
        <label className="field">
          <span>{t('wizard.notes')}</span>
          <textarea rows={4} maxLength={4000} value={input.notes} onChange={(e) => update({ notes: e.target.value })} />
        </label>
      </div>
    );
  }

  const renderers: Record<Step, () => ReactNode> = {
    style: renderStyle,
    species: renderSpecies,
    class: renderClass,
    background: renderBackground,
    abilities: renderAbilities,
    bonus: renderBonus,
    skills: renderSkills,
    review: renderReview,
  };

  return (
    <Layout>
      <div className="wizard">
        <div className="section__head">
          <h2>{editId ? t('wizard.editTitle') : t('wizard.title')}</h2>
          <Link to={editId ? `/characters/${editId}` : '/'} className="muted">
            {t('common.cancel')}
          </Link>
        </div>
        <ol className="steps" aria-label={t('wizard.progress')}>
          {STEPS.map((name, i) => (
            <li key={name} className={i === index ? 'steps__item steps__item--current' : i < index ? 'steps__item steps__item--done' : 'steps__item'}>
              <span className="sr-only">{t(`wizard.steps.${name}`)}</span>
            </li>
          ))}
        </ol>
        <h3>{t(`wizard.steps.${step}`)}</h3>

        <div className="card">{renderers[step]()}</div>

        <ErrorText error={error} />

        <div className="wizard__nav">
          <button type="button" className="button--ghost" onClick={back} disabled={index === 0}>
            {t('common.back')}
          </button>
          {step === 'review' ? (
            <button type="button" onClick={() => void save()} disabled={stepBlocked.review || saving}>
              {saving ? t('common.saving') : t('wizard.save')}
            </button>
          ) : (
            <button type="button" onClick={next} disabled={stepBlocked[step]}>
              {t('common.next')}
            </button>
          )}
        </div>
      </div>
    </Layout>
  );
}
