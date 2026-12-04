import { useId, useMemo, useState, type KeyboardEvent } from "react";

export interface ChoiceOption {
  value: string;
  label: string;
  description?: string;
  disabledReason?: string;
}

interface ChoiceGridBaseProps {
  label: string;
  options: readonly ChoiceOption[];
  searchPlaceholder?: string;
  noResultsMessage?: string;
}

interface SingleChoiceGridProps extends ChoiceGridBaseProps {
  mode?: "single";
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string) => void;
}

interface MultipleChoiceGridProps extends ChoiceGridBaseProps {
  mode: "multiple";
  value?: readonly string[];
  defaultValue?: readonly string[];
  maxSelections: number;
  onValueChange?: (values: readonly string[]) => void;
}

export type ChoiceGridProps = SingleChoiceGridProps | MultipleChoiceGridProps;

function normalize(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase();
}

export function ChoiceGrid(props: ChoiceGridProps) {
  const {
    label,
    noResultsMessage = "Nenhuma opção encontrada.",
    options,
    searchPlaceholder = "Buscar opções",
  } = props;
  const isMultiple = props.mode === "multiple";
  const maxSelections = isMultiple ? props.maxSelections : undefined;
  if (maxSelections !== undefined && (!Number.isInteger(maxSelections) || maxSelections < 0)) {
    throw new Error("O limite de seleção deve ser um inteiro não negativo.");
  }

  const id = useId();
  const labelId = `${id}-label`;
  const searchId = `${id}-search`;
  const [query, setQuery] = useState("");
  const [showUnavailable, setShowUnavailable] = useState(false);
  const [focusedValue, setFocusedValue] = useState<string>();
  const [singleValue, setSingleValue] = useState<string | null>(
    props.mode === "multiple" ? null : props.defaultValue ?? null,
  );
  const [multipleValues, setMultipleValues] = useState<readonly string[]>(
    props.mode === "multiple" ? props.defaultValue ?? [] : [],
  );
  const selectedValues = isMultiple
    ? (props.mode === "multiple" ? props.value ?? multipleValues : [])
    : [props.value === undefined ? singleValue : props.value].filter(
        (value): value is string => value !== null,
      );
  const selectedSet = new Set(selectedValues);
  const normalizedQuery = normalize(query.trim());
  const matchingOptions = useMemo(
    () => options.filter((option) => normalize(`${option.label} ${option.description ?? ""}`).includes(normalizedQuery)),
    [normalizedQuery, options],
  );
  const availableOptions = matchingOptions.filter((option) => !option.disabledReason);
  const unavailableOptions = matchingOptions.filter((option) => Boolean(option.disabledReason));
  const choices = showUnavailable
    ? [...availableOptions, ...unavailableOptions]
    : availableOptions;
  const focusableOptions = choices.filter((option) => {
    if (option.disabledReason) return false;
    return !(
      isMultiple &&
      maxSelections !== undefined &&
      selectedValues.length >= maxSelections &&
      !selectedSet.has(option.value)
    );
  });
  const activeValue =
    focusableOptions.find((option) => option.value === focusedValue)?.value ??
    focusableOptions.find((option) => selectedSet.has(option.value))?.value ??
    focusableOptions[0]?.value;

  function choose(value: string) {
    const option = choices.find((item) => item.value === value);
    if (!option || option.disabledReason) return;

    if (props.mode === "multiple") {
      const current = props.value ?? multipleValues;
      if (current.includes(value)) {
        const next = current.filter((item) => item !== value);
        if (props.value === undefined) setMultipleValues(next);
        props.onValueChange?.(next);
      } else if (current.length < props.maxSelections) {
        const next = [...current, value];
        if (props.value === undefined) setMultipleValues(next);
        props.onValueChange?.(next);
      }
      return;
    }

    if (props.value === undefined) setSingleValue(value);
    props.onValueChange?.(value);
  }

  function handleChoiceKeyDown(event: KeyboardEvent<HTMLInputElement>, value: string) {
    const currentIndex = focusableOptions.findIndex((option) => option.value === value);
    let nextIndex: number | undefined;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % focusableOptions.length;
    } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + focusableOptions.length) % focusableOptions.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = focusableOptions.length - 1;
    } else if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      choose(value);
      return;
    } else if (event.key.length === 1 && !event.altKey && !event.ctrlKey && !event.metaKey) {
      const typed = normalize(event.key);
      const start = Math.max(currentIndex, 0);
      const match = [
        ...focusableOptions.slice(start + 1),
        ...focusableOptions.slice(0, start + 1),
      ].find((option) => normalize(option.label).startsWith(typed));
      if (match) {
        setFocusedValue(match.value);
        if (!isMultiple) choose(match.value);
        document.getElementById(`${id}-option-${encodeURIComponent(match.value)}`)?.focus();
      }
      return;
    } else {
      return;
    }

    event.preventDefault();
    const next = focusableOptions[nextIndex];
    if (next) {
      setFocusedValue(next.value);
      if (!isMultiple) choose(next.value);
      document.getElementById(`${id}-option-${encodeURIComponent(next.value)}`)?.focus();
    }
  }

  return (
    <div className="ui-choice-grid">
      <label className="ui-choice-grid__label" id={labelId} htmlFor={searchId}>
        {label}
      </label>
      <input
        className="ui-choice-grid__search"
        id={searchId}
        onChange={(event) => setQuery(event.currentTarget.value)}
        placeholder={searchPlaceholder}
        type="search"
        value={query}
      />
      <div
        aria-labelledby={labelId}
        className="ui-choice-grid__options"
        id={`${id}-choices`}
        role={isMultiple ? "group" : "radiogroup"}
      >
        {choices.map((option) => {
          const atLimit =
            isMultiple &&
            maxSelections !== undefined &&
            selectedValues.length >= maxSelections &&
            !selectedSet.has(option.value);
          const reason = option.disabledReason ?? (
            atLimit
              ? `Limite de ${maxSelections} ${maxSelections === 1 ? "seleção atingido" : "seleções atingido"}.`
              : undefined
          );
          const optionId = `${id}-option-${encodeURIComponent(option.value)}`;
          const reasonId = `${optionId}-reason`;
          const checked = selectedSet.has(option.value);

          return (
            <label
              className={`ui-choice-grid__option${checked ? " is-selected" : ""}${reason ? " is-disabled" : ""}`}
              htmlFor={optionId}
              key={option.value}
            >
              <input
                aria-label={option.label}
                aria-describedby={reason ? reasonId : undefined}
                checked={checked}
                className="ui-choice-grid__input"
                disabled={Boolean(reason)}
                id={optionId}
                name={isMultiple ? undefined : `${id}-choice`}
                onChange={() => choose(option.value)}
                onFocus={() => setFocusedValue(option.value)}
                onKeyDown={(event) => handleChoiceKeyDown(event, option.value)}
                tabIndex={!reason && option.value === activeValue ? 0 : -1}
                type={isMultiple ? "checkbox" : "radio"}
                value={option.value}
              />
              <span className="ui-choice-grid__indicator" aria-hidden="true" />
              <span className="ui-choice-grid__option-content">
                <span className="ui-choice-grid__option-label">{option.label}</span>
                {option.description && (
                  <span className="ui-choice-grid__description">{option.description}</span>
                )}
                {reason && (
                  <span className="ui-choice-grid__reason" id={reasonId}>
                    {reason}
                  </span>
                )}
              </span>
            </label>
          );
        })}
      </div>
      {unavailableOptions.length > 0 && (
        <div className="ui-choice-grid__unavailable">
          <button
            aria-controls={`${id}-choices`}
            aria-expanded={showUnavailable}
            className="ui-choice-grid__disclosure"
            onClick={() => setShowUnavailable((show) => !show)}
            type="button"
          >
            {showUnavailable ? "Ocultar" : "Mostrar"} {unavailableOptions.length}{" "}
            {unavailableOptions.length === 1 ? "opção indisponível" : "opções indisponíveis"}
          </button>
        </div>
      )}
      {availableOptions.length === 0 && unavailableOptions.length === 0 && (
        <p className="ui-choice-grid__empty">{noResultsMessage}</p>
      )}
    </div>
  );
}
