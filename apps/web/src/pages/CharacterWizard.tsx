import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  ABILITIES,
  ABILITY_NAMES,
  DEFAULT_RULES,
  PLAY_STYLES,
  POINT_BUY_BUDGET,
  POINT_BUY_COST,
  SKILLS,
  SKILL_IDS,
  STANDARD_ARRAY,
  characterRuleIssues,
  computeSheet,
  formatModifier,
  suggestClasses,
  type AbilityKey,
  type AbilityScores,
  type CharacterDetail,
  type CharacterInput,
  type PlayStyle,
  type Rules,
  type RulesBackground,
  type RulesClass,
  type SkillId,
} from '@vtt4all/shared';
import { ErrorText, Layout } from '../components/Layout';
import { RulesPicker } from '../components/RulesPicker';
import { api, errorMessage } from '../lib/api';
import { useLoc } from '../lib/loc';
import { nameOf, useBooks, useRules } from '../lib/rules';

const STEPS = ['rules', 'style', 'species', 'class', 'background', 'abilities', 'bonus', 'skills', 'review'] as const;
type Step = (typeof STEPS)[number];

/** Reparte el conjunto estándar priorizando las características principales de la clase. */
function suggestedScores(cls: RulesClass | undefined): AbilityScores {
  const order: AbilityKey[] = [...(cls?.primary ?? [])];
  for (const key of ['con', 'dex', 'wis', 'str', 'cha', 'int'] as AbilityKey[]) if (!order.includes(key)) order.push(key);
  const scores = {} as AbilityScores;
  order.forEach((key, index) => (scores[key] = STANDARD_ARRAY[index]!));
  return scores;
}

function defaultBonus(background: RulesBackground | undefined): CharacterInput['backgroundBonus'] {
  if (!background) return { mode: '1-1-1' };
  const [first, second] = background.abilities;
  return { mode: '2-1', plus2: first, plus1: second };
}

const initialInput: CharacterInput = {
  name: '',
  rules: DEFAULT_RULES,
  speciesId: '',
  size: 'medium',
  classId: '',
  backgroundId: '',
  scoreMethod: 'standard',
  baseScores: suggestedScores(undefined),
  backgroundBonus: { mode: '1-1-1' },
  classSkills: [],
  notes: '',
  level: 1,
  subclassId: null,
  inventory: [],
  currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
  spells: [],
};

/** Si la clase, especie o trasfondo elegidos no están en las reglas, elige los primeros que haya. */
function fitToRules(input: CharacterInput, rules: Rules): CharacterInput {
  const next = { ...input };
  if (!rules.species[next.speciesId]) {
    const species = Object.values(rules.species)[0];
    next.speciesId = species?.ref ?? '';
    next.size = (species?.sizes[0] ?? 'medium') as CharacterInput['size'];
  }
  if (!rules.classes[next.classId]) {
    const cls = Object.values(rules.classes)[0];
    next.classId = cls?.ref ?? '';
    next.classSkills = [];
    next.scoreMethod = 'standard';
    next.baseScores = suggestedScores(cls);
  }
  if (!rules.backgrounds[next.backgroundId]) {
    const background = Object.values(rules.backgrounds)[0];
    next.backgroundId = background?.ref ?? '';
    next.backgroundBonus = defaultBonus(background);
  }
  return next;
}

export function CharacterWizard() {
  const { t } = useTranslation();
  const loc = useLoc();
  const navigate = useNavigate();
  const { id: editId } = useParams();
  const [step, setStep] = useState<Step>(editId ? 'species' : 'rules');
  const [styles, setStyles] = useState<PlayStyle[]>([]);
  const [input, setInput] = useState<CharacterInput>(initialInput);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { books, error: booksError } = useBooks();
  const { rules, error: rulesError } = useRules(input.rules);

  useEffect(() => {
    if (!editId) return;
    api<CharacterDetail>(`/api/characters/${editId}`)
      .then((character) => setInput(character.data))
      .catch((err: unknown) => setError(errorMessage(err)));
  }, [editId]);

  // Al cargar o cambiar las reglas, lo elegido tiene que existir en ellas.
  useEffect(() => {
    if (rules) setInput((current) => fitToRules(current, rules));
  }, [rules]);

  const suggestions = useMemo(() => (rules ? suggestClasses(rules, styles) : []), [rules, styles]);
  const issues = rules ? characterRuleIssues(input, rules) : [];
  const issuesFor = (field: string) => issues.filter((issue) => issue.path[0] === field);
  const sheet = rules && issues.length === 0 ? computeSheet(input, rules) : null;

  const update = (changes: Partial<CharacterInput>) => setInput((current) => ({ ...current, ...changes }));

  const stepBlocked: Record<Step, boolean> = {
    rules: !rules,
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
  // Al editar, las reglas no cambian: el cuestionario empieza en la especie.
  const firstStep = editId ? STEPS.indexOf('style') : 0;
  const back = () => setStep(STEPS[Math.max(index - 1, firstStep)]!);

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

  function renderRules() {
    if (!books) return <p className="muted">{t('common.loading')}</p>;
    return (
      <div className="stack">
        <p>{t('wizard.rulesExplain')}</p>
        <RulesPicker books={books} value={input.rules} onChange={(value) => update({ rules: value })} />
        <ErrorText error={rulesError} />
      </div>
    );
  }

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
    if (!rules) return null;
    const species = rules.species[input.speciesId];
    return (
      <div className="stack">
        <label className="field">
          <span>{t('wizard.name')}</span>
          <input autoFocus maxLength={60} value={input.name} onChange={(e) => update({ name: e.target.value })} />
        </label>
        <fieldset className="options">
          <legend>{t('wizard.species')}</legend>
          {Object.values(rules.species).map((option) => (
            <label key={option.ref} className="option">
              <input
                type="radio"
                name="species"
                checked={input.speciesId === option.ref}
                onChange={() => update({ speciesId: option.ref, size: option.sizes[0] as CharacterInput['size'] })}
              />
              <strong>{option.name}</strong>
              <small className="muted">{t('wizard.speed', { speed: option.speed })}</small>
            </label>
          ))}
        </fieldset>
        {species && species.sizes.length > 1 && (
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
    if (!rules) return null;
    return (
      <fieldset className="options">
        <legend>{t('wizard.class')}</legend>
        {Object.values(rules.classes).map((cls) => {
          const suggested = suggestions.slice(0, 4).includes(cls.ref);
          return (
            <label key={cls.ref} className={suggested ? 'option option--suggested' : 'option'}>
              <input
                type="radio"
                name="class"
                checked={input.classId === cls.ref}
                onChange={() => update({ classId: cls.ref, classSkills: [], baseScores: suggestedScores(cls), scoreMethod: 'standard' })}
              />
              <strong>{cls.name}</strong>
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
    if (!rules) return null;
    return (
      <fieldset className="options">
        <legend>{t('wizard.background')}</legend>
        {Object.values(rules.backgrounds).map((background) => {
          const skills: readonly SkillId[] = background.skills;
          return (
            <label key={background.ref} className="option">
              <input
                type="radio"
                name="background"
                checked={input.backgroundId === background.ref}
                onChange={() =>
                  update({
                    backgroundId: background.ref,
                    backgroundBonus: defaultBonus(background),
                    classSkills: input.classSkills.filter((skill) => !skills.includes(skill)),
                  })
                }
              />
              <strong>{background.name}</strong>
              <small className="muted">
                {background.abilities.map((key) => loc(ABILITY_NAMES[key])).join(', ')} ·{' '}
                {background.skills.map((skill) => loc(SKILLS[skill].name)).join(', ')}
                {background.feat && ` · ${nameOf(rules.feats, background.feat)}`}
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
            onClick={() => update({ scoreMethod: 'standard', baseScores: suggestedScores(rules?.classes[input.classId]) })}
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
          <button type="button" className="button--ghost" onClick={() => update({ baseScores: suggestedScores(rules?.classes[input.classId]) })}>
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
    const background = rules?.backgrounds[input.backgroundId];
    if (!background) return null;
    const options: readonly AbilityKey[] = background.abilities;
    const bonus = input.backgroundBonus;
    return (
      <div className="stack">
        <p>{t('wizard.bonusExplain', { background: background.name })}</p>
        <div className="tabs">
          <button type="button" aria-selected={bonus.mode === '2-1'} onClick={() => update({ backgroundBonus: defaultBonus(background) })}>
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
    const cls = rules?.classes[input.classId];
    if (!rules || !cls) return null;
    const fromBackground: readonly SkillId[] = rules.backgrounds[input.backgroundId]?.skills ?? [];
    const options: readonly SkillId[] = cls.skillOptions ?? SKILL_IDS;
    const full = input.classSkills.length >= cls.skillChoices;
    return (
      <div className="stack">
        <p>{t('wizard.chooseSkills', { count: cls.skillChoices, class: cls.name })}</p>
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
          {nameOf(rules?.species, input.speciesId)} · {nameOf(rules?.classes, input.classId)} · {nameOf(rules?.backgrounds, input.backgroundId)}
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
    rules: renderRules,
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

        {editId && rules && (
          <p className="muted">{t('wizard.rulesFixed', { books: rules.books.map((book) => book.name).join(', ') })}</p>
        )}
        <div className="card">{step === 'rules' || rules ? renderers[step]() : <p className="muted">{t('common.loading')}</p>}</div>

        <ErrorText error={error ?? booksError} />

        <div className="wizard__nav">
          <button type="button" className="button--ghost" onClick={back} disabled={index <= firstStep}>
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
